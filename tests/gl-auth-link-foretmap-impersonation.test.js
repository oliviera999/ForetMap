'use strict';

/**
 * Audit G&L du 30/11, A14 — `POST` et `DELETE /api/gl/auth/link-foretmap` sont refusés pendant
 * une prise de contrôle (comme `/me/export`) : un MJ qui contrôle le compte d'un joueur ne
 * rattache ni ne détache son compte ForetMap, et ne récupère pas un jeton sans la marque de
 * prise de contrôle.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');

const stamp = `${Date.now()}-${process.pid}`;
const MESSAGE = 'Liaison indisponible pendant une prise de contrôle';
let adminToken;
let cls;

async function createForetmapStudent({ pseudo, password }) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users
      (id, user_type, email, pseudo, first_name, last_name, display_name, password_hash,
       auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'student', NULL, ?, 'Foret', 'Map', 'Foret Map', ?, 'local', 1, NOW(), NOW())`,
    [id, pseudo, await bcrypt.hash(password, 10)],
  );
  return { id };
}

async function prendreLeControle(playerId) {
  const imp = await request(app)
    .post('/api/gl/auth/admin/impersonate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ userType: 'gl_player', userId: String(playerId) });
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  assert.equal(imp.body.auth?.impersonating, true);
  return imp.body.authToken;
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `a14.mj.${stamp}@ecole.local` });
  cls = await createGlClass({ adminId: admin.id, name: `Classe A14 ${stamp}` });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.players.manage'],
  });
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('platform.allow_player_link_foretmap', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = 'true', updated_at = NOW()`,
  );
});

test('POST /link-foretmap pendant une prise de contrôle : 403, lien inchangé', async () => {
  const player = await createGlPlayer({ classId: cls.id, pseudo: `a14_post_${stamp}` });
  await createForetmapStudent({ pseudo: `a14_fm_${stamp}`, password: 'mdp-eleve-a14' });
  const token = await prendreLeControle(player.id);

  const res = await request(app)
    .post('/api/gl/auth/link-foretmap')
    .set('Authorization', `Bearer ${token}`)
    .send({ identifier: `a14_fm_${stamp}`, password: 'mdp-eleve-a14' });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.error, MESSAGE);
  assert.equal(res.body.authToken, undefined);

  const row = await queryOne('SELECT linked_foretmap_user_id FROM gl_players WHERE id = ?', [
    player.id,
  ]);
  assert.equal(String(row.linked_foretmap_user_id), String(player.linked_foretmap_user_id));
});

test('DELETE /link-foretmap pendant une prise de contrôle : 403, lien inchangé', async () => {
  const fm = await createForetmapStudent({
    pseudo: `a14_fm_del_${stamp}`,
    password: 'mdp-eleve-a14',
  });
  const player = await createGlPlayer({
    classId: cls.id,
    pseudo: `a14_del_${stamp}`,
    linkedForetmapUserId: fm.id,
  });
  const token = await prendreLeControle(player.id);

  const res = await request(app)
    .delete('/api/gl/auth/link-foretmap')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'mdp-eleve-a14' });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.error, MESSAGE);

  const row = await queryOne('SELECT linked_foretmap_user_id FROM gl_players WHERE id = ?', [
    player.id,
  ]);
  assert.equal(String(row.linked_foretmap_user_id), fm.id);
});
