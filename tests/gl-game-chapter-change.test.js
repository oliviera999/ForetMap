'use strict';

/**
 * P4 (audit G&L du 01/12/2026, lot N) : `PUT /api/gl/games/:id` changeait le chapitre d'une partie
 * en pause sans rien d'autre — en jeu classique, les équipes restaient posées sur les repères de
 * l'ancien plateau ; en « Tenir à deux », la partie changeait de plateau en cours de route.
 * Décision du prof (§ 13.3) : jeu classique en pause → équipes replacées sur la case départ du
 * nouveau plateau (déplacement libre : positions remises à NULL, § 13.4 point 7) ; « Tenir » →
 * changement de chapitre refusé hors brouillon (le même chapitre, renvoyé par la console à chaque
 * enregistrement, reste accepté).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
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
let previousTenir = null;

async function addMarker(chapterId, { x, y, order }) {
  const res = await execute(
    `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description, order_index)
     VALUES (?, ?, ?, 'point', 'Repère', 'repère', ?)`,
    [chapterId, x, y, order],
  );
  return Number(res.insertId);
}

async function newGame(status, { tenir = false, mode = 'numbered_path' } = {}) {
  const seed = await createGlGameWithTeams({
    classId: ctx.classId,
    chapterId: ctx.oldChapterId,
    createdBy: ctx.adminId,
    name: `Partie P4 ${status} ${tenir ? 'tenir' : 'classique'} ${stamp} ${Math.random()}`,
    status,
    teams: [
      { name: 'Eq P4 A', type: 'gnome', color: '#22c55e' },
      { name: 'Eq P4 B', type: 'unicorn', color: '#a855f7' },
    ],
  });
  const gameId = Number(seed.game.id);
  await execute('UPDATE gl_games SET board_movement_mode = ?, tenir_profil = ? WHERE id = ?', [
    mode,
    tenir ? 'complet' : null,
    gameId,
  ]);
  // Les équipes sont en cours de route sur l'ancien plateau.
  await execute(
    'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = 30, position_y_pct = 30 WHERE game_id = ?',
    [ctx.oldMarkerId, gameId],
  );
  return gameId;
}

function put(gameId, body) {
  return request(app)
    .put(`/api/gl/games/${gameId}`)
    .set({ Authorization: `Bearer ${token}` })
    .send(body);
}

async function positions(gameId) {
  return queryAll(
    'SELECT position_marker_id, position_x_pct, position_y_pct FROM gl_teams WHERE game_id = ? ORDER BY id',
    [gameId],
  );
}

async function chapterOf(gameId) {
  return Number(
    (await queryOne('SELECT chapter_id FROM gl_games WHERE id = ?', [gameId])).chapter_id,
  );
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
  const admin = await createGlAdmin({ email: `p4.${stamp}@ecole.local`, displayName: 'MJ P4' });
  const cls = await createGlClass({ name: `Classe P4 ${stamp}`, adminId: admin.id });
  const oldCh = await createGlChapterWithMarker({ slug: `ch-p4-ancien-${stamp}` });
  const newCh = await createGlChapterWithMarker({ slug: `ch-p4-nouveau-${stamp}` });
  // Nouveau plateau : la case départ (order_index 0, posée par la fixture en 50/50) puis deux
  // repères plus loin.
  await addMarker(newCh.chapter.id, { x: 70, y: 20, order: 1 });
  await addMarker(newCh.chapter.id, { x: 80, y: 10, order: 2 });
  ctx = {
    adminId: Number(admin.id),
    classId: Number(cls.id),
    oldChapterId: Number(oldCh.chapter.id),
    oldMarkerId: Number(oldCh.marker.id),
    newChapterId: Number(newCh.chapter.id),
    newStartId: Number(newCh.marker.id),
  };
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

test('jeu classique en pause, chemin numéroté : équipes replacées sur la case départ du nouveau plateau', async () => {
  const gameId = await newGame('paused');
  const res = await put(gameId, { chapterId: ctx.newChapterId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await chapterOf(gameId), ctx.newChapterId);
  for (const row of await positions(gameId)) {
    assert.equal(Number(row.position_marker_id), ctx.newStartId);
    assert.equal(Number(row.position_x_pct), 50);
    assert.equal(Number(row.position_y_pct), 50);
  }
});

test('jeu classique en pause, déplacement libre : positions remises à NULL', async () => {
  const gameId = await newGame('paused', { mode: 'free' });
  const res = await put(gameId, { chapterId: ctx.newChapterId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await chapterOf(gameId), ctx.newChapterId);
  for (const row of await positions(gameId)) {
    assert.equal(row.position_marker_id, null);
    assert.equal(row.position_x_pct, null);
    assert.equal(row.position_y_pct, null);
  }
});

test('jeu classique en pause, même chapitre renvoyé : positions inchangées', async () => {
  const gameId = await newGame('paused');
  const res = await put(gameId, { name: 'Renommée P4', chapterId: ctx.oldChapterId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  for (const row of await positions(gameId)) {
    assert.equal(Number(row.position_marker_id), ctx.oldMarkerId);
  }
});

test('« Tenir » en pause, autre chapitre → 409, chapitre et positions inchangés', async () => {
  const gameId = await newGame('paused', { tenir: true });
  const res = await put(gameId, { chapterId: ctx.newChapterId });
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, 'CHAPITRE_VERROUILLE');
  assert.equal(await chapterOf(gameId), ctx.oldChapterId);
  for (const row of await positions(gameId)) {
    assert.equal(Number(row.position_marker_id), ctx.oldMarkerId);
  }
});

test('« Tenir » en pause, même chapitre (renvoyé par la console) → 200', async () => {
  const gameId = await newGame('paused', { tenir: true });
  const res = await put(gameId, { name: 'Tenir renommée', chapterId: ctx.oldChapterId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await chapterOf(gameId), ctx.oldChapterId);
});

test('« Tenir » en brouillon, autre chapitre → 200', async () => {
  const gameId = await newGame('draft', { tenir: true });
  const res = await put(gameId, { chapterId: ctx.newChapterId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await chapterOf(gameId), ctx.newChapterId);
});
