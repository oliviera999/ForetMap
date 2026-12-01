'use strict';

/**
 * Audit G&L du 30/11/2026, constat S8 (lot 13) : une annonce à laquelle deux élèves répondent
 * passe `conclue` quel que soit l'échange qui aboutit. Avant, seule la première réponse était
 * liée (`gl_market_annonces.trade_id`) : l'échange du second répondant concluait sans fermer
 * l'annonce. Désormais l'échange ouvert depuis une annonce porte `annonce_id` (migration 401).
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

let ctx;
const auth = (p) => ({ Authorization: `Bearer ${p.token}` });

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  for (const p of ctx.players.slice(0, 3)) await setPlayerBourses(p.id, 3, 3);
});

test('S8 : annonce satisfaite par le second répondant → statut `conclue`', async () => {
  const [auteur, premier, second] = ctx.players;
  const created = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'propose', offre: { gemmes: 1 }, cherche: { gemmes: 1 } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const annonceId = created.body.id;

  const t1 = await request(app)
    .post(`/api/gl/market/annonces/${annonceId}/repondre`)
    .set(auth(premier));
  assert.equal(t1.status, 201, JSON.stringify(t1.body));
  const t2 = await request(app)
    .post(`/api/gl/market/annonces/${annonceId}/repondre`)
    .set(auth(second));
  assert.equal(t2.status, 201, JSON.stringify(t2.body));
  assert.notEqual(t2.body.id, t1.body.id, 'deux échanges distincts');

  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t2.body.id]);
  assert.equal(Number(lien.annonce_id), annonceId, 'l’échange porte son annonce');

  for (const p of [auteur, second]) {
    const acc = await request(app)
      .patch(`/api/gl/market/trades/${t2.body.id}/accept`)
      .set(auth(p))
      .send({ accepted: true });
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
  }
  const annonce = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [annonceId]);
  assert.equal(annonce.statut, 'conclue');
});
