/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glMondeCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/** Ordinal du monde, selon le numéro de plateau du chapitre (1 à 4). */
const ORDINAUX_DU_MONDE = Object.freeze({
  1: 'Premier',
  2: 'Deuxième',
  3: 'Troisième',
  4: 'Quatrième',
});

/** Préfixe « Chapitre N — » du titre d'un chapitre (tiret cadratin, demi-cadratin ou court). */
const PREFIXE_CHAPITRE = /^\s*chapitre\s+\d+\s*[—–-]\s*/i;

/** Le chapitre est-il un des quatre mondes numérotés du voyage ? */
const estMondeNumerote = (numero) => !!ORDINAUX_DU_MONDE[Number(numero)];

/**
 * Nom d'un monde sur les écrans d'élève (`DEC-117`) : l'ordinal, puis le titre du chapitre sans
 * « Chapitre N — ». « Chapitre 1 — Tropiques africains », 1 → « Premier monde · Tropiques
 * africains » ; sans numéro connu : « Tropiques africains ».
 * @param {string} titreDuChapitre
 * @param {number|string|null} [numero] numéro de plateau du chapitre
 * @returns {string}
 */
function nomDuMonde(titreDuChapitre, numero = null) {
  const titre = String(titreDuChapitre || '').trim();
  const nom = titre.replace(PREFIXE_CHAPITRE, '').trim() || titre;
  return estMondeNumerote(numero) ? `${ORDINAUX_DU_MONDE[Number(numero)]} monde · ${nom}` : nom;
}

module.exports = {
  estMondeNumerote,
  nomDuMonde,
};
