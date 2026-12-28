'use strict';

/**
 * Migration 430 (constats du réseau trophique) : elle corrige la valeur d'origine, laisse une
 * retouche à la main, et un second passage ne change rien. Tout se joue dans une transaction
 * annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '430_reseau_trophique_constats.sql'),
  'utf8',
);
const INSTRUCTIONS = splitSqlStatements(SQL).filter((s) => !/^SET NAMES/i.test(s.trim()));

before(async () => {
  await initSchema();
});

async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      const rejouer = async () => {
        for (const instruction of INSTRUCTIONS) await tx.execute(instruction);
      };
      await faire(tx, rejouer);
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

async function fiche(tx, code, biome, champs) {
  await tx.execute('DELETE FROM gl_species WHERE species_code = ?', [code]);
  const cles = Object.keys(champs);
  await tx.execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, statut, created_at, updated_at, ${cles.join(', ')})
     VALUES (?, ?, 'flore', 'actif', NOW(), NOW(), ${cles.map(() => '?').join(', ')})`,
    [code, biome, ...cles.map((cle) => champs[cle])],
  );
}

test('430 : le dessin du lemming est remplacé, une photo posée à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    const photo = async () =>
      tx.queryOne("SELECT photo_url, photo_credit FROM gl_species WHERE species_code = 'SP0052'");
    const semer = (photoUrl) =>
      fiche(tx, 'SP0052', 'toundra', {
        nom_commun: 'Lemming',
        nom_scientifique: 'Dicrostonyx torquatus',
        photo_url: photoUrl,
      });
    await semer('https://upload.wikimedia.org/x/960px-Berglemming-drawing.jpg');
    await rejouer();
    assert.match((await photo()).photo_url, /inaturalist-open-data/);
    assert.ok((await photo()).photo_credit);
    await semer('https://exemple.test/photo-du-prof.jpg');
    await rejouer();
    assert.equal((await photo()).photo_url, 'https://exemple.test/photo-du-prof.jpg');
  });
});

test('430 : palétuvier noir et palétuvier blanc, sans retour au second passage', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await fiche(tx, 'SP0132', 'mangrove', {
      nom_commun: 'Palétuvier blanc',
      nom_scientifique: 'Avicennia germinans',
    });
    await fiche(tx, 'SP0133', 'mangrove', {
      nom_commun: 'Palétuvier noir',
      nom_scientifique: 'Laguncularia racemosa',
    });
    for (let passage = 0; passage < 2; passage += 1) {
      await rejouer();
      const noms = await tx.queryAll(
        "SELECT nom_commun FROM gl_species WHERE species_code IN ('SP0132', 'SP0133') ORDER BY species_code",
      );
      assert.deepEqual(
        noms.map((n) => n.nom_commun),
        ['Palétuvier noir', 'Palétuvier blanc'],
      );
    }
  });
});

test('430 : l’amadouvier entre une seule fois, comme décomposeur du hêtre et du bouleau', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await tx.execute(
      `INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('foret_caducifoliee', 'Forêt caducifoliée')`,
    );
    await fiche(tx, 'SP0084', 'foret_caducifoliee', { nom_commun: 'Hêtre commun' });
    await fiche(tx, 'SP0089', 'foret_caducifoliee', { nom_commun: 'Bouleau verruqueux' });
    await rejouer();
    await rejouer();
    const liens = await tx.queryAll(
      `SELECT t.species_code AS vers, i.interaction_type AS type, i.source_ref AS source
         FROM gl_species_interactions i
         JOIN gl_species f ON f.id = i.from_species_id AND f.species_code = 'SP0278'
         JOIN gl_species t ON t.id = i.to_species_id
        ORDER BY t.species_code`,
    );
    assert.deepEqual(
      liens.map((l) => `${l.vers} ${l.type}`),
      ['SP0084 decomposition', 'SP0089 decomposition'],
    );
    assert.ok(liens.every((l) => /https:/.test(l.source)));
  });
});

test('430 : une hypothèse documentée change de preuve, une observation du terrain ne bouge pas', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    const plante = async (nom) => {
      const { insertId } = await tx.execute("INSERT INTO plants (name, emoji) VALUES (?, '🌱')", [
        nom,
      ]);
      return insertId;
    };
    const vache = await plante('Vache');
    const canne = await plante('Canne de Provence');
    const semer = async (preuve, source) => {
      await tx.execute('DELETE FROM species_interactions WHERE from_plant_id = ?', [vache]);
      await tx.execute(
        `INSERT INTO species_interactions
           (from_plant_id, to_plant_id, interaction_type, evidence_level, source_ref)
         VALUES (?, ?, 'herbivorie', ?, ?)`,
        [vache, canne, preuve, source],
      );
      await rejouer();
      return tx.queryOne(
        'SELECT evidence_level AS preuve, source_ref AS source FROM species_interactions WHERE from_plant_id = ?',
        [vache],
      );
    };
    const documentee = await semer('hypothese', 'Ajout audit 01/10/2026 — référence à compléter');
    assert.equal(documentee.preuve, 'bibliographie');
    assert.match(documentee.source, /feedipedia/);
    const vue = await semer('observe_site', 'Vu par la classe');
    assert.deepEqual({ ...vue }, { preuve: 'observe_site', source: 'Vu par la classe' });
  });
});
