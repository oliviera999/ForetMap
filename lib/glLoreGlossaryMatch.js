'use strict';

const { asTrimmedString } = require('./shared/stringHelpers');
const {
  normalizeMatchKey,
  tokenizeCsvLike,
  buildLookupMap,
  matchTermsForKeywords,
} = require('./shared/glossaryNormalization');

/**
 * Glossaire lore : normalisation/lookup/matching partagés avec le glossaire
 * SVT via `lib/shared/glossaryNormalization.js` (audit §4.2, paire 1.5) ;
 * champ code ici : `lore_code`. `buildTermToCodeMap` reste local : sa variante
 * lore tokenise aussi le `terme` sur les séparateurs CSV (divergence assumée
 * avec la variante SVT de `glossaryMatch.js`).
 */

const LORE_GLOSSARY_CATEGORIES = [
  'cosmologie',
  'menace',
  'peuple',
  'personnage',
  'creature',
  'objet',
  'lieu',
  'rituel',
  'concept',
  'epoque',
];

const LORE_GLOSSARY_CATEGORY_LABELS = {
  cosmologie: 'Cosmologie',
  menace: 'Menace',
  peuple: 'Peuple',
  personnage: 'Personnage',
  creature: 'Créature',
  objet: 'Objet',
  lieu: 'Lieu',
  rituel: 'Rituel',
  concept: 'Concept',
  epoque: 'Époque',
};

const LORE_NIVEAUX = ['cle', 'recit', 'secret'];

const LORE_NIVEAU_LABELS = {
  cle: 'Clé',
  recit: 'Récit',
  secret: 'Secret',
};

function buildTermToCodeMap(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const code = asTrimmedString(row.lore_code);
    if (!code) continue;
    const labels = [row.terme, row.variantes].filter(Boolean);
    for (const label of labels) {
      for (const part of String(label).split(/[,;|\n]+/)) {
        const key = normalizeMatchKey(part);
        if (key && !map.has(key)) map.set(key, code);
      }
    }
    const mainKey = normalizeMatchKey(row.terme);
    if (mainKey) map.set(mainKey, code);
  }
  return map;
}

function resolveRelatedLoreCodes(termesLies, termToCode) {
  const codes = new Set();
  const raw = asTrimmedString(termesLies);
  if (!raw) return [];
  for (const part of raw.split(/[,;|\n]+/)) {
    const key = normalizeMatchKey(part);
    if (!key) continue;
    const code = termToCode.get(key);
    if (code) codes.add(code);
  }
  return [...codes];
}

function normalizeLoreCategorie(value) {
  const s = asTrimmedString(value).toLowerCase();
  return LORE_GLOSSARY_CATEGORIES.includes(s) ? s : null;
}

function normalizeLoreNiveau(value) {
  const s = asTrimmedString(value).toLowerCase();
  return LORE_NIVEAUX.includes(s) ? s : null;
}

function normalizeChapitreScope(value) {
  const s = asTrimmedString(value);
  if (!s) return 'tous';
  const lower = s.toLowerCase();
  if (lower === 'tous') return 'tous';
  if (lower === 'mj') return 'MJ';
  if (lower === 'fin') return 'fin';
  return s;
}

function compareLoreNiveau(a, b) {
  const order = { cle: 0, recit: 1, secret: 2 };
  return (order[a] ?? 1) - (order[b] ?? 1);
}

function isLoreNiveauAllowed(termNiveau, maxLevel) {
  return compareLoreNiveau(termNiveau, maxLevel) <= 0;
}

const buildLoreGlossaryLookupMap = buildLookupMap;

function matchLoreGlossaryTermsForText(motsCles, glossaryByKey) {
  return matchTermsForKeywords(motsCles, glossaryByKey, {
    codeField: 'lore_code',
    toItem: (entry) => ({
      lore_code: entry.lore_code,
      terme: entry.terme,
      categorie: entry.categorie,
      definition_courte: entry.definition_courte,
      niveau: entry.niveau,
    }),
  });
}

/**
 * La portée de monde (`chapitre_scope`) d'un terme est-elle ouverte à un lecteur dont le
 * plateau le plus avancé est `maxPlateau` (décision I4 du 24/11/2026) ?
 * - vide, `tous` ou `0` : ouverte à tous ;
 * - un numéro de plateau N : ouverte si N ≤ `maxPlateau` (un lecteur sans partie n'en a aucun) ;
 * - toute autre valeur (`fin`, `MJ`…) : fermée (le prof seul la lit).
 */
function isLoreScopeOpenForPlateau(chapitreScope, maxPlateau) {
  const scope = asTrimmedString(chapitreScope).toLowerCase();
  if (!scope || scope === 'tous' || scope === '0') return true;
  if (!/^\d+$/.test(scope)) return false;
  const plateau = Number(maxPlateau);
  if (!Number.isFinite(plateau) || plateau <= 0) return false;
  return Number(scope) <= plateau;
}

/**
 * Un terme est-il visible de ce lecteur ? Le MJ voit tout ; un joueur ne voit ni les termes
 * « secret », ni ceux au-dessus du plafond de divulgâchage (`gameplay.loreSpoilerMaxLevel`),
 * ni ceux d'un monde qu'il n'a pas encore atteint (`maxPlateau` : le plateau le plus avancé
 * de ses parties ; absent ou nul = aucune partie). Règle unique de la liste, de la fiche, des
 * termes liés, de l'index des liens et des termes joints aux questions : chaque chemin lit
 * donc `chapitre_scope`.
 */
function isLoreTermVisibleToAudience(row, { isMj = false, maxSpoilerLevel, maxPlateau } = {}) {
  if (isMj) return true;
  if (!row || row.niveau === 'secret') return false;
  if (!isLoreScopeOpenForPlateau(row.chapitre_scope, maxPlateau)) return false;
  return isLoreNiveauAllowed(row.niveau, maxSpoilerLevel || 'secret');
}

function filterLoreGlossaryRowsForAudience(rows, audience = {}) {
  return (rows || []).filter((row) => isLoreTermVisibleToAudience(row, audience));
}

function filterLoreGlossaryList(
  rows,
  { categorie, niveau, q, chapitreScope, maxSpoilerLevel, isMj, maxPlateau },
) {
  const query = normalizeMatchKey(q);
  const maxLevel = maxSpoilerLevel || 'secret';
  return (rows || []).filter((row) => {
    if (categorie && row.categorie !== categorie) return false;
    if (niveau && row.niveau !== niveau) return false;
    if (chapitreScope && row.chapitre_scope !== 'tous' && row.chapitre_scope !== chapitreScope) {
      return false;
    }
    if (!isLoreTermVisibleToAudience(row, { isMj, maxSpoilerLevel: maxLevel, maxPlateau })) {
      return false;
    }
    if (!query) return true;
    const hay = normalizeMatchKey(
      [row.lore_code, row.terme, row.variantes, row.definition_courte].join(' '),
    );
    return hay.includes(query);
  });
}

module.exports = {
  LORE_GLOSSARY_CATEGORIES,
  LORE_GLOSSARY_CATEGORY_LABELS,
  LORE_NIVEAUX,
  LORE_NIVEAU_LABELS,
  asTrimmedString,
  normalizeMatchKey,
  buildTermToCodeMap,
  resolveRelatedLoreCodes,
  normalizeLoreCategorie,
  normalizeLoreNiveau,
  normalizeChapitreScope,
  isLoreNiveauAllowed,
  compareLoreNiveau,
  filterLoreGlossaryList,
  filterLoreGlossaryRowsForAudience,
  isLoreTermVisibleToAudience,
  isLoreScopeOpenForPlateau,
  tokenizeCsvLike,
  buildLoreGlossaryLookupMap,
  matchLoreGlossaryTermsForText,
};
