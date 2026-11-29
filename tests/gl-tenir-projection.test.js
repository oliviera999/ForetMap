'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

let ctx;
let other;
let token = '';
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  other = await createTenirGame({ stamp: Date.now() + 7 });
});

test('le MJ émet un jeton de projection (12 h) ; un joueur ne le peut pas', async () => {
  const refused = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.players[0].token));
  assert.equal(refused.status, 403);
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.ok(res.body.token);
  assert.match(res.body.url, /gl\.html\?projection=/);
  token = res.body.token;
});

test('lectures OK sans aucune bourse, polygone ni motif', async () => {
  const state = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(token));
  assert.equal(state.status, 200, JSON.stringify(state.body));
  const raw = JSON.stringify(state.body);
  assert.ok(!raw.includes('healthPoints'));
  assert.ok(!raw.includes('powerPoints'));
  assert.ok(!raw.includes('polygone'));
  assert.deepEqual(state.body.vitality?.byPlayerId || {}, {});
  assert.equal(state.body.tenir.enabled, true);
  assert.equal(state.body.tenir.permissions.lire, false);
  const tenir = await request(app).get(`/api/gl/games/${ctx.game.id}/tenir`).set(auth(token));
  assert.equal(tenir.status, 200);
  assert.deepEqual(tenir.body.retraits, []);
  const tour = await request(app).get(`/api/gl/games/${ctx.game.id}/tenir/tour`).set(auth(token));
  assert.equal(tour.status, 200);
  const journal = await request(app).get(`/api/gl/journal/games/${ctx.game.id}`).set(auth(token));
  assert.equal(journal.status, 200);
  const olu = await request(app).get(`/api/gl/games/${ctx.game.id}/tenir/olu`).set(auth(token));
  assert.equal(olu.status, 200);
});

/**
 * Lot ecrans-4.4 (décision 27, part « projection ») : la projection lit la question de case
 * **posée** — énoncé et choix, dans l'ordre montré à l'équipe — dans l'évènement de présentation
 * (`marker_question_presented`), et rien qui dise la bonne réponse avant qu'elle soit donnée.
 * Repères des fixtures : rang 5 = « Question 2 ».
 */
test('question de case posée : énoncé et choix lus par la projection, dans l’ordre montré à l’équipe, sans la bonne réponse', async () => {
  const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
  const prof = auth(ctx.adminToken);
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    ctx.game.id,
  ]);
  const ouvert = await request(app).post(api('/tenir/tour/ouvrir')).set(prof);
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  await request(app).post(api('/tenir/tour/phase')).set(prof).send({ phase: 'jeu' }).expect(200);
  const active = Number(ouvert.body.equipeActiveId);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[3].id,
    active,
  ]);
  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(prof)
    .send({ mode: 'physique', teamId: active, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  const markerId = Number(ctx.markers[5].id);
  const pres = await request(app)
    .post(api(`/markers/${markerId}/present-question`))
    .set(prof)
    .send({ teamId: active });
  assert.equal(pres.status, 200, JSON.stringify(pres.body));

  // Ce que la projection lit : le tour (question due) et les évènements de la partie.
  const tour = await request(app).get(api('/tenir/tour')).set(auth(token));
  assert.equal(tour.status, 200);
  assert.deepEqual(
    tour.body.round.questionsEnAttente.map((q) => [Number(q.teamId), Number(q.markerId)]),
    [[active, markerId]],
  );
  const state = await request(app).get(api('')).set(auth(token));
  assert.equal(state.status, 200);
  const evt = state.body.events
    .filter((e) => e.eventType === 'marker_question_presented')
    .find((e) => Number(e.teamId) === active && Number(e.payload.markerId) === markerId);
  assert.ok(evt, 'la présentation est servie à la projection');
  assert.equal(evt.payload.question, pres.body.presentation.question);
  assert.deepEqual(
    evt.payload.choices,
    pres.body.presentation.choices.map((c) => c.text),
    'les choix, dans l’ordre montré à l’équipe',
  );
  // Rien qui dise la bonne réponse : ni lettre, ni indice de choix, ni jeton de présentation.
  const question = await queryOne(
    'SELECT reponse_correcte FROM gl_qcm_questions WHERE question_code = ?',
    [pres.body.questionCode],
  );
  assert.ok(question.reponse_correcte);
  assert.deepEqual(Object.keys(evt.payload).sort(), [
    'choices',
    'markerId',
    'markerLabel',
    'qcmSet',
    'question',
    'questionCode',
  ]);
  assert.ok(!JSON.stringify(evt.payload).includes(pres.body.presentation.presentationToken));
});

test('toute écriture reste 403 ; une autre partie est refusée', async () => {
  const write = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/lancer`)
    .set(auth(token))
    .send({ mode: 'serveur' });
  assert.equal(write.status, 403);
  const vit = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/vitality/player`)
    .set(auth(token))
    .send({ playerId: ctx.players[0].id, healthDelta: 1, reason: 'x' });
  assert.equal(vit.status, 403);
  const market = await request(app).get('/api/gl/market/classmates').set(auth(token));
  assert.equal(market.status, 403);
  const otherGame = await request(app).get(`/api/gl/games/${other.game.id}`).set(auth(token));
  assert.equal(otherGame.status, 403);
  const otherTenir = await request(app)
    .get(`/api/gl/games/${other.game.id}/tenir`)
    .set(auth(token));
  assert.equal(otherTenir.status, 403);
});

test('révocation : un nouveau jeton invalide le précédent ; `revoke` coupe tout', async () => {
  const renewed = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken));
  assert.equal(renewed.status, 201);
  const old = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(token));
  assert.equal(old.status, 403);
  const fresh = await request(app)
    .get(`/api/gl/games/${ctx.game.id}`)
    .set(auth(renewed.body.token));
  assert.equal(fresh.status, 200);
  const revoke = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken))
    .send({ revoke: true });
  assert.equal(revoke.status, 200);
  const gone = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(renewed.body.token));
  assert.equal(gone.status, 403);
});
