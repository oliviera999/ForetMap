'use strict';

/**
 * « Tenir à deux » — une équipe sans membre s'arrête sur une case Trame (audit du 30 novembre
 * 2026, M11). Le gain de la Trame va aux membres de l'équipe ; sans membre, il n'y a personne à
 * créditer. Avant correction, `applyTeamVitalityDelta` levait 400 `TEAM_EMPTY` au milieu de
 * l'arrivée : la transaction du jet était annulée, et l'équipe ne pouvait jamais s'arrêter sur
 * une Trame. Le jet doit passer (201), l'équipe avancer, et personne ne rien recevoir.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll } = db;
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  readPlayerBourses,
} = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const indexOf = (markerId) => ctx.markers.findIndex((m) => Number(m.id) === Number(markerId));

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  // Dés physiques saisis par le prof, sans Relance possible (aucune gemme à payer) : l'arrivée
  // s'applique tout de suite.
  await execute('UPDATE gl_games SET tenir_overrides_json = ? WHERE id = ?', [
    JSON.stringify({ surface: 'tablette', des_mode: 'physique', des_physiques_validation: 'auto' }),
    ctx.game.id,
  ]);
  for (const m of ctx.players) await setPlayerBourses(m.id, 3, 3);
  await ouvrirTourEnJeu(request, app, ctx);
});

test('équipe sans membre : jet sur la Trame → 201, équipe au bon rang, aucune gemme', async () => {
  const team = ctx.teams[3]; // Licornes B
  await execute('DELETE FROM gl_team_members WHERE game_id = ? AND team_id = ?', [
    ctx.game.id,
    team.id,
  ]);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[0].id,
    team.id,
  ]);
  assert.equal(ctx.markers[2].label, 'Trame 1', 'case 2 : la Trame du plateau d’exemple');
  const avant = await Promise.all(ctx.players.map((m) => readPlayerBourses(m.id)));

  // 1 + 1 = 2 cases : arrêt sur « Trame 1 ».
  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id, mode: 'physique', faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));

  const pos = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [team.id]);
  assert.equal(indexOf(pos.position_marker_id), 2, 'l’équipe est arrivée sur la Trame');
  const roll = await queryOne(
    `SELECT COUNT(*) AS c FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'dice_roll'`,
    [ctx.game.id, team.id],
  );
  assert.equal(Number(roll.c), 1, 'le jet est gardé au journal');

  const apres = await Promise.all(ctx.players.map((m) => readPlayerBourses(m.id)));
  assert.deepEqual(apres, avant, 'personne ne reçoit de gemme');
  const ledger = await queryAll(
    "SELECT COUNT(*) AS c FROM gl_resource_ledger WHERE game_id = ? AND cause = 'trame'",
    [ctx.game.id],
  );
  assert.equal(Number(ledger[0]?.c) || 0, 0, 'aucun gain de Trame au grand livre');
});

// Audit du 1er décembre 2026, M19 : sans membre, l'arrivée n'écrit aucune marque « effet
// appliqué » (sinon la Trame resterait marquée jouée pour l'équipe, qui n'en toucherait rien
// même après l'arrivée d'un membre) ; « Appliquer les effets (MJ) » sur une équipe vide répond
// 400 « Aucun joueur dans cette équipe pour cette partie », puis 200 une fois un membre arrivé.
test('M19 — équipe vide sur la Trame : aucun `marker_effect`, 400, puis 200 avec un membre', async () => {
  const team = ctx.teams[3];
  const trame = ctx.markers[2];
  const effets = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'marker_effect'",
    [ctx.game.id, team.id],
  );
  assert.equal(effets.length, 0, 'aucune marque « effet appliqué » sans membre');

  const vide = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/markers/${trame.id}/apply-effects`)
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id });
  assert.equal(vide.status, 400, JSON.stringify(vide.body));
  assert.equal(vide.body.error, 'Aucun joueur dans cette équipe pour cette partie');

  const membre = ctx.players.find((p) => p.teamId === Number(team.id));
  await execute('INSERT INTO gl_team_members (game_id, team_id, player_id) VALUES (?, ?, ?)', [
    ctx.game.id,
    team.id,
    membre.id,
  ]);
  const ok = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/markers/${trame.id}/apply-effects`)
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});
