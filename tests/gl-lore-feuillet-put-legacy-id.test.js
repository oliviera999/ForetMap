'use strict';

// E9 (a) (audit 30/11) : `PUT /api/gl/lore/admin/feuillets/:code` sans `legacy_id` dans le corps
// (cas de l'éditeur) garde la valeur en base ; un `legacy_id` envoyé s'écrit toujours.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createGlAdmin, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
const code = `e9-legacy-${stamp}`;
let adminToken = '';

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `e9.admin.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, legacy_id, type, titre, statut)
     VALUES (?, 4242, 'feuillet', 'Feuillet E9', 'actif')`,
    [code],
  );
});

async function legacyId() {
  const row = await queryOne('SELECT legacy_id FROM gl_lore_feuillets WHERE feuillet_code = ?', [
    code,
  ]);
  return row.legacy_id == null ? null : Number(row.legacy_id);
}

test('E9 — PUT sans legacy_id garde la valeur en base', async () => {
  await request(app)
    .put(`/api/gl/lore/admin/feuillets/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ titre: 'Feuillet E9 corrigé', type: 'feuillet' })
    .expect(200);
  assert.strictEqual(await legacyId(), 4242);
});

test('E9 — PUT avec legacy_id l’écrit', async () => {
  await request(app)
    .put(`/api/gl/lore/admin/feuillets/${code}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ titre: 'Feuillet E9 corrigé', type: 'feuillet', legacy_id: 77 })
    .expect(200);
  assert.strictEqual(await legacyId(), 77);
});
