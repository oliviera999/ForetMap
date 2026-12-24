/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glFanionsCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Les fanions des équipes (`DEC-195`) : six couleurs franches, données dans l'ordre et jamais au
 * hasard ; deux équipes d'une partie n'ont jamais la même. Noyau pur, partagé par le serveur
 * (miroir `lib/shared/`, `lib/gl/teamNaming.js`) et la console du prof.
 */

/** La palette, dans l'ordre où elle se donne : bleu, jaune, rouge, crème, rose, noir. */
const PALETTE_DES_FANIONS = Object.freeze([
  '#2446c8',
  '#ffd21f',
  '#e0243a',
  '#f7f3e8',
  '#f472d0',
  '#1c1c1c',
]);

/** Au-delà de six équipes : des teintes de réserve, plutôt que deux fois la même. */
const RESERVE_DES_FANIONS = Object.freeze([
  '#f97316',
  '#0f9d8a',
  '#7a3ff2',
  '#84cc16',
  '#7c3f1d',
  '#38bdf8',
]);

function cleDeCouleur(couleur) {
  return String(couleur || '')
    .trim()
    .toLowerCase();
}

/**
 * Les `nombre` premières couleurs libres, dans l'ordre. Palette et réserve épuisées (plus de
 * douze équipes), on repart du début.
 * @param {number} nombre
 * @param {string[]} [prises] couleurs déjà portées dans la partie
 * @returns {string[]}
 */
function couleursLibres(nombre, prises = []) {
  const n = Math.max(0, Math.trunc(Number(nombre) || 0));
  const portees = new Set((prises || []).map(cleDeCouleur));
  const toutes = [...PALETTE_DES_FANIONS, ...RESERVE_DES_FANIONS];
  const libres = toutes.filter((c) => !portees.has(c));
  return Array.from({ length: n }, (_, i) =>
    i < libres.length ? libres[i] : toutes[(i - libres.length) % toutes.length],
  );
}

/** Vrai si une autre équipe de la partie porte déjà cette couleur. */
function couleurPrise(couleur, prises = []) {
  const cle = cleDeCouleur(couleur);
  return Boolean(cle) && (prises || []).some((c) => cleDeCouleur(c) === cle);
}

module.exports = {
  PALETTE_DES_FANIONS,
  RESERVE_DES_FANIONS,
  couleursLibres,
  couleurPrise,
};
