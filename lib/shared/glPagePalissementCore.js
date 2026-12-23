/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glPagePalissementCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Le pâlissement d'une page (chantier « pages », lot feuille-1, DEC-182) : l'encre s'éclaircit,
 * le texte reste entier et lisible. Un seul rendu, partout où une page se lit. Cœur PUR, miroir
 * CJS `lib/shared/glPagePalissementCore.js`, régénéré par `npm run sync:shared-cores`.
 *
 *   opacité de l'encre = 1 − 0,45 × pâlissement / 100
 *
 * Une page toute pâle garde donc 55 % de son encre. `ENCRE_PALIE` sur `PAPIER_DE_LA_FEUILLE`
 * passe alors 4,5 pour 1 (`tests/gl-page-palissement-core.test.js`) : la feuille prend cette encre
 * dès qu'une page a pâli.
 */

/** Part de l'encre que perd une page toute pâle. */
const PERTE_D_ENCRE = 0.45;
/** L'encre d'une page qui pâlit, avant que l'opacité ne l'éclaircisse. */
const ENCRE_PALIE = '#000000';
/** Couleur moyenne du papier (`GL_page_feuille_nue`), et repli de la feuille sans son image. */
const PAPIER_DE_LA_FEUILLE = '#f4ecda';

/** Le pâlissement ramené entre 0 et 100 ; une valeur illisible vaut 0. */
function palissementBorne(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

/**
 * @param {unknown} pct pâlissement servi (`palissementPct`, `effacementPct`), 0 à 100
 * @returns {number} opacité de l'encre, de 1 (page intacte) à 0,55 (page toute pâle)
 */
function opaciteDeLEncre(pct) {
  return Math.round((1 - (PERTE_D_ENCRE * palissementBorne(pct)) / 100) * 1000) / 1000;
}

module.exports = {
  PERTE_D_ENCRE,
  ENCRE_PALIE,
  PAPIER_DE_LA_FEUILLE,
  palissementBorne,
  opaciteDeLEncre,
};
