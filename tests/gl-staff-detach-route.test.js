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

test('E33/A27 — détachement : libellé d’audit par la marque et revérification immédiate des sockets du compte', async () => {
  const titulaire = await insertTeacher('titulaire');
  const id = await insertGlAdmin(`gl.lie.route.${stamp}@ecole.local`, { linkedTo: titulaire });
  const reelleStaff = realtime.revalidateGlStaffSockets;
  const reelleTout = realtime.revalidateAllGlSockets;
  const appels = [];
  let passes = 0;
  realtime.revalidateGlStaffSockets = async (adminId) => {
    appels.push(String(adminId));
  };
  realtime.revalidateAllGlSockets = async () => {
    passes += 1;
  };
  try {
    const res = await request(app)
      .post(`/api/gl/admin/staff/${id}/detacher-foretmap`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.foretmapUserId, null);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepStrictEqual(appels, [String(id)], 'sockets du compte revérifiées, par son id');
    assert.strictEqual(passes, 0, 'pas de passe générale (verrou de la passe périodique)');
  } finally {
    realtime.revalidateGlStaffSockets = reelleStaff;
    realtime.revalidateAllGlSockets = reelleTout;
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

// ---------------------------------------------------------------------------------------------
// Audit G&L du 03/12/2026, A27 : la route appelait `revalidateAllGlSockets`, qui ne fait rien
// quand une passe périodique est en cours (`glRevalidationRunning`). Rejoué ici : une passe est
// bloquée sur la socket d'un joueur (table `gl_players` verrouillée en écriture par une autre
// connexion) ; pendant ce temps, le détachement doit couper la socket du titulaire tout de suite.
// ---------------------------------------------------------------------------------------------

const http = require('http');
const express = require('express');
const { io: clientIo } = require('socket.io-client');
const db = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

async function insertTeacherAvecAcces(suffix) {
  const id = await insertTeacher(suffix);
  const role = await queryOne("SELECT id FROM roles WHERE slug = 'prof' LIMIT 1");
  assert.ok(role?.id, 'rôle prof introuvable');
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary) VALUES ('teacher', ?, ?, 1)
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [id, role.id],
  );
  return id;
}

function connecter(port, token, liste) {
  const socket = clientIo(`http://127.0.0.1:${port}`, {
    path: '/socket.io',
    transports: ['polling'],
    upgrade: false,
    reconnection: false,
    timeout: 20_000,
    auth: { token },
  });
  liste.push(socket);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout connexion Socket.IO')), 20_000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

test('A27 — passe périodique en cours : la socket du titulaire détaché est coupée tout de suite', async () => {
  const ctx = await createTenirGame({ stamp: `${stamp}a27` });
  const joueur = ctx.players[0];
  const titulaire = await insertTeacherAvecAcces('a27');
  const id = await insertGlAdmin(`gl.a27.${stamp}@ecole.local`, { linkedTo: titulaire });
  const tokenTitulaire = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(id),
    roleSlug: 'gl_mj',
    permissions: [],
    staffUserId: titulaire,
    tokenEpoch: 0,
  });

  const server = http.createServer(express());
  realtime.initRealtime(server);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const sockets = [];
  let verrou = null;
  let passe = null;
  try {
    // Ordre de connexion = ordre de la passe : le joueur d'abord, il la bloquera.
    await connecter(port, joueur.token, sockets);
    const sTitulaire = await connecter(port, tokenTitulaire, sockets);
    const coupee = new Promise((resolve) => sTitulaire.once('disconnect', () => resolve(true)));

    verrou = await db.pool.getConnection();
    await verrou.query('LOCK TABLES gl_players WRITE');
    passe = realtime.revalidateAllGlSockets();
    await new Promise((resolve) => setTimeout(resolve, 150));

    const res = await request(app)
      .post(`/api/gl/admin/staff/${id}/detacher-foretmap`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));

    const issue = await Promise.race([
      coupee,
      new Promise((resolve) => setTimeout(() => resolve(false), 4000)),
    ]);
    assert.strictEqual(issue, true, 'socket du titulaire coupée pendant la passe en cours');
  } finally {
    if (verrou) {
      await verrou.query('UNLOCK TABLES').catch(() => {});
      verrou.release();
    }
    if (passe) await passe.catch(() => {});
    for (const s of sockets) s.close();
    await realtime.shutdownRealtime();
    // Connexions HTTP du long polling encore ouvertes : fermées d'office (sinon ~20 s d'attente).
    server.closeAllConnections();
    await new Promise((resolve) => server.close(() => resolve()));
  }
});
