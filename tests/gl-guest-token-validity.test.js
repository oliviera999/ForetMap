'use strict';

/**
 * Audit G&L du 30/11, A11 (décision du 1er décembre 2026) — la validité d'un jeton invité est
 * vérifiée à chaque requête, dans l'hydratation (`lib/auth/glGuestValidity.js`) :
 * - session d'équipe en attente ou refusée → identité gardée, aucune permission (403 sur les
 *   contenus) ; `GET /class-link/demande` répond toujours ;
 * - session d'équipe acceptée → lecture des contenus ;
 * - jeton de découverte émis avant la coupure du mode → 401 ;
 * - projection révoquée → 403.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTablette } = require('./helpers/glTenirFixtures');
const { issueProjectionToken, revokeProjectionToken } = require('../lib/glProjection');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const CONTENU = '/api/gl/biomes';
const savedGuestDisabled = process.env.GL_GUEST_MODE_DISABLED;

let ctx;

async function couperDecouverte(coupe) {
  if (coupe) {
    await db.execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
       VALUES ('platform.guest_mode_enabled', 'false', NOW())
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    );
  } else {
    await db.execute("DELETE FROM gl_settings WHERE `key` = 'platform.guest_mode_enabled'");
  }
}

before(async () => {
  delete process.env.GL_GUEST_MODE_DISABLED;
  await db.initSchema();
  await couperDecouverte(false);
  ctx = await createTenirGame({ stamp: `${Date.now()}-validite` });
});

after(async () => {
  await couperDecouverte(false);
  if (savedGuestDisabled === undefined) delete process.env.GL_GUEST_MODE_DISABLED;
  else process.env.GL_GUEST_MODE_DISABLED = savedGuestDisabled;
});

test('tablette en attente : contenus refusés (403), la demande se lit encore', async () => {
  const session = await ouvrirTablette({
    gameId: ctx.game.id,
    teamId: ctx.teams[0].id,
    accepter: false,
  });
  const res = await request(app).get(CONTENU).set(auth(session.token));
  assert.equal(res.status, 403, JSON.stringify(res.body));

  const demande = await request(app).get('/api/gl/class-link/demande').set(auth(session.token));
  assert.equal(demande.status, 200, JSON.stringify(demande.body));
  assert.equal(demande.body.statut, 'en_attente');
});

test('tablette refusée : contenus refusés (403), la demande répond « refusee »', async () => {
  const session = await ouvrirTablette({
    gameId: ctx.game.id,
    teamId: ctx.teams[0].id,
    accepter: false,
  });
  const refus = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/sessions/${session.id}/refuser`)
    .set(auth(ctx.adminToken));
  assert.equal(refus.status, 200, JSON.stringify(refus.body));

  const res = await request(app).get(CONTENU).set(auth(session.token));
  assert.equal(res.status, 403, JSON.stringify(res.body));

  const demande = await request(app).get('/api/gl/class-link/demande').set(auth(session.token));
  assert.equal(demande.status, 200, JSON.stringify(demande.body));
  assert.equal(demande.body.statut, 'refusee');
});

test('tablette acceptée : contenus lus (200), la demande répond « acceptee »', async () => {
  const session = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[1].id });
  const res = await request(app).get(CONTENU).set(auth(session.token));
  assert.equal(res.status, 200, JSON.stringify(res.body));

  const demande = await request(app).get('/api/gl/class-link/demande').set(auth(session.token));
  assert.equal(demande.status, 200);
  assert.equal(demande.body.statut, 'acceptee');

  // La tablette acceptée joue toujours sa partie (requireGlAuthOrTeam) et note son passage.
  await db.execute('UPDATE gl_guest_tokens SET last_seen_at = NULL WHERE id = ?', [session.id]);
  const partie = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(session.token));
  assert.equal(partie.status, 200, JSON.stringify(partie.body));
  const row = await db.queryOne('SELECT last_seen_at FROM gl_guest_tokens WHERE id = ?', [
    session.id,
  ]);
  assert.ok(row.last_seen_at, 'le passage de la tablette est noté');
});

test('jeton de découverte émis avant la coupure du mode : 401', async () => {
  const guest = await request(app).post('/api/gl/auth/guest').expect(200);
  const token = guest.body.authToken;
  await request(app).get(CONTENU).set(auth(token)).expect(200);

  await couperDecouverte(true);
  try {
    const res = await request(app).get(CONTENU).set(auth(token));
    assert.equal(res.status, 401, JSON.stringify(res.body));
  } finally {
    await couperDecouverte(false);
  }
  // Mode rallumé : le même jeton relit les contenus.
  await request(app).get(CONTENU).set(auth(token)).expect(200);
});

test('jeton de découverte : coupure par variable d’environnement → 401', async () => {
  const guest = await request(app).post('/api/gl/auth/guest').expect(200);
  process.env.GL_GUEST_MODE_DISABLED = '1';
  try {
    const res = await request(app).get(CONTENU).set(auth(guest.body.authToken));
    assert.equal(res.status, 401, JSON.stringify(res.body));
  } finally {
    delete process.env.GL_GUEST_MODE_DISABLED;
  }
});

test('mode découverte coupé : une tablette et une projection valides lisent toujours', async () => {
  const session = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[1].id });
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: null });
  await couperDecouverte(true);
  try {
    await request(app).get(CONTENU).set(auth(session.token)).expect(200);
    await request(app).get(CONTENU).set(auth(projection.token)).expect(200);
  } finally {
    await couperDecouverte(false);
  }
});

test('projection révoquée : contenus refusés (403)', async () => {
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: null });
  await request(app).get(CONTENU).set(auth(projection.token)).expect(200);

  await revokeProjectionToken(db, ctx.game.id);
  const res = await request(app).get(CONTENU).set(auth(projection.token));
  assert.equal(res.status, 403, JSON.stringify(res.body));
});
