'use strict';

/**
 * « Tenir à deux » — réglage `gameplay.tenir_questions_de_case` coupé (audit du 1er décembre
 * 2026, M13, décision A) : la case question devient une case ordinaire. Le jet qui s'y arrête
 * n'écrit aucune trace, ne pose aucune question, et « Équipe suivante » passe la main sans
 * `QUESTION_DUE` — même pour une trace écrite avant que le réglage soit coupé. Présenter la
 * question est refusé à tous, prof compris (409). Audit du 2 décembre, M23 : une trace écrite
 * avant la coupure n'est plus servie dans `questionsEnAttente`.
 *
 * Le réglage n'est pas surchargeable par partie : le test coupe le réglage global et le rétablit
 * (`true`, défaut du registre) à la fin, pour les autres suites. Repères (rang) : 0 Départ · 1 Question 1 · … · 5 Question 2 · 11 Camp.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, path) => `/api/gl/games/${c.game.id}${path}`;
const indexOf = async (c, teamId) => {
  const row = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  return c.markers.findIndex((m) => Number(m.id) === Number(row.position_marker_id));
};
const traces = (c) =>
  queryAll("SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'question_case'", [
    c.game.id,
  ]);

let stamp = Date.now();
async function partie() {
  const c = await createTenirGame({ stamp: (stamp += 1) });
  await setGlSetting('gameplay.tenir_questions_de_case', false);
  const overrides = {
    surface: 'tableau',
    des_mode: 'physique',
    des_physiques_validation: 'auto',
  };
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify(overrides),
    c.game.id,
  ]);
  // Aucune gemme : pas de Relance possible, l'arrivée s'applique tout de suite.
  for (const m of c.players) await setPlayerBourses(m.id, 0, 0);
  await ouvrirTourEnJeu(request, app, c);
  const round = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [c.game.id],
  );
  c.activeId = Number(round.equipe_active_id);
  return c;
}

before(async () => {
  await initSchema();
});

after(async () => {
  await setGlSetting('gameplay.tenir_questions_de_case', true);
});

test('réglage coupé : le jet sur une case question n’écrit rien, la main passe', async () => {
  const c = await partie();
  // 2 + 3 = 5 cases : arrêt sur « Question 2 ».
  const jet = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ teamId: c.activeId, mode: 'physique', faces: [2, 3] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  assert.equal(await indexOf(c, c.activeId), 5, 'arrêt sur Question 2');
  assert.equal(jet.body.arrival?.question, false, 'aucune question posée');
  assert.equal((await traces(c)).length, 0, 'aucune trace');
  const vue = await request(app).get(api(c, '')).set(auth(c.adminToken));
  assert.equal(vue.status, 200);
  assert.deepEqual(vue.body.tenir.round.questionsEnAttente, [], 'file des questions vide');

  const refus = await request(app)
    .post(api(c, `/markers/${c.markers[5].id}/present-question`))
    .set(auth(c.adminToken))
    .send({ teamId: c.activeId });
  assert.equal(refus.status, 409, JSON.stringify(refus.body));

  const suivante = await request(app)
    .post(api(c, '/tenir/tour/equipe-suivante'))
    .set(auth(c.adminToken));
  assert.equal(suivante.status, 200, JSON.stringify(suivante.body));
});

test('réglage coupé : une trace écrite avant la coupure ne retient pas la main', async () => {
  const c = await partie();
  await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'question_case', ?, ?, NOW())`,
    [c.game.id, c.activeId, JSON.stringify({ markerId: Number(c.markers[5].id) })],
  );
  // Audit du 02/12, M23 : la trace d'avant la coupure n'est plus servie comme due — personne ne
  // pourrait la présenter (409), l'écran d'équipe garderait « Répondre » sans issue.
  const vue = await request(app).get(api(c, '')).set(auth(c.adminToken));
  assert.equal(vue.status, 200, JSON.stringify(vue.body));
  assert.deepEqual(vue.body.tenir.round.questionsEnAttente, [], 'GET /games/:id : file vide');
  const tour = await request(app).get(api(c, '/tenir/tour')).set(auth(c.adminToken));
  assert.equal(tour.status, 200, JSON.stringify(tour.body));
  const round = tour.body.round || tour.body.tenir?.round;
  assert.ok(round, JSON.stringify(Object.keys(tour.body)));
  assert.deepEqual(round.questionsEnAttente, [], 'GET …/tenir/tour : file vide');
  const suivante = await request(app)
    .post(api(c, '/tenir/tour/equipe-suivante'))
    .set(auth(c.adminToken));
  assert.equal(suivante.status, 200, JSON.stringify(suivante.body));
});
