'use strict';

/**
 * Chantier G&L « projection », lot `cases-textes`, étapes 4 à 9 — corrections de contenu du
 * 16/12/2026 (`docs/prompts/gl-projection/sources/corrections-contenu.md`). Étape CI « Contenu
 * pédagogique ».
 *
 * - DEC-149 (science) : le termite est un consommateur ; le défi « recycleurs » distingue
 *   détritivores et décomposeurs ; deux indices de Réparer corrigés ; la correction d'Olu sur les
 *   termites (réécriture du rapport `veillee-donnees` du chantier « recette »).
 *
 * Porte sur les catalogues : aucune base n'est lue.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');
const TENIR = path.join(ROOT, 'data', 'gl', 'tenir');
const lire = (...p) => JSON.parse(fs.readFileSync(path.join(TENIR, ...p), 'utf8'));

test('DEC-149 : le termite n’est plus un décomposeur dans « Retisser » (catalogue et exemple)', () => {
  for (const fichier of [['trame-reseaux.json'], ['exemple', 'trame-reseaux.json']]) {
    const { reseaux } = lire(...fichier);
    const termites = reseaux.flatMap((r) => r.especes.filter((e) => e.code === 'SP0109'));
    assert.ok(termites.length >= 1, `${fichier.join('/')} : le termite est au réseau`);
    for (const t of termites) {
      assert.equal(t.role, 'consommateur', `${fichier.join('/')} : SP0109 ${t.role}`);
    }
  }
});

test('DEC-149 : le défi « recycleurs » distingue détritivores et décomposeurs', () => {
  const defis = lire('defis-cases.json');
  const tous = Object.values(defis.plateaux).flat();
  const d = tous.find((x) => x.code === 'd-p3-recycleurs');
  assert.ok(d, 'd-p3-recycleurs présent');
  assert.equal(
    d.critere,
    'Trois recycleurs justes : des détritivores (ver de terre, cloporte, collembole, larve de lucane) et des décomposeurs (champignons, bactéries).',
  );
  assert.equal(d.notion, 'décomposeurs et détritivores, recyclage de la matière');
});

test('DEC-149 : indices de Réparer de l’addax et du damier', () => {
  const json = lire('trame-reparer.json');
  const indices = new Map();
  const visiter = (v) => {
    if (Array.isArray(v)) v.forEach(visiter);
    else if (v && typeof v === 'object') {
      if (v.code && typeof v.indice === 'string') indices.set(v.code, v.indice);
      Object.values(v).forEach(visiter);
    }
  };
  visiter(json);
  assert.equal(indices.get('SP0003'), "Il en reste moins d'une centaine dans le désert.");
  assert.equal(
    indices.get('SP0240'),
    'Sa chenille vit surtout sur une plante des prés humides : quand on les draine, il recule.',
  );
});

test('DEC-149 : la correction d’Olu ne range plus les termites parmi les décomposeurs', () => {
  const attendu =
    'Ils mangent du bois et des végétaux morts : ce sont des consommateurs, qui aident les décomposeurs.';
  for (const fichier of [['olu-lignes.json'], ['exemple', 'olu-lignes.json']]) {
    const json = lire(...fichier);
    const lignes = Array.isArray(json) ? json : json.lignes;
    const l = lignes.find((x) => x.id === 'olu-64');
    assert.ok(l, `${fichier.join('/')} : olu-64`);
    assert.equal(l.correction, attendu, fichier.join('/'));
    assert.equal(findForbiddenString(l.correction), null);
  }
});

test('DEC-150 : la ressource qui porte la réponse passe en premier (trois pistes)', () => {
  const { zones } = lire('chasse-zones.json');
  const zone = (cle) => zones.find((z) => z.zone_key === cle);
  assert.equal(zone('cz-p2-03').especes[0], 'SP0004', 'cz-p2-03 : l’oryx avant l’addax');
  assert.deepEqual(zone('cz-p2-03').especes, ['SP0004', 'SP0003']);
  assert.deepEqual(zone('cz-p2-08').glossaire, ['GL0082', 'GL0279'], 'cz-p2-08 : « endémique »');
  assert.deepEqual(zone('cz-p4-06').especes, ['SP0052', 'SP0054'], 'cz-p4-06 : le lemming');
});

test('DEC-152 : questions_spirale vaut 10 dans les réglages par défaut (catalogue, exemple, registre)', () => {
  for (const fichier of [['reglages-defaut.json'], ['exemple', 'reglages-defaut.json']]) {
    const json = lire(...fichier);
    const profils = Object.entries(json).filter(
      ([, v]) =>
        v &&
        typeof v === 'object' &&
        'questions_spirale' in v &&
        typeof v.questions_spirale === 'number',
    );
    assert.ok(profils.length >= 1, `${fichier.join('/')} : questions_spirale présent`);
    for (const [cle, v] of profils) {
      assert.equal(v.questions_spirale, 10, `${fichier.join('/')} › ${cle}`);
    }
  }
  const { DEFAULT_GAMEPLAY } = require('../../lib/glSettings');
  assert.equal(DEFAULT_GAMEPLAY.tenirQuestionsSpirale, 10);
});
