'use strict';

// Audit GL du 02/12/2026, lot E — C26 et C26 bis (repères des chapitres, serveur).
//
// C26 : supprimer un repère sur lequel se trouve une équipe d'une partie non terminée
// renvoyait l'équipe à la case départ sans avertir ni journaliser. Décision du prof
// (§ 13.3) : avertir et demander confirmation (409 `REPERE_OCCUPE`, puis `?confirm=1`),
// pas de refus, et journaliser toute suppression. Même comptage pour la resynchronisation
// par l'import (§ 13.4, point 8) : aperçu « dont N équipes renvoyées au départ » et journal.
//
// C26 bis : `POST /admin/:id/markers` relisait « le dernier repère du chapitre » au lieu
// de `insertId` ; en création parallèle, une réponse portait le repère d'un autre appel.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const XLSX = require('xlsx');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
let ctx = null;
let chapterId = null;
let chapterSlug = null;

async function createMarker(label, extra = {}) {
  const res = await request(app)
    .post(`/api/gl/chapters/admin/${chapterId}/markers`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ label, xPct: 10, yPct: 20, ...extra })
    .expect(201);
  return res.body;
}

function readPayload(raw) {
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

function auditRows(action, targetId) {
  return queryAll(
    'SELECT action, target_id, payload_json FROM audit_log WHERE action = ? AND target_id = ?',
    [action, String(targetId)],
  );
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp });
  chapterSlug = `chap-c26-${stamp}`;
  const res = await request(app)
    .post('/api/gl/chapters/admin')
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ slug: chapterSlug, title: 'Chapitre C26' })
    .expect(201);
  chapterId = Number(res.body.id ?? res.body.chapter?.id);
  assert.ok(chapterId, 'chapitre de test créé');
});

test('C26 : case occupée par une équipe en jeu → 409 REPERE_OCCUPE, rien ne change', async () => {
  const marker = await createMarker(`Case occupée ${stamp}`);
  const team = ctx.teams[0];
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [marker.id, team.id]);

  const res = await request(app)
    .delete(`/api/gl/chapters/admin/markers/${marker.id}`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(409);
  assert.strictEqual(res.body.code, 'REPERE_OCCUPE');
  assert.match(res.body.error, /repartira du départ/);
  assert.ok(Array.isArray(res.body.equipes));
  assert.strictEqual(res.body.equipes.length, 1);
  assert.deepStrictEqual(res.body.equipes[0], {
    teamId: Number(team.id),
    teamName: team.name,
    gameId: Number(ctx.game.id),
    gameName: ctx.game.name,
    gameStatus: 'live',
  });

  const still = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [marker.id]);
  assert.ok(still, 'le repère reste en place');
  const t = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [team.id]);
  assert.strictEqual(Number(t.position_marker_id), Number(marker.id));
  assert.strictEqual((await auditRows('gl_chapter_marker_delete', marker.id)).length, 0);

  // Confirmation : suppression, équipe sans position, une ligne au journal.
  const ok = await request(app)
    .delete(`/api/gl/chapters/admin/markers/${marker.id}?confirm=1`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(200);
  assert.strictEqual(ok.body.ok, true);
  const gone = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [marker.id]);
  assert.ok(!gone, 'le repère est supprimé');
  const t2 = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [team.id]);
  assert.strictEqual(t2.position_marker_id, null);
  const rows = await auditRows('gl_chapter_marker_delete', marker.id);
  assert.strictEqual(rows.length, 1);
  const payload = readPayload(rows[0].payload_json);
  assert.strictEqual(Number(payload.chapterId), chapterId);
  assert.strictEqual(payload.label, `Case occupée ${stamp}`);
  assert.strictEqual(payload.confirme, true);
  assert.deepStrictEqual(payload.equipes, [
    { teamId: Number(team.id), gameId: Number(ctx.game.id), gameStatus: 'live' },
  ]);
});

test('C26 : case libre → 200 du premier coup, journalisée', async () => {
  const marker = await createMarker(`Case libre ${stamp}`);
  await request(app)
    .delete(`/api/gl/chapters/admin/markers/${marker.id}`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(200);
  const gone = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [marker.id]);
  assert.ok(!gone);
  const rows = await auditRows('gl_chapter_marker_delete', marker.id);
  assert.strictEqual(rows.length, 1);
  const payload = readPayload(rows[0].payload_json);
  assert.strictEqual(payload.confirme, false);
  assert.deepStrictEqual(payload.equipes, []);
});

test('C26 : équipe d’une partie terminée → 200 sans confirmation', async () => {
  const ended = await createTenirGame({ stamp: stamp + 1, status: 'ended' });
  const marker = await createMarker(`Case partie finie ${stamp}`);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    marker.id,
    ended.teams[0].id,
  ]);
  await request(app)
    .delete(`/api/gl/chapters/admin/markers/${marker.id}`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(200);
  const gone = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [marker.id]);
  assert.ok(!gone);
});

test('C26 : partie en brouillon compte comme non terminée', async () => {
  const draft = await createTenirGame({ stamp: stamp + 2, status: 'draft' });
  const marker = await createMarker(`Case brouillon ${stamp}`);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    marker.id,
    draft.teams[0].id,
  ]);
  const res = await request(app)
    .delete(`/api/gl/chapters/admin/markers/${marker.id}`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(409);
  assert.strictEqual(res.body.equipes[0].gameStatus, 'draft');
});

test('C26 : repère inconnu → 404', async () => {
  const res = await request(app)
    .delete('/api/gl/chapters/admin/markers/987654321')
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(404);
  assert.ok(res.body.error);
});

test('C26 bis : 12 créations parallèles → chaque réponse porte son propre libellé', async () => {
  const labels = Array.from({ length: 12 }, (_, i) => `Parallèle ${i} ${stamp}`);
  const results = await Promise.all(labels.map((label) => createMarker(label)));
  results.forEach((body, i) => {
    assert.strictEqual(body.label, labels[i], `réponse ${i}`);
  });
  const ids = new Set(results.map((b) => Number(b.id)));
  assert.strictEqual(ids.size, 12);
});

function markersWorkbookBase64(rows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([['chapitre_slug', 'id', 'label', 'x_pct', 'y_pct'], ...rows]),
    'reperes',
  );
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${buffer.toString('base64')}`;
}

test('C26 (import) : resynchronisation des repères → aperçu teams_reset et journal', async () => {
  const keep = await createMarker(`Import garde ${stamp}`);
  const drop = await createMarker(`Import supprime ${stamp}`);
  const team = ctx.teams[1];
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [drop.id, team.id]);
  // Les autres repères du chapitre (créés plus haut) restent dans le fichier : seul `drop`
  // disparaît par la resynchronisation.
  const existing = await queryAll(
    'SELECT id, label FROM gl_chapter_markers WHERE chapter_id = ? AND id <> ?',
    [chapterId, drop.id],
  );
  assert.ok(existing.some((m) => Number(m.id) === Number(keep.id)));
  const fileDataBase64 = markersWorkbookBase64(
    existing.map((m) => [chapterSlug, m.id, m.label, 10, 20]),
  );

  const preview = await request(app)
    .post('/api/gl/chapters/admin/import')
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ fileDataBase64, dryRun: true, syncReperes: true })
    .expect(200);
  assert.strictEqual(preview.body.report.totals.markers_deleted, 1);
  assert.strictEqual(preview.body.report.totals.teams_reset, 1);
  assert.deepStrictEqual(preview.body.report.reperes_occupes, [
    {
      markerId: Number(drop.id),
      label: `Import supprime ${stamp}`,
      chapterSlug,
      teamId: Number(team.id),
      gameId: Number(ctx.game.id),
      gameStatus: 'live',
    },
  ]);
  const stillThere = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [drop.id]);
  assert.ok(stillThere, 'la simulation ne supprime rien');
  const auditBefore = await queryAll(
    "SELECT id FROM audit_log WHERE action = 'gl_chapters_import_sync_reperes'",
  );

  const applied = await request(app)
    .post('/api/gl/chapters/admin/import')
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ fileDataBase64, dryRun: false, syncReperes: true })
    .expect(200);
  assert.strictEqual(applied.body.report.totals.markers_deleted, 1);
  assert.strictEqual(applied.body.report.totals.teams_reset, 1);
  const gone = await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [drop.id]);
  assert.ok(!gone);
  const t = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [team.id]);
  assert.strictEqual(t.position_marker_id, null);
  const auditAfter = await queryAll(
    "SELECT id, payload_json FROM audit_log WHERE action = 'gl_chapters_import_sync_reperes' ORDER BY id",
  );
  assert.strictEqual(auditAfter.length, auditBefore.length + 1);
  const payload = readPayload(auditAfter[auditAfter.length - 1].payload_json);
  assert.strictEqual(payload.markersDeleted, 1);
  assert.strictEqual(payload.teamsReset, 1);
  assert.deepStrictEqual(payload.equipes, [
    {
      markerId: Number(drop.id),
      teamId: Number(team.id),
      gameId: Number(ctx.game.id),
      gameStatus: 'live',
    },
  ]);
});

// Audit G&L du 03/12/2026, lot C (C29) : la case occupée est aussi le camp d'un chapitre
// qu'une partie en jeu utilise. Le contrat de C26 est gardé (`REPERE_OCCUPE`), enrichi du
// changement de structure et des parties ; `?confirm=1` lève les deux.
test('C29 : case occupée qui est aussi le camp, partie live → REPERE_OCCUPE + changement', async () => {
  const slug = `chap-c29-occ-${stamp}`;
  const res = await request(app)
    .post('/api/gl/chapters/admin')
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ slug, title: 'Chapitre C29 occupé' })
    .expect(201);
  const chapId = Number(res.body.id ?? res.body.chapter?.id);
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const { insertId } = await execute(
      `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, order_index, created_at)
       VALUES (?, ?, 50, 'question', ?, ?, NOW())`,
      [chapId, 10 + i * 30, `Occ ${i} ${stamp}`, i],
    );
    ids.push(Number(insertId));
  }
  const { createGlGameWithTeams } = require('./helpers/glFixtures');
  const game = await queryOne('SELECT class_id, created_by FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  const seed = await createGlGameWithTeams({
    classId: game.class_id,
    chapterId: chapId,
    createdBy: game.created_by,
    status: 'live',
    name: `Partie C29 occ ${stamp}`,
    teams: [{ name: 'Gnomes A', type: 'gnome' }],
  });
  const team = seed.teams[0];
  const camp = ids[2];
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [camp, team.id]);

  const r409 = await request(app)
    .delete(`/api/gl/chapters/admin/markers/${camp}`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(409);
  assert.strictEqual(r409.body.code, 'REPERE_OCCUPE');
  assert.strictEqual(r409.body.equipes.length, 1);
  assert.strictEqual(r409.body.changement, 'camp_supprime');
  assert.deepStrictEqual(r409.body.parties, [
    { gameId: Number(seed.game.id), gameName: seed.game.name, gameStatus: 'live' },
  ]);
  assert.ok(await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [camp]));

  await request(app)
    .delete(`/api/gl/chapters/admin/markers/${camp}?confirm=1`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .expect(200);
  assert.ok(!(await queryOne('SELECT id FROM gl_chapter_markers WHERE id = ?', [camp])));
  const t = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [team.id]);
  assert.strictEqual(t.position_marker_id, null);
  const rows = await auditRows('gl_chapter_marker_delete', camp);
  assert.strictEqual(rows.length, 1);
  const payload = readPayload(rows[0].payload_json);
  assert.strictEqual(payload.changement, 'camp_supprime');
  assert.deepStrictEqual(payload.parties, [{ gameId: Number(seed.game.id), gameStatus: 'live' }]);
});
