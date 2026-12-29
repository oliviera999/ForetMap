'use strict';

/** Prompts MCP (lot F) et note de mémoire stable semée de façon idempotente. */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./helpers/mcpFixtures');
const { initSchema, queryAll } = require('../database');

fx.enableMcpEnv();

const { app } = require('../server');
const { PROMPTS, STABLE_NOTES, resetSeedForTests, seedStableNotes } = require('../lib/mcp/prompts');

let token;

test.before(async () => {
  await initSchema();
  const admin = await fx.createAccount('admin');
  token = (await fx.obtainTokens(app, admin)).access_token;
});

test.after(() => fx.cleanupAccounts());

test('prompts/list expose les neuf parcours', async () => {
  const res = await fx.rpc(app, token, 'prompts/list');
  assert.equal(res.status, 200);
  const names = res.body.result.prompts.map((p) => p.name).sort();
  assert.deepEqual(names, PROMPTS.map((p) => p.name).sort());
  assert.equal(names.length, 9);
  assert.ok(names.includes('diagnostiquer_partie_gl'));
});

test('prompts/get diagnostiquer_partie_gl : enchaînement G&L, aucun nom d’élève, rien sans accord', async () => {
  const res = await fx.rpc(app, token, 'prompts/get', {
    name: 'diagnostiquer_partie_gl',
    arguments: { game_id: '42' },
  });
  assert.equal(res.status, 200);
  const text = res.body.result.messages[0].content.text;
  assert.match(text, /partie Gnomes & Licornes 42/);
  for (const step of [
    'gl_games action=list',
    'gl_game_state action=get',
    'gl_game_diagnostic action=get',
    'gl_game_journal action=list',
    'gl_rewards action=vitrine',
    'check=gl_marker_promises',
    'check=gl_tenir_zones',
    'check=gl_spells_legacy',
  ]) {
    assert.ok(text.includes(step), step);
  }
  assert.match(text, /sans classement/);
  assert.match(text, /SANS RIEN ÉCRIRE/);
  assert.match(text, /Aucun nom d’élève/);
});

test('prompts/get séance G&L : préparer et clore, rien sans accord', async () => {
  for (const [name, args, steps] of [
    [
      'preparer_seance_gl',
      { class_id: '7' },
      ['gl_seance action=avant class_id=7', 'gl_preparation action=creer_partie'],
    ],
    [
      'clore_seance_gl',
      { game_id: '42' },
      ['gl_seance action=demandes', 'gl_seance action=apres', 'SANS RETOUR'],
    ],
  ]) {
    const res = await fx.rpc(app, token, 'prompts/get', { name, arguments: args });
    assert.equal(res.status, 200);
    const text = res.body.result.messages[0].content.text;
    for (const step of steps) assert.ok(text.includes(step), `${name} : ${step}`);
    assert.match(text, /N’ÉCRIS RIEN sans accord/);
    assert.match(text, /[Aa]ucun nom/);
  }
});

test('prompts/get renvoie les étapes avec les arguments', async () => {
  const res = await fx.rpc(app, token, 'prompts/get', {
    name: 'bilan_taches_periode',
    arguments: { from: '2026-09-01', to: '2026-10-31' },
  });
  assert.equal(res.status, 200);
  const text = res.body.result.messages[0].content.text;
  assert.match(text, /2026-09-01/);
  assert.match(text, /foretmap_tasks action=stats/);
});

test('note stable semée une seule fois', async () => {
  resetSeedForTests();
  await seedStableNotes();
  resetSeedForTests();
  await seedStableNotes();
  const rows = await queryAll("SELECT id FROM mcp_memory WHERE scope = 'site' AND subject = ?", [
    STABLE_NOTES[0].subject,
  ]);
  assert.equal(rows.length, 1);
});
