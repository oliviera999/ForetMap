'use strict';

/**
 * Audit G&L du 30/11, lot 15 — A16 : les commentaires G&L émettaient
 * `context-comments:changed` vers la salle `domain:context_comments`, que rejoignent les seules
 * sockets ForetMap. Les identifiants de commentaires et de contextes G&L fuyaient d'un produit à
 * l'autre ; aucun écran G&L ne lit ces émissions. Une socket ForetMap ne doit rien recevoir.
 */

require('./helpers/setup');

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const express = require('express');
const request = require('supertest');
const { io: clientIo } = require('socket.io-client');
const { app } = require('../server');
const db = require('../database');
const realtime = require('../lib/realtime');
const { signAuthToken } = require('../middleware/requireTeacher');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const studentId = `s-gl-cc-rt-${stamp}`;
let server;
let socket;

before(async () => {
  await db.initSchema();
  await db.execute(
    `INSERT INTO users (id, user_type, pseudo, first_name, last_name, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'student', ?, 'Isolement', 'Socket', 'Isolement Socket', 'x', 'local', 1, NOW(), NOW())`,
    [studentId, studentId],
  );
  server = http.createServer(express());
  realtime.initRealtime(server);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const token = await signAuthToken({
    userType: 'student',
    userId: studentId,
    canonicalUserId: studentId,
  });
  socket = clientIo(`http://127.0.0.1:${server.address().port}`, {
    path: '/socket.io',
    transports: ['polling'],
    upgrade: false,
    reconnection: false,
    timeout: 20_000,
    auth: { token },
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout connexion Socket.IO')), 20_000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
});

after(async () => {
  if (socket) socket.close();
  await new Promise((resolve) => server.close(() => resolve()));
  await realtime.shutdownRealtime();
  await db.execute('DELETE FROM users WHERE id = ?', [studentId]).catch(() => {});
});

test('A16 : créer, réagir, signaler, supprimer un commentaire G&L n’émet rien vers ForetMap', async () => {
  const recus = [];
  socket.on('context-comments:changed', (msg) => recus.push(msg));

  const ctx = await createTenirGame({ stamp: `${stamp}cc` });
  const auth = { Authorization: `Bearer ${ctx.adminToken}` };
  const cree = await request(app)
    .post('/api/gl/context-comments')
    .set(auth)
    .send({ contextType: 'gl_game', contextId: String(ctx.game.id), body: 'Un commentaire G&L' });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const id = cree.body.id;

  const reaction = await request(app)
    .post(`/api/gl/context-comments/${id}/reactions`)
    .set(auth)
    .send({ emoji: '👍' });
  assert.equal(reaction.status, 200, JSON.stringify(reaction.body));
  const signalement = await request(app)
    .post(`/api/gl/context-comments/${id}/report`)
    .set(auth)
    .send({ reason: 'Motif de signalement de test' });
  assert.ok([201, 403].includes(signalement.status), JSON.stringify(signalement.body));
  const suppression = await request(app).delete(`/api/gl/context-comments/${id}`).set(auth);
  assert.equal(suppression.status, 200, JSON.stringify(suppression.body));

  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.deepEqual(recus, [], 'aucune émission G&L dans la salle ForetMap');
});
