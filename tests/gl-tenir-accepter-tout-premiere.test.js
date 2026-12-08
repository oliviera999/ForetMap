'use strict';

/**
 * Audit G&L du 30/11, lot 15 — A17 (décision du prof, 1er décembre 2026) : « Tout accepter »
 * n'accepte que la première demande de chaque équipe qui n'a pas encore de tablette acceptée.
 * Les autres demandes restent à accepter une par une ; un second appui ne fait entrer personne
 * de plus.
 */

require('./helpers/setup');

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTablette } = require('./helpers/glTenirFixtures');
const { issueTeamSession, readTeamSessionRequest } = require('../lib/glGuestToken');
const { verifyJwtToken } = require('../lib/auth/jwtPipeline');
const { JWT_SECRET } = require('../middleware/requireTeacher');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const toutAccepter = (ctx, token = ctx.adminToken) =>
  request(app).post(`/api/gl/games/${ctx.game.id}/tenir/sessions/accepter-tout`).set(auth(token));

async function statut(session) {
  const claims = verifyJwtToken(session.token, JWT_SECRET);
  return (await readTeamSessionRequest(db, claims.team_session)).statut;
}

before(async () => {
  await db.initSchema();
});

test('A17 : deux demandes pour l’équipe 0, une pour l’équipe 1 → deux acceptées, la seconde attend', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}at1` });
  const gameId = Number(ctx.game.id);
  const [e0, e1] = ctx.teams;
  const premiere = await issueTeamSession(db, { gameId, teamId: e0.id });
  const seconde = await issueTeamSession(db, { gameId, teamId: e0.id });
  const autre = await issueTeamSession(db, { gameId, teamId: e1.id });

  const res = await toutAccepter(ctx);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.ok, true);
  assert.equal(res.body.acceptees, 2);
  assert.equal(res.body.enAttente, 1);
  assert.equal(await statut(premiere), 'acceptee', 'la plus ancienne demande de l’équipe 0');
  assert.equal(await statut(seconde), 'en_attente');
  assert.equal(await statut(autre), 'acceptee');

  // Second appui : l'équipe 0 a déjà sa tablette, rien n'entre de plus.
  const encore = await toutAccepter(ctx);
  assert.equal(encore.status, 200);
  assert.equal(encore.body.acceptees, 0);
  assert.equal(encore.body.enAttente, 1);
  assert.equal(await statut(seconde), 'en_attente');

  // La seconde demande reste acceptable une par une.
  const une = await request(app)
    .post(`/api/gl/games/${gameId}/tenir/sessions/${seconde.id}/accepter`)
    .set(auth(ctx.adminToken));
  assert.equal(une.status, 200, JSON.stringify(une.body));
  assert.equal(await statut(seconde), 'acceptee');
});

test('A17 : une tablette déjà acceptée exclut son équipe ; une session expirée ou révoquée ne compte pas', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}at2` });
  const gameId = Number(ctx.game.id);
  const [e0, e1, e2] = ctx.teams;
  await ouvrirTablette({ gameId, teamId: e0.id });
  const expiree = await ouvrirTablette({ gameId, teamId: e1.id });
  await db.execute(
    'UPDATE gl_guest_tokens SET expires_at = DATE_SUB(NOW(), INTERVAL 1 SECOND) WHERE id = ?',
    [expiree.id],
  );
  const revoquee = await ouvrirTablette({ gameId, teamId: e2.id });
  await db.execute('UPDATE gl_guest_tokens SET revoked_at = NOW() WHERE id = ?', [revoquee.id]);

  const d0 = await issueTeamSession(db, { gameId, teamId: e0.id });
  const d1 = await issueTeamSession(db, { gameId, teamId: e1.id });
  const d2 = await issueTeamSession(db, { gameId, teamId: e2.id });

  const res = await toutAccepter(ctx);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.acceptees, res.body.enAttente], [2, 1]);
  assert.equal(await statut(d0), 'en_attente');
  assert.equal(await statut(d1), 'acceptee');
  assert.equal(await statut(d2), 'acceptee');
});

test('A17 : deux appuis simultanés n’acceptent qu’une demande par équipe', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}at3` });
  const gameId = Number(ctx.game.id);
  const [e0] = ctx.teams;
  const a = await issueTeamSession(db, { gameId, teamId: e0.id });
  const b = await issueTeamSession(db, { gameId, teamId: e0.id });

  const [r1, r2] = await Promise.all([toutAccepter(ctx), toutAccepter(ctx)]);
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r1.body.acceptees + r2.body.acceptees, 1);
  assert.equal(await statut(a), 'acceptee');
  assert.equal(await statut(b), 'en_attente');
});

test('A17 : « Tout accepter » reste réservé au prof', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}at4` });
  const res = await toutAccepter(ctx, ctx.players[0].token);
  assert.equal(res.status, 403);
});
