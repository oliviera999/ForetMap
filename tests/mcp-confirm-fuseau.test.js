'use strict';

/**
 * Codes de confirmation du connecteur sous une base à l'heure locale (suite de l'audit du
 * 20/12/2026). `expires_at` est écrit en UTC par Node : comparé à `NOW()` sur un serveur à
 * UTC+1, un code de 10 minutes était « expiré » dès l'envoi, et le plafond de demandes en
 * attente n'en comptait aucune.
 */

require('./helpers/setup');
const { remettreFuseauDuServeur, verifierHeureLocale } = require('./helpers/fuseauBase');
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./helpers/mcpFixtures');
const { initSchema, queryOne, execute } = require('../database');
const {
  CONFIRM_TTL_MS,
  MAX_PENDING_PER_USER,
  ensureConfirmed,
  requestConfirmation,
} = require('../lib/mcp/confirm');

const TTL_MINUTES = CONFIRM_TTL_MS / 60_000;
const TOOL = 'foretmap_sql_execute';
const envoyes = [];

test.before(async () => {
  await initSchema();
  await verifierHeureLocale();
  fx.enableMcpEnv({ MCP_CONFIRM_REQUIRED: 'true' });
  requestConfirmation._sendEmail = async (payload) => {
    envoyes.push(payload);
    return true;
  };
});

test.after(async () => {
  delete requestConfirmation._sendEmail;
  await fx.cleanupAccounts();
  await remettreFuseauDuServeur();
});

/** Un compte par test : le plafond compte les demandes en attente du compte. */
async function nouvelAppelant() {
  const { id } = await fx.createAccount('admin');
  return { userId: id, userType: 'teacher' };
}

const appeler = (user, args) =>
  ensureConfirmed({ tool: TOOL, args, user, summary: 'fuseau', needsConfirm: true });

/** Demande faite il y a `minutes` : même écriture que `requestConfirmation` (Date → UTC). */
async function demandeIlYA(user, args, minutes) {
  const { response } = await appeler(user, args);
  const { code } = envoyes[envoyes.length - 1];
  if (minutes > 0) {
    await execute('UPDATE mcp_confirmations SET expires_at = ? WHERE id = ?', [
      new Date(Date.now() + (TTL_MINUTES - minutes) * 60_000),
      response.confirmation_id,
    ]);
  }
  return { ...args, confirmation_id: response.confirmation_id, confirmation_code: code };
}

async function statutDe(confirmationId) {
  const row = await queryOne('SELECT status FROM mcp_confirmations WHERE id = ?', [confirmationId]);
  return row.status;
}

for (const minutes of [0, TTL_MINUTES - 1]) {
  test(`code demandé il y a ${minutes} min : accepté une seule fois, base à UTC+1`, async () => {
    const user = await nouvelAppelant();
    const args = await demandeIlYA(user, { sql: `DELETE FROM t WHERE id = ${minutes}` }, minutes);
    const res = await appeler(user, args);
    assert.equal(res.proceed, true);
    assert.equal(res.confirmationId, args.confirmation_id);
    assert.equal(await statutDe(args.confirmation_id), 'consumed');
    await assert.rejects(appeler(user, args), { code: 'MCP_CONFIRM_CONSUMED' });
  });
}

test('code vraiment expiré : refusé et marqué expiré, base à UTC+1', async () => {
  const user = await nouvelAppelant();
  const args = await demandeIlYA(user, { sql: 'DELETE FROM t WHERE id = 1' }, TTL_MINUTES + 1);
  await assert.rejects(appeler(user, args), { code: 'MCP_CONFIRM_EXPIRED' });
  assert.equal(await statutDe(args.confirmation_id), 'expired');
});

test('plafond : la demande de trop est refusée sans e-mail, une place se libère à l’expiration', async () => {
  const user = await nouvelAppelant();
  const demandes = [];
  for (let i = 0; i < MAX_PENDING_PER_USER; i += 1) {
    demandes.push(await demandeIlYA(user, { sql: `DELETE FROM t WHERE id = ${i}` }, 0));
  }
  const avant = envoyes.length;
  await assert.rejects(appeler(user, { sql: 'DELETE FROM t WHERE id = 99' }), {
    code: 'MCP_CONFIRM_RATE',
  });
  assert.equal(envoyes.length, avant, 'aucun code envoyé au-delà du plafond');

  await execute('UPDATE mcp_confirmations SET expires_at = ? WHERE id = ?', [
    new Date(Date.now() - 60_000),
    demandes[0].confirmation_id,
  ]);
  const res = await appeler(user, { sql: 'DELETE FROM t WHERE id = 99' });
  assert.equal(res.response.confirmation_required, true);
});
