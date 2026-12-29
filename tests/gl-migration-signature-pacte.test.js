'use strict';

/**
 * `DEC-204` : « Le pacte du seuil » est signé de Sélène sur une base neuve ; un second passage ne
 * change rien et une signature retouchée depuis reste. Rejeu dans une transaction annulée. Le
 * fichier se cherche par son suffixe : son numéro peut changer à la fusion.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, queryOne, splitSqlStatements } = require('../database');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs
  .readdirSync(DIR)
  .filter((f) => /^\d+_gl_signature_pacte_du_seuil\.sql$/.test(f))[0];

async function jouer(conn) {
  let changees = 0;
  for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
    const [res] = await conn.query(stmt);
    changees += Number(res.changedRows || 0);
  }
  return changees;
}

before(async () => {
  await initSchema();
});

test('base neuve : « Le pacte du seuil » est signé « — S. »', async () => {
  const page = await queryOne(
    "SELECT titre, signature FROM gl_lore_feuillets WHERE feuillet_code = 'GL2P-01'",
  );
  assert.deepEqual({ ...page }, { titre: 'Le pacte du seuil', signature: '— S.' });
  const autres = await queryOne(
    `SELECT COUNT(*) AS c FROM gl_lore_feuillets
      WHERE feuillet_code IN ('GL2P-02', 'GL2P-03') AND signature LIKE 'Sélène, forme %'`,
  );
  assert.equal(Number(autres.c), 2, 'les deux autres signatures ne bougent pas');
});

test('rejouée : l’ancienne valeur seule change, une fois', async () => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const poser = (signature) =>
      conn.query("UPDATE gl_lore_feuillets SET signature = ? WHERE feuillet_code = 'GL2P-01'", [
        signature,
      ]);
    const lire = async () => {
      const [rows] = await conn.query(
        "SELECT signature FROM gl_lore_feuillets WHERE feuillet_code = 'GL2P-01'",
      );
      return rows[0].signature;
    };
    await poser('le passeur');
    assert.equal(await jouer(conn), 1);
    assert.equal(await lire(), '— S.');
    assert.equal(await jouer(conn), 0, 'second passage sans effet');
    await poser('Retouchée');
    assert.equal(await jouer(conn), 0);
    assert.equal(await lire(), 'Retouchée');
  } finally {
    await conn.rollback();
    conn.release();
  }
});
