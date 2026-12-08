'use strict';

// Lot 16 (audit G&L, A9 partie sûre) : une ligne `gl_admins` liée à un enseignant pouvait être
// reprise par un autre enseignant portant la même adresse — le lien `foretmap_user_id` était
// réécrit et, pour un administrateur ForetMap, le rôle forcé à `admin`.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const { initSchema, execute, queryOne } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { resolveGlStaffLogin } = require('../lib/glStaffAuth');

const stamp = Date.now();
const { LINK_CONFLICT_ERROR: CONFLICT, linkDisabledOwnerError } = require('../lib/glStaffAuth');
const { brandText } = require('../lib/brand');

const DISABLED_OWNER = linkDisabledOwnerError();

async function insertTeacher(suffix, roleSlug) {
  const id = `teacher-takeover-${suffix}-${stamp}`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, 'x', 'local', 1, NOW(), NOW())`,
    [id, `takeover.${suffix}.${stamp}@ecole.local`, `tko-${suffix}-${stamp}`, `Prof ${suffix}`],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
  await execute(
    `INSERT INTO user_roles (user_id, user_type, role_id, is_primary, assigned_at)
     VALUES (?, 'teacher', ?, 1, NOW())
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
  return id;
}

async function insertGlAdmin(email, { linkedTo, role = 'mj', isActive = 1 }) {
  const res = await execute(
    `INSERT INTO gl_admins (email, display_name, role, foretmap_user_id, is_active, created_at, updated_at)
     VALUES (?, 'Nom d’origine', ?, ?, ?, NOW(), NOW())`,
    [email, role, linkedTo, isActive],
  );
  return Number(res.insertId);
}

const readRow = (id) =>
  queryOne('SELECT foretmap_user_id, role, display_name FROM gl_admins WHERE id = ?', [id]);

let owner;
let owner2;
let adminTeacher;
let adminTeacher2;
let profTeacher;

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  owner = await insertTeacher('owner', 'prof');
  owner2 = await insertTeacher('owner2', 'prof');
  adminTeacher2 = await insertTeacher('admin2', 'admin');
  adminTeacher = await insertTeacher('admin', 'admin');
  profTeacher = await insertTeacher('prof', 'prof');
});

test('A9 : un administrateur ForetMap ne reprend pas une ligne liée à un enseignant actif', async () => {
  const email = `mj.lie.admin.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: owner, role: 'mj' });
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Intrus',
    googleSub: null,
    teacherId: adminTeacher,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 403);
  assert.strictEqual(result.error, CONFLICT);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: owner,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
});

test('A9 : un enseignant (mot de passe) ne reprend pas une ligne liée à un enseignant actif', async () => {
  const email = `mj.lie.prof.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: owner2, role: 'mj' });
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Intrus',
    googleSub: null,
    teacherId: profTeacher,
    loginIdentifier: email,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 403);
  assert.strictEqual(result.error, CONFLICT);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: owner2,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
  // Le titulaire, lui, se connecte toujours.
  const own = await resolveGlStaffLogin({ email, teacherId: owner2, loginIdentifier: email });
  assert.strictEqual(own.ok, true);
  assert.strictEqual(Number(own.admin.id), id);
});

test('A9 : lien pendant (compte ForetMap disparu) → reprise acceptée', async () => {
  const email = `mj.orphelin.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: `fantome-${stamp}`, role: 'mj' });
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Repreneur',
    teacherId: profTeacher,
    loginIdentifier: email,
  });
  assert.strictEqual(result.ok, true, result.error);
  assert.strictEqual(Number(result.admin.id), id);
  assert.strictEqual(result.glRole, 'mj');
  const after = await readRow(id);
  assert.strictEqual(after.foretmap_user_id, profTeacher);
  assert.strictEqual(after.role, 'mj');

  const emailAdmin = `mj.orphelin.admin.${stamp}@ecole.local`;
  const idAdmin = await insertGlAdmin(emailAdmin, { linkedTo: `fantome2-${stamp}`, role: 'mj' });
  const asAdmin = await resolveGlStaffLogin({ email: emailAdmin, teacherId: adminTeacher });
  assert.strictEqual(asAdmin.ok, true, asAdmin.error);
  assert.strictEqual(Number(asAdmin.admin.id), idAdmin);
  // A23 (décision du prof du 01/12/2026) : une ligne existante garde son rôle.
  assert.strictEqual(asAdmin.glRole, 'mj');
  assert.deepStrictEqual(
    { link: (await readRow(idAdmin)).foretmap_user_id, role: (await readRow(idAdmin)).role },
    { link: adminTeacher, role: 'mj' },
  );
});

test('A9 : ligne staff désactivée → refus sans aucune écriture', async () => {
  const email = `mj.inactif.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: null, role: 'mj', isActive: 0 });
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Nouveau nom',
    teacherId: adminTeacher2,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 403);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: null,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
});

// ---------------------------------------------------------------------
// Audit du 01/12/2026, A9 : titulaire existant mais DÉSACTIVÉ → refus sans écriture (il était
// repris, et la voie administrateur ForetMap promouvait la ligne `admin`).
// ---------------------------------------------------------------------

test('A9 (désactivé) : le message de conflit indique le recours du détachement', () => {
  assert.match(CONFLICT, /^Cette adresse est rattachée à un autre compte maître du jeu\./);
  assert.match(CONFLICT, /détacher ce lien/);
  // E33 : la marque vient de `lib/brand.js`, jamais d'une chaîne en dur.
  const app = brandText('{app}');
  assert.ok(DISABLED_OWNER.includes(app ? `compte ${app} est désactivé` : 'compte est désactivé'));
  assert.match(DISABLED_OWNER, /réactiver/);
  assert.strictEqual(require('../lib/glStaffAuth').LINK_DISABLED_OWNER_ERROR, DISABLED_OWNER);
});

test('A9 (désactivé) : un enseignant ne reprend pas la ligne d’un titulaire désactivé', async () => {
  const inactif = await insertTeacher('inactif-prof', 'prof');
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [inactif]);
  const email = `mj.titulaire.inactif.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: inactif, role: 'mj' });
  // Enseignant sans ligne staff propre (sinon sa ligne liée est rendue d'abord).
  const repreneur = await insertTeacher('repreneur-prof', 'prof');
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Repreneur',
    teacherId: repreneur,
    loginIdentifier: email,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 403);
  assert.strictEqual(result.error, DISABLED_OWNER);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: inactif,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
});

test('A9 (désactivé) : un administrateur ForetMap ne reprend ni ne promeut la ligne', async () => {
  const inactif = await insertTeacher('inactif-admin', 'prof');
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [inactif]);
  const email = `mj.titulaire.inactif.admin.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: inactif, role: 'mj' });
  const repreneurAdmin = await insertTeacher('repreneur-admin', 'admin');
  const result = await resolveGlStaffLogin({
    email,
    displayName: 'Intrus admin',
    googleSub: null,
    teacherId: repreneurAdmin,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 403);
  assert.strictEqual(result.error, DISABLED_OWNER);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: inactif,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
});

// ---------------------------------------------------------------------
// Recours A9 : « Détacher du compte ForetMap » (administrateur du jeu seul, journalisé)
// ---------------------------------------------------------------------

const request = require('supertest');
const { app } = require('../server');
const { signAuthToken } = require('../middleware/requireTeacher');

async function staffToken(glAdminId, role) {
  return signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(glAdminId),
    roleSlug: role === 'admin' ? 'gl_admin' : 'gl_mj',
    permissions: [],
  });
}

const auditCount = async (id) =>
  Number(
    (
      await queryOne(
        "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'gl_staff_detach_foretmap' AND target_type = 'gl_admin' AND target_id = ?",
        [String(id)],
      )
    ).n,
  );

test('Détacher : réservé à l’administrateur du jeu ; met le lien à NULL et journalise', async () => {
  const glAdminId = await insertGlAdmin(`gl.admin.detache.${stamp}@ecole.local`, {
    linkedTo: null,
    role: 'admin',
  });
  const glMjId = await insertGlAdmin(`gl.mj.detache.${stamp}@ecole.local`, {
    linkedTo: null,
    role: 'mj',
  });
  const adminToken = await staffToken(glAdminId, 'admin');
  const mjToken = await staffToken(glMjId, 'mj');

  const inactif = await insertTeacher('inactif-detache', 'prof');
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [inactif]);
  const email = `mj.a.detacher.${stamp}@ecole.local`;
  const id = await insertGlAdmin(email, { linkedTo: inactif, role: 'mj' });

  // Un MJ ne voit pas la liste et ne détache pas.
  await request(app)
    .get('/api/gl/admin/staff')
    .set('Authorization', `Bearer ${mjToken}`)
    .expect(403);
  await request(app)
    .post(`/api/gl/admin/staff/${id}/detacher-foretmap`)
    .set('Authorization', `Bearer ${mjToken}`)
    .expect(403);
  assert.strictEqual((await readRow(id)).foretmap_user_id, inactif);
  assert.strictEqual(await auditCount(id), 0);

  const list = await request(app)
    .get('/api/gl/admin/staff')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const listed = list.body.items.find((it) => it.id === id);
  assert.ok(listed);
  assert.strictEqual(listed.foretmapUserId, inactif);
  assert.strictEqual(listed.linkedForetmapUser.isActive, false);

  const res = await request(app)
    .post(`/api/gl/admin/staff/${id}/detacher-foretmap`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.strictEqual(res.status, 200, JSON.stringify(res.body));
  assert.strictEqual(res.body.foretmapUserId, null);
  assert.strictEqual(res.body.linkedForetmapUser, null);
  assert.deepStrictEqual(await readRow(id), {
    foretmap_user_id: null,
    role: 'mj',
    display_name: 'Nom d’origine',
  });
  assert.strictEqual(await auditCount(id), 1);

  // Le nouvel enseignant de l'adresse peut désormais se connecter : la ligne lui est rattachée.
  const nouveau = await insertTeacher('nouveau-titulaire', 'prof');
  const reprise = await resolveGlStaffLogin({
    email,
    displayName: 'Nouveau titulaire',
    teacherId: nouveau,
    loginIdentifier: email,
  });
  assert.strictEqual(reprise.ok, true, reprise.error);
  assert.strictEqual(Number(reprise.admin.id), id);
  assert.strictEqual((await readRow(id)).foretmap_user_id, nouveau);
});

test('Détacher : 404 compte inconnu, 409 sans lien ou sur son propre compte', async () => {
  const glAdminId = await insertGlAdmin(`gl.admin.detache2.${stamp}@ecole.local`, {
    linkedTo: owner,
    role: 'admin',
  });
  const adminToken = await staffToken(glAdminId, 'admin');
  await request(app)
    .post('/api/gl/admin/staff/999999999/detacher-foretmap')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(404);
  const libre = await insertGlAdmin(`gl.libre.${stamp}@ecole.local`, { linkedTo: null });
  await request(app)
    .post(`/api/gl/admin/staff/${libre}/detacher-foretmap`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(409);
  await request(app)
    .post(`/api/gl/admin/staff/${glAdminId}/detacher-foretmap`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(409);
  assert.strictEqual((await readRow(glAdminId)).foretmap_user_id, owner);
  assert.strictEqual(await auditCount(libre), 0);
});
