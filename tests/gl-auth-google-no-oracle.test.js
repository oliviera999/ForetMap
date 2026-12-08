'use strict';

/**
 * Audit G&L du 30/11, A15 — `POST /api/gl/auth/login` ne révèle plus qu'un compte existe et
 * se connecte par Google : même message qu'un compte absent, quel que soit le mot de passe
 * (même réponse que la connexion ForetMap, `routes/auth.js`).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');

const stamp = `${Date.now()}-${process.pid}`;
const googleEmail = `prof.google.${stamp}@ecole.local`;

before(async () => {
  await initSchema();
  await execute(
    `INSERT INTO users
      (id, user_type, email, pseudo, first_name, last_name, display_name, password_hash,
       auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, NULL, 'Prof', 'Google', 'Prof Google', NULL, 'google', 1, NOW(), NOW())`,
    [crypto.randomUUID(), googleEmail],
  );
});

test('compte Google sans mot de passe et compte absent : même réponse', async () => {
  const google = await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: googleEmail, password: 'nimporte-quoi-123' });
  const absent = await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: `absent.${stamp}@ecole.local`, password: 'nimporte-quoi-123' });

  assert.equal(google.status, 401, JSON.stringify(google.body));
  assert.equal(absent.status, 401, JSON.stringify(absent.body));
  assert.equal(google.body.error, absent.body.error);
  assert.equal(google.body.error, 'Identifiant ou mot de passe incorrect');
  assert.doesNotMatch(JSON.stringify(google.body), /google/i);
});
