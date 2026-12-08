'use strict';

/**
 * « Tenir à deux » — S13, reprise (audit G&L du 01/12/2026, lot E, migration 403) : depuis #804,
 * un `vitality_change` d'une partie « Tenir » est écrit privé (`private: true`,
 * `publicKeys: ['healthDelta', 'powerDelta']`). Les évènements écrits avant restaient publics :
 * un élève d'une autre équipe y lisait les soldes (`results`) et le motif (`reason`). La
 * migration 403 les marque privés ; elle laisse intacts ceux du jeu classique et se rejoue sans
 * effet. Fixtures anonymes. Tests BDD partagée : exécution séquentielle.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, splitSqlStatements } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
const MIGRATION_FILE = fs.readdirSync(MIGRATIONS_DIR).find((f) => /^403_.*\.sql$/.test(f));

const ANCIEN = {
  healthDelta: 0,
  powerDelta: 1,
  reason: 'motif d’avant la correction',
  results: [{ playerId: 1, healthPoints: 2, powerPoints: 5 }],
};

let tenir;
let classique;
let evtTenir;
let evtClassique;

async function runMigration() {
  assert.ok(MIGRATION_FILE, 'migration 403 présente');
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, MIGRATION_FILE), 'utf8');
  for (const stmt of splitSqlStatements(sql)) await execute(stmt);
}

async function insertAncien(gameId, teamId) {
  const r = await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'mj', 'mj', 'vitality_change', ?, NOW())`,
    [gameId, teamId, JSON.stringify(ANCIEN)],
  );
  return Number(r.insertId);
}

async function payloadOf(id) {
  const row = await queryOne('SELECT payload_json FROM gl_game_events WHERE id = ?', [id]);
  return typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : row.payload_json;
}

before(async () => {
  await initSchema();
  const stamp = Date.now();
  tenir = await createTenirGame({ stamp });
  classique = await createTenirGame({ stamp: stamp + 1 });
  await execute('UPDATE gl_games SET tenir_profil = NULL WHERE id = ?', [classique.game.id]);
  evtTenir = await insertAncien(tenir.game.id, tenir.teams[0].id);
  evtClassique = await insertAncien(classique.game.id, classique.teams[0].id);
});

test('S13 reprise : un ancien `vitality_change` « Tenir » devient privé, le jeu classique reste intact, le rejeu ne change rien', async () => {
  await runMigration();
  const apres = await payloadOf(evtTenir);
  assert.equal(apres.private, true, 'marqué privé (booléen JSON)');
  assert.deepEqual(apres.publicKeys, ['healthDelta', 'powerDelta']);
  assert.deepEqual(apres.results, ANCIEN.results, 'les soldes restent en base pour le prof');
  assert.equal(apres.reason, ANCIEN.reason);

  assert.deepEqual(await payloadOf(evtClassique), ANCIEN, 'jeu classique : payload inchangé');

  await runMigration();
  assert.deepEqual(await payloadOf(evtTenir), apres, 'second passage : même résultat');
  assert.deepEqual(await payloadOf(evtClassique), ANCIEN);
});

test('S13 reprise : le journal d’un élève d’une autre équipe ne sert plus `results` ni `reason`', async () => {
  const autre = tenir.players.find((p) => p.teamId !== Number(tenir.teams[0].id));
  const res = await request(app)
    .get(`/api/gl/journal/games/${tenir.game.id}`)
    .set('Authorization', `Bearer ${autre.token}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const evt = res.body.events.find((e) => Number(e.id) === evtTenir);
  assert.ok(evt, 'évènement servi');
  assert.equal(evt.payload.results, undefined, 'aucun solde d’élève');
  assert.equal(evt.payload.reason, undefined, 'aucun motif');
  assert.equal(evt.payload.powerDelta, 1, 'le delta reste public');

  const prof = await request(app)
    .get(`/api/gl/journal/games/${tenir.game.id}`)
    .set('Authorization', `Bearer ${tenir.adminToken}`);
  assert.equal(prof.status, 200, JSON.stringify(prof.body));
  const vuProf = prof.body.events.find((e) => Number(e.id) === evtTenir);
  assert.deepEqual(vuProf.payload.results, ANCIEN.results, 'le prof relit les soldes');
});
