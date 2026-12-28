'use strict';

/** Migration 427 : un second passage ne change rien, une phrase écrite à la main n'est pas écrasée. */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, execute, queryOne, queryAll, splitSqlStatements } = require('../database');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '427_gl_reseau_trophique.sql'),
  'utf8',
);
const semees = [];
let vautour = 0;
let liensAvant = [];

async function rejouer() {
  for (const instruction of splitSqlStatements(SQL)) {
    if (/ALTER TABLE/.test(instruction)) continue;
    await execute(instruction);
  }
}

before(async () => {
  await initSchema();
  liensAvant = await queryAll('SELECT * FROM gl_species_interactions');
  const deja = await queryOne("SELECT id FROM gl_species WHERE species_code = 'SP0107'");
  if (deja) vautour = Number(deja.id);
  else {
    const cree = await execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
       VALUES ('SP0107', 'savane', 'faune', 'Vautour africain', 'actif', NOW(), NOW())`,
    );
    vautour = Number(cree.insertId);
    semees.push(vautour);
  }
});

// Rejouer la migration écrit dans la base partagée : ses liens repartent, les anciens sont remis.
after(async () => {
  await execute('DELETE FROM gl_species_interactions');
  for (const lien of liensAvant) {
    const cles = Object.keys(lien);
    await execute(
      `INSERT INTO gl_species_interactions (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`,
      cles.map((cle) => lien[cle]),
    );
  }
  for (const id of semees) await execute('DELETE FROM gl_species WHERE id = ?', [id]);
});

test('427 : le type change toujours, la phrase seulement si elle est de remplissage', async () => {
  const semer = async (description) => {
    await execute(
      'DELETE FROM gl_species_interactions WHERE from_species_id = ? AND to_species_id IS NULL',
      [vautour],
    );
    await execute(
      `INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description)
       VALUES (?, NULL, 'detritivorie', ?)`,
      [vautour, description],
    );
    await rejouer();
    return queryOne(
      `SELECT interaction_type AS type, description FROM gl_species_interactions
        WHERE from_species_id = ? AND to_species_id IS NULL`,
      [vautour],
    );
  };
  const main = await semer('Phrase écrite par le professeur.');
  assert.deepEqual(
    { ...main },
    { type: 'necrophagie', description: 'Phrase écrite par le professeur.' },
  );
  const origine = await semer(
    'Vautour africain consomme de la matière animale morte ; il participe au recyclage de la matière par la nécrophagie.',
  );
  assert.equal(origine.type, 'necrophagie');
  assert.match(origine.description, /ne mange que des animaux morts/);
  const etat = () =>
    queryAll(
      `SELECT id, interaction_type, description, source_ref, trame_biome
         FROM gl_species_interactions ORDER BY id`,
    );
  const avant = await etat();
  await rejouer();
  assert.deepEqual(await etat(), avant, 'un second passage ne change rien');
});
