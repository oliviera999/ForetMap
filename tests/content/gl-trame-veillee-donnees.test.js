'use strict';

/**
 * Chantier G&L « recette », lot `veillee-donnees` — étape CI « Contenu pédagogique ».
 *
 * - DEC-131 : les détritivores (termites, bousier, ténébrion, cloportes, lombric, larve de lucane,
 *   petites bêtes de la litière) sont des consommateurs ; les décomposeurs sont les champignons et
 *   les bactéries. Chaque jeu « Le bon rôle » garde au moins une carte par catégorie.
 * - DEC-134 : chaque espèce à ranger de « Réparer la trame » porte un indice (ce qu'un naturaliste
 *   observe), court, qui ne dit jamais la catégorie attendue.
 * - DEC-133 : les lignes d'Olu de la veillée (`olu-105`, `olu-106`, moment `veillee`).
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const DIR = path.join(__dirname, '..', '..', 'data', 'gl', 'tenir');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'));

const DETRITIVORES = [
  /\bver\b/i,
  /\bvers\b/i,
  /lombric/i,
  /cloporte/i,
  /termite/i,
  /bousier/i,
  /ténébrion/i,
  /lucane/i,
  /petites bêtes/i,
];

test('Le bon rôle : une carte par catégorie au moins, aucun détritivore parmi les décomposeurs', () => {
  const json = readJson('trame-ranger');
  const roles = json.familles.role.categories.map((c) => c.code);
  const jeux = json.jeux.filter((j) => j.famille === 'role');
  assert.equal(jeux.length, 8);
  for (const j of jeux) {
    for (const r of roles) {
      assert.ok(
        j.cartes.some((c) => c.categorie === r),
        `${j.code} : au moins une carte « ${r} »`,
      );
    }
    for (const c of j.cartes.filter((x) => x.categorie === 'decomposeur')) {
      const motif = DETRITIVORES.find((re) => re.test(c.nom));
      assert.equal(
        motif,
        undefined,
        `${j.code} ${c.code} « ${c.nom} » : un détritivore est un consommateur`,
      );
    }
  }
});

test('Le bon rôle : aides des catégories et cartes des détritivores (DEC-131)', () => {
  const json = readJson('trame-ranger');
  const aide = Object.fromEntries(json.familles.role.categories.map((c) => [c.code, c.aide]));
  assert.equal(aide.producteur, 'fabrique sa matière avec la lumière');
  assert.equal(aide.consommateur, "mange d'autres êtres vivants, ou leurs restes");
  assert.equal(
    aide.decomposeur,
    'champignon ou bactérie : transforme la matière morte en éléments pour le sol',
  );
  const carte = (jeu, nom) =>
    json.jeux.find((j) => j.code === jeu).cartes.find((c) => c.nom === nom);
  const consommateurs = [
    ['role-jungle_afc', 'Termites du bois mort'],
    ['role-savane', 'Termite (Macrotermes)'],
    ['role-savane', 'Bousier'],
    ['role-sahara', 'Scarabée ténébrion'],
    ['role-foret_mediterraneenne', 'Cloportes'],
    ['role-foret_caducifoliee', 'Lombric commun'],
    ['role-foret_caducifoliee', 'Lucane cerf-volant'],
    ['role-taiga', 'Petites bêtes de la litière'],
  ];
  for (const [jeu, nom] of consommateurs) {
    const c = carte(jeu, nom);
    assert.ok(c, `${jeu} : ${nom}`);
    assert.equal(c.categorie, 'consommateur', `${jeu} : ${nom}`);
    assert.match(c.pourquoi, /consommateur/, `${jeu} : ${nom}, pourquoi`);
  }
  for (const [jeu, nom] of [
    ['role-savane', 'Bactéries du sol'],
    ['role-foret_caducifoliee', 'Champignons de la litière'],
  ]) {
    const c = carte(jeu, nom);
    assert.ok(c, `${jeu} : ${nom}`);
    assert.equal(c.categorie, 'decomposeur');
    assert.equal(c.generique, true);
    assert.match(c.code, /^DEC-/);
  }
});

test('Retisser : la carte « Décomposeurs du sol » dit champignons et bactéries', () => {
  const json = readJson('trame-reseaux');
  const dec = json.reseaux.flatMap((r) => r.especes.filter((e) => e.code === 'DEC'));
  assert.ok(dec.length >= 7);
  for (const e of dec) assert.equal(e.precision, 'champignons et bactéries du sol');
});

test('Réparer : les 24 espèces à ranger portent un indice court, sans la réponse (DEC-134)', () => {
  const json = readJson('trame-reparer');
  const aClasser = json.chapitres.flatMap((ch) => ch.a_classer);
  assert.equal(aClasser.length, 24);
  for (const e of aClasser) {
    const ou = `${e.code} (${e.categorie})`;
    assert.equal(typeof e.indice, 'string', `${ou} : indice`);
    assert.ok(e.indice.trim().length > 0, `${ou} : indice vide`);
    assert.ok(e.indice.length <= 120, `${ou} : indice de ${e.indice.length} caractères`);
    assert.doesNotMatch(e.indice, /danger|fragile|menac/i, `${ou} : l'indice dit la catégorie`);
    assert.equal(findForbiddenString(e.indice), null, `${ou} : chaîne interdite`);
  }
});

test('Olu : deux lignes du moment `veillee` (DEC-133)', () => {
  const json = readJson('olu-lignes');
  const veillee = json.lignes.filter((l) => l.moment === 'veillee');
  assert.deepEqual(
    veillee.map((l) => [l.id, l.expression, l.texte]),
    [
      [
        'olu-105',
        'joie',
        'La veillée commence. Un défi réussi, et une page se révèle sur le paysage.',
      ],
      ['olu-106', 'pensif', "Ici, on se met d'accord, puis on vérifie ensemble."],
    ],
  );
  for (const l of veillee) assert.equal(findForbiddenString(l.texte), null, l.id);
});
