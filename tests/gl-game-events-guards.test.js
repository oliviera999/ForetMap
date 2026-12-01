'use strict';

/**
 * P7 (audit G&L du 19/11/2026, lot 10 du 30/11) : `POST /games/:id/events`
 * - partie inexistante : 404 (et non 500) ;
 * - `teamId` d'une autre partie : 404 « Équipe introuvable dans cette partie » ;
 * dans les deux cas, aucune écriture (ni évènement, ni score).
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
let gameA = null;
let teamB = null;
let previousScoring = null;

before(async () => {
  await initSchema();
  previousScoring = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'gameplay.scoring_enabled' LIMIT 1",
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.scoring_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateGameplayCache();
  const admin = await createGlAdmin({ email: `p7.${stamp}@ecole.local`, displayName: 'MJ P7' });
  const cls = await createGlClass({ name: `Classe P7 ${stamp}`, adminId: admin.id });
  const { chapter } = await createGlChapterWithMarker({ slug: `ch-p7-${stamp}` });
  const base = { classId: cls.id, chapterId: chapter.id, createdBy: admin.id, status: 'live' };
  const a = await createGlGameWithTeams({
    ...base,
    name: `Partie P7 A ${stamp}`,
    teams: [{ name: 'Eq A', type: 'gnome' }],
  });
  const b = await createGlGameWithTeams({
    ...base,
    name: `Partie P7 B ${stamp}`,
    teams: [{ name: 'Eq B', type: 'unicorn' }],
  });
  gameA = Number(a.game.id);
  teamB = Number(b.teams[0].id);
  token = (await signTokens({ adminId: admin.id })).adminToken;
});

after(async () => {
  if (previousScoring) {
    await execute(
      "UPDATE gl_settings SET value_json = ? WHERE `key` = 'gameplay.scoring_enabled'",
      [previousScoring.value_json],
    );
  } else {
    await execute("DELETE FROM gl_settings WHERE `key` = 'gameplay.scoring_enabled'");
  }
  invalidateGameplayCache();
});

function asMj() {
  return { Authorization: `Bearer ${token}` };
}

async function counts(gameId) {
  const ev = await queryOne('SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ?', [gameId]);
  const sc = await queryOne('SELECT COUNT(*) AS n FROM gl_team_scores WHERE team_id = ?', [teamB]);
  return { events: Number(ev.n), scores: Number(sc.n) };
}

test('partie inexistante : 404, rien d’écrit', async () => {
  const missing = gameA + 1_000_000;
  const res = await request(app)
    .post(`/api/gl/games/${missing}/events`)
    .set(asMj())
    .send({ eventType: 'note', payload: { text: 'x' } });
  assert.strictEqual(res.status, 404);
  assert.strictEqual(res.body.error, 'Partie introuvable');
  assert.strictEqual((await counts(missing)).events, 0);
});

test('équipe d’une autre partie : 404, ni évènement ni score', async () => {
  const before = await counts(gameA);
  const res = await request(app)
    .post(`/api/gl/games/${gameA}/events`)
    .set(asMj())
    .send({ eventType: 'score', teamId: teamB, payload: { delta: 3, reason: 'intrus' } });
  assert.strictEqual(res.status, 404);
  assert.strictEqual(res.body.error, 'Équipe introuvable dans cette partie');
  assert.deepStrictEqual(await counts(gameA), before);
});
