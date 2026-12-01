'use strict';

/**
 * Lot A du troisième circuit de corrections G&L (audit du 02/12/2026, § 8 et § 13.5) :
 * jetons staff et comptes.
 *
 *  - A21 : le jeton staff ne disait pas à quel compte ForetMap il avait été émis. Après
 *    « Détacher » ou une reprise de la ligne `gl_admins`, un ancien jeton revivait et agissait
 *    sous la ligne du repreneur. Il porte désormais `staffUserId` (décision du 01/12/2026).
 *  - A22 : « Voir comme » puis « Quitter » rendait un jeton staff neuf, de pleine durée.
 *  - A23 : une ligne MJ reprise par un administrateur ForetMap était promue Admin du jeu.
 *  - A24 / A24 bis : « Changer mon mot de passe » et le profil refaisaient le lien d'une ligne
 *    détachée, par un repli sur l'adresse.
 *
 * Vraies connexions (supertest) : le jeton est celui que rend `POST /staff/login`. Le
 * détachement est écrit en SQL, comme le fait la route (`routes/gl/admin.js`, lot D).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { resolveGlStaffLogin } = require('../lib/glStaffAuth');
const { signAuthToken, JWT_SECRET } = require('../middleware/requireTeacher');
const { signJwtToken, verifyJwtToken } = require('../lib/auth/jwtPipeline');
const { revalidateGlSocket } = require('../lib/realtime');
const { requireGlStaff } = require('../lib/mcp/glBridge');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');

const stamp = Date.now();
// Mot de passe de test construit à l'exécution (garde-fou des fichiers sensibles).
const PASSWORD = ['jeton', 'staff', String(stamp).slice(-6)].join('-');
let passwordHash;
let player;
let seq = 0;

async function insertTeacher(roleSlug = 'prof', { email, pseudo } = {}) {
  seq += 1;
  const id = `teacher-binding-${seq}-${stamp}`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, ?, 'local', 1, NOW(), NOW())`,
    [
      id,
      email === undefined ? `binding.${seq}.${stamp}@ecole.local` : email,
      pseudo || `binding-${seq}-${stamp}`,
      `Prof ${seq}`,
      passwordHash,
    ],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
  await execute(
    `INSERT INTO user_roles (user_id, user_type, role_id, is_primary, assigned_at)
     VALUES (?, 'teacher', ?, 1, NOW())
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
  return queryOne('SELECT id, email, pseudo FROM users WHERE id = ?', [id]);
}

async function insertGlAdmin(email, { linkedTo = null, role = 'mj' } = {}) {
  const res = await execute(
    `INSERT INTO gl_admins (email, display_name, role, foretmap_user_id, is_active, created_at, updated_at)
     VALUES (?, 'Compte MJ', ?, ?, 1, NOW(), NOW())`,
    [email, role, linkedTo],
  );
  return Number(res.insertId);
}

const readRow = (id) => queryOne('SELECT foretmap_user_id, role FROM gl_admins WHERE id = ?', [id]);
const detach = (id) =>
  execute('UPDATE gl_admins SET foretmap_user_id = NULL WHERE id = ?', [String(id)]);
const relink = (id, teacherId) =>
  execute('UPDATE gl_admins SET foretmap_user_id = ? WHERE id = ?', [teacherId, String(id)]);
const decode = (token) => verifyJwtToken(token, JWT_SECRET);
const nowSec = () => Math.floor(Date.now() / 1000);

async function staffLogin(identifier) {
  const res = await request(app)
    .post('/api/gl/auth/staff/login')
    .send({ identifier, password: PASSWORD });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.authToken;
}

/** Titulaire T, ligne staff à son adresse, liée par une vraie connexion. */
async function staffWithLogin(role = 'mj', teacherRole = 'prof') {
  const teacher = await insertTeacher(teacherRole);
  const rowId = await insertGlAdmin(teacher.email, { role });
  const token = await staffLogin(teacher.email);
  assert.equal((await readRow(rowId)).foretmap_user_id, teacher.id);
  return { teacher, rowId, token };
}

const get = (path, token) => request(app).get(path).set('Authorization', `Bearer ${token}`);

/** Jeton émis avant la correction : mêmes claims, sans `staffUserId`. */
async function legacyStaffToken(rowId, { role = 'mj', tokenEpoch = 0 } = {}) {
  return signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(rowId),
    roleSlug: role === 'admin' ? 'gl_admin' : 'gl_mj',
    displayName: 'Compte MJ',
    permissions: [],
    tokenEpoch,
  });
}

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  passwordHash = await bcrypt.hash(PASSWORD, 10);
  const owner = await createGlAdmin({ email: `binding.owner.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe binding ${stamp}`, adminId: owner.id });
  player = await createGlPlayer({ classId: cls.id, pseudo: `binding-joueur-${stamp}` });
});

// ---------------------------------------------------------------------------------------------
// A21 — six scénarios rejoués rouges
// ---------------------------------------------------------------------------------------------

test('A21 (1) : ligne détachée, titulaire actif → son jeton est refusé', async () => {
  const { rowId, token } = await staffWithLogin();
  assert.equal(decode(token).staffUserId !== undefined, true, 'claim staffUserId posé');
  await get('/api/gl/games', token).expect(200);
  await detach(rowId);
  await get('/api/gl/games', token).expect(401);
});

test('A21 (2) : titulaire désactivé puis ligne détachée → pas de résurrection', async () => {
  const { teacher, rowId, token } = await staffWithLogin('admin');
  await get('/api/gl/admin/staff', token).expect(200);
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [teacher.id]);
  await get('/api/gl/admin/staff', token).expect(401);
  await detach(rowId);
  await get('/api/gl/admin/staff', token).expect(401);
});

test('A21 (3) : reprise par un autre enseignant → le jeton de l’ancien titulaire est refusé', async () => {
  const { teacher, rowId, token } = await staffWithLogin();
  await detach(rowId);
  const t2 = await insertTeacher();
  const reprise = await resolveGlStaffLogin({
    email: teacher.email,
    teacherId: t2.id,
    loginIdentifier: teacher.email,
  });
  assert.equal(reprise.ok, true, reprise.error);
  assert.equal((await readRow(rowId)).foretmap_user_id, t2.id);
  const me = await get('/api/gl/auth/me', token);
  assert.equal(me.status, 401, JSON.stringify(me.body));
});

test('A21 (4) : titulaire supprimé, reprise par lien pendant → l’ancien jeton ne revit pas', async () => {
  const { teacher, rowId, token } = await staffWithLogin();
  await execute('DELETE FROM user_roles WHERE user_id = ?', [teacher.id]);
  await execute('DELETE FROM users WHERE id = ?', [teacher.id]);
  await get('/api/gl/auth/me', token).expect(401);
  const t2 = await insertTeacher();
  const reprise = await resolveGlStaffLogin({
    email: teacher.email,
    teacherId: t2.id,
    loginIdentifier: teacher.email,
  });
  assert.equal(reprise.ok, true, reprise.error);
  assert.equal((await readRow(rowId)).foretmap_user_id, t2.id);
  await get('/api/gl/auth/me', token).expect(401);
});

test('A21 (5) : socket revérifiée après détachement → coupée', async () => {
  const { rowId, token } = await staffWithLogin();
  let disconnected = false;
  const socket = {
    id: `binding-${stamp}`,
    connected: true,
    data: { product: 'gl', claims: decode(token) },
    emit() {},
    disconnect() {
      disconnected = true;
    },
  };
  await revalidateGlSocket(socket);
  assert.equal(disconnected, false);
  await detach(rowId);
  await revalidateGlSocket(socket);
  assert.equal(disconnected, true);
});

test('A21 (6) : prise de contrôle ouverte, ligne de l’acteur détachée → refusée', async () => {
  const { rowId, token } = await staffWithLogin();
  const imp = await request(app)
    .post('/api/gl/auth/admin/impersonate')
    .set('Authorization', `Bearer ${token}`)
    .send({ userType: 'gl_player', userId: String(player.id) });
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  await get('/api/gl/auth/me', imp.body.authToken).expect(200);
  await detach(rowId);
  await get('/api/gl/auth/me', imp.body.authToken).expect(401);
});

// ---------------------------------------------------------------------------------------------
// A21 — jetons émis avant la correction (sans claim) et jeton `staffUserId: null`
// ---------------------------------------------------------------------------------------------

test('A21 : jeton ancien sur ligne liée, époque égale → 200 ; époque différente → 401', async () => {
  const teacher = await insertTeacher();
  const rowId = await insertGlAdmin(teacher.email, { linkedTo: teacher.id });
  await get('/api/gl/games', await legacyStaffToken(rowId)).expect(200);
  await get('/api/gl/games', await legacyStaffToken(rowId, { tokenEpoch: 5 })).expect(401);
});

test('A21 : jeton ancien sur ligne sans lien → 200 (défaut b du § 13.4, point 1)', async () => {
  const rowId = await insertGlAdmin(`binding.libre.${stamp}@ecole.local`);
  await get('/api/gl/games', await legacyStaffToken(rowId)).expect(200);
});

test('A21 : jeton ancien après reprise → 200 (trou accepté, décision du 01/12)', async () => {
  const t1 = await insertTeacher();
  const rowId = await insertGlAdmin(t1.email, { linkedTo: t1.id });
  const legacy = await legacyStaffToken(rowId);
  await detach(rowId);
  const t2 = await insertTeacher();
  const reprise = await resolveGlStaffLogin({
    email: t1.email,
    teacherId: t2.id,
    loginIdentifier: t1.email,
  });
  assert.equal(reprise.ok, true, reprise.error);
  // Le jeton ne dit pas à qui il a été émis : l'époque du repreneur (0) concorde. Fenêtre
  // bornée par la durée d'un jeton après le déploiement.
  await get('/api/gl/games', legacy).expect(200);
});

test('A21 : jeton neuf `staffUserId: null` sur ligne sans lien → 200, puis 401 une fois liée', async () => {
  const rowId = await insertGlAdmin(`binding.null.${stamp}@ecole.local`);
  const token = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(rowId),
    roleSlug: 'gl_mj',
    staffUserId: null,
    tokenEpoch: 0,
  });
  await get('/api/gl/games', token).expect(200);
  const autre = await insertTeacher();
  await relink(rowId, autre.id);
  await get('/api/gl/games', token).expect(401);
});

test('A21 : aller-retour JWT — `null` est gardé, `undefined` est perdu', async () => {
  const withNull = decode(await signAuthToken({ product: 'gl', staffUserId: null }));
  assert.equal(Object.prototype.hasOwnProperty.call(withNull, 'staffUserId'), true);
  assert.equal(withNull.staffUserId, null);
  const withUndefined = decode(await signAuthToken({ product: 'gl', staffUserId: undefined }));
  assert.equal(Object.prototype.hasOwnProperty.call(withUndefined, 'staffUserId'), false);
});

test('A21 : le jeton de connexion porte l’identifiant du compte qui l’a ouvert', async () => {
  const { teacher, token } = await staffWithLogin();
  assert.equal(decode(token).staffUserId, teacher.id);
});

// ---------------------------------------------------------------------------------------------
// A22 — prise de contrôle puis « Quitter » : aucune durée gagnée
// ---------------------------------------------------------------------------------------------

async function impersonate(token) {
  return request(app)
    .post('/api/gl/auth/admin/impersonate')
    .set('Authorization', `Bearer ${token}`)
    .send({ userType: 'gl_player', userId: String(player.id) });
}

async function stopImpersonation(token) {
  return request(app)
    .post('/api/gl/auth/admin/impersonate/stop')
    .set('Authorization', `Bearer ${token}`)
    .send({});
}

/** Jeton staff qui expire dans `seconds`, session commencée il y a `startedAgo` secondes. */
function shortStaffToken({ rowId, teacherId, seconds, startedAgo }) {
  return signJwtToken(
    {
      product: 'gl',
      userType: 'gl_admin',
      userId: String(rowId),
      roleSlug: 'gl_mj',
      displayName: 'Compte MJ',
      permissions: [],
      staffUserId: teacherId,
      tokenEpoch: 0,
      sessionStartedAt: nowSec() - startedAgo,
    },
    JWT_SECRET,
    { expiresIn: seconds },
  );
}

test('A22 : jeton de prise de contrôle ≤ exp de l’acteur ; « Quitter » ≤ exp de la prise de contrôle', async () => {
  const { teacher, rowId } = await staffWithLogin();
  const sixDays = 6 * 24 * 3600;
  const actor = shortStaffToken({
    rowId,
    teacherId: teacher.id,
    seconds: 600,
    startedAgo: sixDays,
  });
  const actorClaims = decode(actor);
  const imp = await impersonate(actor);
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  const impClaims = decode(imp.body.authToken);
  assert.ok(impClaims.exp <= actorClaims.exp, `${impClaims.exp} > ${actorClaims.exp}`);
  assert.equal(impClaims.actorSessionStartedAt, actorClaims.sessionStartedAt);
  assert.equal(impClaims.actorStaffUserId, teacher.id);

  const stop = await stopImpersonation(imp.body.authToken);
  assert.equal(stop.status, 200, JSON.stringify(stop.body));
  const restored = decode(stop.body.authToken);
  assert.ok(restored.exp <= impClaims.exp, `${restored.exp} > ${impClaims.exp}`);
  assert.equal(restored.sessionStartedAt, actorClaims.sessionStartedAt);
  assert.equal(restored.staffUserId, teacher.id);
  assert.equal(restored.tokenEpoch, 0);
  await get('/api/gl/auth/me', stop.body.authToken).expect(200);
});

test('A22 : moins de 60 s restantes → 401, reconnectez-vous', async () => {
  const { teacher, rowId } = await staffWithLogin();
  const actor = shortStaffToken({ rowId, teacherId: teacher.id, seconds: 30, startedAgo: 3600 });
  const imp = await impersonate(actor);
  assert.equal(imp.status, 401, JSON.stringify(imp.body));
  assert.match(imp.body.error, /reconnectez-vous/i);
});

test('A22 : dix allers-retours n’allongent rien ; le jeton rendu reste valide', async () => {
  const { teacher, rowId } = await staffWithLogin();
  // Session commencée il y a deux jours, qui expire dans 50 min : moins qu'un jeton neuf.
  const token = shortStaffToken({
    rowId,
    teacherId: teacher.id,
    seconds: 3000,
    startedAgo: 172800,
  });
  const first = decode(token);
  let current = token;
  for (let i = 0; i < 10; i += 1) {
    const imp = await impersonate(current);
    assert.equal(imp.status, 200, JSON.stringify(imp.body));
    const stop = await stopImpersonation(imp.body.authToken);
    assert.equal(stop.status, 200, JSON.stringify(stop.body));
    current = stop.body.authToken;
    const claims = decode(current);
    assert.ok(claims.exp <= first.exp, `boucle ${i} : ${claims.exp} > ${first.exp}`);
    assert.equal(claims.sessionStartedAt, first.sessionStartedAt);
  }
  await get('/api/gl/games', current).expect(200);
});

test('A22 : jeton ancien (sans claim) → « Quitter » rend un jeton sans `staffUserId`', async () => {
  const rowId = await insertGlAdmin(`binding.legacy.imp.${stamp}@ecole.local`);
  const imp = await impersonate(await legacyStaffToken(rowId));
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  const impClaims = decode(imp.body.authToken);
  assert.equal(Object.prototype.hasOwnProperty.call(impClaims, 'actorStaffUserId'), false);
  const stop = await stopImpersonation(imp.body.authToken);
  assert.equal(stop.status, 200, JSON.stringify(stop.body));
  const restored = decode(stop.body.authToken);
  assert.equal(Object.prototype.hasOwnProperty.call(restored, 'staffUserId'), false);
  assert.ok(restored.exp <= impClaims.exp);
});

// ---------------------------------------------------------------------------------------------
// A23 — une ligne existante garde son rôle, quel que soit le mode de connexion
// ---------------------------------------------------------------------------------------------

/** Ligne MJ sans lien à l'adresse d'un administrateur ForetMap (adresse réattribuée). */
async function detachedMjForForetmapAdmin(tag) {
  const admin = await insertTeacher('admin', {
    email: `binding.a23.${tag}.${stamp}@ecole.local`,
    pseudo: `binding-a23-${tag}-${stamp}`,
  });
  const rowId = await insertGlAdmin(admin.email, { role: 'mj' });
  return { admin, rowId };
}

test('A23 : par pseudo, un administrateur ForetMap reprend la ligne MJ sans la promouvoir', async () => {
  const { admin, rowId } = await detachedMjForForetmapAdmin('pseudo');
  const legacyMj = await legacyStaffToken(rowId);
  await get('/api/gl/admin/staff', legacyMj).expect(403);
  const res = await request(app)
    .post('/api/gl/auth/staff/login')
    .send({ identifier: admin.pseudo, password: PASSWORD });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.auth.roleSlug, 'gl_mj');
  assert.deepEqual(await readRow(rowId), { foretmap_user_id: admin.id, role: 'mj' });
  await get('/api/gl/admin/staff', legacyMj).expect(403);
});

test('A23 : voie Google (sans identifiant de connexion) → rôle MJ gardé', async () => {
  const { admin, rowId } = await detachedMjForForetmapAdmin('google');
  const resolved = await resolveGlStaffLogin({
    email: admin.email,
    displayName: 'Admin Google',
    googleSub: `sub-${stamp}`,
    teacherId: admin.id,
  });
  assert.equal(resolved.ok, true, resolved.error);
  assert.equal(resolved.glRole, 'mj');
  assert.deepEqual(await readRow(rowId), { foretmap_user_id: admin.id, role: 'mj' });
});

test('A23 : voie MCP (`requireGlStaff`) → rôle MJ gardé', async () => {
  const { admin, rowId } = await detachedMjForForetmapAdmin('mcp');
  const staff = await requireGlStaff({ user: { userId: admin.id, userType: 'teacher' } });
  assert.equal(staff.glRole, 'mj');
  assert.equal(staff.claims.roleSlug, 'gl_mj');
  assert.equal(staff.claims.staffUserId, admin.id);
  assert.deepEqual(await readRow(rowId), { foretmap_user_id: admin.id, role: 'mj' });
});

test('A23 : sans ligne existante, un administrateur ForetMap crée une ligne Admin', async () => {
  const admin = await insertTeacher('admin');
  const resolved = await resolveGlStaffLogin({ email: admin.email, teacherId: admin.id });
  assert.equal(resolved.ok, true, resolved.error);
  assert.equal(resolved.glRole, 'admin');
  assert.equal(String(resolved.admin.role), 'admin');
});

// ---------------------------------------------------------------------------------------------
// A24 / A24 bis — ligne sans lien : ni mot de passe, ni profil, ni lien refait
// ---------------------------------------------------------------------------------------------

const passwordHashOf = async (id) =>
  (await queryOne('SELECT password_hash FROM users WHERE id = ?', [id])).password_hash;

test('A24 : « Changer mon mot de passe » sur une ligne détachée → 403, rien n’est écrit', async () => {
  const teacher = await insertTeacher();
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [teacher.id]);
  const rowId = await insertGlAdmin(teacher.email);
  const before = await passwordHashOf(teacher.id);
  const res = await request(app)
    .post('/api/gl/auth/staff/change-password')
    .set('Authorization', `Bearer ${await legacyStaffToken(rowId)}`)
    .send({ currentPassword: PASSWORD, newPassword: `${PASSWORD}-nouveau-long` });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.match(res.body.error, /reconnectez-vous/i);
  assert.equal((await readRow(rowId)).foretmap_user_id, null);
  assert.equal(await passwordHashOf(teacher.id), before);
});

test('A24 bis : profil d’une ligne détachée → 403, lien non refait', async () => {
  const teacher = await insertTeacher();
  const rowId = await insertGlAdmin(teacher.email);
  const res = await request(app)
    .patch('/api/gl/auth/me/profile')
    .set('Authorization', `Bearer ${await legacyStaffToken(rowId)}`)
    .send({ currentPassword: PASSWORD, displayName: 'Nouveau nom' });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.match(res.body.error, /reconnectez-vous/i);
  const row = await queryOne('SELECT foretmap_user_id, display_name FROM gl_admins WHERE id = ?', [
    rowId,
  ]);
  assert.deepEqual(row, { foretmap_user_id: null, display_name: 'Compte MJ' });
});

test('A24 : ligne liée → le mot de passe change, le lien est gardé', async () => {
  const { teacher, rowId, token } = await staffWithLogin();
  const before = await passwordHashOf(teacher.id);
  const res = await request(app)
    .post('/api/gl/auth/staff/change-password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: PASSWORD, newPassword: `${PASSWORD}-nouveau-long` });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.notEqual(await passwordHashOf(teacher.id), before);
  assert.equal((await readRow(rowId)).foretmap_user_id, teacher.id);
  assert.equal(decode(res.body.authToken).staffUserId, teacher.id);
});
