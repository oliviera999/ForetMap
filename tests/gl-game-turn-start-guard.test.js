'use strict';

/**
 * P6 (audit G&L du 19/11/2026, lot 10 du 30/11) : `POST /games/:id/turn/start` (jeu classique)
 * - refuse une partie qui n'est pas en cours (brouillon, pause, terminée) : 409 ;
 * - lit le compteur de tour sous verrou : deux appels simultanés donnent les tours 1 et 2,
 *   jamais deux tours 1.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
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
let previousTurns = null;

async function setTurnsEnabled(value) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.turns_enabled', ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [value ? 'true' : 'false'],
  );
  invalidateGameplayCache();
}

async function newGame(status) {
  const seed = await createGlGameWithTeams({
    classId: ctx.classId,
    chapterId: ctx.chapterId,
    createdBy: ctx.adminId,
    name: `Partie P6 ${status} ${stamp} ${Math.random()}`,
    status,
    teams: [{ name: 'Eq P6', type: 'gnome' }],
  });
  return Number(seed.game.id);
}

before(async () => {
  await initSchema();
  previousTurns = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'gameplay.turns_enabled' LIMIT 1",
  );
  await setTurnsEnabled(true);
  const admin = await createGlAdmin({ email: `p6.${stamp}@ecole.local`, displayName: 'MJ P6' });
  const cls = await createGlClass({ name: `Classe P6 ${stamp}`, adminId: admin.id });
  const { chapter } = await createGlChapterWithMarker({ slug: `ch-p6-${stamp}` });
  ctx = { adminId: Number(admin.id), classId: Number(cls.id), chapterId: Number(chapter.id) };
  token = (await signTokens({ adminId: admin.id })).adminToken;
});

after(async () => {
  if (previousTurns) {
    await execute("UPDATE gl_settings SET value_json = ? WHERE `key` = 'gameplay.turns_enabled'", [
      previousTurns.value_json,
    ]);
  } else {
    await execute("DELETE FROM gl_settings WHERE `key` = 'gameplay.turns_enabled'");
  }
  invalidateGameplayCache();
});

function asMj() {
  return { Authorization: `Bearer ${token}` };
}

for (const status of ['draft', 'paused', 'ended']) {
  test(`partie « ${status} » : 409, compteur inchangé`, async () => {
    const gameId = await newGame(status);
    const res = await request(app).post(`/api/gl/games/${gameId}/turn/start`).set(asMj());
    assert.strictEqual(res.status, 409);
    const game = await queryOne('SELECT current_round_number FROM gl_games WHERE id = ?', [gameId]);
    assert.strictEqual(Number(game.current_round_number) || 0, 0);
    const rounds = await queryAll('SELECT id FROM gl_game_rounds WHERE game_id = ?', [gameId]);
    assert.strictEqual(rounds.length, 0);
  });
}

test('partie en cours : deux appels simultanés donnent les tours 1 et 2', async () => {
  const gameId = await newGame('live');
  const [a, b] = await Promise.all([
    request(app).post(`/api/gl/games/${gameId}/turn/start`).set(asMj()),
    request(app).post(`/api/gl/games/${gameId}/turn/start`).set(asMj()),
  ]);
  assert.strictEqual(a.status, 200);
  assert.strictEqual(b.status, 200);
  const numbers = [a.body.roundNumber, b.body.roundNumber].sort();
  assert.deepStrictEqual(numbers, [1, 2]);
  const game = await queryOne('SELECT current_round_number FROM gl_games WHERE id = ?', [gameId]);
  assert.strictEqual(Number(game.current_round_number), 2);
  const rounds = await queryAll(
    'SELECT round_number, ended_at FROM gl_game_rounds WHERE game_id = ? ORDER BY round_number',
    [gameId],
  );
  assert.deepStrictEqual(
    rounds.map((r) => Number(r.round_number)),
    [1, 2],
  );
  assert.ok(rounds[0].ended_at, 'le tour 1 est clos par l’ouverture du tour 2');
  assert.strictEqual(rounds[1].ended_at, null);
});
