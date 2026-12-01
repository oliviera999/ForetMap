'use strict';

/**
 * A19 (audit G&L du 01/12/2026, lot N) : la clôture d'une partie « Tenir à deux » révoque le jeton
 * de projection (`revokeProjectionToken`) sans revérifier la salle temps réel : la projection
 * ouverte gardait le flux `gl:game:*` jusqu'à la revérification périodique (une minute). La route
 * appelle désormais `revalidateGlGameRoom(gameId)` sans l'attendre, comme les autres retraits
 * d'accès (patron : `tests/gl-realtime-revalidation.test.js`).
 *
 * Le rebrassage (`POST /teams/compose/apply`) reçoit le même appel par défense : la composition
 * n'est possible qu'en brouillon, quand aucune tablette n'est ouverte, le chemin n'est donc pas
 * rejouable ici.
 */

require('./helpers/setup');

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const express = require('express');
const { io: clientIo } = require('socket.io-client');
const request = require('supertest');
const realtime = require('../lib/realtime');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

let server;
let port;
const sockets = [];

function connect(token) {
  const socket = clientIo(`http://127.0.0.1:${port}`, {
    path: '/socket.io',
    transports: ['polling'],
    upgrade: false,
    reconnection: false,
    timeout: 20_000,
    auth: { token },
  });
  sockets.push(socket);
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

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function abonner(socket, gameId) {
  socket.emit('subscribe:gl-game', { gameId });
  await pause(200);
  const recu = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('aucun gl:game:event reçu')), 6000);
    socket.once('gl:game:event', (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
  realtime.emitGlGameEvent(gameId, { eventType: 'sonde_abonnement' });
  return recu;
}

async function compterEvenements(socket, gameId) {
  let n = 0;
  const ecoute = () => {
    n += 1;
  };
  socket.on('gl:game:event', ecoute);
  realtime.emitGlGameEvent(gameId, { eventType: 'sonde_apres_cloture' });
  await pause(600);
  socket.off('gl:game:event', ecoute);
  return n;
}

before(async () => {
  await db.initSchema();
  server = http.createServer(express());
  realtime.initRealtime(server);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  port = server.address().port;
});

after(async () => {
  for (const s of sockets) s.close();
  await new Promise((resolve) => server.close(() => resolve()));
  await realtime.shutdownRealtime();
});

test('A19 : après la clôture d’une partie « Tenir », la projection ne reçoit plus rien', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}cl1` });
  const gameId = Number(ctx.game.id);
  const auth = { Authorization: `Bearer ${ctx.adminToken}` };

  const proj = await request(app).post(`/api/gl/games/${gameId}/projection-token`).set(auth);
  assert.equal(proj.status, 201, JSON.stringify(proj.body));
  const sProjection = await connect(proj.body.token);
  await abonner(sProjection, gameId);

  const refus = new Promise((resolve) => {
    sProjection.once('gl:game:subscription-refused', resolve);
  });
  const fin = await request(app).post(`/api/gl/games/${gameId}/end`).set(auth);
  assert.equal(fin.status, 200, JSON.stringify(fin.body));

  const msgRefus = await Promise.race([refus, pause(3000).then(() => null)]);
  assert.ok(msgRefus, 'la projection est sortie de la salle dès la clôture');
  assert.equal(String(msgRefus.gameId), String(gameId));
  assert.equal(await compterEvenements(sProjection, gameId), 0, 'projection : plus de flux');
});
