import { renderMarkdownToSafeHtml, sanitizeRichHtml } from '../platform/markdown.js';

/**
 * Fabrique des rendus auto-liés d'un glossaire : Markdown et texte brut (audit du 20/12/2026, E2).
 *
 * Séparée de `termAutolinkCore.js`, qui doit rester exécutable côté serveur : le rendu Markdown
 * amène `marked` et DOMPurify.
 *
 * Consommateurs : `src/utils/foretmapGlossaryAutolink.js`, `src/gl/utils/glGlossaryAutolink.js`,
 * `src/gl/utils/glLoreGlossaryAutolink.js`.
 *
 * @param {object} glossary primitives du glossaire (retour de `createTermAutolink`)
 * @param {(items: object[]) => object[]} glossary.buildEntries
 * @param {(text: string, entries: object[]) => string} glossary.autolinkPlainText
 * @param {(html: string, entries: object[]) => string} glossary.autolinkHtmlTextNodes
 * @param {{ journalEmbeds?: boolean }} [config] `journalEmbeds` : ce glossaire accepte l'option
 *   `allowJournalEmbeds` (glossaire SVT G&L seulement) ; sinon elle est ignorée.
 */
export function createTermAutolinkRenderers(
  { buildEntries, autolinkPlainText, autolinkHtmlTextNodes },
  { journalEmbeds = false } = {},
) {
  return {
    /**
     * Markdown rendu en HTML sûr (liens de glossaire autorisés), puis auto-lié.
     * @param {string} markdown
     * @param {object[]} items termes du glossaire
     * @param {{ allowImages?: boolean, allowJournalEmbeds?: boolean }} [options]
     * @returns {string}
     */
    renderMarkdown(markdown, items, options = {}) {
      const html = renderMarkdownToSafeHtml(markdown, {
        allowImages: options?.allowImages,
        allowJournalEmbeds: journalEmbeds && options?.allowJournalEmbeds,
        allowGlossaryLinks: true,
      });
      return autolinkHtmlTextNodes(html, buildEntries(items));
    },

    /**
     * Texte **brut** (énoncé de quiz, feuillet…) : le HTML est échappé **avant** insertion des
     * liens, puis le tout repasse au sanitizer — un `<script>` ou une `<img onerror>` saisis
     * dans le texte s'affichent tels quels, sans s'exécuter.
     * @param {string} text
     * @param {object[]} items termes du glossaire
     * @returns {string}
     */
    renderPlainText(text, items) {
      const safe = String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return sanitizeRichHtml(autolinkPlainText(safe, buildEntries(items)), {
        allowGlossaryLinks: true,
      });
    },
  };
}
