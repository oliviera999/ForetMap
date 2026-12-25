'use strict';

/**
 * Migration 424 : une photo créditée pour les espèces G&L SP0255 à SP0277, et les deux fiches en
 * double (SP0275, SP0276) archivées seulement là où leur jumelle active existe. Migration 425 : une
 * autre photo pour la chrysope (SP0267, adresse morte) et la daphnie (SP0268, photo peu lisible).
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert');
const { initSchema, queryAll, queryOne, withTransaction } = require('../../database');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', '..', 'migrations', '424_gl_species_photos_doublons.sql'),
  'utf8',
);
const instructions = SQL.replace(/^--.*$/gm, '')
  .split(/;\s*$/m)
  .map((s) => s.trim())
  .filter(Boolean);

before(async () => {
  await initSchema();
});

test('SP0255 à SP0277, hors doublons : photo https, auteur et licence', async () => {
  // Quatre chiffres seulement : une fiche laissée par la suite de code (« SP027450 », tirée de
  // l'horloge) se range, comme texte, entre SP0255 et SP0277.
  const rows = await queryAll(
    `SELECT species_code, photo_url, photo_credit, photo_licence, photo_licence_url
       FROM gl_species
      WHERE species_code BETWEEN 'SP0255' AND 'SP0277'
        AND species_code REGEXP '^SP[0-9]{4}$'
        AND species_code NOT IN ('SP0275', 'SP0276')
      ORDER BY species_code`,
  );
  assert.strictEqual(rows.length, 21);
  for (const row of rows) {
    assert.match(
      String(row.photo_url),
      /^https:\/\/(upload\.wikimedia\.org|inaturalist-open-data\.s3\.amazonaws\.com)\//,
      row.species_code,
    );
    assert.ok(row.photo_credit && !row.photo_credit.includes('@'), row.species_code);
    assert.ok(row.photo_licence, row.species_code);
    if (row.photo_licence !== 'Public domain') {
      assert.match(row.photo_licence_url, /^https:\/\/creativecommons\.org\//, row.species_code);
    }
  }
});

test('rejouée : photo posée à la main gardée, doublon archivé seulement avec sa jumelle', async () => {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      const statut = async (code) =>
        (await tx.queryOne('SELECT statut FROM gl_species WHERE species_code = ?', [code]))?.statut;
      const rejouer = async () => {
        for (const sql of instructions) await tx.execute(sql, []);
      };
      await tx.execute("UPDATE gl_species SET photo_url = ? WHERE species_code = 'SP0255'", [
        'https://exemple.org/merle.jpg',
      ]);
      await tx.execute(
        "UPDATE gl_species SET statut = 'actif' WHERE species_code IN ('SP0275', 'SP0276')",
        [],
      );
      await tx.execute("DELETE FROM gl_species WHERE species_code IN ('SP0092', 'SP0094')", []);
      await rejouer();
      assert.strictEqual(await statut('SP0275'), 'actif', 'sans jumelle, la fiche reste');
      const merle = await tx.queryOne(
        "SELECT photo_url FROM gl_species WHERE species_code = 'SP0255'",
        [],
      );
      assert.strictEqual(merle.photo_url, 'https://exemple.org/merle.jpg');
      await tx.execute(
        `INSERT INTO gl_species
           (species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at)
         VALUES ('SP0092', 'foret_caducifoliee', 'flore', 'Jacinthe des bois',
                 'Hyacinthoides non-scripta', 'actif', NOW(), NOW())`,
        [],
      );
      await rejouer();
      await rejouer();
      assert.strictEqual(await statut('SP0275'), 'inactif');
      assert.strictEqual(await statut('SP0092'), 'actif');
      assert.strictEqual(await statut('SP0276'), 'actif', 'sa jumelle SP0094 manque encore');
      await tx.execute(
        `INSERT INTO gl_species
           (species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at)
         VALUES ('SP0094', 'foret_caducifoliee', 'flore', 'Muguet', 'Convallaria majalis',
                 'actif', NOW(), NOW())`,
        [],
      );
      await rejouer();
      assert.strictEqual(await statut('SP0276'), 'inactif');
      throw annuler;
    }),
    (err) => err === annuler,
  );
  const row = await queryOne("SELECT photo_url FROM gl_species WHERE species_code = 'SP0255'");
  assert.match(row.photo_url, /wikimedia/, 'la transaction a tout rendu');
});

test('425 : chrysope et daphnie changent de photo, sauf si une autre a été posée à la main', async () => {
  const instructions425 = fs
    .readFileSync(
      path.join(__dirname, '..', '..', 'migrations', '425_gl_species_photos_chrysope_daphnie.sql'),
      'utf8',
    )
    .replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  assert.strictEqual(instructions425.length, 2);
  const lire = `SELECT photo_url, photo_credit, photo_licence FROM gl_species
                 WHERE species_code IN ('SP0267', 'SP0268') ORDER BY species_code`;
  const [chrysope, daphnie] = await queryAll(lire);
  assert.match(chrysope.photo_url, /photos\/416294006\//);
  assert.match(chrysope.photo_credit, /Margit Kildevang/);
  assert.match(daphnie.photo_url, /photos\/82030856\//);
  assert.match(daphnie.photo_credit, /Ivan Sinkov/);
  assert.strictEqual(daphnie.photo_licence, 'CC BY 4.0');
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      const aLaMain = 'https://exemple.org/photo.jpg';
      await tx.execute(
        "UPDATE gl_species SET photo_url = ? WHERE species_code IN ('SP0267', 'SP0268')",
        [aLaMain],
      );
      for (const sql of instructions425) await tx.execute(sql, []);
      for (const row of await tx.queryAll(lire, [])) assert.strictEqual(row.photo_url, aLaMain);
      throw annuler;
    }),
    (err) => err === annuler,
  );
});
