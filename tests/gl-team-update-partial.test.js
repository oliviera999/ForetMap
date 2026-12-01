'use strict';

/**
 * P2 (audit G&L du 19/11/2026, lot 10 du 30/11) : `PUT /games/:id/teams/:teamId` sur une mise à
 * jour partielle ne doit pas effacer la mascotte. Seul un `mascotId` explicitement présent dans le
 * corps la change ; `mascotId: null` (choix « Aucune » de la console) la retire.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
let token = '';
let gameId = null;
let teamId = null;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `p2.${stamp}@ecole.local`, displayName: 'MJ P2' });
  const cls = await createGlClass({ name: `Classe P2 ${stamp}`, adminId: admin.id });
  const { chapter } = await createGlChapterWithMarker({ slug: `ch-p2-${stamp}` });
  const seed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    name: `Partie P2 ${stamp}`,
    status: 'draft',
    teams: [{ name: 'Equipe P2', type: 'gnome', mascotId: 'mascotte-p2' }],
  });
  gameId = Number(seed.game.id);
  teamId = Number(seed.teams[0].id);
  token = (await signTokens({ adminId: admin.id })).adminToken;
});

function asMj() {
  return { Authorization: `Bearer ${token}` };
}

async function readTeam() {
  return queryOne('SELECT name, mascot_id FROM gl_teams WHERE id = ? LIMIT 1', [teamId]);
}

test('PUT { name } garde la mascotte', async () => {
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({ name: 'Equipe renommée' })
    .expect(200);
  const team = await readTeam();
  assert.strictEqual(team.name, 'Equipe renommée');
  assert.strictEqual(team.mascot_id, 'mascotte-p2');
});

test('PUT { mascotId: autre } change la mascotte', async () => {
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({ mascotId: 'mascotte-p2-bis' })
    .expect(200);
  assert.strictEqual((await readTeam()).mascot_id, 'mascotte-p2-bis');
});

test('PUT { mascotId: null } retire la mascotte', async () => {
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({ mascotId: null })
    .expect(200);
  const team = await readTeam();
  assert.strictEqual(team.mascot_id, null);
  assert.strictEqual(team.name, 'Equipe renommée');
});

test('PUT {} reste refusé (aucune modification)', async () => {
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({})
    .expect(400);
});
