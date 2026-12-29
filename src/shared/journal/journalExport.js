import { formatDateTime } from '../utils/formatDateTime.js';
import { IMAGE_TAG_RE, assetsNotInBody } from './journalImages.js';
import { parseJournalEmbeds } from './useJournalEmbedTitles.js';

const EMBED_RE = /<aside\b[^>]*>(?:\s*<\/aside>)?/gi;
/** Encarts acceptés par appel (`POST embeds/resolve`). */
const EMBEDS_PER_REQUEST = 200;

/** Légende d'une image écrite dans le texte, en HTML ou en Markdown. */
function imageCaption(tag) {
  if (tag.startsWith('!')) return tag.slice(2, tag.indexOf(']('));
  const doc = new DOMParser().parseFromString(tag, 'text/html');
  return doc.querySelector('img')?.getAttribute('alt') || '';
}

function imageMention(tag) {
  const caption = imageCaption(tag).trim();
  return caption ? `[Image : ${caption}]` : '[Image]';
}

function embedMention(tag, cards) {
  const [embed] = parseJournalEmbeds(tag);
  if (!embed) return '';
  const card = cards[`${embed.type}|${embed.ref}`];
  return card?.title
    ? `[${card.label || 'Élément inséré'} : ${card.title}]`
    : `[Élément inséré : ${embed.ref}]`;
}

/** Texte d'un article, lisible hors du site : ni adresse d'image ni balise d'encart. */
function exportBody(article, embedCards) {
  const body = String(article.bodyMarkdown || '');
  const text = body
    .replace(IMAGE_TAG_RE, imageMention)
    .replace(EMBED_RE, (tag) => embedMention(tag, embedCards))
    .trim();
  return [text, ...assetsNotInBody(article.assets, body).map(() => '[Image]')]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Titres des encarts cités par les articles. Sans réponse du serveur, l'export part quand même :
 * les encarts y gardent leur référence.
 */
export async function resolveExportEmbeds(articles, resolveEmbeds) {
  const embeds = parseJournalEmbeds(articles.map((a) => a.bodyMarkdown || '').join('\n'));
  const cards = {};
  try {
    for (let i = 0; i < embeds.length; i += EMBEDS_PER_REQUEST) {
      const res = await resolveEmbeds(embeds.slice(i, i + EMBEDS_PER_REQUEST));
      Object.assign(cards, res?.cards);
    }
  } catch {
    // voir ci-dessus
  }
  return cards;
}

/**
 * Export Markdown d'un carnet lu par un professeur / MJ (accompagnement pédagogique,
 * lecture seule). Une illustration y est une mention « [Image : légende] », jamais une adresse :
 * le fichier circule hors du site. Commun ForetMap / G&L : le produit ne fournit que le titre (`ui.words.titleOf`), ses métadonnées d'imports et, au
 * besoin, une ligne d'information par article (la zone côté ForetMap).
 *
 * @param {object} params
 * @param {string} params.title « Carnet de Éva Test », « Journal de lea »…
 * @param {object[]} [params.articles]
 * @param {object[]} [params.imports]
 * @param {(resourceType: string) => { label: string }} params.importTypeMeta
 * @param {(article: object) => string|null} [params.articleExtraLine] ligne ajoutée sous le titre
 * @param {Record<string, { label?: string, title?: string }>} [params.embedCards] encarts résolus
 *   (`resolveExportEmbeds`), par `type|ref`
 * @returns {string}
 */
export function buildJournalExport({
  title,
  articles = [],
  imports = [],
  importTypeMeta,
  articleExtraLine = null,
  embedCards = {},
}) {
  const rows = Array.isArray(articles) ? articles : [];
  const items = Array.isArray(imports) ? imports : [];
  const lines = [`# ${title}`, ''];
  lines.push(`_${rows.length} article(s) · ${items.length} import(s)_`, '');
  if (rows.length) {
    lines.push('## Articles', '');
    for (const a of rows) {
      lines.push(`### ${String(a.title || '').trim() || 'Article sans titre'}`);
      const meta = [];
      if (a.createdAt) meta.push(`créé le ${formatDateTime(a.createdAt)}`);
      if (a.updatedAt) meta.push(`modifié le ${formatDateTime(a.updatedAt)}`);
      if (meta.length) lines.push(`_${meta.join(' · ')}_`);
      const extra = typeof articleExtraLine === 'function' ? articleExtraLine(a) : null;
      if (extra) lines.push(`_${extra}_`);
      lines.push('', exportBody(a, embedCards) || '_(sans texte)_', '');
    }
  }
  if (items.length) {
    lines.push('## Éléments importés', '');
    for (const it of items) {
      const meta = importTypeMeta(it.resourceType);
      const when = it.createdAt ? ` (importé le ${formatDateTime(it.createdAt)})` : '';
      lines.push(`- ${meta.label} — ${it.title || it.resourceRef}${when}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
