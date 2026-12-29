/**
 * Auto-liens du glossaire **ForetMap** dans du Markdown ou du texte brut.
 *
 * Pendant exact de `src/gl/utils/glGlossaryAutolink.js` (GL) : même tronc commun
 * (`createTermAutolink`, `createTermAutolinkRenderers`), trois points de variation seulement.
 *
 * Les réglages et la classe CSS `fm-glossary-inline-link` viennent de
 * `foretmapGlossaryAutolinkCore.js`, dont le serveur a le miroir généré : un seul style pour un
 * seul geste, quel que soit l'écran. La barrière de vocabulaire vient du cœur commun aux deux
 * produits, `glossaryDepthCore.js`.
 */
import { createTermAutolinkRenderers } from '../shared/glossary/termAutolinkRender.js';
import {
  autolinkHtmlTextNodes,
  autolinkPlainText,
  buildGlossaryLinkEntries,
} from './foretmapGlossaryAutolinkCore.js';

export {
  autolinkHtmlTextNodes,
  autolinkPlainText,
  buildGlossaryLinkEntries,
  mergeGlossaryLinkItems,
} from './foretmapGlossaryAutolinkCore.js';
export {
  filterGlossaryItemsByDepth,
  hasGlossaryDepthBarrier,
  isGlossaryNiveauWithinDepth,
} from '../shared/glossary/glossaryDepthCore.js';

export const {
  renderMarkdown: renderMarkdownWithGlossaryLinks,
  renderPlainText: renderPlainTextWithGlossaryLinks,
} = createTermAutolinkRenderers({
  buildEntries: buildGlossaryLinkEntries,
  autolinkPlainText,
  autolinkHtmlTextNodes,
});
