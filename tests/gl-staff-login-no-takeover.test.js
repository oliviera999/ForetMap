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
const CONFLICT = 'Cette adresse est rattachée à un autre compte maître du jeu.';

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
  assert.strictEqual(asAdmin.glRole, 'admin');
  assert.strictEqual((await readRow(idAdmin)).foretmap_user_id, adminTeacher);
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
