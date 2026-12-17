'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { presentTenirJournalEvent } = require('../lib/glJournalPresentTenir');

/**
 * Chantier G&L « projection », lot cartes-1 (`DEC-158`) : le moment Lumière. Au premier
 * enregistrement du bilan Team Spirit d'une séance, le serveur écrit un évènement public
 * `lumiere_bilan` — le total des cartes gardées par la classe et la séance, **sans aucun détail
 * par équipe**. Un second enregistrement du même bilan (une correction) ne le réécrit pas : la
 * projection ne rejoue pas le moment. Le calcul de la Lumière ne change pas.
 */

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;

async function evenementsBilan() {
  const rows = await queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'lumiere_bilan' ORDER BY id ASC",
    [ctx.game.id],
  );
  return rows.map((r) => JSON.parse(r.payload_json));
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
    ctx.markers[2].id,
    ctx.game.id,
  ]);
  const r = await request(app).post(api('/tenir/tour/ouvrir')).set(auth(ctx.adminToken));
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('premier bilan de la séance : un lumiere_bilan, le total de la classe et la séance, rien par équipe', async () => {
  const res = await request(app)
    .put(api('/tenir/tour/team-spirit'))
    .set(auth(ctx.adminToken))
    .send({
      bilans: ctx.teams.map((t, i) => ({
        teamId: t.id,
        cartesGardees: 6 - i,
        cartes: Array.from({ length: i }, (_, k) => k + 1),
      })),
    });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const evts = await evenementsBilan();
  assert.equal(evts.length, 1);
  // 6 + 5 + 4 + 3 : la classe entière, jamais une équipe.
  assert.deepEqual(evts[0], { cartesGardees: 18, seance: 1 });
});

test('un second enregistrement du même bilan ne réécrit pas le moment', async () => {
  const res = await request(app)
    .put(api('/tenir/tour/team-spirit'))
    .set(auth(ctx.adminToken))
    .send({ bilans: ctx.teams.map((t) => ({ teamId: t.id, cartesGardees: 6, cartes: [] })) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await evenementsBilan()).length, 1);
});

test('servi à un élève tel quel (public), et son journal dit le total de la caravane', async () => {
  const state = await request(app).get(api('')).set(auth(ctx.players[0].token));
  assert.equal(state.status, 200, JSON.stringify(state.body));
  const evt = (state.body.events || []).find((e) => e.eventType === 'lumiere_bilan');
  assert.ok(evt, 'évènement servi');
  assert.deepEqual(Object.keys(evt.payload).sort(), ['cartesGardees', 'seance']);
  assert.equal(evt.teamId ?? null, null, 'aucune équipe attachée');
  const ligne = presentTenirJournalEvent('lumiere_bilan', { cartesGardees: 18, seance: 1 });
  assert.equal(ligne.body, 'La caravane garde 18 cartes.');
  const une = presentTenirJournalEvent('lumiere_bilan', { cartesGardees: 1, seance: 1 });
  assert.equal(une.body, 'La caravane garde 1 carte.');
});
