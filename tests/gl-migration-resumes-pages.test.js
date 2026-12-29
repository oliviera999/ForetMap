'use strict';

/**
 * Trois résumés « Lire en plus simple » disent « les pages », et non plus « les feuillets ». Une base
 * neuve n'a pas ces pages : elles sont posées dans une transaction annulée. Le fichier se cherche par
 * son suffixe, son numéro peut changer à la fusion.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, splitSqlStatements } = require('../database');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs.readdirSync(DIR).find((f) => /^\d+_gl_resumes_disent_pages\.sql$/.test(f));
const AVANT = {
  'ep-III-06':
    "Plus on avance vers le pôle, plus les feuillets s'effacent. Au bout, il ne restera presque rien de Sélène : trois mots, et une phrase qu'elle n'a pas pu finir.",
  'ep-IV-04':
    "La route va toujours vers le nord, en quatre pays, en suivant l'étoile fixe. À chaque étape : regarde une chose vivante et dis son nom, ramasse et lis les feuillets, partage tes gemmes, et ne t'arrête pas trop longtemps.",
  'ep-IV-08':
    'Sélène récapitule : va au nord, regarde et nomme, sauve les feuillets, partage. Et elle prévient : la route ne finit pas où tu crois.',
};
const CODES = Object.keys(AVANT);

before(async () => {
  await initSchema();
});

test('les trois anciens résumés seuls changent, une fois ; le texte de Sélène ne bouge pas', async () => {
  const conn = await pool.getConnection();
  const jouer = async () => {
    let changees = 0;
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
      const [res] = await conn.query(stmt);
      changees += Number(res.changedRows || 0);
    }
    return changees;
  };
  const poser = async (resumes) => {
    await conn.query('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?)', [CODES]);
    for (const code of CODES) {
      await conn.query(
        `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, texte, texte_accessible, statut, created_at, updated_at)
         VALUES (?, 'feuillet', 'Une page', 'Voilà.', ?, 'actif', NOW(), NOW())`,
        [code, resumes[code]],
      );
    }
  };
  const lire = async () => {
    const [rows] = await conn.query(
      'SELECT feuillet_code AS code, texte, texte_accessible AS resume FROM gl_lore_feuillets WHERE feuillet_code IN (?)',
      [CODES],
    );
    assert.ok(rows.every((r) => r.texte === 'Voilà.'));
    return Object.fromEntries(rows.map((r) => [r.code, r.resume]));
  };
  const attendu = Object.fromEntries(
    CODES.map((c) => [c, AVANT[c].replace('les feuillets', 'les pages')]),
  );
  const retouches = Object.fromEntries(CODES.map((c) => [c, `${AVANT[c]} Retouché.`]));
  try {
    await conn.beginTransaction();
    await poser(AVANT);
    assert.equal(await jouer(), 3);
    assert.deepEqual(await lire(), attendu);
    assert.equal(await jouer(), 0, 'second passage sans effet');
    await poser(retouches);
    assert.equal(await jouer(), 0);
    assert.deepEqual(await lire(), retouches);
  } finally {
    await conn.rollback();
    conn.release();
  }
});
