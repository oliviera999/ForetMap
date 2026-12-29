/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glSablierFormatCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Sabliers : durées proposées et affichage. À part du calcul (`glSablierCore.js`), dont les écrans
 * du jeu n'ont pas besoin : leur temps restant vient du serveur.
 */

/** Durées proposées d'un clic, en minutes. */
const SABLIER_DUREES_MINUTES = Object.freeze([1, 2, 3, 5, 8, 10]);
const SABLIER_SECONDES_MIN = 10;
const SABLIER_SECONDES_MAX = 3600;

/** « 3:00 », « 0:07 » : minutes et secondes sur deux chiffres. */
function formatSablier(secondes) {
  const total = Math.max(0, Math.round(Number(secondes) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

module.exports = {
  SABLIER_DUREES_MINUTES,
  SABLIER_SECONDES_MIN,
  SABLIER_SECONDES_MAX,
  formatSablier,
};
