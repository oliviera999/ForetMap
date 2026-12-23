'use strict';

/**
 * Purge des nonces et des tickets LTI sous une base à l'heure locale (audit du 20/12/2026,
 * B21). `expires_at` est écrit en UTC (`timezone: 'Z'`) : comparé à `NOW()` sur un serveur
 * à UTC+1, un nonce de dix minutes paraissait expiré, était purgé à l'appel suivant et
 * redevenait rejouable. Toutes les connexions de ce fichier sont mises à +01:00.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { pool, initSchema, queryOne, execute } = require('../database');

// Posé avant la première connexion : l'instruction passe en tête de file de chacune.
pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+01:00'"));

const { rememberNonce } = require('../lib/lti/oidc');
const { consumeTicket } = require('../lib/lti/session');

const uniq = (prefix) => `${prefix}-${crypto.randomUUID()}`;

before(async () => {
  await initSchema();
  const { ecart } = await queryOne('SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS ecart');
  assert.equal(Number(ecart), 60, 'connexions du pool à +01:00');
});

test('nonce : consommé une fois, refusé la deuxième, même quand la base est à UTC+1', async () => {
  const nonce = uniq('nonce');
  assert.equal(await rememberNonce(nonce), true);
  assert.equal(await rememberNonce(nonce), false, 'un nonce encore valable n’est pas purgé');
});

test('ticket d’arrivée : consommé une fois, refusé la deuxième, même quand la base est à UTC+1', async () => {
  const claims = { jti: uniq('ticket'), exp: Math.floor(Date.now() / 1000) + 120 };
  await consumeTicket(claims);
  await assert.rejects(consumeTicket(claims), { status: 401, code: 'LTI_TICKET_USED' });
});

test('nonce : une entrée vraiment expirée est purgée', async () => {
  const vieux = uniq('nonce-vieux');
  await execute('INSERT INTO lti_nonces (nonce, expires_at) VALUES (?, ?)', [
    vieux,
    new Date(Date.now() - 60_000),
  ]);
  await rememberNonce(uniq('nonce'));
  assert.equal(await queryOne('SELECT nonce FROM lti_nonces WHERE nonce = ?', [vieux]), undefined);
});
