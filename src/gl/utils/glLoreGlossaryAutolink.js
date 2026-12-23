/**
 * Auto-liens du glossaire **lore** G&L (univers du jeu), séparé du glossaire SVT.
 *
 * Pendant exact de `glGlossaryAutolink.js` : même tronc commun, trois points de variation
 * seulement (champ de code, classe CSS, attribut de données). Le balayage travaille sur des
 * **chaînes** : aucune dépendance au DOM, il reste exécutable dans un test sans `document`.
 */
import { createTermAutolink } from '../../shared/glossary/termAutolinkCore.js';
import { createTermAutolinkRenderers } from '../../shared/glossary/termAutolinkRender.js';

const autolink = createTermAutolink({
  codeField: 'lore_code',
  cssClass: 'gl-lore-glossary-link',
  dataAttr: 'data-gl-lore-code',
});

export const {
  mergeItems: mergeLoreGlossaryLinkItems,
  buildEntries: buildLoreGlossaryLinkEntries,
  autolinkPlainText: autolinkLorePlainText,
  autolinkHtmlTextNodes: autolinkLoreHtmlTextNodes,
} = autolink;

export const {
  renderMarkdown: renderGlMarkdownWithLoreGlossaryLinks,
  renderPlainText: renderGlPlainTextWithLoreGlossaryLinks,
} = createTermAutolinkRenderers(autolink);
