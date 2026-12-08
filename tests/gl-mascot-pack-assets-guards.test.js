'use strict';

// P14 (audit 30/11) : `POST /api/gl/mascots/packs/:id/assets` contrôle l'identifiant et
// l'existence du pack avant d'écrire le fichier (plus de fichier orphelin ni de 500).

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { getAbsolutePath, deleteFile } = require('../lib/uploads');
const { createGlAdmin, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
// PNG 1×1 transparent.
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
let adminToken = '';

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `p14.admin.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
});

function postAsset(id, filename) {
  return request(app)
    .post(`/api/gl/mascots/packs/${id}/assets`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ filename, mimeType: 'image/png', dataBase64: PNG_BASE64 });
}

test('P14 — pack absent : 404 et aucun fichier écrit', async () => {
  const max = await queryOne('SELECT COALESCE(MAX(id), 0) AS m FROM gl_mascot_packs');
  const missingId = Number(max.m) + 100000;
  const folder = getAbsolutePath(`gl-mascot-packs/${missingId}`);
  await postAsset(missingId, `p14-${stamp}.png`).expect(404);
  assert.strictEqual(fs.existsSync(folder), false, 'dossier du pack absent créé sur disque');
});

test('P14 — identifiant non entier (1.5) : 400', async () => {
  await postAsset('1.5', `p14-${stamp}.png`).expect(400);
  await postAsset('0', `p14-${stamp}.png`).expect(400);
});

test('P14 — pack existant : 201, fichier écrit', async () => {
  const created = await execute(
    `INSERT INTO gl_mascot_packs (name, version, payload_json, created_at, updated_at)
     VALUES (?, '1.0', '{}', NOW(), NOW())`,
    [`Pack P14 ${stamp}`],
  );
  const res = await postAsset(created.insertId, `p14-${stamp}.png`).expect(201);
  assert.ok(fs.existsSync(getAbsolutePath(res.body.asset.asset_path)));
  deleteFile(res.body.asset.asset_path);
  fs.rmSync(getAbsolutePath(`gl-mascot-packs/${created.insertId}`), {
    recursive: true,
    force: true,
  });
});
