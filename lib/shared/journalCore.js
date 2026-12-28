'use strict';

/**
 * Noyau commun des deux carnets : ForêtMap (`lib/fmUserJournal.js`) et G&L
 * (`lib/glPlayerJournal.js`). Fonctions pures sur le texte et les encarts, plus la lecture des
 * paramètres de requête que les deux routes partagent.
 *
 * Ce qui diffère reste dans chaque module : types d'encart, requêtes SQL, illustrations
 * autorisées et attributs reconnus sur une balise `<aside>`.
 */

const MAX_TITLE_LENGTH = 255;
const EXCERPT_MAX_CHARS = 160;

/** Texte brut : retire les balises HTML, normalise les espaces, tronque ~160 caractères. */
function truncatePlainText(raw, maxChars = EXCERPT_MAX_CHARS) {
  const plain = String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return null;
  const limit = Number.isFinite(maxChars) && maxChars > 0 ? maxChars : EXCERPT_MAX_CHARS;
  if ([...plain].length <= limit) return plain;
  return `${[...plain].slice(0, limit).join('').trimEnd()}…`;
}

/** Première adresse affichable (`http(s)://` ou `/uploads/`), ou `null`. */
function pickImageUrl(...candidates) {
  for (const c of candidates) {
    const s = c != null ? String(c).trim() : '';
    if (!s) continue;
    if (/^https?:\/\//i.test(s) || s.startsWith('/uploads/')) return s;
  }
  return null;
}

/** Carte d'un encart (`null` sans titre). */
function makeEmbedCard({ title, label, imageUrl = null, excerpt = null }) {
  const t = title != null ? String(title).trim() : '';
  if (!t) return null;
  return {
    title: t,
    label: label || '',
    imageUrl: imageUrl || null,
    excerpt: excerpt || null,
  };
}

/** Valeur du premier attribut présent dans la balise, rognée (`''` si aucun). */
function readFirstAttr(tagHtml, attrRes) {
  for (const re of attrRes) {
    const match = tagHtml.match(re);
    if (match) return String(match[1]).trim();
  }
  return '';
}

/**
 * Fabrique l'extracteur d'encarts d'un carnet.
 *
 * @param {object} format
 * @param {RegExp} format.tagRe balise `<aside>` reconnue
 * @param {RegExp[]} format.typeAttrs attributs portant le type, par ordre de priorité
 * @param {RegExp[]} format.refAttrs attributs portant la référence, par ordre de priorité
 * @returns {(bodyMarkdown: *) => Array<{ type: string, ref: string }>}
 */
function createJournalEmbedExtractor({ tagRe, typeAttrs, refAttrs }) {
  return function extractJournalEmbeds(bodyMarkdown) {
    const text = String(bodyMarkdown || '');
    const embeds = [];
    let match;
    // Expression neuve à chaque appel : `exec` avec le drapeau `g` garde sa position.
    const re = new RegExp(tagRe.source, 'gi');
    while ((match = re.exec(text)) !== null) {
      const type = readFirstAttr(match[0], typeAttrs).toLowerCase();
      const ref = readFirstAttr(match[0], refAttrs);
      if (type && ref) embeds.push({ type, ref });
    }
    return embeds;
  };
}

/** Longueur en points de code (un emoji compte pour un). */
function countJournalChars(bodyMarkdown) {
  return [...String(bodyMarkdown || '')].length;
}

// Expressions à temps linéaire : chaque classe exclut son propre caractère d'ouverture, pour qu'un
// texte truffé de « < » ou de « [ » ne fasse pas relire la suite à chaque occurrence. Les
// répétitions de groupe sont bornées : sans borne, un texte piégé de plusieurs Mo épuise la pile
// du moteur d'expressions (`RangeError`).
const URL_IN_PARENS = String.raw`\([^()]*(?:\([^()]*\)[^()]*){0,50}\)`;
const MD_IMAGE_RE = new RegExp(String.raw`!\[[^[\]]*\]${URL_IN_PARENS}`, 'g');
const MD_LINK_RE = new RegExp(String.raw`\[([^[\]]*)\]${URL_IN_PARENS}`, 'g');

/** Balise HTML ; un « > » entre guillemets (légende d'image) ne la termine pas. */
const HTML_TAG_RE = /<\/?[a-z][^<>"']*(?:(?:"[^"<]*"|'[^'<]*')[^<>"']*){0,100}>/gi;

/** Retire les encarts `<aside>…</aside>`, contenu compris (balise jamais fermée : texte gardé). */
function removeAsides(text) {
  const parts = text.split(/<\/aside\s*>/i);
  const tail = parts.pop();
  return parts.map((part) => part.split(/<aside\b/i, 1)[0]).join('') + tail;
}

/** Texte écrit par l'élève : sans encarts, commentaires, balises, images ni adresses. */
function writtenJournalText(bodyMarkdown) {
  return removeAsides(String(bodyMarkdown || ''))
    .replace(/<!--[^<]*?-->/g, '')
    .replace(HTML_TAG_RE, '')
    .replace(MD_IMAGE_RE, '')
    .replace(MD_LINK_RE, '$1')
    .replace(/(?:https?:\/\/|\bwww\.)\S+/gi, '');
}

/**
 * Longueur du texte **réellement écrit** par l'élève, en points de code : hors encarts (contenu
 * compris), images, balises HTML, commentaires et adresses. Le libellé d'un lien compte, une
 * entité HTML vaut un caractère, des blancs qui se suivent en valent un seul (ceux que laisse un
 * encart retiré ne sont pas du texte) et ceux des bords ne comptent pas.
 *
 * Mesure des seuils « article assez long » : « +1 regard du loin » de G&L (`lib/glVoyageur.js`) et
 * badge « Plume verte » de ForêtMap (`lib/rewards/metrics.js`). Jamais supérieure à
 * `CHAR_LENGTH(body_markdown)`, qui peut donc servir de premier tri en SQL. Le plafond de longueur
 * d'un article, lui, porte sur le texte brut (`countJournalChars`).
 */
function countWrittenJournalChars(bodyMarkdown) {
  const written = writtenJournalText(bodyMarkdown)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return [...written].length;
}

/**
 * Extrait en texte d'un article, pour une liste : le texte écrit, sans les signes de mise en forme
 * Markdown, coupé à `maxChars` points de code. Vide si l'article n'a pas de texte.
 */
function journalExcerpt(bodyMarkdown, maxChars) {
  const plain = writtenJournalText(bodyMarkdown)
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+])[ \t]+/gm, '')
    .replace(/\*\*|__|`/g, '');
  return truncatePlainText(plain, maxChars) || '';
}

/**
 * Encarts absents de la version enregistrée de l'article (même type et même référence, au nombre
 * près : un exemplaire de plus est nouveau).
 */
function newJournalEmbeds(embeds, previousEmbeds = []) {
  const keyOf = (embed) => JSON.stringify([embed.type, embed.ref]);
  const known = new Map();
  for (const embed of previousEmbeds) known.set(keyOf(embed), (known.get(keyOf(embed)) || 0) + 1);
  return embeds.filter((embed) => {
    const left = known.get(keyOf(embed)) || 0;
    if (left > 0) known.set(keyOf(embed), left - 1);
    return left === 0;
  });
}

/**
 * Contrôle des encarts d'un article. Seuls les **nouveaux** le sont : un encart déjà enregistré
 * dont l'élément a disparu depuis ne doit pas empêcher l'élève d'enregistrer la suite de son texte.
 *
 * @param {Array<{ type: string, ref: string }>} embeds
 * @param {(embed: { type: string, ref: string }) => Promise<{ ok?: true, error?: string, missing?: boolean }>} checkEmbed
 *   contrôle propre au produit ; `missing` = bien formé, mais élément introuvable
 * @param {object} [options]
 * @param {Array<{ type: string, ref: string }>} [options.previousEmbeds] encarts déjà enregistrés
 * @param {boolean} [options.tolerateMissing] accepte un élément introuvable (type et format
 *   restent contrôlés) : brouillon écrit hors ligne, envoyé après la disparition de l'élément
 * @returns {Promise<{ ok: true } | { error: string }>} premier refus rencontré
 */
async function checkNewJournalEmbeds(
  embeds,
  checkEmbed,
  { previousEmbeds = [], tolerateMissing = false } = {},
) {
  for (const embed of newJournalEmbeds(embeds, previousEmbeds)) {
    const result = await checkEmbed(embed);
    if (result.error && !(tolerateMissing && result.missing)) return { error: result.error };
  }
  return { ok: true };
}

/** Titre d'un article ou d'un import : rogné, 255 caractères au plus, `null` si vide. */
function normalizeArticleTitle(rawTitle) {
  const s = rawTitle == null ? '' : String(rawTitle).trim();
  if (!s) return null;
  return [...s].slice(0, MAX_TITLE_LENGTH).join('');
}

/** `:articleId` de l'URL ; répond 400 et rend `null` s'il n'est pas numérique. */
function parseArticleId(req, res) {
  const articleId = Number(req.params.articleId);
  if (!Number.isFinite(articleId)) {
    res.status(400).json({ error: 'Identifiant d’article invalide' });
    return null;
  }
  return articleId;
}

/**
 * Corps `{ pinned: boolean }`. N'accepte que des booléens stricts (pas de coercition
 * « truthy ») ; répond 400 et rend `null` sinon.
 */
function parsePinned(req, res) {
  const value = req.body?.pinned;
  if (value !== true && value !== false) {
    res.status(400).json({ error: 'Le champ « pinned » doit être un booléen' });
    return null;
  }
  return value;
}

module.exports = {
  truncatePlainText,
  pickImageUrl,
  makeEmbedCard,
  createJournalEmbedExtractor,
  countJournalChars,
  countWrittenJournalChars,
  journalExcerpt,
  newJournalEmbeds,
  checkNewJournalEmbeds,
  normalizeArticleTitle,
  parseArticleId,
  parsePinned,
};
