'use strict';

/**
 * Groupes emboîtés des espèces de G&L (T27, migration 450). Le rattachement se vérifie sur tout le
 * corpus sans dépendre des espèces présentes en base : la migration est relue, puis jouée sur le
 * papier avec les deux arbres (celui des migrations et celui de la production, plus riche).
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, queryAll } = require('../../database');
const { indexClades, ancestorChain } = require('../../lib/clades');

const RACINE = path.join(__dirname, '../..');
const lireJson = (rel) => JSON.parse(fs.readFileSync(path.join(RACINE, rel), 'utf8'));

/** Espèces créées par une migration après l'extraction du corpus. */
const AJOUTS = [
  { species_code: 'SP0277', groupe: 'Insectes', famille: 'Formicidés' },
  { species_code: 'SP0278', groupe: 'Champignons', famille: '' },
  { species_code: 'SP0279', groupe: 'Mammifères', famille: 'Canidés' },
];

/** Chaque valeur de `groupe` et le groupe emboîté qui doit contenir l'espèce. */
const ANCETRE_ATTENDU = {
  Mammifères: ['mammiferes'],
  Oiseaux: ['oiseaux'],
  Reptiles: ['sauropsides'],
  Amphibiens: ['amphibiens'],
  Poissons: ['actinopterygiens'],
  Insectes: ['insectes'],
  Arachnides: ['arachnides'],
  Crustacés: ['crustaces'],
  Mollusques: ['mollusques'],
  Annélides: ['annelides'],
  Champignons: ['champignons'],
  Lichens: ['champignons'],
  Mousses: ['embryophytes'],
  Fougères: ['fougeres'],
  Graminées: ['monocotyledones'],
  Arbres: ['angiospermes', 'gymnospermes'],
  Arbustes: ['angiospermes', 'gymnospermes'],
  'Arbustes nains': ['angiospermes'],
  Herbacées: ['angiospermes'],
  'Plantes carnivores': ['angiospermes'],
  Lianes: ['angiospermes'],
};

/** Familles écrites dans les fiches qui ont leur groupe dans l'arbre de production. */
const GROUPE_DE_LA_FAMILLE = {
  Canidés: 'carnivores',
  Félidés: 'carnivores',
  Ursidés: 'carnivores',
  Mustélidés: 'carnivores',
  Sciuridés: 'glires',
  Léporidés: 'glires',
  Castoridés: 'glires',
  Fabacées: 'fabacees',
  Astéracées: 'asteracees',
  Lamiacées: 'lamiacees',
  Rosacées: 'rosacees',
  Oléacées: 'oleacees',
  Brassicacées: 'brassicacees',
  Cucurbitacées: 'cucurbitacees',
  Moracées: 'moracees',
  Poacées: 'poacees',
  Arécacées: 'arecacees',
  Cypéracées: 'cyperacees',
  Amaryllidacées: 'amaryllidacees',
};

function corpus() {
  const { columns, rows } = lireJson('data/gl/sim/contenu-prod-2026-11-07.json').tables.gl_species;
  const noms = columns.map((c) => c.name || c);
  const lignes = rows.map((row) =>
    Array.isArray(row) ? Object.fromEntries(noms.map((nom, i) => [nom, row[i]])) : row,
  );
  return [...lignes, ...AJOUTS];
}

/** `[{ codes, groupes }]` : les espèces de chaque UPDATE et ses groupes, du précis au général. */
function rattachements() {
  const sql = fs
    .readFileSync(path.join(RACINE, 'migrations/450_gl_species_clades.sql'), 'utf8')
    .replace(/^--.*$/gm, '');
  return sql
    .split(';')
    .filter((s) => /UPDATE gl_species/.test(s))
    .map((s) => {
      assert.match(s, /WHERE clade_id IS NULL/, 'chaque UPDATE respecte un groupe déjà posé');
      return {
        codes: s.match(/'SP\d{4}'/g).map((c) => c.slice(1, -1)),
        groupes: [...s.matchAll(/FROM clades WHERE id = '([a-z_]+)'/g)].map((m) => m[1]),
      };
    });
}

/** Le groupe de chaque espèce, comme la migration le poserait avec cet arbre. */
function jouer(arbre) {
  const parCode = new Map();
  for (const { codes, groupes } of rattachements()) {
    const groupe = groupes.find((g) => arbre.has(g)) || null;
    for (const code of codes) if (!parCode.get(code)) parCode.set(code, groupe);
  }
  return parCode;
}

let arbres;

before(async () => {
  await initSchema();
  const enBase = await queryAll('SELECT id, parent_id FROM clades');
  const prod = lireJson('tests/fixtures/college-c4-clades-tree.json').clades;
  // Quatre ordres d'insectes créés par la migration 381, après la photo de la fixture.
  const ordres = ['orthopteres', 'dermapteres', 'mantes', 'nevropteres'];
  arbres = {
    'arbre des migrations': indexClades(enBase),
    'arbre de production': indexClades([
      ...prod,
      ...ordres.map((id) => ({ id, parent_id: 'insectes' })),
    ]),
  };
});

test('chaque espèce du corpus est citée une seule fois', () => {
  const cites = rattachements().flatMap((r) => r.codes);
  assert.equal(new Set(cites).size, cites.length, 'une espèce est citée deux fois');
  assert.deepEqual(
    [...cites].sort(),
    corpus()
      .map((e) => e.species_code)
      .sort(),
  );
});

test('un groupe cité a son parent pour repli, et le groupe précis existe en production', () => {
  const prod = arbres['arbre de production'];
  for (const { groupes } of rattachements()) {
    assert.ok(prod.has(groupes[0]), `groupe inconnu en production : ${groupes[0]}`);
    if (groupes[1]) {
      const ancetres = ancestorChain(prod, groupes[0]).map((n) => n.id);
      assert.ok(ancetres.includes(groupes[1]), `${groupes[1]} ne contient pas ${groupes[0]}`);
    }
  }
});

test('le groupe emboîté dit la même chose que la colonne `groupe`, avec les deux arbres', () => {
  for (const [nom, arbre] of Object.entries(arbres)) {
    const parCode = jouer(arbre);
    for (const espece of corpus()) {
      const groupe = parCode.get(espece.species_code);
      assert.ok(groupe, `${nom} : ${espece.species_code} sans groupe`);
      const attendus = ANCETRE_ATTENDU[espece.groupe];
      assert.ok(attendus, `groupe sans correspondance : ${espece.groupe}`);
      const chaine = ancestorChain(arbre, groupe).map((n) => n.id);
      assert.equal(chaine[0], 'vivant', `${nom} : ${groupe} n'est pas relié à la racine`);
      assert.ok(
        attendus.some((id) => chaine.includes(id)),
        `${nom} : ${espece.species_code} (${espece.groupe}) rangé dans ${groupe}`,
      );
    }
  }
});

test('une famille qui a son groupe en production s’y trouve', () => {
  const arbre = arbres['arbre de production'];
  const parCode = jouer(arbre);
  const vues = new Set();
  for (const espece of corpus()) {
    const attendu = GROUPE_DE_LA_FAMILLE[espece.famille];
    if (!attendu) continue;
    vues.add(espece.famille);
    assert.equal(
      parCode.get(espece.species_code),
      attendu,
      `${espece.species_code} (${espece.famille})`,
    );
  }
  assert.ok(vues.size >= 12, `familles reconnues dans le corpus : ${vues.size}`);
});

test('en base, aucune espèce semée du corpus ne pointe vers un groupe absent', async () => {
  const orphelines = await queryAll(
    `SELECT s.species_code FROM gl_species s
       LEFT JOIN clades c ON c.id = s.clade_id
      WHERE s.clade_id IS NOT NULL AND c.id IS NULL`,
  );
  assert.deepEqual(orphelines, []);
});
