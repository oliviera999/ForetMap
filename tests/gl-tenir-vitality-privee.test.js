'use strict';

/**
 * « Tenir à deux » — S13 (audit G&L du 30/11/2026, lot 5) : le geste exceptionnel du prof sur
 * une bourse (`POST /games/:id/vitality/player|team`) écrit un évènement `vitality_change`
 * qui porte les soldes de chaque élève touché (`results`) et le motif écrit par le prof
 * (`reason`). Garde-fou 6 (bourses privées) : un joueur d'une autre équipe ne doit lire ni l'un
 * ni l'autre, par aucune des trois sorties — journal, état de partie (`events`,
 * `replay.timeline`) et temps réel. Le prof, lui, les relit par HTTP. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const request = require('supertest');
const { io: clientIo } = require('socket.io-client');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const { initRealtime, shutdownRealtime } = require('../lib/realtime');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

const MOTIF = 'motif confidentiel du geste';

let ctx;
let server;
let port;

const byTeam = (teamId) => ctx.players.filter((p) => p.teamId === Number(teamId));

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  server = http.createServer(app);
  initRealtime(server);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  ({ port } = server.address());
});

after(async () => {
  await new Promise((resolve) => server.close(() => resolve()));
  await shutdownRealtime();
});

async function connectSocket(token) {
  const socket = clientIo(`http://127.0.0.1:${port}`, {
    path: '/socket.io',
    transports: ['polling'],
    upgrade: false,
    timeout: 20_000,
    auth: { token },
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout connexion Socket.IO')), 20_000);
    socket.once('connect', () => {
      clearTimeout(t);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });
  socket.emit('subscribe:gl-game', { gameId: Number(ctx.game.id) });
  await new Promise((resolve) => setTimeout(resolve, 150));
  return socket;
}

function nextVitalityEvent(socket) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout gl:game:event vitality_change')), 8000);
    const onEvent = (msg) => {
      if (msg?.eventType !== 'vitality_change') return;
      clearTimeout(t);
      socket.off('gl:game:event', onEvent);
      resolve(msg);
    };
    socket.on('gl:game:event', onEvent);
  });
}

function assertSansSoldesNiMotif(payload, ou) {
  assert.ok(payload, `${ou} : évènement présent`);
  assert.equal(payload.results, undefined, `${ou} : aucun solde d'élève`);
  assert.equal(payload.reason, undefined, `${ou} : aucun motif`);
  assert.ok(!JSON.stringify(payload).includes(MOTIF), `${ou} : motif absent`);
  assert.equal(payload.powerDelta, 1, `${ou} : le delta reste public`);
}

for (const cible of ['player', 'team']) {
  test(`geste du prof sur une bourse (${cible}) : un joueur d'une autre équipe ne lit ni soldes ni motif (journal, état, socket) ; le prof les voit`, async () => {
    const teamA = Number(ctx.teams[0].id);
    const teamB = Number(ctx.teams[1].id);
    const eleveA = byTeam(teamA)[0];
    const eleveB = byTeam(teamB)[0];
    for (const p of byTeam(teamA)) await setPlayerBourses(p.id, 0, 3);

    const socketB = await connectSocket(eleveB.token);
    const recu = nextVitalityEvent(socketB);
    const res = await request(server)
      .post(`/api/gl/games/${ctx.game.id}/vitality/${cible}`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send(
        cible === 'player'
          ? { playerId: eleveA.id, powerDelta: 1, reason: MOTIF }
          : { teamId: teamA, powerDelta: 1, reason: MOTIF },
      );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    let socketMsg;
    try {
      socketMsg = await recu;
    } finally {
      socketB.close();
    }

    const enBase = await queryOne(
      "SELECT id, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'vitality_change' ORDER BY id DESC LIMIT 1",
      [ctx.game.id],
    );
    const stocke = JSON.parse(enBase.payload_json);
    // En base, rien ne se perd : la statistique des flux (glPlayerStats) relit `results`.
    assert.ok(Array.isArray(stocke.results) && stocke.results.length >= 1);
    assert.equal(stocke.reason, MOTIF);
    const evtId = Number(enBase.id);

    // 1. Temps réel.
    assertSansSoldesNiMotif(socketMsg.payload, 'socket');
    assert.equal(Number(socketMsg.id), evtId, 'socket : la ligne émise est celle du geste');

    // 2. Journal du joueur de B.
    const journalB = await request(server)
      .get(`/api/gl/journal/games/${ctx.game.id}`)
      .set('Authorization', `Bearer ${eleveB.token}`);
    assert.equal(journalB.status, 200, JSON.stringify(journalB.body));
    assertSansSoldesNiMotif(
      journalB.body.events.find((e) => Number(e.id) === evtId)?.payload,
      'journal',
    );

    // 3. État de partie du joueur de B : `events` et `replay.timeline`.
    const etatB = await request(server)
      .get(`/api/gl/games/${ctx.game.id}`)
      .set('Authorization', `Bearer ${eleveB.token}`);
    assert.equal(etatB.status, 200, JSON.stringify(etatB.body));
    assertSansSoldesNiMotif(
      (etatB.body.events || []).find((e) => Number(e.id) === evtId)?.payload,
      'état (events)',
    );
    assertSansSoldesNiMotif(
      (etatB.body.replay?.timeline || []).find((e) => Number(e.id) === evtId)?.payload,
      'état (replay.timeline)',
    );

    // Le prof relit le détail par HTTP.
    const journalProf = await request(server)
      .get(`/api/gl/journal/games/${ctx.game.id}`)
      .set('Authorization', `Bearer ${ctx.adminToken}`);
    const vuProf = journalProf.body.events.find((e) => Number(e.id) === evtId)?.payload;
    assert.equal(vuProf?.reason, MOTIF);
    assert.ok(Array.isArray(vuProf?.results) && vuProf.results.length >= 1);
    const etatProf = await request(server)
      .get(`/api/gl/games/${ctx.game.id}`)
      .set('Authorization', `Bearer ${ctx.adminToken}`);
    const vuProfEtat = (etatProf.body.events || []).find((e) => Number(e.id) === evtId)?.payload;
    assert.equal(vuProfEtat?.reason, MOTIF);
  });
}
