'use strict';

/**
 * Résumé d'« Allez » (`ep-IV-08`) : « les pages », et non plus « les feuillets ». Une base neuve n'a
 * pas cette page : elle est posée dans une transaction annulée. Le fichier se cherche par son
 * suffixe, son numéro peut changer à la fusion.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, splitSqlStatements } = require('../database');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs.readdirSync(DIR).filter((f) => /^\d+_gl_resume_allez_pages\.sql$/.test(f))[0];
const AVANT =
  'Sélène récapitule : va au nord, regarde et nomme, sauve les feuillets, partage. Et elle prévient : la route ne finit pas où tu crois.';

before(async () => {
  await initSchema();
});

test('l’ancien résumé seul change, une fois ; le texte de Sélène ne bouge pas', async () => {
  const conn = await pool.getConnection();
  const jouer = async () => {
    let changees = 0;
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
      const [res] = await conn.query(stmt);
      changees += Number(res.changedRows || 0);
    }
    return changees;
  };
  const poser = async (resume) => {
    await conn.query("DELETE FROM gl_lore_feuillets WHERE feuillet_code = 'ep-IV-08'");
    await conn.query(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, texte, texte_accessible, statut, created_at, updated_at)
       VALUES ('ep-IV-08', 'feuillet', 'Allez', 'Voilà.', ?, 'actif', NOW(), NOW())`,
      [resume],
    );
  };
  const lire = async () => {
    const [rows] = await conn.query(
      "SELECT texte, texte_accessible AS resume FROM gl_lore_feuillets WHERE feuillet_code = 'ep-IV-08'",
    );
    return { ...rows[0] };
  };
  try {
    await conn.beginTransaction();
    await poser(AVANT);
    assert.equal(await jouer(), 1);
    assert.deepEqual(await lire(), {
      texte: 'Voilà.',
      resume: AVANT.replace('les feuillets', 'les pages'),
    });
    assert.equal(await jouer(), 0, 'second passage sans effet');
    await poser('Retouché.');
    assert.equal(await jouer(), 0);
    assert.equal((await lire()).resume, 'Retouché.');
  } finally {
    await conn.rollback();
    conn.release();
  }
});
