'use strict';

/**
 * Corpus : le récit en planches (`data/gl/tenir/recit-planches.json`, chantier « pages », lot
 * recit-1, DEC-167 et DEC-170). Trois moments par monde ; une planche porte une scène ou une page,
 * jamais les deux ; les scènes sont dans une liste relue ; les textes tiennent les garde-fous.
 */

require('../helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planches } = require('../../data/gl/tenir/recit-planches.json');
const { RECIT_MOMENTS, planchePorteUneChose } = require('../../lib/shared/glRecitCore');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

/**
 * Les scènes relues : aucune ne montre un visage de Sélène, ni l'oiseau, ni un épilogue. Ajouter
 * une scène ici, c'est l'avoir regardée.
 */
const SCENES_RELUES = [
  'biome-realiste_jungle',
  'biome_jungle',
  'recit_01-chap1_page-se-recolore',
  'recit_01-chap1_point-d-eau-tari',
  'recit_01-chap1_lecture-du-carnet-nuit',
  'recit_02-chap2_traversee-du-sahara',
  'recit_02-chap2_campement-abandonne-selene',
  'recit_02-chap2_reconnaissance-pays-mediterraneen',
  'recit_02-chap2_la-grise-mediterranee',
  'recit_03-chap3_foret-automne-le-silence',
  'recit_03-chap3_menace-grise-horizon',
  'recit_03-chap3_landes-nommer-ensemble',
  'recit_04-chap4_taiga-marche-neige',
  'recit_04-chap4_lac-gele-taiga',
  'recit_05-chap5_toundra-ete-ouverture',
  'recit_04-chap4_dernier-campement-carnet',
  'recit_04-chap4_miroir-du-retour-se-trouble',
];

test('trois moments par monde, ordres sans trou, codes uniques', () => {
  assert.equal(new Set(planches.map((p) => p.code)).size, planches.length);
  for (const plateau of [1, 2, 3, 4]) {
    for (const moment of RECIT_MOMENTS) {
      const ordres = planches
        .filter((p) => p.plateau === plateau && p.moment === moment)
        .map((p) => p.ordre);
      assert.ok(ordres.length >= 1, `monde ${plateau}, ${moment} : au moins une planche`);
      assert.deepEqual(
        ordres,
        ordres.map((_, i) => i + 1),
        `monde ${plateau}, ${moment}`,
      );
    }
  }
});

test('une scène ou une page, jamais les deux ; la scène est relue', () => {
  for (const p of planches) {
    assert.ok(planchePorteUneChose(p), `${p.code} : une scène ou une page`);
    if (p.scene) assert.ok(SCENES_RELUES.includes(p.scene), `${p.code} : ${p.scene} non relue`);
    assert.equal(Boolean(p.texte), Boolean(p.scene), `${p.code} : le texte va avec la scène`);
  }
  assert.deepEqual(
    [...new Set(planches.map((p) => p.scene).filter(Boolean))].sort(),
    [...SCENES_RELUES].sort(),
    'la liste relue ne garde aucune scène sortie du récit',
  );
  assert.deepEqual(
    planches.filter((p) => p.feuillet_code).map((p) => p.feuillet_code),
    ['ep-IV-01', 'ep-IV-08'],
  );
});

test('monde 1 : la jungle à l’ouverture, la savane au camp (le chemin va dans ce sens)', () => {
  const scenes = (moment) =>
    planches.filter((p) => p.plateau === 1 && p.moment === moment && p.scene).map((p) => p.scene);
  assert.deepEqual(scenes('ouverture'), [
    'biome-realiste_jungle',
    'recit_01-chap1_lecture-du-carnet-nuit',
    'biome_jungle',
  ]);
  assert.deepEqual(scenes('camp'), ['recit_01-chap1_page-se-recolore']);
});

test('les textes tiennent les garde-fous et se lisent en une ou deux phrases courtes', () => {
  for (const p of planches.filter((x) => x.texte)) {
    assert.equal(findForbiddenString(p.texte), null, p.code);
    assert.ok(!/\b(joueur|partie|MJ|feuillet)/i.test(p.texte), p.code);
    assert.ok(!p.texte.includes("'"), `${p.code} : apostrophe typographique`);
    assert.ok(p.texte.length <= 180, `${p.code} : ${p.texte.length} signes`);
  }
});
