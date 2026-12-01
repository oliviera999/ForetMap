'use strict';

/**
 * Audit G&L du 30/11, lot 15 — A13 : une socket G&L n'était revérifiée qu'à l'abonnement.
 * Une tablette déconnectée par le prof ou un joueur désactivé gardaient le flux `gl:game:*` tant
 * que l'onglet restait ouvert. `revalidateGlGameRoom(gameId)` rejoue l'hydratation et le droit de
 * lecture de chaque socket de la salle : compte disparu → socket coupée ; droit perdu → sortie de
 * la salle et `gl:game:subscription-refused`.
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
const { createTenirGame, ouvrirTablette } = require('./helpers/glTenirFixtures');
const { revokeTeamSessions } = require('../lib/glGuestToken');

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

/** Abonne la socket à la partie, puis vérifie qu'elle reçoit bien un évènement. */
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

/** Compte les `gl:game:event` reçus pendant une courte fenêtre après une émission. */
async function compterEvenements(socket, gameId) {
  let n = 0;
  const ecoute = () => {
    n += 1;
  };
  socket.on('gl:game:event', ecoute);
  realtime.emitGlGameEvent(gameId, { eventType: 'sonde_apres_revalidation' });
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

test('A13 : tablette déconnectée et joueur désactivé ne reçoivent plus gl:game:event', async () => {
  assert.equal(typeof realtime.revalidateGlGameRoom, 'function', 'export revalidateGlGameRoom');
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv1` });
  const gameId = Number(ctx.game.id);
  const team = ctx.teams[0];
  const tablette = await ouvrirTablette({ gameId, teamId: team.id });
  const joueur = ctx.players.find((p) => Number(p.teamId) === Number(team.id));

  const sTablette = await connect(tablette.token);
  const sJoueur = await connect(joueur.token);
  await abonner(sTablette, gameId);
  await abonner(sJoueur, gameId);

  // Le prof déconnecte la tablette ; le compte du joueur est désactivé.
  assert.equal(await revokeTeamSessions(db, { id: tablette.id, gameId }), 1);
  await db.execute('UPDATE gl_players SET is_active = 0 WHERE id = ?', [joueur.id]);

  const refus = new Promise((resolve) => {
    sTablette.once('gl:game:subscription-refused', resolve);
  });
  const coupure = new Promise((resolve) => {
    sJoueur.once('disconnect', resolve);
  });
  await realtime.revalidateGlGameRoom(gameId);
  const msgRefus = await Promise.race([refus, pause(3000).then(() => null)]);
  assert.ok(msgRefus, 'la tablette est prévenue de la sortie de la salle');
  assert.equal(String(msgRefus.gameId), String(gameId));
  assert.ok(await Promise.race([coupure.then(() => true), pause(3000).then(() => false)]));

  assert.equal(await compterEvenements(sTablette, gameId), 0, 'tablette : plus de flux');
  assert.equal(await compterEvenements(sJoueur, gameId), 0, 'joueur : plus de flux');
});

test('A13 : une tablette acceptée et un joueur actif gardent le flux, sans écriture de présence', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv2` });
  const gameId = Number(ctx.game.id);
  const team = ctx.teams[0];
  const tablette = await ouvrirTablette({ gameId, teamId: team.id });
  const joueur = ctx.players.find((p) => Number(p.teamId) === Number(team.id));

  const sTablette = await connect(tablette.token);
  const sJoueur = await connect(joueur.token);
  await abonner(sTablette, gameId);
  await abonner(sJoueur, gameId);

  // La revérification périodique ne note pas une présence que la tablette n'a pas manifestée.
  await db.execute(
    'UPDATE gl_guest_tokens SET last_seen_at = DATE_SUB(NOW(), INTERVAL 10 MINUTE) WHERE id = ?',
    [tablette.id],
  );
  const avant = await db.queryOne('SELECT last_seen_at FROM gl_guest_tokens WHERE id = ?', [
    tablette.id,
  ]);
  await realtime.revalidateGlGameRoom(gameId);
  const apres = await db.queryOne('SELECT last_seen_at FROM gl_guest_tokens WHERE id = ?', [
    tablette.id,
  ]);
  assert.equal(String(apres.last_seen_at), String(avant.last_seen_at));

  assert.equal(await compterEvenements(sTablette, gameId), 1);
  assert.equal(await compterEvenements(sJoueur, gameId), 1);
});

test('A13 : un joueur retiré de la partie sort de la salle', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv3` });
  const gameId = Number(ctx.game.id);
  const joueur = ctx.players[0];
  const sJoueur = await connect(joueur.token);
  await abonner(sJoueur, gameId);

  await db.execute('DELETE FROM gl_team_members WHERE game_id = ? AND player_id = ?', [
    gameId,
    joueur.id,
  ]);
  const refus = new Promise((resolve) => {
    sJoueur.once('gl:game:subscription-refused', resolve);
  });
  await realtime.revalidateGlGameRoom(gameId);
  assert.ok(await Promise.race([refus.then(() => true), pause(3000).then(() => false)]));
  assert.ok(sJoueur.connected, 'le compte reste valide : la socket n’est pas coupée');
  assert.equal(await compterEvenements(sJoueur, gameId), 0);
});

test('A13 : « Déconnecter » une tablette (route du prof) la sort aussitôt du flux', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv4` });
  const gameId = Number(ctx.game.id);
  const tablette = await ouvrirTablette({ gameId, teamId: ctx.teams[0].id });
  const sTablette = await connect(tablette.token);
  await abonner(sTablette, gameId);

  const refus = new Promise((resolve) => {
    sTablette.once('gl:game:subscription-refused', resolve);
  });
  const res = await request(app)
    .delete(`/api/gl/games/${gameId}/tenir/sessions/${tablette.id}`)
    .set({ Authorization: `Bearer ${ctx.adminToken}` });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(await Promise.race([refus.then(() => true), pause(3000).then(() => false)]));
  assert.equal(await compterEvenements(sTablette, gameId), 0);
});
