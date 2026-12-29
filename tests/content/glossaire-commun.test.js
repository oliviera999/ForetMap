'use strict';

/**
 * ForetMap et G&L partagent des élèves : un terme présent dans les deux glossaires y porte la même
 * définition courte et le même niveau. Les tables restent séparées (isolement des produits).
 * Seuls les codes du corpus sont comparés (d'autres tests posent des termes d'essai). Sur une base
 * sans glossaire ForetMap, l'assertion sur les données porte sur un ensemble vide.
 */

require('../helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, queryAll } = require('../../database');
const { termes } = require('../../data/glossaire-commun/termes.json');

before(() => initSchema());

test('aucun terme commun ne diverge entre les deux glossaires', async () => {
  const ecarts = await queryAll(
    `SELECT f.terme, f.glossary_code AS foretmap, g.glossary_code AS gl
       FROM glossary_terms f
       JOIN gl_glossary_terms g ON LOWER(TRIM(g.terme)) = LOWER(TRIM(f.terme))
      WHERE f.statut = 'actif' AND g.statut = 'actif'
        AND f.glossary_code IN (${termes.map(() => '?').join(', ')})
        AND (f.niveau <> g.niveau OR NOT (f.definition_courte <=> g.definition_courte))`,
    termes.map((t) => t.foretmap.code),
  );
  assert.deepEqual(ecarts, []);
});

test('les définitions communes restent courtes et lisibles en 6e', () => {
  for (const { terme, commun } of termes) {
    assert.ok(commun.definition.length <= 125, `${terme} : ${commun.definition.length} caractères`);
    assert.match(commun.definition, /^\p{Lu}.*\.$/u, terme);
  }
});

test('statuts UICN : les espèces communes portent la même catégorie', async () => {
  const ecarts = await queryAll(
    `SELECT p.name, p.iucn_status, g.statut_iucn
       FROM plants p
       JOIN gl_species g ON g.nom_scientifique = p.scientific_name
      WHERE p.iucn_status IS NOT NULL AND COALESCE(g.statut_iucn, '') <> ''
        AND LEFT(g.statut_iucn, 2) <> p.iucn_status`,
  );
  assert.deepEqual(ecarts, []);
});
