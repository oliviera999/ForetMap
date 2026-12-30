/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/utils/pluralFr.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Accord au pluriel d'un nom compté (pluriel dès que `n` dépasse 1, comme en français : « 0 page »,
 * « 1 page », « 2 pages »). Contrat unique des petites fonctions `plural` / `pluriel` du front.
 *
 * Restent à part, pour un autre contrat : `pluriel` de `glTenirCaseEffetCore.js` (compte aussi
 * les nombres négatifs) et `pluralizeUnit` de `rewards/rewardsCore.js` (accorde une expression).
 *
 * Miroir CJS : `lib/shared/pluralFrCore.js` (`npm run sync:shared-cores`), dont se servent les
 * miroirs de `cooldownDuration.js` et de `glSortMomentsCore.js`.
 */

/** Le mot seul, accordé : `accordFr(2, 'zone')` → « zones ». */
function accordFr(n, singulier, pluriel = `${singulier}s`) {
  return n > 1 ? pluriel : singulier;
}

/** Le nombre et le mot : `compteFr(2, 'fouille')` → « 2 fouilles ». */
function compteFr(n, singulier, pluriel) {
  return `${n} ${accordFr(n, singulier, pluriel)}`;
}

module.exports = {
  accordFr,
  compteFr,
};
