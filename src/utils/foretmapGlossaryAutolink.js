/**
 * Auto-liens du glossaire **ForetMap** dans du Markdown ou du texte brut.
 *
 * Pendant exact de `src/gl/utils/glGlossaryAutolink.js` (GL) : même tronc commun
 * (`createTermAutolink`), trois points de variation seulement.
 *
 * Les réglages, la classe CSS `fm-glossary-inline-link` et la barrière de vocabulaire viennent de
 * `foretmapGlossaryAutolinkCore.js`, dont le serveur a le miroir généré : un seul style pour un
 * seul geste, quel que soit l'écran.
 */
import { renderMarkdownToSafeHtml, sanitizeRichHtml } from '../shared/platform/markdown.js';
import {
  autolinkHtmlTextNodes,
  autolinkPlainText,
  buildGlossaryLinkEntries,
} from './foretmapGlossaryAutolinkCore.js';

export {
  autolinkHtmlTextNodes,
  autolinkPlainText,
  buildGlossaryLinkEntries,
  filterGlossaryItemsByDepth,
  hasGlossaryDepthBarrier,
  isGlossaryNiveauWithinDepth,
  mergeGlossaryLinkItems,
} from './foretmapGlossaryAutolinkCore.js';

/**
 * Markdown ForetMap rendu en HTML sûr, puis auto-lié.
 * @param {string} markdown
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} glossaryItems
 * @param {{ allowImages?: boolean }} [options]
 * @returns {string}
 */
export function renderMarkdownWithGlossaryLinks(markdown, glossaryItems, options = {}) {
  const html = renderMarkdownToSafeHtml(markdown, {
    allowImages: options?.allowImages,
    allowGlossaryLinks: true,
  });
  const entries = buildGlossaryLinkEntries(glossaryItems);
  return autolinkHtmlTextNodes(html, entries);
}

/**
 * Texte **brut** ForetMap (énoncé de quiz, description d'interaction…) : le HTML
 * est échappé **avant** insertion des liens, puis le tout repasse au sanitizer.
 * @param {string} text
 * @param {Array<{ glossary_code?: string, terme?: string, variantes?: string }>} glossaryItems
 * @returns {string}
 */
export function renderPlainTextWithGlossaryLinks(text, glossaryItems) {
  const safe = String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const entries = buildGlossaryLinkEntries(glossaryItems);
  const linked = autolinkPlainText(safe, entries);
  return sanitizeRichHtml(linked, { allowGlossaryLinks: true });
}
