/**
 * Auto-liens du glossaire **ForetMap** : ce qui est commun au navigateur et au serveur.
 *
 * Réglages de l'auto-lien (champ de code, classe, attribut). La barrière de vocabulaire du collège,
 * commune à G&L, vit dans `src/shared/glossary/glossaryDepthCore.js`.
 * Le rendu Markdown vit dans `foretmapGlossaryAutolink.js` (front), l'injection dans les tutoriels
 * dans `lib/foretmapGlossaryAutolink.js` (serveur).
 *
 * Module pur ; `lib/shared/foretmapGlossaryAutolinkCore.js` est généré par
 * `npm run sync:shared-cores`.
 */
import { createTermAutolink } from '../shared/glossary/termAutolinkCore.js';

const autolink = createTermAutolink({
  codeField: 'glossary_code',
  cssClass: 'fm-glossary-inline-link',
  dataAttr: 'data-glossary-code',
});

/**
 * Fusionne l'index glossaire (auto-lien) avec des termes déjà liés à un contenu
 * (par ex. `presentation.glossaryTerms` d'une question de quiz).
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} baseItems
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} extraTerms
 */
export function mergeGlossaryLinkItems(baseItems = [], extraTerms = []) {
  return autolink.mergeItems(baseItems, extraTerms);
}

/**
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} items
 * @returns {Array<{ code: string, labels: string[] }>}
 */
export function buildGlossaryLinkEntries(items) {
  return autolink.buildEntries(items);
}

/**
 * @param {string} text
 * @param {Array<{ code: string, labels: string[] }>} entries
 * @returns {string}
 */
export function autolinkPlainText(text, entries) {
  return autolink.autolinkPlainText(text, entries);
}

/**
 * @param {string} html
 * @param {Array<{ code: string, labels: string[] }>} entries
 * @returns {string}
 */
export function autolinkHtmlTextNodes(html, entries) {
  return autolink.autolinkHtmlTextNodes(html, entries);
}
