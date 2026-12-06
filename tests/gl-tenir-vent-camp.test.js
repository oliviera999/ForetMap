'use strict';

/**
 * « Tenir à deux » — le vent de la caravane qui pose une équipe au camp compte comme une arrivée
 * (audit du 1er décembre 2026, M6, décision A). Règles § 4 : aucune exception pour le vent.
 *
 * Au camp : l'état « un seul dé » s'efface, la première arrivée est notée (Avant-garde, lue dans
 * l'aperçu des honneurs du prof) et l'évènement `arrivee_camp` est écrit. La ligne « Porté par le
 * vent : la case ne joue pas. » ne s'affiche pas : le tour ne note pas l'équipe comme posée par
 * le vent sans jouer la case (`round.ventTeamId` nul), même si le vent a bien soufflé.
 * Audit du 2 décembre, J27 : l'évènement porte le tour de l'arrivée (`roundNumber`), et l'aperçu
 * dit « arrivée au tour 2 ».
 *
 * Repères (rang) : 0 Départ · … · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, path) => `/api/gl/games/${c.game.id}${path}`;
const phase = (c, body) =>
  request(app).post(api(c, '/tenir/tour/phase')).set(auth(c.adminToken)).send(body);

let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tablette',
    JSON.stringify({ surface: 'tablette', vent: true, vent_cases: 3 }),
    ctx.game.id,
  ]);
});

test('vent jusqu’au camp : un seul dé effacé, première arrivée, `arrivee_camp`, Avant-garde', async () => {
  const c = ctx;
  await ouvrirTourEnJeu(request, app, c);
  assert.equal((await phase(c, { phase: 'souffle', dort: true })).status, 200);
  assert.equal((await phase(c, { phase: 'clos' })).status, 200);
  // Gnomes A seule dernière au rang 8, « un seul dé » posé au tour 1 (vaut pour le tour 2).
  for (const [i, rang] of [
    [0, 8],
    [1, 9],
    [2, 10],
    [3, 10],
  ]) {
    await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      c.markers[rang].id,
      c.teams[i].id,
    ]);
  }
  await execute('UPDATE gl_teams SET un_de_prochain_tour = 1, un_de_round = 1 WHERE id = ?', [
    c.teams[0].id,
  ]);
  const ouvert = await request(app).post(api(c, '/tenir/tour/ouvrir')).set(auth(c.adminToken));
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  const team = await queryOne(
    'SELECT position_marker_id, un_de_prochain_tour FROM gl_teams WHERE id = ?',
    [c.teams[0].id],
  );
  assert.equal(Number(team.position_marker_id), Number(c.markers[11].id), 'au camp');
  assert.equal(Number(team.un_de_prochain_tour), 0, '« un seul dé » effacé au camp');

  const state = await queryOne(
    'SELECT premiere_arrivee_team_id FROM gl_game_tenir_state WHERE game_id = ?',
    [c.game.id],
  );
  assert.equal(Number(state.premiere_arrivee_team_id), Number(c.teams[0].id), 'première arrivée');
  const arrivees = await queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'arrivee_camp'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(arrivees.length, 1);
  assert.equal(JSON.parse(arrivees[0].payload_json).premiere, true);
  // Audit du 02/12, J27 : l'arrivée porte le tour qu'elle ouvre (le vent souffle avant
  // l'évènement `tour_ouvert` du tour 2).
  assert.equal(JSON.parse(arrivees[0].payload_json).roundNumber, 2, 'tour de l’arrivée');
  const vent = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'vent_caravane'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(vent.length, 1, 'le vent a soufflé (journal)');

  // Le tour ne dit pas « porté par le vent : la case ne joue pas » : au camp, elle joue.
  const vue = await request(app).get(api(c, '')).set(auth(c.adminToken));
  assert.equal(vue.status, 200);
  assert.equal(vue.body.tenir.round.ventTeamId, null);

  // Avant-garde dans l'aperçu des honneurs du prof.
  const honneurs = await request(app).get(api(c, '/tenir/honneurs')).set(auth(c.adminToken));
  assert.equal(honneurs.status, 200, JSON.stringify(honneurs.body));
  const avantGarde = honneurs.body.apercu.honneurs.find((h) => h.honneur === 'eclaireurs');
  assert.ok(avantGarde, JSON.stringify(honneurs.body.apercu));
  assert.equal(Number(avantGarde.teamId), Number(c.teams[0].id));
  // J27 : « arrivée au tour 2 », pas « au tour 1 » (le dernier `tour_ouvert` écrit avant).
  assert.equal(avantGarde.tour, 2);
  assert.equal(avantGarde.valeurLibelle, 'arrivée au tour 2');
});

// ---------------------------------------------------------------------------------------------
// M25 (audit du 3 décembre, décision : oui, comme S27) : une case qui avance l'équipe jusqu'au
// camp vaut arrivée. Le repère « avance de 3 » est posé EN MÉMOIRE sur l'Étape 2 (rang 8) :
// le corpus partagé n'est pas modifié. Ordre : effet de la case d'origine, puis `arrivee_camp` ;
// la case du camp ne se joue pas.
// ---------------------------------------------------------------------------------------------

const { withTransaction } = require('../database');
const { getGameplaySettings } = require('../lib/glSettings');
const { resolveTenirSettings, loadOrCreateTenirState } = require('../lib/glTenir');
const tour = require('../lib/glTour');

const AVANCE_DE_3 = {
  version: 2,
  effects: {
    neutral: { label: 'Avance de 3 cases.', deltaPv: 0, deltaGems: 0, deltaMove: 3 },
  },
};

async function arriverSurAvanceDe3(c) {
  const teamId = Number(c.teams[0].id);
  return withTransaction(async (tx) => {
    const game = await tour.loadGameRow(tx, c.game.id);
    const markers = (await tour.loadPathMarkers(tx, game.chapter_id)).map((m, i) =>
      i === 8 ? { ...m, event_config: AVANCE_DE_3, event_config_json: undefined } : m,
    );
    const settings = await getGameplaySettings();
    return tour.applyArrivalTx(tx, {
      gameId: c.game.id,
      teamId,
      marker: markers[8],
      game,
      settings,
      resolved: resolveTenirSettings(settings, game),
      actorType: 'system',
      actorId: null,
      markers,
    });
  });
}

async function partieSurEtape2(stamp) {
  const c = await createTenirGame({ stamp });
  await ouvrirTourEnJeu(request, app, c);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    c.markers[8].id,
    c.teams[0].id,
  ]);
  await execute('UPDATE gl_teams SET un_de_prochain_tour = 1, un_de_round = 1 WHERE id = ?', [
    c.teams[0].id,
  ]);
  return c;
}

const evenements = (c, type) =>
  queryAll(
    'SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = ? ORDER BY id ASC',
    [c.game.id, c.teams[0].id, type],
  ).then((rows) => rows.map((r) => JSON.parse(r.payload_json)));

test('M25 : une case « avance de 3 » qui pose l’équipe au camp vaut arrivée (Avant-garde)', async () => {
  const c = await partieSurEtape2(`${Date.now()}m25a`);
  const { summary, events } = await arriverSurAvanceDe3(c);

  const team = await queryOne(
    'SELECT position_marker_id, un_de_prochain_tour FROM gl_teams WHERE id = ?',
    [c.teams[0].id],
  );
  assert.equal(Number(team.position_marker_id), Number(c.markers[11].id), 'au camp');
  assert.equal(Number(team.un_de_prochain_tour), 0, '« un seul dé » effacé au camp');
  assert.equal(summary.camp, true, 'summary.camp');
  assert.equal(summary.premiereArrivee, true, 'summary.premiereArrivee');

  const state = await queryOne(
    'SELECT premiere_arrivee_team_id FROM gl_game_tenir_state WHERE game_id = ?',
    [c.game.id],
  );
  assert.equal(Number(state.premiere_arrivee_team_id), Number(c.teams[0].id), 'Avant-garde');

  const arrivees = await evenements(c, 'arrivee_camp');
  assert.equal(arrivees.length, 1, 'un seul `arrivee_camp`');
  assert.equal(arrivees[0].premiere, true);
  assert.equal(Number(arrivees[0].markerId), Number(c.markers[11].id), 'markerId du camp');
  assert.equal(arrivees[0].roundNumber, 1, 'tour de l’arrivée');

  // La case du camp ne se joue pas : aucun `marker_effect` pour elle.
  const effets = await evenements(c, 'marker_effect');
  assert.equal(
    effets.filter((p) => Number(p.markerId) === Number(c.markers[11].id)).length,
    0,
    'aucun effet de case pour le camp',
  );
  assert.equal(
    effets.filter((p) => Number(p.markerId) === Number(c.markers[8].id)).length,
    1,
    'l’effet de la case d’origine est écrit',
  );
  // Ordre : effet de la case d'origine (et son déplacement), puis l'arrivée.
  const types = events.map((e) => e.event_type || e.eventType);
  const iMove = types.lastIndexOf('move');
  const iCamp = types.indexOf('arrivee_camp');
  assert.ok(iCamp > iMove && iMove >= 0, `ordre des évènements : ${types.join(', ')}`);
});

test('M25 : une autre équipe déjà Avant-garde → arrivée sans `premiere`', async () => {
  const c = await partieSurEtape2(`${Date.now()}m25b`);
  await withTransaction((tx) => loadOrCreateTenirState(tx, c.game.id));
  await execute('UPDATE gl_game_tenir_state SET premiere_arrivee_team_id = ? WHERE game_id = ?', [
    c.teams[1].id,
    c.game.id,
  ]);
  const { summary } = await arriverSurAvanceDe3(c);
  assert.equal(summary.camp, true);
  assert.ok(!summary.premiereArrivee);
  const arrivees = await evenements(c, 'arrivee_camp');
  assert.equal(arrivees.length, 1);
  assert.equal(arrivees[0].premiere, false);
  const state = await queryOne(
    'SELECT premiere_arrivee_team_id FROM gl_game_tenir_state WHERE game_id = ?',
    [c.game.id],
  );
  assert.equal(Number(state.premiere_arrivee_team_id), Number(c.teams[1].id));
  const team = await queryOne('SELECT un_de_prochain_tour FROM gl_teams WHERE id = ?', [
    c.teams[0].id,
  ]);
  assert.equal(Number(team.un_de_prochain_tour), 0);
});
