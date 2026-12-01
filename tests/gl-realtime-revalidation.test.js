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

/**
 * Audit G&L du 01/12, A19 (projection) : « nouveau lien » et la révocation de la projection
 * n'appelaient pas `revalidateGlGameRoom` ; l'ancien écran projeté gardait le direct jusqu'à la
 * passe périodique (60 s).
 */
test('A19 : « nouveau lien » puis « révoquer » sortent la projection du flux en moins d’une seconde', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv5` });
  const gameId = Number(ctx.game.id);
  const auth = { Authorization: `Bearer ${ctx.adminToken}` };

  const premier = await request(app)
    .post(`/api/gl/games/${gameId}/projection-token`)
    .set(auth)
    .send({});
  assert.equal(premier.status, 201, JSON.stringify(premier.body));
  const sAncien = await connect(premier.body.token);
  await abonner(sAncien, gameId);

  const refusAncien = new Promise((resolve) => {
    sAncien.once('gl:game:subscription-refused', resolve);
  });
  const second = await request(app)
    .post(`/api/gl/games/${gameId}/projection-token`)
    .set(auth)
    .send({});
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.ok(
    await Promise.race([refusAncien.then(() => true), pause(1000).then(() => false)]),
    'nouveau lien : l’ancienne projection sort de la salle en moins d’une seconde',
  );
  assert.equal(await compterEvenements(sAncien, gameId), 0, 'ancienne projection : plus de flux');

  const sNouveau = await connect(second.body.token);
  await abonner(sNouveau, gameId);
  const refusNouveau = new Promise((resolve) => {
    sNouveau.once('gl:game:subscription-refused', resolve);
  });
  const revoke = await request(app)
    .post(`/api/gl/games/${gameId}/projection-token`)
    .set(auth)
    .send({ revoke: true });
  assert.equal(revoke.status, 200, JSON.stringify(revoke.body));
  assert.ok(
    await Promise.race([refusNouveau.then(() => true), pause(1000).then(() => false)]),
    'révocation : la projection sort de la salle en moins d’une seconde',
  );
  assert.equal(await compterEvenements(sNouveau, gameId), 0, 'projection révoquée : plus de flux');
});

/**
 * Audit G&L du 01/12, A20 : `revalidateGlSocket` réhydratait les claims gardés sans tester `exp`.
 * Un écran de projection (jeton de 12 h) laissé ouvert recevait encore le direct le lendemain.
 */
test('A20 : une socket dont le jeton a expiré est coupée à la revérification', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv6` });
  const gameId = Number(ctx.game.id);
  const joueur = ctx.players[0];
  // Même jeton que le joueur, valable deux secondes seulement.
  const { signJwtToken } = require('../lib/auth/jwtPipeline');
  const { JWT_SECRET } = require('../middleware/requireTeacher');
  const jwt = require('jsonwebtoken');
  const { iat: _iat, exp: _exp, ...claims } = jwt.decode(joueur.token);
  const court = signJwtToken(claims, JWT_SECRET, { expiresIn: 2 });

  const sCourt = await connect(court);
  await abonner(sCourt, gameId);
  const { exp } = jwt.decode(court);
  await pause(Math.max(0, exp * 1000 - Date.now()) + 100);

  const coupure = new Promise((resolve) => {
    sCourt.once('disconnect', resolve);
  });
  await realtime.revalidateGlGameRoom(gameId);
  assert.ok(
    await Promise.race([coupure.then(() => true), pause(3000).then(() => false)]),
    'jeton expiré : la socket est coupée',
  );
  assert.equal(await compterEvenements(sCourt, gameId), 0);
});

/**
 * Audit G&L du 02/12, A26 : le serveur n'accusait pas un abonnement accepté. Le client, remis
 * dans la salle après un refus, n'avait aucun signal pour relire la partie (l'écran restait figé
 * jusqu'au prochain évènement). `gl:game:subscribed` / `gl:class:subscribed` suivent la pose de la
 * salle ; un refus n'est jamais accusé.
 */
/** Premier `event` reçu par la socket dans le délai, sinon `null`. */
function attendre(socket, event, ms = 3000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, recu);
      resolve(null);
    }, ms);
    function recu(payload) {
      clearTimeout(timer);
      resolve(payload ?? {});
    }
    socket.once(event, recu);
  });
}

test('A26 : un abonnement accepté à la partie est accusé ; un refus ne l’est pas', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv7` });
  const autre = await createTenirGame({ stamp: `${Date.now()}rv7b` });
  const gameId = Number(ctx.game.id);

  const sJoueur = await connect(ctx.players[0].token);
  const accuse = attendre(sJoueur, 'gl:game:subscribed');
  sJoueur.emit('subscribe:gl-game', { gameId });
  const recu = await accuse;
  assert.ok(recu, 'abonnement accepté : accusé reçu');
  assert.equal(Number(recu.gameId), gameId);

  // Joueur d'une autre partie : refus, jamais d'accusé.
  const sEtranger = await connect(autre.players[0].token);
  const accuseEtranger = attendre(sEtranger, 'gl:game:subscribed', 1500);
  const refus = attendre(sEtranger, 'gl:game:subscription-refused', 1500);
  sEtranger.emit('subscribe:gl-game', { gameId });
  assert.ok(await refus, 'partie étrangère : refus');
  assert.equal(await accuseEtranger, null, 'aucun accusé sur un refus');
});

test('A26 : un joueur retiré puis remis dans son équipe reçoit l’accusé à son réabonnement', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv8` });
  const gameId = Number(ctx.game.id);
  const joueur = ctx.players[0];
  const sJoueur = await connect(joueur.token);
  await abonner(sJoueur, gameId);

  await db.execute('DELETE FROM gl_team_members WHERE game_id = ? AND player_id = ?', [
    gameId,
    joueur.id,
  ]);
  const refus = attendre(sJoueur, 'gl:game:subscription-refused');
  await realtime.revalidateGlGameRoom(gameId);
  assert.ok(await refus, 'retiré : refus');

  // Réabonnement encore refusé tant qu'il n'est pas remis : pas d'accusé.
  const accuseTropTot = attendre(sJoueur, 'gl:game:subscribed', 1500);
  sJoueur.emit('subscribe:gl-game', { gameId });
  assert.equal(await accuseTropTot, null);

  await db.execute(
    `INSERT INTO gl_team_members (game_id, team_id, player_id, joined_at) VALUES (?, ?, ?, NOW())`,
    [gameId, joueur.teamId, joueur.id],
  );
  const accuse = attendre(sJoueur, 'gl:game:subscribed');
  sJoueur.emit('subscribe:gl-game', { gameId });
  const recu = await accuse;
  assert.ok(recu, 'remis : accusé reçu');
  assert.equal(Number(recu.gameId), gameId);
  assert.equal(await compterEvenements(sJoueur, gameId), 1, 'le flux est rendu');
});

test('A26 : salle de classe — accusé pour un élève de la classe, rien pour une tablette refusée', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}rv9` });
  const classId = Number(ctx.cls.id);

  const sJoueur = await connect(ctx.players[0].token);
  const accuse = attendre(sJoueur, 'gl:class:subscribed');
  sJoueur.emit('subscribe:gl-class', { classId });
  const recu = await accuse;
  assert.ok(recu, 'classe acceptée : accusé reçu');
  assert.equal(Number(recu.classId), classId);

  const tablette = await ouvrirTablette({ gameId: Number(ctx.game.id), teamId: ctx.teams[0].id });
  const sTablette = await connect(tablette.token);
  const accuseTablette = attendre(sTablette, 'gl:class:subscribed', 1500);
  const refus = attendre(sTablette, 'gl:class:subscription-refused', 1500);
  sTablette.emit('subscribe:gl-class', { classId });
  assert.ok(await refus, 'tablette : la salle de classe est refusée');
  assert.equal(await accuseTablette, null);
});
