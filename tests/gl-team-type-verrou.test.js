'use strict';

/**
 * P13 (audits G&L du 30/11/2026, lot 10, et du 01/12/2026, lot N) : le peuple (`type`) d'une
 * équipe se fixe au démarrage, pour toutes les parties (« Tenir à deux » comme jeu classique,
 * décision du prof du 01/12). Hors brouillon, `PUT /games/:id/teams/:teamId` refuse un `type`
 * différent du type actuel (409) ; renvoyer le même type (la console envoie toujours les quatre
 * champs) reste accepté.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { invalidateGameplayCache } = require('../lib/glSettings');
const {
  createGlAdmin,
  createGlClass,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
let token = '';
let ctx = null;
let previousTenir = null;

async function newGame(status, { tenir }) {
  const seed = await createGlGameWithTeams({
    classId: ctx.classId,
    chapterId: ctx.chapterId,
    createdBy: ctx.adminId,
    name: `Partie P13 ${status} ${tenir ? 'tenir' : 'classique'} ${stamp} ${Math.random()}`,
    status,
    teams: [{ name: 'Eq P13', type: 'gnome', color: '#22c55e' }],
  });
  const gameId = Number(seed.game.id);
  if (tenir) await execute("UPDATE gl_games SET tenir_profil = 'complet' WHERE id = ?", [gameId]);
  return { gameId, teamId: Number(seed.teams[0].id) };
}

async function readType(teamId) {
  return (await queryOne('SELECT type FROM gl_teams WHERE id = ?', [teamId])).type;
}

before(async () => {
  await initSchema();
  previousTenir = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'gameplay.tenir_enabled' LIMIT 1",
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.tenir_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateGameplayCache();
  const admin = await createGlAdmin({ email: `p13.${stamp}@ecole.local`, displayName: 'MJ P13' });
  const cls = await createGlClass({ name: `Classe P13 ${stamp}`, adminId: admin.id });
  const { chapter } = await createGlChapterWithMarker({ slug: `ch-p13-${stamp}` });
  ctx = { adminId: Number(admin.id), classId: Number(cls.id), chapterId: Number(chapter.id) };
  token = (await signTokens({ adminId: admin.id })).adminToken;
});

after(async () => {
  if (previousTenir) {
    await execute("UPDATE gl_settings SET value_json = ? WHERE `key` = 'gameplay.tenir_enabled'", [
      previousTenir.value_json,
    ]);
  } else {
    await execute("DELETE FROM gl_settings WHERE `key` = 'gameplay.tenir_enabled'");
  }
  invalidateGameplayCache();
});

function put(gameId, teamId, body) {
  return request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set({ Authorization: `Bearer ${token}` })
    .send(body);
}

for (const status of ['live', 'paused', 'ended']) {
  test(`« Tenir » ${status} : changer de peuple → 409, peuple inchangé`, async () => {
    const { gameId, teamId } = await newGame(status, { tenir: true });
    const res = await put(gameId, teamId, { type: 'unicorn' });
    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.code, 'PEUPLE_VERROUILLE');
    assert.strictEqual(await readType(teamId), 'gnome');
  });
}

test('« Tenir » en cours : la console renvoie le même peuple avec un nouveau nom → 200', async () => {
  const { gameId, teamId } = await newGame('live', { tenir: true });
  const res = await put(gameId, teamId, {
    name: 'Eq renommée',
    type: 'gnome',
    mascotId: null,
    color: '#123456',
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.name, 'Eq renommée');
  assert.strictEqual(res.body.type, 'gnome');
});

test('« Tenir » en brouillon : changer de peuple reste possible', async () => {
  const { gameId, teamId } = await newGame('draft', { tenir: true });
  await put(gameId, teamId, { type: 'unicorn' }).expect(200);
  assert.strictEqual(await readType(teamId), 'unicorn');
});

for (const status of ['live', 'paused', 'ended']) {
  test(`jeu classique ${status} : changer de peuple → 409, peuple inchangé`, async () => {
    const { gameId, teamId } = await newGame(status, { tenir: false });
    const res = await put(gameId, teamId, { type: 'unicorn' });
    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.code, 'PEUPLE_VERROUILLE');
    assert.strictEqual(res.body.error, 'Partie démarrée : le peuple d’une équipe ne change plus');
    assert.strictEqual(await readType(teamId), 'gnome');
  });
}

test('jeu classique en brouillon : changer de peuple reste possible', async () => {
  const { gameId, teamId } = await newGame('draft', { tenir: false });
  await put(gameId, teamId, { type: 'unicorn' }).expect(200);
  assert.strictEqual(await readType(teamId), 'unicorn');
});
