'use strict';

/** Corrections visuelles, étape 17 : chaque groupe d'espèces présent en base a son emoji. */

require('../helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { initSchema, queryAll } = require('../../database');

before(async () => {
  await initSchema();
});

test('réseau trophique G&L : chaque groupe d’espèces actives a son emoji', async () => {
  const { emojiDuGroupe } = await import(
    pathToFileURL(path.join(__dirname, '../../src/shared/glGroupeEmoji.js')).href
  );
  const groupes = await queryAll(
    "SELECT DISTINCT groupe FROM gl_species WHERE statut = 'actif' AND COALESCE(groupe, '') <> ''",
  );
  assert.ok(groupes.length > 0, 'aucun groupe en base');
  const sans = groupes.map((r) => r.groupe).filter((g) => !emojiDuGroupe(g));
  assert.deepEqual(sans, [], 'groupes sans emoji : les ajouter à src/shared/glGroupeEmoji.js');
});

test('mycorhizes (SP0261) : un seul lien de symbiose par espèce, et jamais productrices', async () => {
  const doubles = await queryAll(
    `SELECT st.nom_commun, COUNT(*) AS n
       FROM gl_species_interactions si
       JOIN gl_species sf ON sf.id = si.from_species_id
       JOIN gl_species st ON st.id = si.to_species_id
      WHERE sf.species_code = 'SP0261'
      GROUP BY si.interaction_type, st.nom_commun, st.nom_scientifique
     HAVING COUNT(*) > 1`,
  );
  assert.deepEqual(doubles, []);
  const [glomus] = await queryAll("SELECT groupe FROM gl_species WHERE species_code = 'SP0261'");
  assert.equal(glomus?.groupe, 'Champignons');
});
