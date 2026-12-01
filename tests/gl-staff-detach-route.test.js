'use strict';

// Audit G&L du 02/12/2026, E33 (route de détachement, lot D) : le 409 « aucun compte ForetMap »
// et le libellé d'audit écrivaient le nom du logiciel en dur ; après un détachement, les sockets
// G&L n'étaient revérifiées qu'à la passe périodique (60 s).

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { resetBrandCache } = require('../lib/brand');
const realtime = require('../lib/realtime');

const stamp = Date.now();
const NOM_TEST = 'Verger Témoin';
const ancienNom = process.env.FORETMAP_BRAND_APP_NAME;

async function insertGlAdmin(email, { linkedTo = null, role = 'mj' } = {}) {
  const res = await execute(
    `INSERT INTO gl_admins (email, display_name, role, foretmap_user_id, is_active, created_at, updated_at)
     VALUES (?, 'Compte détaché', ?, ?, 1, NOW(), NOW())`,
    [email, role, linkedTo],
  );
  return Number(res.insertId);
}

async function insertTeacher(suffix) {
  const id = `teacher-detach-${suffix}-${stamp}`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, 'x', 'local', 1, NOW(), NOW())`,
    [id, `detach.${suffix}.${stamp}@ecole.local`, `dtc-${suffix}-${stamp}`, `Prof ${suffix}`],
  );
  return id;
}

let adminToken = '';

before(async () => {
  await initSchema();
  process.env.FORETMAP_BRAND_APP_NAME = NOM_TEST;
  resetBrandCache();
  const adminId = await insertGlAdmin(`gl.admin.route.${stamp}@ecole.local`, { role: 'admin' });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(adminId),
    roleSlug: 'gl_admin',
    permissions: [],
  });
});

after(() => {
  if (ancienNom === undefined) delete process.env.FORETMAP_BRAND_APP_NAME;
  else process.env.FORETMAP_BRAND_APP_NAME = ancienNom;
  resetBrandCache();
});

test('E33 — 409 « aucun compte » : le nom du logiciel vient de la marque, jamais en dur', async () => {
  const libre = await insertGlAdmin(`gl.libre.route.${stamp}@ecole.local`);
  const res = await request(app)
    .post(`/api/gl/admin/staff/${libre}/detacher-foretmap`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.strictEqual(res.status, 409, JSON.stringify(res.body));
  assert.ok(res.body.error.includes(NOM_TEST), res.body.error);
  assert.ok(!/ForetMap|ForêtMap/.test(res.body.error), res.body.error);
});

test('E33 — détachement : libellé d’audit par la marque et revérification immédiate des sockets', async () => {
  const titulaire = await insertTeacher('titulaire');
  const id = await insertGlAdmin(`gl.lie.route.${stamp}@ecole.local`, { linkedTo: titulaire });
  const reelle = realtime.revalidateAllGlSockets;
  let appels = 0;
  realtime.revalidateAllGlSockets = async () => {
    appels += 1;
  };
  try {
    const res = await request(app)
      .post(`/api/gl/admin/staff/${id}/detacher-foretmap`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.foretmapUserId, null);
    assert.strictEqual(appels, 1, 'sockets G&L revérifiées après le détachement');
  } finally {
    realtime.revalidateAllGlSockets = reelle;
  }
  const ligne = await queryOne(
    `SELECT details FROM audit_log
      WHERE action = 'gl_staff_detach_foretmap' AND target_type = 'gl_admin' AND target_id = ?
      ORDER BY id DESC LIMIT 1`,
    [String(id)],
  );
  assert.ok(ligne, 'détachement journalisé');
  assert.ok(String(ligne.details).includes(NOM_TEST), ligne.details);
  assert.ok(!/ForetMap|ForêtMap/.test(String(ligne.details)), ligne.details);
});
