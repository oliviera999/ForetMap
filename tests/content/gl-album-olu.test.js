'use strict';

/**
 * L'album d'Olu (`data/gl/olu/album.json`, `DEC-198`, `DEC-199`) — étape CI « Contenu
 * pédagogique ». Les textes sont posés mot pour mot : un échec se remonte, il ne se corrige pas
 * en réécrivant une page. Contrôle statique, sans base.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');
const { pages: PAGES } = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'olu', 'album.json'), 'utf8'),
);

const ATTENDU = [
  {
    page: 1,
    plateau: 1,
    cle: 'GL_olu_portrait_p1',
    alt: "Un petit animal gris au masque noir et aux très grandes oreilles, avec le sac et la boussole d'Olu.",
    titre: 'La savane',
    olu: "Attention, là, ce n'est pas une bêtise. C'est moi dans la savane : j'écoutais les insectes de toutes mes forces, alors mes oreilles ont poussé.",
    classe: "C'est un otocyon, Olu. Ses parents avaient déjà ces oreilles-là.",
    suite: "Un oto-quoi ? Bon. Mais au Sahara, c'était moi.",
  },
  {
    page: 2,
    plateau: 2,
    cle: 'GL_olu_portrait_p2',
    alt: "Un petit animal couleur de sable aux très grandes oreilles, avec le sac et la boussole d'Olu.",
    titre: 'Le Sahara',
    olu: "Là, c'est moi au Sahara. J'avais chaud, alors mes oreilles ont poussé.",
    classe:
      "C'est un fennec, Olu. Ses parents avaient déjà ces oreilles-là. Elles entendent les proies sous le sable et laissent partir la chaleur.",
    suite: "Encore un autre ? Bon. Mais en forêt, c'était moi.",
  },
  {
    page: 3,
    plateau: 3,
    cle: 'GL_olu_portrait_p3',
    alt: "Un animal roux au poitrail clair et aux oreilles dressées, avec le sac et la boussole d'Olu.",
    titre: 'La forêt',
    olu: "Là, c'est moi en forêt. Cette fois, j'en suis sûr.",
    classe: "Cette fois, oui : c'est un renard roux, comme toi.",
    suite: "Ah, vous voyez ! Alors dans la neige aussi, c'était moi.",
  },
  {
    page: 4,
    plateau: 4,
    cle: 'GL_olu_portrait_p4',
    alt: "Un animal tout blanc aux petites oreilles, avec le sac et la boussole d'Olu.",
    titre: 'La neige',
    olu: "Là, c'est moi dans la neige. J'avais froid, alors mes oreilles ont rétréci.",
    classe:
      "C'est un renard polaire, Olu. Et regarde-toi : tes oreilles n'ont pas bougé de l'année.",
    suite: '… Tiens. Non. Pourtant, ils étaient un seul, la dernière fois.',
  },
  {
    page: 5,
    plateau: null,
    cle: null,
    alt: null,
    titre: 'La dernière page',
    olu: "Celle-là, je ne l'ai pas faite.",
    classe: null,
    suite: "Ça, je ne l'avais jamais vu.",
  },
];

const CHAMPS = ['alt', 'titre', 'olu', 'classe', 'suite'];
const textes = PAGES.flatMap((p) =>
  CHAMPS.filter((c) => p[c] != null).map((c) => [`page ${p.page} (${c})`, p[c]]),
);
const fautes = (re, permis = {}) =>
  textes.filter(([ou, t]) => re.test(t) && permis[ou] !== t).map(([ou, t]) => `${ou} : ${t}`);

test('album : les cinq pages, mot pour mot', () => {
  assert.deepEqual(PAGES, ATTENDU);
});

test('album : chaque portrait est livré dans data/gl/medias-table', () => {
  for (const { page, cle } of PAGES.filter((p) => p.plateau != null)) {
    assert.ok(
      fs.existsSync(path.join(ROOT, 'data', 'gl', 'medias-table', `${cle}.webp`)),
      `page ${page} : ${cle}.webp introuvable`,
    );
  }
});

test('album : aucun mot interdit, aucun mot hors du voyage, aucun point médian', () => {
  assert.deepEqual(
    textes.filter(([, t]) => findForbiddenString(t)).map(([ou]) => ou),
    [],
  );
  assert.deepEqual(fautes(/joueu|\bparties?\b|\bMJ\b|feuillet|carnet|plateau/iu), []);
  assert.deepEqual(fautes(/[·•‧]/u), []);
  assert.deepEqual(fautes(/souffle|sélène/iu), []);
});

test('album : « Non » et « vous », une seule fois chacun, là où ils sont voulus', () => {
  // Page 4 : Olu se parle à lui-même. Page 3 : il parle à la classe entière.
  const [, , p3, p4] = ATTENDU;
  assert.deepEqual(fautes(/(?<!\p{L})non(?!\p{L})/iu, { 'page 4 (suite)': p4.suite }), []);
  assert.deepEqual(
    fautes(/(?<!\p{L})(?:vous|votre|vos)(?!\p{L})/iu, { 'page 3 (suite)': p3.suite }),
    [],
  );
});

test('album : la description d’un portrait ne nomme pas l’espèce (la classe la trouve)', () => {
  for (const { page, alt } of PAGES.filter((p) => p.alt)) {
    assert.doesNotMatch(alt, /renard|fennec|otocyon|goupil|polaire|arctique/iu, `page ${page}`);
  }
});
