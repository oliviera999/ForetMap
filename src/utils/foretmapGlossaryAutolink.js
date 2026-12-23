/**
 * Auto-liens du glossaire **ForetMap** dans du Markdown ou du texte brut.
 *
 * Pendant exact de `src/gl/utils/glGlossaryAutolink.js` (GL) : même tronc commun
 * (`createTermAutolink`, `createTermAutolinkRenderers`), trois points de variation seulement.
 *
 * Les réglages, la classe CSS `fm-glossary-inline-link` et la barrière de vocabulaire viennent de
 * `foretmapGlossaryAutolinkCore.js`, dont le serveur a le miroir généré : un seul style pour un
 * seul geste, quel que soit l'écran.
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
  filterGlossaryItemsByDepth,
  hasGlossaryDepthBarrier,
  isGlossaryNiveauWithinDepth,
  mergeGlossaryLinkItems,
} from './foretmapGlossaryAutolinkCore.js';

export const {
  renderMarkdown: renderMarkdownWithGlossaryLinks,
  renderPlainText: renderPlainTextWithGlossaryLinks,
} = createTermAutolinkRenderers({
  buildEntries: buildGlossaryLinkEntries,
  autolinkPlainText,
  autolinkHtmlTextNodes,
});
