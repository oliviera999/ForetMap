'use strict';

// C10 (audit 30/11) : vider un champ facultatif dans un éditeur de contenu G&L doit l'effacer.
// Présent dans le corps → écrit (vide ou `null` → `NULL`) ; absent → inchangé.
// Routes : zone du royaume (description, couleur), tutoriel (chapitre, repère), pack mascotte
// (chapitre).

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createGlAdmin, createGlChapterWithMarker, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
let adminToken = '';
let chapter = null;
let marker = null;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `c10.admin.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
  ({ chapter, marker } = await createGlChapterWithMarker({ slug: `c10-chap-${stamp}` }));
});

function auth(req) {
  return req.set('Authorization', `Bearer ${adminToken}`);
}

test('C10 — zone du royaume : description et couleur vidées sont effacées', async () => {
  const created = await execute(
    `INSERT INTO gl_kingdom_zones (chapter_id, label, description, points_json, color, created_at, updated_at)
     VALUES (?, ?, 'Une description', ?, '#ff0000', NOW(), NOW())`,
    [
      chapter.id,
      `Zone C10 ${stamp}`,
      JSON.stringify([
        { x: 1, y: 1 },
        { x: 10, y: 1 },
        { x: 10, y: 10 },
      ]),
    ],
  );
  const id = created.insertId;

  // Champ absent : rien ne change.
  await auth(request(app).put(`/api/gl/kingdom-map/zones/${id}`))
    .send({ label: `Zone C10 renommée ${stamp}` })
    .expect(200);
  let row = await queryOne('SELECT description, color FROM gl_kingdom_zones WHERE id = ?', [id]);
  assert.strictEqual(row.description, 'Une description');
  assert.strictEqual(row.color, '#ff0000');

  await auth(request(app).put(`/api/gl/kingdom-map/zones/${id}`))
    .send({ description: '', color: null })
    .expect(200);
  row = await queryOne('SELECT description, color FROM gl_kingdom_zones WHERE id = ?', [id]);
  assert.strictEqual(row.description, null);
  assert.strictEqual(row.color, null);
});

test('C10 — tutoriel : chapitre et repère retirés', async () => {
  const created = await execute(
    `INSERT INTO gl_tutorials (slug, title, body_markdown, chapter_id, marker_id, order_index, is_published, created_at, updated_at)
     VALUES (?, 'Tuto C10', '# Corps du tutoriel', ?, ?, 0, 1, NOW(), NOW())`,
    [`c10-tuto-${stamp}`, chapter.id, marker.id],
  );
  const id = created.insertId;

  await auth(request(app).put(`/api/gl/tutorials/${id}`))
    .send({ title: 'Tuto C10 renommé' })
    .expect(200);
  let row = await queryOne('SELECT chapter_id, marker_id FROM gl_tutorials WHERE id = ?', [id]);
  assert.strictEqual(Number(row.chapter_id), Number(chapter.id));
  assert.strictEqual(Number(row.marker_id), Number(marker.id));

  await auth(request(app).put(`/api/gl/tutorials/${id}`))
    .send({ chapterId: null, markerId: '' })
    .expect(200);
  row = await queryOne('SELECT chapter_id, marker_id FROM gl_tutorials WHERE id = ?', [id]);
  assert.strictEqual(row.chapter_id, null);
  assert.strictEqual(row.marker_id, null);
});

test('C10 — pack mascotte : chapitre retiré', async () => {
  const created = await execute(
    `INSERT INTO gl_mascot_packs (chapter_id, name, version, payload_json, created_at, updated_at)
     VALUES (?, ?, '1.0', '{}', NOW(), NOW())`,
    [chapter.id, `Pack C10 ${stamp}`],
  );
  const id = created.insertId;

  await auth(request(app).put(`/api/gl/mascots/packs/${id}`))
    .send({ name: `Pack C10 renommé ${stamp}` })
    .expect(200);
  let row = await queryOne('SELECT chapter_id FROM gl_mascot_packs WHERE id = ?', [id]);
  assert.strictEqual(Number(row.chapter_id), Number(chapter.id));

  await auth(request(app).put(`/api/gl/mascots/packs/${id}`))
    .send({ chapterId: null })
    .expect(200);
  row = await queryOne('SELECT chapter_id FROM gl_mascot_packs WHERE id = ?', [id]);
  assert.strictEqual(row.chapter_id, null);
});
