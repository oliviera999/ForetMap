'use strict';

/**
 * Audit G&L du 30/11/2026, constat S6 (lot 13) : une partie « Tenir à deux » en pause garde les
 * garde-fous du Marché. Le middleware cherchait la seule partie `live` ; en pause, il n'en
 * trouvait aucune et laissait tout passer (Marché coupé, élève en retrait…).
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const auth = (p) => ({ Authorization: `Bearer ${p.token}` });

before(async () => {
  await initSchema();
});

test('S6 : partie en pause avec `marche: false` → 403 MARCHE_FERME', async () => {
  const ctx = await createTenirGame({
    stamp: `${Date.now()}-ferme`,
    status: 'paused',
    overrides: { marche: false },
  });
  const res = await request(app).get('/api/gl/market/annonces').set(auth(ctx.players[0]));
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.code, 'MARCHE_FERME');
  const post = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(ctx.players[0]))
    .send({ type: 'cherche', cherche: { gemmes: 1 } });
  assert.equal(post.status, 403, JSON.stringify(post.body));
  assert.equal(post.body.code, 'MARCHE_FERME');
});

test('S6 : partie en pause, élève en retrait → 403 MARCHE_RETRAIT', async () => {
  const ctx = await createTenirGame({ stamp: `${Date.now()}-retrait`, status: 'paused' });
  const p = ctx.players[1];
  await execute(
    'INSERT INTO gl_game_retraits (game_id, player_id, motif, entree_at) VALUES (?, ?, NULL, NOW())',
    [ctx.game.id, p.id],
  );
  const res = await request(app).get('/api/gl/market/annonces').set(auth(p));
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.code, 'MARCHE_RETRAIT');
  // Un camarade qui n'est pas en retrait lit toujours le Marché.
  const ok = await request(app).get('/api/gl/market/annonces').set(auth(ctx.players[0]));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});
