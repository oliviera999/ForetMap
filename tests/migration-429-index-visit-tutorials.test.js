'use strict';

/** Migration 429 : l'index de `visit_tutorials` prend la forme du dépôt, d'où qu'il parte. */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, queryAll, splitSqlStatements } = require('../database');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '429_index_visit_tutorials.sql'),
  'utf8',
);
const NOM = 'idx_visit_tutorials_active_sort';
const ATTENDU = ['map_id', 'is_active', 'sort_order'];

// Variables de session et PREPARE : toutes les instructions passent par la même connexion.
async function executer(instructions) {
  const conn = await pool.getConnection();
  try {
    for (const instruction of instructions) await conn.query(instruction);
  } finally {
    conn.release();
  }
}
const migrer = () => executer(splitSqlStatements(SQL));

async function colonnes() {
  const lignes = await queryAll(
    `SELECT COLUMN_NAME AS c FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visit_tutorials' AND INDEX_NAME = ?
      ORDER BY SEQ_IN_INDEX`,
    [NOM],
  );
  return lignes.map((l) => l.c);
}

before(async () => {
  await initSchema();
});
after(migrer);

test('429 : une base du dépôt a déjà le bon index, la migration ne change rien', async () => {
  assert.deepEqual(await colonnes(), ATTENDU);
  await migrer();
  assert.deepEqual(await colonnes(), ATTENDU);
});

test('429 : l’index de la prod (is_active, sort_order) est remplacé, deux passages', async () => {
  await executer([
    `ALTER TABLE visit_tutorials DROP INDEX ${NOM}, ADD INDEX ${NOM} (is_active, sort_order)`,
  ]);
  assert.deepEqual(await colonnes(), ['is_active', 'sort_order']);
  await migrer();
  await migrer();
  assert.deepEqual(await colonnes(), ATTENDU);
});

test('429 : un index absent est créé', async () => {
  await executer([`ALTER TABLE visit_tutorials DROP INDEX ${NOM}`]);
  await migrer();
  assert.deepEqual(await colonnes(), ATTENDU);
});
