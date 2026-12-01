'use strict';

/**
 * Chantier G&L « décisions », lot moteur-1, étape 3 (décision 18 du 23/11) — au tableau, l'ordre
 * du tour ne boucle plus : après la dernière équipe, « équipe suivante » est refusée
 * (409 `FIN_DE_L_ORDRE`, « Toutes les équipes ont joué. ») sans rien écrire ; le prof passe au
 * voile par le geste de phase.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    ctx.game.id,
  ]);
});

async function compteEvenements() {
  const row = await queryOne('SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ?', [
    ctx.game.id,
  ]);
  return Number(row.n);
}

test('4 équipes : 3 « suivante » amènent la 4e ; une 4e « suivante » est refusée sans rien écrire', async () => {
  const ouvert = await request(app).post(api('/tenir/tour/ouvrir')).set(auth(ctx.adminToken));
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  const ordre = ouvert.body.ordre.map(Number);
  assert.equal(ordre.length, 4);
  assert.equal(ouvert.body.equipeActiveId, ordre[0]);
  const jeu = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'jeu' });
  assert.equal(jeu.status, 200, JSON.stringify(jeu.body));

  for (let i = 1; i < 4; i += 1) {
    const res = await request(app)
      .post(api('/tenir/tour/equipe-suivante'))
      .set(auth(ctx.adminToken));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.equipeActiveId, ordre[i]);
  }

  // Arrivée en suspens de la dernière équipe : le refus ne doit pas l'appliquer.
  const derniere = ordre[3];
  const team = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [derniere]);
  const ins = await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'arrivee_suspendue', ?, ?, NOW())`,
    [
      ctx.game.id,
      derniere,
      JSON.stringify({
        markerId: ctx.markers[3].id,
        fromMarkerId: team.position_marker_id,
        index: 3,
        total: 3,
        faces: [1, 2],
        mode: 'serveur',
      }),
    ],
  );
  const avant = await compteEvenements();

  const refus = await request(app)
    .post(api('/tenir/tour/equipe-suivante'))
    .set(auth(ctx.adminToken));
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'FIN_DE_L_ORDRE');
  assert.equal(refus.body.error, 'Toutes les équipes ont joué.');

  const round = await queryOne(
    'SELECT equipe_active_id, phase FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  assert.equal(Number(round.equipe_active_id), derniere, 'l’équipe active ne change pas');
  assert.equal(round.phase, 'jeu');
  const game = await queryOne('SELECT current_team_id FROM gl_games WHERE id = ?', [ctx.game.id]);
  assert.equal(Number(game.current_team_id), derniere);
  assert.equal(await compteEvenements(), avant, 'aucun évènement écrit');
  const suspens = await queryOne('SELECT payload_json FROM gl_game_tenir_effets WHERE id = ?', [
    ins.insertId,
  ]);
  const payload = JSON.parse(suspens.payload_json);
  assert.equal(payload.issue, undefined, 'l’arrivée reste en suspens');
  const pos = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [derniere]);
  assert.equal(pos.position_marker_id, team.position_marker_id, 'la mascotte n’a pas bougé');

  // Le prof passe au voile : le geste de phase, lui, applique l'arrivée restée en suspens.
  const souffle = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', faces: [2] });
  assert.equal(souffle.status, 200, JSON.stringify(souffle.body));
  const apres = await queryOne('SELECT payload_json FROM gl_game_tenir_effets WHERE id = ?', [
    ins.insertId,
  ]);
  assert.ok(JSON.parse(apres.payload_json).issue, 'l’arrivée se règle au passage au voile');
});

/**
 * Audit du 30/11/2026, J13 (serveur) — deux « Équipe suivante » rapprochées faisaient A→B puis
 * B→C : B ne jouait pas, sans trace « passée ». Le corps porte désormais l'équipe active vue par
 * l'écran (`equipeAttendue`, facultatif) ; le serveur la compare sous le verrou du tour et refuse
 * (409 `EQUIPE_CHANGEE`) si elle a déjà changé. Absent : comportement d'avant.
 */
test('J13 : deux « suivante » simultanées avec la même équipe attendue → un 200, un 409 EQUIPE_CHANGEE ; B garde la main', async () => {
  const jeu2 = await createTenirGame({ stamp: `j13-${Date.now()}` });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    jeu2.game.id,
  ]);
  const api2 = (path) => `/api/gl/games/${jeu2.game.id}${path}`;
  const prof = auth(jeu2.adminToken);
  const ouvert = await request(app).post(api2('/tenir/tour/ouvrir')).set(prof);
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  const ordre = ouvert.body.ordre.map(Number);
  await request(app).post(api2('/tenir/tour/phase')).set(prof).send({ phase: 'jeu' }).expect(200);
  const suivante = (corps) =>
    request(app).post(api2('/tenir/tour/equipe-suivante')).set(prof).send(corps);

  const reponses = await Promise.all([
    suivante({ equipeAttendue: ordre[0] }),
    suivante({ equipeAttendue: ordre[0] }),
  ]);
  const statuts = reponses.map((r) => r.status).sort();
  assert.deepEqual(statuts, [200, 409], JSON.stringify(reponses.map((r) => r.body)));
  const ok = reponses.find((r) => r.status === 200);
  const refus = reponses.find((r) => r.status === 409);
  assert.equal(ok.body.equipeActiveId, ordre[1]);
  assert.equal(refus.body.code, 'EQUIPE_CHANGEE');
  assert.equal(refus.body.error, 'L’équipe active a déjà changé.');
  const round = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [jeu2.game.id],
  );
  assert.equal(Number(round.equipe_active_id), ordre[1], 'B garde la main');
  const changements = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'turn_change'",
    [jeu2.game.id],
  );
  assert.equal(Number(changements.n), 1, 'un seul passage de main au journal');

  // « Passer » en profite : une équipe attendue périmée est refusée de même.
  const passe = await suivante({ equipeAttendue: ordre[0], passer: true, motif: 'trop tard' });
  assert.equal(passe.status, 409, JSON.stringify(passe.body));
  assert.equal(passe.body.code, 'EQUIPE_CHANGEE');
  // L'équipe attendue juste : la main passe.
  const juste = await suivante({ equipeAttendue: ordre[1] });
  assert.equal(juste.status, 200, JSON.stringify(juste.body));
  assert.equal(juste.body.equipeActiveId, ordre[2]);
  // Sans le champ (écran ancien) : comportement d'avant, la main passe.
  const sansChamp = await suivante({});
  assert.equal(sansChamp.status, 200, JSON.stringify(sansChamp.body));
  assert.equal(sansChamp.body.equipeActiveId, ordre[3]);
  // Après la dernière équipe, la fin de l'ordre se dit, même avec une équipe attendue juste.
  const fin = await suivante({ equipeAttendue: ordre[3] });
  assert.equal(fin.status, 409, JSON.stringify(fin.body));
  assert.equal(fin.body.code, 'FIN_DE_L_ORDRE');
});
