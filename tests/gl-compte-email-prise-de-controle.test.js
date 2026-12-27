'use strict';

/**
 * Compte d'un joueur G&L : changer d'adresse e-mail suit la règle commune de ForêtMap
 * (`lib/accounts/emailChange.js`) — autres sessions coupées, liens « mot de passe oublié »
 * consommés — et rien du compte ne change pendant une prise de contrôle.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = `${Date.now()}`;
const bearer = (t) => ({ Authorization: `Bearer ${t}` });
let adminToken;
let cls;

async function joueur(suffixe) {
  const player = await createGlPlayer({
    classId: cls.id,
    pseudo: `mail-${suffixe}-${stamp}`,
    email: `avant.${suffixe}.${stamp}@exemple.test`,
    password: 'pass1234',
  });
  const userId = String(player.linked_foretmap_user_id);
  await execute(
    `INSERT INTO password_reset_tokens (id, user_type, user_id, token_hash, expires_at, created_at)
     VALUES (UUID(), 'student', ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NOW())`,
    [userId, `jeton-${suffixe}-${stamp}`],
  );
  const { playerToken } = await signTokens({ playerId: player.id, playerPseudo: player.pseudo });
  return { id: player.id, userId, token: playerToken };
}

async function etatDuCompte(userId) {
  const user = await queryOne('SELECT email, token_epoch FROM users WHERE id = ?', [userId]);
  const liens = await queryOne(
    'SELECT COUNT(*) AS n FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL',
    [userId],
  );
  return { email: user.email, epoch: Number(user.token_epoch), liens: Number(liens.n) };
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `mj.mail.${stamp}@ecole.local` });
  cls = await createGlClass({ adminId: admin.id, name: `Classe mail ${stamp}` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.players.manage'],
  }));
});

test('profil : un nouvel e-mail consomme les liens ouverts et coupe les autres sessions', async () => {
  const j = await joueur('profil');
  const avant = await etatDuCompte(j.userId);
  assert.equal(avant.liens, 1);
  const res = await request(app)
    .patch('/api/gl/auth/me/profile')
    .set(bearer(j.token))
    .send({ currentPassword: 'pass1234', email: `apres.profil.${stamp}@exemple.test` })
    .expect(200);
  const apres = await etatDuCompte(j.userId);
  assert.equal(apres.email, `apres.profil.${stamp}@exemple.test`);
  assert.equal(apres.epoch, avant.epoch + 1);
  assert.equal(apres.liens, 0);
  await request(app).get('/api/gl/auth/me').set(bearer(res.body.authToken)).expect(200);
  await request(app).get('/api/gl/auth/me').set(bearer(j.token)).expect(401);
});

test('profil : la même adresse, à la casse près, ne coupe rien', async () => {
  const j = await joueur('meme');
  const avant = await etatDuCompte(j.userId);
  await request(app)
    .patch('/api/gl/auth/me/profile')
    .set(bearer(j.token))
    .send({ currentPassword: 'pass1234', email: avant.email.toUpperCase() })
    .expect(200);
  const apres = await etatDuCompte(j.userId);
  assert.deepEqual([apres.epoch, apres.liens], [avant.epoch, 1]);
});

test('console du prof : l’e-mail d’un compte de jeu suit la même règle', async () => {
  const j = await joueur('console');
  const avant = await etatDuCompte(j.userId);
  await request(app)
    .put(`/api/gl/admin/players/${j.id}`)
    .set(bearer(adminToken))
    .send({ email: `apres.console.${stamp}@exemple.test` })
    .expect(200);
  const apres = await etatDuCompte(j.userId);
  assert.deepEqual([apres.epoch, apres.liens], [avant.epoch + 1, 0]);
});

test('prise de contrôle : ni profil, ni mot de passe', async () => {
  const j = await joueur('controle');
  const imp = await request(app)
    .post('/api/gl/auth/admin/impersonate')
    .set(bearer(adminToken))
    .send({ userType: 'gl_player', userId: String(j.id) })
    .expect(200);
  const avant = await etatDuCompte(j.userId);
  await request(app)
    .patch('/api/gl/auth/me/profile')
    .set(bearer(imp.body.authToken))
    .send({ currentPassword: 'pass1234', email: `pris.${stamp}@exemple.test` })
    .expect(403);
  await request(app)
    .post('/api/gl/auth/change-password')
    .set(bearer(imp.body.authToken))
    .send({ currentPassword: 'pass1234', newPassword: 'autre5678' })
    .expect(403);
  assert.deepEqual(await etatDuCompte(j.userId), avant);
});
