'use strict';

// E13 (audit 30/11) : l'éditeur de QCM biomes n'envoie pas huit colonnes (métadonnées photo et
// Wikipédia venues de l'import). Un enregistrement depuis l'éditeur doit les garder ; une clé
// envoyée, même vide, efface toujours.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const { createGlAdmin, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
const code = `GQE13${String(stamp).slice(-7)}`;
const numero = 5000 + (stamp % 4000);
let adminToken = '';
let editorForm = null;

const METADATA = {
  photo_url_hd: 'https://upload.wikimedia.org/hd/renard.jpg',
  photo_description_url: 'https://commons.wikimedia.org/wiki/File:Renard.jpg',
  photo_filename: 'Renard.jpg',
  photo_licence_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  photo_sujet: 'Renard roux',
  wikipedia_title: 'Renard roux',
  wikipedia_url: 'https://fr.wikipedia.org/wiki/Renard_roux',
  photo_method: 'commons',
};
const KEYS = Object.keys(METADATA);

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `e13.admin.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
  editorForm = await import(
    pathToFileURL(join(__dirname, '../src/gl/utils/glQcmEditorForm.js')).href
  );
  await request(app)
    .post('/api/gl/admin/qcm/questions')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      question_code: code,
      biome_slug: 'sahara',
      categorie_slug: 'faune',
      numero_dans_categorie: numero,
      question: 'Quel animal vit ici ?',
      choix_a: 'Renard',
      choix_b: 'Ours',
      choix_c: 'Loup',
      choix_d: 'Lynx',
      reponse_correcte: 'A',
      photo_url: 'https://upload.wikimedia.org/renard.jpg',
      ...METADATA,
    })
    .expect(201);
});

async function loadRow() {
  return queryOne(
    `SELECT question, ${KEYS.join(', ')} FROM gl_qcm_questions WHERE question_code = ?`,
    [code],
  );
}

test('E13 — enregistrer depuis l’éditeur garde les huit métadonnées', async () => {
  const detail = await request(app)
    .get(`/api/gl/admin/qcm/questions/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const form = editorForm.questionToForm(detail.body.question);
  form.question = 'Quel animal vit dans ce désert ?';
  const payload = editorForm.formToPayload(form);
  // Le formulaire ne porte pas ces colonnes : c'est le cas réel de l'éditeur.
  for (const key of KEYS) assert.ok(!(key in payload), `${key} envoyé par l’éditeur`);

  await request(app)
    .put(`/api/gl/admin/qcm/questions/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(payload)
    .expect(200);
  const row = await loadRow();
  assert.strictEqual(row.question, 'Quel animal vit dans ce désert ?');
  for (const key of KEYS) assert.strictEqual(row[key], METADATA[key], key);
});

test('E13 — une clé envoyée vide efface la colonne', async () => {
  const detail = await request(app)
    .get(`/api/gl/admin/qcm/questions/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const payload = editorForm.formToPayload(editorForm.questionToForm(detail.body.question));
  await request(app)
    .put(`/api/gl/admin/qcm/questions/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...payload, wikipedia_url: '', photo_sujet: null })
    .expect(200);
  const row = await loadRow();
  assert.strictEqual(row.wikipedia_url, null);
  assert.strictEqual(row.photo_sujet, null);
  assert.strictEqual(row.wikipedia_title, METADATA.wikipedia_title);
  assert.strictEqual(row.photo_licence_url, METADATA.photo_licence_url);
});
