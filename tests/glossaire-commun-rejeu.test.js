'use strict';

/**
 * Migration `437_glossaire_commun_uicn` : mécanique de rejeu.
 *
 * Une base de test fraîche ne porte presque rien des deux glossaires : ce test pose donc
 * l'ancienne forme des 96 termes communs (`data/glossaire-commun/termes.json`) et des deux
 * doublons G&L, joue la migration deux fois, puis restaure tout.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, queryAll, splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const SQL = fs.readFileSync(path.join(ROOT, 'migrations', '437_glossaire_commun_uicn.sql'), 'utf8');
const { termes } = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'glossaire-commun', 'termes.json'), 'utf8'),
);

const TABLES = { foretmap: 'glossary_terms', gl: 'gl_glossary_terms' };
const RETOUCHE = 'Définition retouchée par un prof.';
/** Terme retouché « dans l'application » avant la migration. */
const TERME_RETOUCHE = 'reptile';
const restore = [];

async function jouer() {
  let affected = 0;
  for (const stmt of splitSqlStatements(SQL)) {
    affected += (await execute(stmt))?.affectedRows || 0;
  }
  return affected;
}

async function poserTerme(table, code, terme, niveau, definition, variantes = null) {
  const row = await queryOne(`SELECT * FROM ${table} WHERE glossary_code = ?`, [code]);
  if (row) {
    restore.push(() =>
      execute(
        `UPDATE ${table} SET terme = ?, niveau = ?, definition_courte = ?, variantes = ?, statut = ?
          WHERE glossary_code = ?`,
        [row.terme, row.niveau, row.definition_courte, row.variantes, row.statut, code],
      ),
    );
    await execute(
      `UPDATE ${table} SET terme = ?, niveau = ?, definition_courte = ?, variantes = ?, statut = 'actif'
        WHERE glossary_code = ?`,
      [terme, niveau, definition, variantes, code],
    );
    return;
  }
  await execute(
    `INSERT INTO ${table} (glossary_code, terme, categorie, niveau, definition_courte, variantes)
     VALUES (?, ?, 'ecologie', ?, ?, ?)`,
    [code, terme, niveau, definition, variantes],
  );
  restore.push(() => execute(`DELETE FROM ${table} WHERE glossary_code = ?`, [code]));
}

const liensDe = (ref) =>
  queryAll(
    `SELECT question_code FROM gl_resource_question_links
      WHERE resource_type = 'glossary' AND resource_ref = ? AND question_code LIKE 'TEST431%'
      ORDER BY question_code`,
    [ref],
  ).then((rows) => rows.map((r) => r.question_code));

before(async () => {
  await initSchema();
  const liens = await queryAll(
    `SELECT id, resource_ref FROM gl_resource_question_links
      WHERE resource_type = 'glossary' AND resource_ref IN ('GL9001', 'GL9005')`,
  );
  for (const t of termes) {
    for (const [cle, table] of Object.entries(TABLES)) {
      const variantes = t[cle].code === 'GL0063' ? 'décomposeurs, détritivores' : null;
      const def = cle === 'gl' && t.terme === TERME_RETOUCHE ? RETOUCHE : t[cle].definition;
      await poserTerme(table, t[cle].code, t.terme, t[cle].niveau, def, variantes);
    }
  }
  await poserTerme('gl_glossary_terms', 'GL9001', 'décomposeur', 'base', 'Doublon.');
  await poserTerme('gl_glossary_terms', 'GL9005', 'réseau trophique', 'base', 'Doublon.');
  for (const [ref, code] of [
    ['GL9001', 'TEST431A'],
    ['GL0063', 'TEST431A'],
    ['GL9001', 'TEST431B'],
    ['GL9005', 'TEST431C'],
  ]) {
    await execute(
      `INSERT INTO gl_resource_question_links
         (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status)
       VALUES ('qcm', 'glossary', ?, ?, 0, 1, 'manual', 'approved')`,
      [ref, code],
    );
  }
  restore.push(async () => {
    await execute(
      "DELETE FROM gl_resource_question_links WHERE question_code LIKE 'TEST431%' AND resource_type = 'glossary'",
    );
    for (const l of liens) {
      await execute('UPDATE gl_resource_question_links SET resource_ref = ? WHERE id = ?', [
        l.resource_ref,
        l.id,
      ]);
    }
  });
});

after(async () => {
  for (const fn of restore.reverse()) await fn();
});

test('les deux passages : tout est harmonisé, puis plus rien ne bouge', async () => {
  assert.ok((await jouer()) > 150);
  assert.equal(await jouer(), 0, 'second passage sans effet');

  for (const t of termes) {
    for (const [cle, table] of Object.entries(TABLES)) {
      const row = await queryOne(
        `SELECT niveau, definition_courte FROM ${table} WHERE glossary_code = ?`,
        [t[cle].code],
      );
      assert.equal(row.niveau, t.commun.niveau, `${table} ${t.terme} : niveau`);
      const attendu = cle === 'gl' && t.terme === TERME_RETOUCHE ? RETOUCHE : t.commun.definition;
      assert.equal(row.definition_courte, attendu, `${table} ${t.terme} : définition`);
    }
  }
});

test('les doublons G&L sont retirés sans perdre une question', async () => {
  const rows = await queryAll(
    "SELECT glossary_code, statut FROM gl_glossary_terms WHERE glossary_code IN ('GL0063','GL0226','GL9001','GL9005') ORDER BY glossary_code",
  );
  assert.deepEqual(
    rows.map((r) => `${r.glossary_code} ${r.statut}`),
    ['GL0063 actif', 'GL0226 actif', 'GL9001 inactif', 'GL9005 inactif'],
  );
  assert.deepEqual(await liensDe('GL0063'), ['TEST431A', 'TEST431B']);
  assert.deepEqual(await liensDe('GL0226'), ['TEST431C']);
  assert.deepEqual(await liensDe('GL9001'), []);
  assert.deepEqual(await liensDe('GL9005'), []);
  const { variantes } = await queryOne(
    "SELECT variantes FROM gl_glossary_terms WHERE glossary_code = 'GL0063'",
  );
  assert.equal(variantes, 'décomposeurs');
});
