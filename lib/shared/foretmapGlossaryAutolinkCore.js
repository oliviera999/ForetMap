/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/utils/foretmapGlossaryAutolinkCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Auto-liens du glossaire **ForetMap** : ce qui est commun au navigateur et au serveur.
 *
 * Réglages de l'auto-lien (champ de code, classe, attribut) et barrière de vocabulaire du collège.
 * Le rendu Markdown vit dans `foretmapGlossaryAutolink.js` (front), l'injection dans les tutoriels
 * dans `lib/foretmapGlossaryAutolink.js` (serveur).
 *
 * Module pur ; `lib/shared/foretmapGlossaryAutolinkCore.js` est généré par
 * `npm run sync:shared-cores`.
 */
const { createTermAutolink } = require('./termAutolinkCore');
const { glossaryNiveauEntryPalier } = require('./pedagoScales');

const autolink = createTermAutolink({
  codeField: 'glossary_code',
  cssClass: 'fm-glossary-inline-link',
  dataAttr: 'data-glossary-code',
});

/**
 * Barrière de vocabulaire **douce** (chantier collège, flux C2) : un terme est « dans le
 * palier » si son palier d'entrée (`GLOSSARY_NIVEAU_ENTRY` : `base` → cycle 3,
 * `approfondissement` → cycle 4, `avance` → seconde) ne dépasse pas celui de la profondeur
 * maximale `depthMax` (règle `glossary_depth_max` de la table de visibilité).
 *
 * Prudence : `depthMax` nul ou inconnu = pas de filtre ; terme sans profondeur connue = gardé.
 * Le filtre ne touche que l'auto-lien et la liste par défaut, jamais la fiche d'un terme.
 *
 * @param {string|null|undefined} termNiveau profondeur du terme (`glossary_terms.niveau`)
 * @param {string|null|undefined} depthMax profondeur maximale du palier, ou `null`
 * @returns {boolean}
 */
function isGlossaryNiveauWithinDepth(termNiveau, depthMax) {
  const maxPalier = glossaryNiveauEntryPalier(depthMax);
  if (maxPalier == null) return true;
  const termPalier = glossaryNiveauEntryPalier(termNiveau);
  if (termPalier == null) return true;
  return termPalier <= maxPalier;
}

/**
 * Vrai si `depthMax` pose une barrière (profondeur connue) ; `null` ou inconnue : aucune.
 * Sert aussi de signal du mode « collège simplifié » des fiches de glossaire.
 * @param {string|null|undefined} depthMax
 */
function hasGlossaryDepthBarrier(depthMax) {
  return glossaryNiveauEntryPalier(depthMax) != null;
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
  if (glossaryNiveauEntryPalier(depthMax) == null) return list;
  return list.filter((item) => isGlossaryNiveauWithinDepth(item?.niveau, depthMax));
}

/**
 * Fusionne l'index glossaire (auto-lien) avec des termes déjà liés à un contenu
 * (par ex. `presentation.glossaryTerms` d'une question de quiz).
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} baseItems
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} extraTerms
 */
function mergeGlossaryLinkItems(baseItems = [], extraTerms = []) {
  return autolink.mergeItems(baseItems, extraTerms);
}

/**
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} items
 * @returns {Array<{ code: string, labels: string[] }>}
 */
function buildGlossaryLinkEntries(items) {
  return autolink.buildEntries(items);
}

/**
 * @param {string} text
 * @param {Array<{ code: string, labels: string[] }>} entries
 * @returns {string}
 */
function autolinkPlainText(text, entries) {
  return autolink.autolinkPlainText(text, entries);
}

/**
 * @param {string} html
 * @param {Array<{ code: string, labels: string[] }>} entries
 * @returns {string}
 */
function autolinkHtmlTextNodes(html, entries) {
  return autolink.autolinkHtmlTextNodes(html, entries);
}

module.exports = {
  isGlossaryNiveauWithinDepth,
  hasGlossaryDepthBarrier,
  filterGlossaryItemsByDepth,
  mergeGlossaryLinkItems,
  buildGlossaryLinkEntries,
  autolinkPlainText,
  autolinkHtmlTextNodes,
};
