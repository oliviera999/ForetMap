'use strict';

/**
 * P11 (audit G&L du 19/11/2026, lot 10 du 30/11) : le démarrage d'une partie (`POST /start` depuis
 * un brouillon) est atomique. Le passage à `live`, le mode de déplacement, le placement en case
 * départ et l'état « Tenir » forment une seule transaction : si le placement échoue, la partie
 * reste `draft` et un second `/start` réussit (avant : partie `live` sans placement, jamais
 * rejoué, et `/start` répondait 409).
 *
 * Le placement est mis en échec par une donnée : un repère de départ hors bornes
 * (`x_pct = 5000`) que `gl_teams.position_x_pct DECIMAL(5,2)` refuse en mode strict.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
let token = '';
let gameId = null;
let teamId = null;
let startMarkerId = null;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `p11.${stamp}@ecole.local`, displayName: 'MJ P11' });
  const cls = await createGlClass({ name: `Classe P11 ${stamp}`, adminId: admin.id });
  await execute(
    `INSERT INTO gl_chapters (slug, title, biome, order_index, created_at, updated_at)
     VALUES (?, ?, 'foret', 0, NOW(), NOW())`,
    [`ch-p11-${stamp}`, `Chapitre P11 ${stamp}`],
  );
  const chapter = await queryOne('SELECT id FROM gl_chapters WHERE slug = ? LIMIT 1', [
    `ch-p11-${stamp}`,
  ]);
  // Repère de départ hors bornes : le placement échouera (DECIMAL(5,2) en mode strict).
  const ins = await execute(
    `INSERT INTO gl_chapter_markers
      (chapter_id, x_pct, y_pct, event_type, label, description, order_index)
     VALUES (?, 5000, 10, 'event', 'Depart', 'case 0', 0)`,
    [chapter.id],
  );
  startMarkerId = Number(ins.insertId);
  const seed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    name: `Partie P11 ${stamp}`,
    status: 'draft',
    teams: [{ name: 'Eq P11', type: 'gnome' }],
  });
  gameId = Number(seed.game.id);
  teamId = Number(seed.teams[0].id);
  await execute(
    `UPDATE gl_games SET board_movement_mode = 'numbered_path', board_path_start_index = 0
      WHERE id = ?`,
    [gameId],
  );
  token = (await signTokens({ adminId: admin.id })).adminToken;
});

function asMj() {
  return { Authorization: `Bearer ${token}` };
}

test('placement en échec : la partie reste en brouillon, sans évènement de statut', async () => {
  const res = await request(app).post(`/api/gl/games/${gameId}/start`).set(asMj());
  assert.ok(res.status >= 500, `statut ${res.status}`);
  const game = await queryOne('SELECT status FROM gl_games WHERE id = ?', [gameId]);
  assert.strictEqual(game.status, 'draft');
  const team = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  assert.strictEqual(team.position_marker_id, null);
  const evt = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'game_status'",
    [gameId],
  );
  assert.strictEqual(Number(evt.n), 0);
});

test('repère corrigé : le second /start réussit et place l’équipe', async () => {
  await execute('UPDATE gl_chapter_markers SET x_pct = 10 WHERE id = ?', [startMarkerId]);
  const res = await request(app).post(`/api/gl/games/${gameId}/start`).set(asMj()).expect(200);
  assert.strictEqual(res.body.status, 'live');
  const team = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  assert.strictEqual(Number(team.position_marker_id), startMarkerId);
});
