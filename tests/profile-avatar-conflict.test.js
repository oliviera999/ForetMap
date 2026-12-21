'use strict';

/**
 * Photo de profil ForêtMap et refus d'unicité (constat B12/E2, audit du 20/12/2026).
 *
 * `PATCH /api/students/:id/profile` et `PATCH /api/auth/me/profile` écrivaient la nouvelle photo
 * et effaçaient l'ancienne AVANT le contrôle d'unicité pseudo/e-mail : sur un 409, la base
 * pointait toujours l'ancien fichier (supprimé → avatar en 404) et le nouveau restait orphelin
 * sous `uploads/`. Ordre attendu (celui de G&L) : unicité d'abord, puis la photo ; l'ancien
 * fichier n'est retiré qu'une fois l'UPDATE réussi.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const { getAbsolutePath } = require('../lib/uploads');

const AVATAR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const stamp = Date.now();
let takenPseudo = '';

async function registerStudent(suffix, extra = {}) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      firstName: 'Avatar',
      lastName: `Conflit${suffix}${stamp}`,
      password: 'pwd12345',
      ...extra,
    })
    .expect(201);
  return res.body;
}

function filesIn(relDir) {
  const dir = getAbsolutePath(relDir);
  return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
}

async function avatarPathOf(userId) {
  const row = await queryOne('SELECT avatar_path FROM users WHERE id = ?', [userId]);
  return row?.avatar_path || null;
}

before(async () => {
  await initSchema();
  takenPseudo = `pris_${String(stamp).slice(-8)}`;
  await registerStudent('Pris', { pseudo: takenPseudo });
});

for (const variant of [
  {
    label: 'PATCH /api/students/:id/profile',
    url: (student) => `/api/students/${student.id}/profile`,
    folder: 'students',
  },
  {
    label: 'PATCH /api/auth/me/profile',
    url: () => '/api/auth/me/profile',
    folder: 'student',
  },
]) {
  test(`${variant.label} — 409 sur pseudo pris : ancienne photo intacte, aucun fichier orphelin`, async () => {
    const student = await registerStudent(variant.folder);
    const auth = `Bearer ${student.authToken}`;
    await request(app)
      .patch(variant.url(student))
      .set('Authorization', auth)
      .send({ avatarData: AVATAR })
      .expect(200);
    const before = await avatarPathOf(student.id);
    assert.ok(before, 'photo initiale posée');
    assert.ok(fs.existsSync(getAbsolutePath(before)), 'fichier initial présent');
    const dir = `${variant.folder}/${student.id}`;
    assert.deepStrictEqual(filesIn(dir), [path.basename(before)]);

    // Nouvelle photo + pseudo déjà pris → 409.
    await request(app)
      .patch(variant.url(student))
      .set('Authorization', auth)
      .send({ avatarData: AVATAR, pseudo: takenPseudo })
      .expect(409);
    assert.strictEqual(await avatarPathOf(student.id), before);
    assert.ok(fs.existsSync(getAbsolutePath(before)), 'l’ancienne photo n’est pas effacée');
    assert.deepStrictEqual(filesIn(dir), [path.basename(before)], 'aucun fichier orphelin');

    // Retrait de la photo + pseudo déjà pris → 409, la photo reste.
    await request(app)
      .patch(variant.url(student))
      .set('Authorization', auth)
      .send({ removeAvatar: true, pseudo: takenPseudo })
      .expect(409);
    assert.strictEqual(await avatarPathOf(student.id), before);
    assert.ok(fs.existsSync(getAbsolutePath(before)), 'la photo n’est pas retirée sur un refus');

    // Remplacement réussi : la nouvelle photo remplace l'ancienne, qui est retirée du disque.
    await request(app)
      .patch(variant.url(student))
      .set('Authorization', auth)
      .send({ avatarData: AVATAR })
      .expect(200);
    const after = await avatarPathOf(student.id);
    assert.ok(after && after !== before);
    assert.ok(fs.existsSync(getAbsolutePath(after)));
    assert.ok(!fs.existsSync(getAbsolutePath(before)), 'l’ancienne photo est retirée après succès');
    assert.deepStrictEqual(filesIn(dir), [path.basename(after)]);

    // Retrait réussi : colonne vidée, fichier retiré.
    await request(app)
      .patch(variant.url(student))
      .set('Authorization', auth)
      .send({ removeAvatar: true })
      .expect(200);
    assert.strictEqual(await avatarPathOf(student.id), null);
    assert.deepStrictEqual(filesIn(dir), []);
  });
}
