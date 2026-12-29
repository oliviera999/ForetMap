'use strict';

/**
 * Migration 443 (liens trophiques communs) : rejouable, sans écraser un lien ni une source déjà
 * saisis. Tout se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');

const INSTRUCTIONS = splitSqlStatements(
  fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '443_liens_trophiques_communs.sql'),
    'utf8',
  ),
).filter((s) => !/^SET NAMES/i.test(s.trim()));

const ESPECES = [
  'Accipiter nisus',
  'Turdus merula',
  'Hedera helix',
  'Vulpes vulpes',
  'Hirundo rustica',
  'Aphididae',
  'Glomus sp.',
  'Thymus vulgaris',
  'Plantago lanceolata',
];

before(() => initSchema());

async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await faire(tx, async () => {
        let n = 0;
        for (const sql of INSTRUCTIONS) n += (await tx.execute(sql))?.affectedRows || 0;
        return n;
      });
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

const MARQUES = ESPECES.map(() => '?').join(', ');
const LIENS_FM = `SELECT f.scientific_name AS de, t.scientific_name AS vers, i.interaction_type AS type_lien,
         i.evidence_level, i.source_ref
    FROM species_interactions i
    JOIN plants f ON f.id = i.from_plant_id
    JOIN plants t ON t.id = i.to_plant_id
   WHERE f.scientific_name IN (${MARQUES}) AND t.scientific_name IN (${MARQUES})
     AND CONCAT(f.scientific_name, '>', t.scientific_name) IN
       ('Accipiter nisus>Turdus merula', 'Turdus merula>Hedera helix', 'Vulpes vulpes>Turdus merula', 'Hirundo rustica>Aphididae',
        'Glomus sp.>Thymus vulgaris', 'Glomus sp.>Plantago lanceolata')
   ORDER BY de, vers`;

test('ForetMap : six liens sourcés, et le second passage n’ajoute rien', async () => {
  await dansUneTransactionAnnulee(async (tx, jouer) => {
    for (const nom of ESPECES) {
      const existe = await tx.queryOne('SELECT id FROM plants WHERE scientific_name = ?', [nom]);
      if (!existe) {
        await tx.execute('INSERT INTO plants (name, scientific_name) VALUES (?, ?)', [nom, nom]);
      }
    }
    await jouer();
    const liens = await tx.queryAll(LIENS_FM, [...ESPECES, ...ESPECES]);
    assert.deepEqual(
      liens.map((l) => `${l.de} ${l.type_lien} ${l.vers}`),
      [
        'Accipiter nisus predation Turdus merula',
        'Glomus sp. symbiose Plantago lanceolata',
        'Glomus sp. symbiose Thymus vulgaris',
        'Hirundo rustica predation Aphididae',
        'Turdus merula frugivorie Hedera helix',
        'Vulpes vulpes predation Turdus merula',
      ],
    );
    for (const l of liens) {
      assert.equal(l.evidence_level, 'bibliographie');
      assert.match(l.source_ref, /https:\/\//);
    }
    assert.equal(await jouer(), 0, 'second passage sans effet');
  });
});

test('G&L : la source manquante est remplie, une source saisie à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, jouer) => {
    // Base neuve : le bestiaire n'y est que si un autre test l'a importé.
    for (const [code, nom, latin] of [
      ['SP0255', 'Merle noir', 'Turdus merula'],
      ['SP0091', 'Lierre grimpant', 'Hedera helix'],
      ['SP0072', 'Renard roux', 'Vulpes vulpes'],
      ['SP0274', 'Pucerons', 'Aphididae'],
      ['SP0265', 'Plantain lancéolé', 'Plantago lanceolata'],
    ]) {
      await tx.execute(
        `INSERT IGNORE INTO gl_species (species_code, biome_slug, type, nom_commun, nom_scientifique, statut)
         VALUES (?, 'foret_caducifoliee', 'faune', ?, ?, 'actif')`,
        [code, nom, latin],
      );
    }
    const id = async (code) =>
      (await tx.queryOne('SELECT id FROM gl_species WHERE species_code = ?', [code]))?.id;
    const [merle, lierre, renard, puceron, plantain] = await Promise.all(
      ['SP0255', 'SP0091', 'SP0072', 'SP0274', 'SP0265'].map(id),
    );
    const poser = (de, vers, type, source) =>
      tx.execute(
        `INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, source_ref)
         VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE source_ref = VALUES(source_ref)`,
        [de, vers, type, source],
      );
    const source = async (de, vers) =>
      (
        await tx.queryOne(
          'SELECT source_ref FROM gl_species_interactions WHERE from_species_id = ? AND to_species_id = ?',
          [de, vers],
        )
      )?.source_ref;
    await poser(merle, lierre, 'frugivorie', null);
    await poser(renard, merle, 'predation', 'Source du prof');
    await jouer();
    assert.match(await source(merle, lierre), /Kucherenko 2024/);
    assert.equal(await source(renard, merle), 'Source du prof');
    assert.match(await source(puceron, plantain), /Blackman/);
    assert.equal(await jouer(), 0, 'second passage sans effet');
  });
});
