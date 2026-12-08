'use strict';

/**
 * « Tenir à deux » — suite de S13 (audit G&L du 30/11/2026, relevé par le lot 5) : l'effet de
 * vitalité d'une case (`present-arrival`) écrit lui aussi un `vitality_change` qui porte les
 * soldes de chaque élève touché (`results`). Garde-fou 6 (bourses privées) : en « Tenir »,
 * l'évènement est privé ; un joueur d'une autre équipe ne lit au journal que les deltas.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

test('case Trame en « Tenir » : vitality_change privé, soldes absents du journal d’une autre équipe', async () => {
  const trame = ctx.markers.find((m) => m.label === 'Trame 1');
  const team = ctx.teams[0];
  const members = ctx.players.filter((p) => p.teamId === Number(team.id));
  for (const m of members) await setPlayerBourses(m.id, 3, 3);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [trame.id, team.id]);

  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/markers/${trame.id}/present-arrival`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ teamId: team.id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.vitality.applied, true);

  const row = await queryOne(
    "SELECT id, payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'vitality_change' ORDER BY id DESC LIMIT 1",
    [ctx.game.id, team.id],
  );
  assert.ok(row, 'un vitality_change est écrit');
  const payload =
    typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : row.payload_json;
  assert.equal(payload.private, true);
  assert.deepEqual(payload.publicKeys, ['healthDelta', 'powerDelta']);

  const autre = ctx.players.find((p) => p.teamId !== Number(team.id));
  const journal = await request(app)
    .get(`/api/gl/journal/games/${ctx.game.id}`)
    .set('Authorization', `Bearer ${autre.token}`);
  assert.equal(journal.status, 200, JSON.stringify(journal.body));
  const vu = (journal.body.events || []).find((e) => Number(e.id) === Number(row.id));
  if (vu) {
    assert.equal(vu.payload?.results, undefined, 'aucun solde servi à une autre équipe');
    assert.equal(vu.payload?.reason, undefined);
  }
  assert.ok(!JSON.stringify(journal.body).includes('"results"'), 'aucun results dans le journal');
});
