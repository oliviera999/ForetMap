/**
 * Auto-liens du glossaire SVT de G&L dans du Markdown ou du texte brut.
 *
 * Tronc commun : `createTermAutolink` (balayage de chaîne) et `createTermAutolinkRenderers`
 * (rendus). `mergeGlossaryLinkItems` fusionne l'index avec les termes liés à une question.
 */
import { createTermAutolink } from '../../shared/glossary/termAutolinkCore.js';
import { createTermAutolinkRenderers } from '../../shared/glossary/termAutolinkRender.js';

const autolink = createTermAutolink({
  codeField: 'glossary_code',
  cssClass: 'gl-glossary-inline-link',
  dataAttr: 'data-gl-glossary-code',
});

export const {
  mergeItems: mergeGlossaryLinkItems,
  buildEntries: buildGlossaryLinkEntries,
  autolinkPlainText,
  autolinkHtmlTextNodes,
} = autolink;

export const {
  renderMarkdown: renderGlMarkdownWithGlossaryLinks,
  renderPlainText: renderGlPlainTextWithGlossaryLinks,
} = createTermAutolinkRenderers(autolink, { journalEmbeds: true });
