'use strict';

/**
 * Migrations 427, 430 et 431 : le réseau trophique des fiches G&L. Sur une base neuve, seules quelques espèces
 * existent : les contrôles portent alors sur les liens présents, et la part « corpus » est sautée
 * (elle tourne sur la base du banc, `npm run gl:sim:db`).
 *
 * En CI, la base sort des tests serveur, qui y ont chargé le catalogue d'exemple de la Trame. Un
 * lien tenu par la Trame (`trame_biome`) se juge donc dans le vrai fichier, jamais en base.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, queryAll } = require('../../database');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');
const { INTERACTION_TYPE_META } = require('../../lib/shared/foodWebCore');

const RESEAUX = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../data/gl/tenir/trame-reseaux.json'), 'utf8'),
).reseaux;
const JOUES = RESEAUX.map((r) => r.biome);

let liens = [];

test.before(async () => {
  await initSchema();
  liens = await queryAll(
    `SELECT i.id, i.interaction_type AS type, i.description, i.trame_biome AS trame,
            f.species_code AS de, f.nom_commun AS nom,
            f.role_ecologique AS role, t.species_code AS vers
       FROM gl_species_interactions i
       JOIN gl_species f ON f.id = i.from_species_id
       LEFT JOIN gl_species t ON t.id = i.to_species_id
      WHERE f.species_code LIKE 'SP0%'`,
  );
});

test('427 : plus de phrase de remplissage, plus de mot interdit', () => {
  const plates = liens.filter((l) =>
    / prédate |pollinise .* en visitant|ressource végétale de son régime|matière organique morte/.test(
      l.description || '',
    ),
  );
  assert.deepEqual(plates, []);
  for (const l of liens) assert.equal(findForbiddenString(l.description || ''), null, l.nom);
});

test('427 : un charognard strict mange des animaux morts, il ne chasse ni ne décompose', () => {
  const stricts = ['SP0107', 'SP0169', 'SP0170', 'SP0220', 'SP0010'];
  const enBase = liens.filter(
    (l) => !l.trame && stricts.includes(l.de) && l.type !== 'necrophagie',
  );
  assert.deepEqual(enBase, []);
  const duFichier = RESEAUX.flatMap((r) => r.liens_acceptes).filter((l) =>
    stricts.includes(l.vers),
  );
  assert.ok(duFichier.length > 0);
  const faux = duFichier.filter((l) => l.type !== 'necrophagie');
  assert.deepEqual(faux, []);
});

test('427 : les liens faux sont partis (bouleau nain, camarine, damier sur la callune)', () => {
  const parti = (de, vers, type) =>
    assert.ok(!liens.some((l) => l.de === de && l.vers === vers && l.type === type), de + vers);
  for (const de of ['SP0056', 'SP0057'])
    for (const vers of ['SP0060', 'SP0066']) parti(de, vers, 'pollinisation');
  parti('SP0240', 'SP0243', 'herbivorie');
  parti('SP0240', 'SP0243', 'pollinisation');
});

test('fiches et Trame disent la même chose : tout lien entre deux cartes d’un réseau y est prévu', () => {
  for (const r of RESEAUX) {
    const cartes = new Set(r.especes.map((e) => e.code));
    const prevus = new Set([...r.liens_acceptes, ...r.a_discuter].map((l) => `${l.de}>${l.vers}`));
    const oublies = liens
      .filter((l) => cartes.has(l.de) && cartes.has(l.vers))
      .filter((l) => INTERACTION_TYPE_META[l.type]?.matterFlow === 'to_from')
      .map((l) => `${l.vers}>${l.de}`)
      .filter((cle) => !prevus.has(cle));
    assert.deepEqual(oublies, [], r.biome);
  }
});

test('430 : l’amadouvier est une fiche complète, décomposeur, avec une photo créditée', async () => {
  const [fiche] = await queryAll("SELECT * FROM gl_species WHERE species_code = 'SP0278'");
  assert.ok(fiche, 'la fiche SP0278 existe');
  assert.equal(fiche.groupe, 'Champignons');
  assert.match(fiche.role_ecologique, /décompos/i);
  for (const champ of ['photo_url', 'photo_licence_url']) assert.match(fiche[champ], /^https:/);
  assert.ok(fiche.photo_credit && fiche.photo_licence);
  for (const champ of ['description_courte', 'anecdote', 'observation_terrain', 'adaptations_cles'])
    assert.equal(findForbiddenString(fiche[champ] || ''), null, champ);
});

test('431 : l’otocyon est une fiche complète de la savane, avec une photo créditée', async () => {
  const [fiche] = await queryAll("SELECT * FROM gl_species WHERE species_code = 'SP0279'");
  assert.ok(fiche, 'la fiche SP0279 existe');
  assert.equal(fiche.nom_scientifique, 'Otocyon megalotis');
  assert.equal(fiche.biome_slug, 'savane');
  assert.equal(fiche.type, 'faune');
  assert.equal(fiche.statut, 'actif');
  for (const champ of ['photo_url', 'photo_licence_url', 'wikipedia_url'])
    assert.match(fiche[champ], /^https:/);
  assert.ok(fiche.photo_credit && fiche.photo_licence);
  const textes = [
    'nom_commun',
    'groupe',
    'famille',
    'statut_iucn',
    'role_ecologique',
    'adaptations_cles',
    'taille_adulte',
    'poids_adulte',
    'regime_alimentaire',
    'longevite',
    'reproduction',
    'observation_terrain',
    'description_courte',
    'anecdote',
    'mots_cles',
  ];
  for (const champ of textes) {
    assert.ok(String(fiche[champ] || '').trim(), champ);
    assert.equal(findForbiddenString(fiche[champ]), null, champ);
  }
});

test('431 : l’otocyon n’entre ni dans la Trame, ni dans les zones de fouille', () => {
  const dossier = path.join(__dirname, '../../data/gl/tenir');
  const fichiers = fs.readdirSync(dossier).filter((f) => /^(trame-|chasse-zones).*\.json$/.test(f));
  assert.ok(fichiers.includes('chasse-zones.json') && fichiers.includes('trame-reseaux.json'));
  for (const f of fichiers)
    assert.doesNotMatch(fs.readFileSync(path.join(dossier, f), 'utf8'), /SP0279|otocyon/i, f);
});

test('corpus : dans les biomes joués, la plupart des espèces tiennent au réseau', async (t) => {
  // Les tests serveur sèment des espèces et des liens dans leur base : aucun décompte n'y distingue
  // le vrai corpus. Ce contrôle n'a de sens que sur la base du banc, nommée `…_sim`.
  const [{ base }] = await queryAll('SELECT DATABASE() AS base');
  if (!/_sim$/.test(base)) return t.skip('hors de la base du banc (npm run gl:sim:db)');
  const especes = await queryAll(
    `SELECT s.biome_slug AS biome, s.nom_commun AS nom,
            EXISTS (SELECT 1 FROM gl_species_interactions i
                     WHERE i.from_species_id = s.id OR i.to_species_id = s.id) AS reliee
       FROM gl_species s
      WHERE s.statut = 'actif' AND s.species_code LIKE 'SP0%'
        AND s.biome_slug IN (${JOUES.map(() => '?').join(', ')})`,
    JOUES,
  );
  assert.ok(especes.length >= 150, `corpus incomplet : ${especes.length} espèces`);
  for (const biome of JOUES) {
    const du = especes.filter((e) => e.biome === biome);
    const isolees = du.filter((e) => !Number(e.reliee)).map((e) => e.nom);
    assert.ok(isolees.length <= du.length / 5, `${biome} : isolées ${isolees.join(', ')}`);
  }
});
