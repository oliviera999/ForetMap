'use strict';

// Audit G&L du 01/12/2026, C23 : la suppression dans la médiathèque G&L n'était ni journalisée,
// ni réservée (« tout effacer » ouvert à tout MJ), ni retenue par l'usage des médias.
//
// ⚠️ Aucun cas `clear_all` ne doit aboutir ici : il viderait le vrai dossier `uploads/`. Le
// cas « administrateur » vérifie d'abord, par un scan frais, qu'un média est bien utilisé.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { collectMediaLibraryUsage } = require('../lib/mediaLibraryUsage');
const { deleteMediaLibraryItem } = require('../lib/mediaLibrary');

const stamp = Date.now();
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO6pJkQAAAAASUVORK5CYII=';
let adminToken = '';
let mjToken = '';
let chapterId = null;
const aNettoyer = [];

async function staffToken(role, suffix) {
  const email = `media.${suffix}.${stamp}@ecole.local`;
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 1, NOW(), NOW())`,
    [email, `Staff ${suffix}`, role],
  );
  const row = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [email]);
  return signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(row.id),
    roleSlug: role === 'admin' ? 'gl_admin' : 'gl_mj',
    permissions: ['gl.read', 'gl.content.manage'],
    displayName: `Staff ${suffix}`,
  });
}

async function televerser(token = adminToken) {
  const res = await request(app)
    .post('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${token}`)
    .send({ media_data: TINY_PNG });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  aNettoyer.push(res.body.relativePath);
  return res.body;
}

const lignesAudit = async (target) =>
  queryAll(
    `SELECT target_id, payload_json FROM audit_log
      WHERE action = 'gl_media_delete' AND target_type = 'gl_media_library' AND target_id = ?
      ORDER BY id DESC`,
    [target],
  );

const lirePayload = (ligne) =>
  typeof ligne.payload_json === 'string' ? JSON.parse(ligne.payload_json) : ligne.payload_json;

before(async () => {
  await initSchema();
  adminToken = await staffToken('admin', 'admin');
  mjToken = await staffToken('mj', 'mj');
});

after(async () => {
  if (chapterId) await execute('DELETE FROM gl_chapters WHERE id = ?', [chapterId]);
  for (const rel of aNettoyer) {
    try {
      deleteMediaLibraryItem(rel);
    } catch (_) {
      /* déjà supprimé */
    }
  }
});

test('C23 — suppression unique : journalisée avec le chemin', async () => {
  const media = await televerser();
  const res = await request(app)
    .delete('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${mjToken}`)
    .send({ relative_path: media.relativePath });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const target =
    media.relativePath.length <= 64 ? media.relativePath : `…${media.relativePath.slice(-63)}`;
  const lignes = await lignesAudit(target);
  assert.equal(lignes.length, 1);
  const payload = lirePayload(lignes[0]);
  assert.equal(payload.mode, 'single');
  assert.equal(payload.deleted, 1);
  assert.deepEqual(payload.paths, [media.relativePath]);
});

test('C23 — suppression en liste : une ligne « bulk » avec les comptes et les chemins', async () => {
  const a = await televerser();
  const b = await televerser();
  const avant = (await lignesAudit('bulk')).length;
  const res = await request(app)
    .delete('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${mjToken}`)
    .send({ relative_paths: [a.relativePath, b.relativePath] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const lignes = await lignesAudit('bulk');
  assert.equal(lignes.length, avant + 1);
  const payload = lirePayload(lignes[0]);
  assert.equal(payload.mode, 'bulk');
  assert.equal(payload.total, 2);
  assert.equal(payload.deleted, 2);
  assert.deepEqual([...payload.paths].sort(), [a.relativePath, b.relativePath].sort());
});

test('C23 — « tout effacer » par un MJ : 403, rien supprimé, rien journalisé', async () => {
  const media = await televerser();
  const avant = (await lignesAudit('clear_all')).length;
  const res = await request(app)
    .delete('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${mjToken}`)
    .send({ clear_all: true });
  assert.equal(res.status, 403);
  const liste = await request(app)
    .get('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.ok(liste.body.items.some((it) => it.relativePath === media.relativePath));
  assert.equal((await lignesAudit('clear_all')).length, avant);
});

test('C23 — « tout effacer » par l’administrateur avec un média utilisé : 409, rien supprimé', async () => {
  const media = await televerser();
  const res = await execute(
    `INSERT INTO gl_chapters (slug, title, map_image_url, created_at, updated_at)
     VALUES (?, ?, ?, NOW(), NOW())`,
    [`chapitre-media-${stamp}`, `Chapitre média ${stamp}`, media.url],
  );
  chapterId = Number(res.insertId);
  // Garde-fou : sans média utilisé, la requête viderait le vrai dossier — on ne l'envoie pas.
  const usage = await collectMediaLibraryUsage({ queryAll }, { app: 'gl' });
  assert.ok(
    Number(usage[media.relativePath]?.count) > 0,
    'précondition : le média doit être compté comme utilisé',
  );

  const refus = await request(app)
    .delete('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ clear_all: true });
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'MEDIAS_UTILISES');
  const liste = await request(app)
    .get('/api/gl/admin/media-library')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.ok(liste.body.items.some((it) => it.relativePath === media.relativePath));
});

test('C28 — « tout effacer » : usage illisible → 503, rien supprimé, rien journalisé', async () => {
  const mediaLibraryUsage = require('../lib/mediaLibraryUsage');
  const media = await televerser();
  const res = await execute(
    `INSERT INTO gl_chapters (slug, title, map_image_url, created_at, updated_at)
     VALUES (?, ?, ?, NOW(), NOW())`,
    [`chapitre-media-c28-${stamp}`, `Chapitre média C28 ${stamp}`, media.url],
  );
  const chapitreC28 = Number(res.insertId);
  const reelle = mediaLibraryUsage.collectMediaLibraryUsage;
  try {
    // Garde-fou : un média réellement utilisé, au cas où la route ignorerait la panne.
    const usage = await reelle({ queryAll }, { app: 'gl' });
    assert.ok(
      Number(usage[media.relativePath]?.count) > 0,
      'précondition : le média doit être compté comme utilisé',
    );
    const avantListe = await request(app)
      .get('/api/gl/admin/media-library')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const avant = (await lignesAudit('clear_all')).length;
    let appelStrict = null;
    mediaLibraryUsage.collectMediaLibraryUsage = async (_deps, options) => {
      appelStrict = options;
      throw new Error('table d’usage illisible');
    };

    const refus = await request(app)
      .delete('/api/gl/admin/media-library')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clear_all: true });
    mediaLibraryUsage.collectMediaLibraryUsage = reelle;
    assert.equal(refus.status, 503, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'USAGE_ILLISIBLE');
    assert.match(refus.body.error, /n’a pas pu être vérifié/);
    assert.deepEqual(appelStrict, { app: 'gl', strict: true });
    const apresListe = await request(app)
      .get('/api/gl/admin/media-library')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.deepEqual(
      apresListe.body.items.map((it) => it.relativePath).sort(),
      avantListe.body.items.map((it) => it.relativePath).sort(),
      'liste inchangée',
    );
    assert.equal((await lignesAudit('clear_all')).length, avant, 'rien journalisé');
  } finally {
    mediaLibraryUsage.collectMediaLibraryUsage = reelle;
    await execute('DELETE FROM gl_chapters WHERE id = ?', [chapitreC28]);
  }
});
