/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glossary/glossarySearchCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Recherche dans un glossaire (ForetMap et G&L), insensible aux accents et à la casse.
 *
 * Miroir serveur : `lib/shared/glossarySearchCore.js` (réexporté par `lib/glossarySearch.js`).
 */

function normalizeSearchToken(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function variantLabels(terme, variantes) {
  const labels = [String(terme || '').trim()];
  for (const part of String(variantes || '').split(/[,;|\n]+/)) {
    const label = part.trim();
    if (label) labels.push(label);
  }
  return labels;
}

/**
 * Le terme répond-il à la recherche ? Oui si le texte cherché figure dans le terme ou l'une de
 * ses variantes, ou si chacun de ses mots (2 lettres et plus) y figure.
 *
 * @param {{ terme?: string, variantes?: string }} term
 * @param {string} rawQuery
 * @param {string[]} [extraTexts] autres textes où chercher l'expression entière (G&L : la
 *   définition courte, le code du terme)
 */
function glossaryTermMatchesQuery(term, rawQuery, extraTexts = []) {
  const q = normalizeSearchToken(rawQuery);
  if (!q) return true;
  const labels = variantLabels(term.terme, term.variantes).map((label) =>
    normalizeSearchToken(label),
  );
  if (labels.some((label) => label.includes(q))) return true;
  if (extraTexts.some((text) => normalizeSearchToken(text).includes(q))) return true;
  const tokens = q.split(/[\s,;|/\\-]+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;
  return tokens.every((token) => labels.some((label) => label.includes(token)));
}

module.exports = {
  normalizeSearchToken,
  variantLabels,
  glossaryTermMatchesQuery,
};
