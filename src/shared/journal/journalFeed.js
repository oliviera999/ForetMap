import { normalizeSearchToken } from '../glossary/glossarySearchCore.js';
import { renderMarkdownToSafeHtml } from '../platform/markdown.js';

/**
 * Fil unifié du carnet (ForetMap « Mon carnet », G&L « Mon journal ») : fonctions pures,
 * sans React ni réseau. Les deux vues portaient la même copie de ce tri / filtre / recherche
 * (audit 2026-09-13, §4.5) ; la logique vit ici, une fois, et se teste sans rendu.
 */

export const DEFAULT_JOURNAL_LIMITS = Object.freeze({ maxChars: 0, maxAssets: 0 });

/** Horodatage numérique tolérant : `0` pour une date absente ou invalide. */
export function timeValue(value) {
  const t = value ? new Date(value).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}

/** Forme de comparaison : sans accents, casse ni ligatures (« cœur » = « coeur »), blancs réduits. */
function searchForm(value) {
  return normalizeSearchToken(value).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/\s+/g, ' ');
}

/** Texte que l'élève lit une fois le Markdown rendu : ni balises, ni attributs, ni adresses. */
function readableText(bodyMarkdown) {
  const html = renderMarkdownToSafeHtml(bodyMarkdown);
  if (!html) return '';
  // Une fin de bloc sépare deux mots ; une mise en gras au milieu d'un mot, non.
  const spaced = html.replace(/<(?:br|\/(?:p|div|li|h[1-6]|t[dhr]|blockquote|pre))\b/gi, ' $&');
  return new DOMParser().parseFromString(spaced, 'text/html').body.textContent;
}

/** Corps prêt à comparer, calculé une fois par version d'article (et non à chaque lettre tapée). */
const bodyFormCache = new WeakMap();
function bodySearchForm(article) {
  if (!bodyFormCache.has(article)) {
    bodyFormCache.set(article, searchForm(readableText(article.bodyMarkdown)));
  }
  return bodyFormCache.get(article);
}

/**
 * Construit le fil affiché : articles + imports, filtrés par type, par recherche plein texte
 * (insensible aux accents, sur le texte lisible seulement),
 * épinglés d'abord puis ordre chronologique choisi.
 *
 * @param {object} params
 * @param {Array<object>} params.articles
 * @param {Array<object>} params.imports
 * @param {'all'|'article'|'import'} [params.kindFilter='all']
 * @param {string} [params.search='']
 * @param {'recent'|'oldest'} [params.sortOrder='recent']
 * @returns {Array<{ kind: 'article'|'import', at: number, data: object }>}
 */
export function buildJournalTimeline({
  articles = [],
  imports = [],
  kindFilter = 'all',
  search = '',
  sortOrder = 'recent',
}) {
  let items = [
    ...articles.map((a) => ({ kind: 'article', at: timeValue(a.createdAt), data: a })),
    ...imports.map((i) => ({ kind: 'import', at: timeValue(i.createdAt), data: i })),
  ];
  if (kindFilter !== 'all') items = items.filter((it) => it.kind === kindFilter);
  const q = searchForm(search);
  if (q) {
    items = items.filter((it) =>
      it.kind === 'article'
        ? searchForm(it.data.title).includes(q) || bodySearchForm(it.data).includes(q)
        : searchForm(it.data.title).includes(q) || searchForm(it.data.resourceRef).includes(q),
    );
  }
  items.sort((x, y) => {
    const px = x.data.pinned ? 1 : 0;
    const py = y.data.pinned ? 1 : 0;
    if (px !== py) return py - px;
    return sortOrder === 'oldest' ? x.at - y.at : y.at - x.at;
  });
  return items;
}
