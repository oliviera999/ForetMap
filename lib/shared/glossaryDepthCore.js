/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glossary/glossaryDepthCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Barrière de vocabulaire **douce**, commune à ForetMap et à G&L : un terme est « dans le palier »
 * si sa profondeur (`GLOSSARY_NIVEAU_ENUM`, du plus simple au plus avancé) ne dépasse pas la
 * profondeur maximale `depthMax`, lue dans la table de visibilité (règle `glossary_depth_max` de
 * `pedagoVisibilityCore.js`).
 *
 * Prudence : `depthMax` nul ou inconnu = pas de filtre ; terme sans profondeur connue = gardé.
 * Le filtre ne touche que l'auto-lien et la liste par défaut, jamais la fiche d'un terme.
 *
 * Module pur ; miroir CJS `lib/shared/glossaryDepthCore.js` (`npm run sync:shared-cores`).
 */
const { GLOSSARY_NIVEAU_ENUM } = require('./pedagoEnums');

/** Rang d'une profondeur (`base` → 0 … `avance` → 2), ou -1. */
function depthRank(niveau) {
  const key = String(niveau == null ? '' : niveau)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  return GLOSSARY_NIVEAU_ENUM.values.indexOf(key);
}

/**
 * @param {string|null|undefined} termNiveau profondeur du terme (colonne `niveau`)
 * @param {string|null|undefined} depthMax profondeur maximale du palier, ou `null`
 * @returns {boolean}
 */
function isGlossaryNiveauWithinDepth(termNiveau, depthMax) {
  const max = depthRank(depthMax);
  if (max < 0) return true;
  return depthRank(termNiveau) <= max;
}

/**
 * Vrai si `depthMax` pose une barrière (profondeur connue) ; `null` ou inconnue : aucune.
 * Sert aussi de signal du mode « collège simplifié » des fiches de glossaire de ForetMap.
 * @param {string|null|undefined} depthMax
 */
function hasGlossaryDepthBarrier(depthMax) {
  return depthRank(depthMax) >= 0;
}

/**
 * Items de glossaire dont la profondeur est dans le palier (copie ; même tableau si aucun
 * filtre ne s'applique, pour garder les mémoïsations stables).
 * @template {{ niveau?: string|null }} T
 * @param {T[]} items
 * @param {string|null|undefined} depthMax
 * @returns {T[]}
 */
function filterGlossaryItemsByDepth(items, depthMax) {
  const list = Array.isArray(items) ? items : [];
  if (!hasGlossaryDepthBarrier(depthMax)) return list;
  return list.filter((item) => isGlossaryNiveauWithinDepth(item?.niveau, depthMax));
}

module.exports = {
  isGlossaryNiveauWithinDepth,
  hasGlossaryDepthBarrier,
  filterGlossaryItemsByDepth,
};
