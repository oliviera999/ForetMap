/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/tempsDeReflexionCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Temps de réflexion : le bouton de réponse à une question ne s'allume qu'après quelques
 * secondes. Un conseil tenu par l'écran, jamais par le serveur. Noyau pur, commun à G&L (délai
 * de débat, réexporté par `glMainCore.js`) et à ForetMap (contrôle de compréhension).
 */

/** Réglage ForetMap `learning.gating.reflection_seconds` : défaut et maximum, en secondes. */
const REFLEXION_DEFAUT_SECONDES = 3;
const REFLEXION_MAX_SECONDES = 30;

/** Secondes qu'il reste avant que le bouton s'allume (0 : aucun délai, ou délai écoulé). */
function resteAvantReponse({ delaiSecondes = 0, ecouleMs = 0 } = {}) {
  const delai = Number(delaiSecondes);
  if (!Number.isFinite(delai) || delai <= 0) return 0;
  return Math.max(0, Math.ceil(delai - Math.max(0, Number(ecouleMs) || 0) / 1000));
}

/** Valeur du réglage ForetMap, bornée ; absente ou illisible : le défaut. */
function lireDelaiReflexion(valeur) {
  const n = valeur == null || valeur === '' ? NaN : Number(valeur);
  if (!Number.isFinite(n)) return REFLEXION_DEFAUT_SECONDES;
  return Math.max(0, Math.min(REFLEXION_MAX_SECONDES, Math.round(n)));
}

module.exports = {
  REFLEXION_DEFAUT_SECONDES,
  REFLEXION_MAX_SECONDES,
  resteAvantReponse,
  lireDelaiReflexion,
};
