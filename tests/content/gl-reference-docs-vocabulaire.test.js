'use strict';

/**
 * Gnomes & Licornes — garde de vocabulaire de la documentation de référence
 * (`docs/reference/gl/*.md`, lot fin-2 du chantier « décisions », 30/11/2026).
 *
 * La doc du prof dit ce qui est, au présent, pour « Tenir à deux » seul. Ce test refuse ce qui la
 * ferait glisser vers une doc en couches ou vers un mot interdit :
 *
 * - un titre qui commence par « Depuis le », ou qui porte une date entre parenthèses
 *   (« … (17 novembre 2026) ») : l'historique vit dans le journal des versions et les audits ;
 * - un autre nombre de mondes que quatre (« Cinq mondes ») ;
 * - le nom ou le cri de l'oiseau (`Krâ`, `Kraa`, `krâ` ; les deux premiers sont dans
 *   `FORBIDDEN_WORDS_CS` de `src/shared/glGardeFousCore.js`) ;
 * - un point médian entre deux lettres (formes doubles seulement) ;
 * - l'ancienne troisième surface, nommée nulle part ;
 * - « cœur » ailleurs que dans `presentation.md` (l'encadré des anciennes parties), ou plus de
 *   deux fois dans celui-ci.
 *
 * Contrôle statique, sans base : il vit avec le contenu, dans l'étape CI « Contenu
 * pédagogique ».
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { FORBIDDEN_WORDS_CS } = require('../../lib/shared/glGardeFousCore');

const DOCS_DIR = path.join(__dirname, '..', '..', 'docs', 'reference', 'gl');

/** Le seul document où « cœur » est toléré, et combien de fois au plus. */
const DOC_COEURS = 'presentation.md';
const COEURS_MAX = 2;

const MOIS =
  '(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)';
/** Une date entre parenthèses : « (17 novembre 2026) », « (novembre 2026) », « (24/11) », « (2026-11-24) ». */
const DATE_ENTRE_PARENTHESES_RE = new RegExp(
  `\\([^)]*(?:\\b\\d{1,2}(?:er)?\\s+${MOIS}\\b|\\b${MOIS}\\s+\\d{4}\\b|\\b\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b)[^)]*\\)`,
  'iu',
);

/** Motifs refusés partout, avec le message d'échec. */
const MOTIFS_INTERDITS = [
  { re: /cinq\s+mondes/iu, message: 'un autre nombre de mondes que « Quatre mondes »' },
  ...[...new Set([...FORBIDDEN_WORDS_CS.filter((mot) => /^kr/iu.test(mot)), 'krâ'])].map((mot) => ({
    re: new RegExp(`(^|[^\\p{L}])${mot}(?![\\p{L}])`, 'u'),
    message: `le nom ou le cri de l'oiseau (« ${mot} »)`,
  })),
  { re: /\p{L}·\p{L}/u, message: 'un point médian entre deux lettres (écrire les formes doubles)' },
  { re: /hybride/iu, message: "l'ancienne troisième surface, à ne nommer nulle part" },
];

const COEUR_RE = /c(?:œ|oe)urs?\b/giu;

function lireDocs() {
  return fs
    .readdirSync(DOCS_DIR)
    .filter((nom) => nom.endsWith('.md'))
    .sort()
    .map((nom) => ({ nom, lignes: fs.readFileSync(path.join(DOCS_DIR, nom), 'utf8').split('\n') }));
}

test('la doc de référence G&L compte ses onze documents', () => {
  const noms = lireDocs().map((d) => d.nom);
  for (const attendu of [
    'README.md',
    'essentiel-mj.md',
    'deroule-partie.md',
    'presentation.md',
    'lore-deux-peuples.md',
    'roles-et-connexion.md',
    'guide-du-mj.md',
    'chapitres-et-progression.md',
    'carte-du-royaume.md',
    'economie-marche-sorts.md',
    'qcm-et-pedagogie.md',
  ]) {
    assert.ok(noms.includes(attendu), `Document attendu dans docs/reference/gl : ${attendu}`);
  }
});

test('aucun titre daté dans la doc de référence G&L', () => {
  const fautes = [];
  for (const { nom, lignes } of lireDocs()) {
    lignes.forEach((ligne, i) => {
      const titre = /^#{1,6}\s+(.*)$/u.exec(ligne);
      if (!titre) return;
      if (/^depuis le\b/iu.test(titre[1])) {
        fautes.push(`${nom}, ligne ${i + 1} : titre qui commence par « Depuis le » — ${ligne}`);
      } else if (DATE_ENTRE_PARENTHESES_RE.test(titre[1])) {
        fautes.push(`${nom}, ligne ${i + 1} : titre avec une date entre parenthèses — ${ligne}`);
      }
    });
  }
  assert.deepEqual(
    fautes,
    [],
    `La doc dit ce qui est, sans couches datées :\n${fautes.join('\n')}`,
  );
});

test('aucun mot interdit dans la doc de référence G&L', () => {
  const fautes = [];
  for (const { nom, lignes } of lireDocs()) {
    lignes.forEach((ligne, i) => {
      for (const { re, message } of MOTIFS_INTERDITS) {
        if (re.test(ligne)) fautes.push(`${nom}, ligne ${i + 1} : ${message} — ${ligne.trim()}`);
      }
    });
  }
  assert.deepEqual(fautes, [], `Mots refusés dans docs/reference/gl :\n${fautes.join('\n')}`);
});

test('« cœur » seulement dans l’encadré des anciennes parties (presentation.md, deux fois au plus)', () => {
  const fautes = [];
  for (const { nom, lignes } of lireDocs()) {
    let total = 0;
    lignes.forEach((ligne, i) => {
      const n = (ligne.match(COEUR_RE) || []).length;
      if (!n) return;
      total += n;
      if (nom !== DOC_COEURS) {
        fautes.push(`${nom}, ligne ${i + 1} : « cœur » hors de ${DOC_COEURS} — ${ligne.trim()}`);
      }
    });
    if (nom === DOC_COEURS && total > COEURS_MAX) {
      fautes.push(
        `${nom} : « cœur » ${total} fois (au plus ${COEURS_MAX}, dans l'encadré des anciennes parties)`,
      );
    }
  }
  assert.deepEqual(fautes, [], `Une seule monnaie, les gemmes :\n${fautes.join('\n')}`);
});
