'use strict';

/**
 * Noyau commun des deux carnets : ForêtMap (`lib/fmUserJournal.js`) et G&L
 * (`lib/glPlayerJournal.js`). Fonctions pures sur le texte et les encarts, plus la lecture des
 * paramètres de requête que les deux routes partagent.
 *
 * Ce qui diffère reste dans chaque module : types d'encart, requêtes SQL, illustrations
 * autorisées (route API ici, URL signée là) et attributs reconnus sur une balise `<aside>`.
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
  normalizeArticleTitle,
  parseArticleId,
  parsePinned,
};
