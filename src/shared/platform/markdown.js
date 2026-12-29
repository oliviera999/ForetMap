/**
 * Markdown léger ForetMap : parse + sanitization (client et tests Node).
 */
import { marked } from 'marked';
import DOMPurify from 'isomorphic-dompurify';
import { repairSupplementaryPlaneEmojiMojibake } from '../emojiMojibakeCore.js';
import {
  glImageFrameToImgFillStyle,
  glImageFrameToWrapStyle,
  parseGlImageFrameAttr,
  serializeGlImageFrameAttr,
} from '../image-frame/glImageFrame.js';
import { resolveExternalImageUrl, unwrapRelayedImageUrl } from '../privacy/externalAssets.js';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'ul',
  'ol',
  'li',
  'a',
  'h1',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'hr',
];
const ALLOWED_ATTR = ['href', 'rel', 'target', 'title', 'aria-label'];
const ALLOWED_TAGS_WITH_IMAGES = [...ALLOWED_TAGS, 'img', 'figure'];
const ALLOWED_ATTR_WITH_IMAGES = [
  ...ALLOWED_ATTR,
  'src',
  'alt',
  'title',
  'loading',
  'decoding',
  'class',
  'data-gl-frame',
  'data-gl-md-src',
  'style',
];
const ALLOWED_TAGS_WITH_JOURNAL = [...ALLOWED_TAGS_WITH_IMAGES, 'aside'];
const ALLOWED_ATTR_WITH_JOURNAL = [
  ...ALLOWED_ATTR_WITH_IMAGES,
  'data-gl-embed-type',
  'data-gl-ref',
  'data-embed-type',
  'data-ref',
];
/**
 * Auto-liens de glossaire reconnus par le sanitizer : attribut de données portant
 * le code du terme → classe CSS de l'ancre. Un lien qui porte l'un de ces attributs
 * est normalisé (`href="#"`, sans cible externe) au lieu d'être muet.
 *
 * - `data-gl-glossary-code` : glossaire SVT G&L ;
 * - `data-glossary-code`    : glossaire ForetMap (audit A12 — sans cette
 *   autorisation, DOMPurify supprimait l'attribut et le lien restait muet) ;
 * - `data-gl-lore-code`     : glossaire lore G&L (lot B5 — même traitement, pour
 *   que le texte brut lore puisse être échappé puis assaini comme les autres).
 */
/**
 * Politique de lien du contenu éditorial (descriptions de zones et de repères, compléments
 * réservés, textes de visite, contenus GL…).
 *
 * Trois familles seulement, tout le reste perd son `href` :
 * - `external` : `http(s):` — sort de l'application, donc **nouvel onglet**
 *   (`target="_blank"`) et `rel="noopener noreferrer"` (l'onglet ouvert ne peut pas piloter
 *   celui d'origine, et l'URL de l'application ne fuit pas dans le `Referer`) ;
 * - `internal` : chemin absolu de l'application (`/tutoriels/3`, `/visite?zone=z1`) — on
 *   **reste dans l'onglet**, comme n'importe quelle navigation interne ;
 * - `contact` : `mailto:` / `tel:` — pas de nouvel onglet, c'est l'appareil qui prend la main.
 *
 * Avant ce lot, tout ce qui n'était pas `http(s)` perdait son `href` : un lien interne saisi
 * dans une description devenait muet à l'affichage **et disparaissait à l'enregistrement**
 * (`htmlToMarkdownWith` assainit avant Turndown : sans `href`, plus d'ancre, donc plus de
 * lien dans le Markdown stocké). Silencieux pour l'auteur, qui croyait son lien posé.
 *
 * `//exemple.org` et `/\exemple.org` sont refusés : les deux valent une origine externe
 * déguisée en chemin (le second parce que les navigateurs normalisent `\` en `/`).
 */
const INTERNAL_HREF_RE = /^\/(?![/\\])[^\s<>"'`]*$/;
const CONTACT_HREF_RE = /^(?:mailto|tel):[^\s<>"'`]+$/i;

/**
 * @param {string} href
 * @returns {'external' | 'internal' | 'contact' | null} `null` = à neutraliser.
 */
function classifyLinkHref(href) {
  const raw = String(href || '').trim();
  if (!raw) return null;
  if (/^https?:/i.test(raw)) return 'external';
  if (CONTACT_HREF_RE.test(raw)) return 'contact';
  if (INTERNAL_HREF_RE.test(raw)) return 'internal';
  return null;
}

/** Suffixe annoncé aux lecteurs d'écran sur un lien qui ouvre un onglet. */
const EXTERNAL_LINK_HINT = '(ouvre un nouvel onglet)';

/**
 * Nom accessible d'un lien externe : son propre texte, suivi de l'avertissement. L'icône « ↗ »
 * ajoutée en CSS (`.markdown-content a[target='_blank']::after`) ne porte que le signal visuel ;
 * sans ce libellé, rien n'annonce le changement d'onglet hors de l'écran.
 */
function externalLinkAriaLabel(node) {
  const text = String(node.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return EXTERNAL_LINK_HINT;
  if (text.endsWith(EXTERNAL_LINK_HINT)) return text;
  return `${text} ${EXTERNAL_LINK_HINT}`;
}

const GLOSSARY_LINK_KINDS = [
  { attr: 'data-gl-glossary-code', cssClass: 'gl-glossary-inline-link' },
  { attr: 'data-glossary-code', cssClass: 'fm-glossary-inline-link' },
  { attr: 'data-gl-lore-code', cssClass: 'gl-lore-glossary-link' },
];
const ALLOWED_ATTR_WITH_GLOSSARY = [
  ...ALLOWED_ATTR,
  'class',
  ...GLOSSARY_LINK_KINDS.map((kind) => kind.attr),
];
/** Types d’encarts GL + FM (sanitize commun). */
const JOURNAL_EMBED_TYPES = new Set([
  'spell',
  'species',
  'glossary',
  'chapter',
  'module_stub',
  'plant',
  'tutorial',
  'zone',
  'species_observation',
  'id_key',
]);

marked.setOptions({
  breaks: true,
  gfm: true,
});

/**
 * Cache LRU du rendu `marked.parse()` : les longues listes (glossaire, lore,
 * carnet) re-parsent en boucle les mêmes textes à chaque rendu. Le parse est
 * déterministe à partir du texte brut → mémoïsation par clé, éviction FIFO.
 */
const MARKED_CACHE_MAX = 300;
const markedParseCache = new Map();

function parseMarkdownCached(raw) {
  const cached = markedParseCache.get(raw);
  if (cached !== undefined) {
    // Rafraîchit l'ancienneté (LRU) : re-insertion en fin d'ordre.
    markedParseCache.delete(raw);
    markedParseCache.set(raw, cached);
    return cached;
  }
  const parsed = marked.parse(raw, { async: false });
  const html = typeof parsed === 'string' ? parsed : '';
  markedParseCache.set(raw, html);
  if (markedParseCache.size > MARKED_CACHE_MAX) {
    // Évince l'entrée la plus ancienne (première clé insérée).
    markedParseCache.delete(markedParseCache.keys().next().value);
  }
  return html;
}

/** Objet de style React → attribut `style` (`maxWidth` → `max-width`), sans échappement. */
export function styleObjectToString(style) {
  return Object.entries(style || {})
    .map(
      ([key, value]) => `${key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)}:${value}`,
    )
    .join(';');
}

function decodeHtmlAttr(value) {
  return String(value || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function wrapMarkdownContentImagesWithDom(doc, source) {
  const template = doc.createElement('template');
  template.innerHTML = source;
  const images = template.content.querySelectorAll('img.gl-content-image');
  images.forEach((img) => {
    if (img.parentElement?.classList?.contains('gl-content-image-wrap')) return;
    const frame = parseGlImageFrameAttr(img.getAttribute('data-gl-frame'), 'markdown');
    const wrap = doc.createElement('figure');
    wrap.className = 'gl-content-image-wrap';
    const wrapStyle = styleObjectToString(glImageFrameToWrapStyle(frame, 'markdown'));
    if (wrapStyle) wrap.setAttribute('style', wrapStyle);
    img.setAttribute('style', styleObjectToString(glImageFrameToImgFillStyle(frame, 'markdown')));
    img.parentNode?.insertBefore(wrap, img);
    wrap.appendChild(img);
  });
  return template.innerHTML;
}

function wrapMarkdownContentImagesWithString(source) {
  return source.replace(
    /<img\b([^>]*\bclass="[^"]*\bgl-content-image\b[^"]*"[^>]*)>/gi,
    (imgTag) => {
      if (/gl-content-image-wrap/i.test(imgTag)) return imgTag;
      const frameMatch = imgTag.match(/data-gl-frame=(['"])(.*?)\1/i);
      const frame = parseGlImageFrameAttr(decodeHtmlAttr(frameMatch?.[2]), 'markdown');
      const wrapStyle = styleObjectToString(glImageFrameToWrapStyle(frame, 'markdown'));
      const fillStyle = styleObjectToString(glImageFrameToImgFillStyle(frame, 'markdown'));
      const imgWithoutStyle = imgTag.replace(/\sstyle=(['"]).*?\1/i, '');
      const imgWithFill = imgWithoutStyle.replace(/>$/, ` style="${fillStyle}">`);
      const wrapOpen = `<figure class="gl-content-image-wrap"${
        wrapStyle ? ` style="${wrapStyle}"` : ''
      }>`;
      return `${wrapOpen}${imgWithFill}</figure>`;
    },
  );
}

function wrapMarkdownContentImages(html) {
  const source = String(html || '');
  if (!source.includes('gl-content-image')) return source;
  if (typeof document !== 'undefined') {
    return wrapMarkdownContentImagesWithDom(document, source);
  }
  return wrapMarkdownContentImagesWithString(source);
}

/**
 * Sources d'image admises dans un contenu riche : hôte HTTPS (ou HTTP historique), fichiers
 * publics `/uploads/` et `/maps/`, relais d'images tierces, illustrations du carnet et de « Mon
 * journal » (servies derrière jeton, réécrites en blob par `useAuthedHtmlImages`).
 */
const MARKDOWN_IMAGE_SRC_RES = [
  /^https?:\/\//i,
  /^\/uploads\//i,
  /^\/maps\//i,
  /^(?:\/[\w-]+)*\/api\/media\/remote\?url=/i,
  /^\/api\/(?:user-journal|gl\/player-journal)\/assets\/\d+\/file$/i,
];

function isAllowedMarkdownImageSrc(src) {
  return MARKDOWN_IMAGE_SRC_RES.some((re) => re.test(src));
}

/**
 * Propriétés CSS admises dans l'attribut `style` d'un contenu riche (audit sécurité du
 * 30/09/2026, AP8). Avant, `style` était permis sur **toutes** les balises dès que les images
 * l'étaient : un élève pouvait écrire, dans son carnet lu par le professeur, un
 * `<p style="position:fixed;inset:0">` qui recouvrait l'écran (hameçonnage), ou charger une
 * image tierce par `background:url(https://…)` malgré le mode « local » des images externes.
 *
 * Désormais : `style` seulement sur `img` et sur son cadre `figure.gl-content-image-wrap`
 * (seule `figure` que le sanitizer conserve), limité aux propriétés de dimension et de cadrage
 * produites par `glImageFrame`, avec des valeurs simples (pas de `url(`, de fonction, de
 * commentaire ni d'échappement). Hook `uponSanitizeAttribute` de DOMPurify —
 * https://github.com/cure53/DOMPurify#hooks (Apache-2.0 / MPL-2.0).
 */
const RICH_STYLE_ALLOWED_PROPERTIES = new Set([
  'width',
  'height',
  'max-width',
  'max-height',
  'min-width',
  'min-height',
  'object-fit',
  'object-position',
  'aspect-ratio',
  'display',
]);
const RICH_STYLE_DISPLAY_VALUES = new Set(['block', 'inline', 'inline-block', 'none']);
const RICH_STYLE_VALUE_RE = /^[a-z0-9.%\s/-]{1,64}$/i;
const RICH_STYLE_TAGS = new Set(['IMG', 'FIGURE']);

/**
 * Filtre une déclaration `style` : ne garde que les propriétés de la liste blanche, aux
 * valeurs simples. Renvoie `''` si rien ne reste.
 * @param {string} raw
 * @returns {string}
 */
export function filterRichInlineStyle(raw) {
  const kept = [];
  for (const declaration of String(raw || '').split(';')) {
    const colon = declaration.indexOf(':');
    if (colon <= 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration
      .slice(colon + 1)
      .trim()
      .replace(/\s+/g, ' ');
    if (!RICH_STYLE_ALLOWED_PROPERTIES.has(property)) continue;
    if (!value || !RICH_STYLE_VALUE_RE.test(value)) continue;
    if (property === 'display' && !RICH_STYLE_DISPLAY_VALUES.has(value.toLowerCase())) continue;
    kept.push(`${property}: ${value}`);
  }
  return kept.join('; ');
}

/** Vrai pendant un `sanitizeRichHtml` : le hook de style ne touche pas les autres appels. */
let richSanitizeDepth = 0;
/**
 * `false` pendant un nettoyage destiné à l'ENREGISTREMENT (conversion HTML → Markdown) : les
 * images gardent leur adresse d'origine. `true` (défaut) pour l'affichage : relais selon le mode.
 */
let richRelayImages = true;

DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (richSanitizeDepth === 0 || data?.attrName !== 'style') return;
  if (!RICH_STYLE_TAGS.has(String(node?.tagName || '').toUpperCase())) {
    data.keepAttr = false;
    return;
  }
  const filtered = filterRichInlineStyle(data.attrValue);
  if (!filtered) {
    data.keepAttr = false;
    return;
  }
  data.attrValue = filtered;
});

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    // Ancre de glossaire (SVT G&L, ForetMap ou lore G&L) : même traitement pour les
    // trois, seule la classe change — celle de ForetMap est identique à celle
    // produite côté serveur pour les tutoriels.
    const glossaryKind = GLOSSARY_LINK_KINDS.find((kind) =>
      String(node.getAttribute(kind.attr) || '').trim(),
    );
    if (glossaryKind) {
      node.setAttribute('href', '#');
      node.removeAttribute('target');
      node.removeAttribute('rel');
      const className = String(node.getAttribute('class') || '').trim();
      if (!className.split(/\s+/).includes(glossaryKind.cssClass)) {
        node.setAttribute('class', `${className} ${glossaryKind.cssClass}`.trim());
      }
      return;
    }
    const href = node.getAttribute('href') || '';
    const kind = classifyLinkHref(href);
    if (kind === 'external') {
      node.setAttribute('rel', 'noopener noreferrer');
      node.setAttribute('target', '_blank');
      node.setAttribute('aria-label', externalLinkAriaLabel(node));
    } else if (kind === 'internal' || kind === 'contact') {
      // Navigation interne / appel / courriel : même onglet, et pas de `rel` d'isolement
      // hérité d'un HTML collé.
      node.removeAttribute('target');
      node.removeAttribute('rel');
      node.removeAttribute('aria-label');
    } else {
      node.removeAttribute('href');
      node.removeAttribute('target');
      node.removeAttribute('rel');
      node.removeAttribute('aria-label');
    }
  }
  if (node.tagName === 'IMG') {
    // Adresse d'origine : une adresse déjà relayée (affichage précédent, ou contenu qui l'a
    // enregistrée) est ramenée à l'image d'origine. `data-gl-md-src` n'est jamais lu ici : G&L y
    // garde ses références internes (`scene:N`, clés legacy) pour son propre aller-retour.
    const src = unwrapRelayedImageUrl(String(node.getAttribute('src') || '').trim());
    if (!isAllowedMarkdownImageSrc(src)) {
      node.remove();
      return;
    }
    const shown = richRelayImages ? resolveExternalImageUrl(src) : src;
    node.setAttribute('src', shown);
    if (shown !== src && !node.getAttribute('data-gl-md-src')) {
      node.setAttribute('data-gl-md-src', src);
    }
    if (!node.getAttribute('loading')) node.setAttribute('loading', 'lazy');
    node.setAttribute('decoding', 'async');
    const frame = parseGlImageFrameAttr(node.getAttribute('data-gl-frame'), 'markdown');
    node.setAttribute('data-gl-frame', serializeGlImageFrameAttr(frame, 'markdown'));
    const className = String(node.getAttribute('class') || '').trim();
    if (!className.includes('gl-content-image')) {
      node.setAttribute('class', `${className} gl-content-image`.trim());
    }
    if (!node.parentElement?.classList?.contains('gl-content-image-wrap')) {
      node.removeAttribute('style');
    }
  }
  if (node.tagName === 'FIGURE') {
    const className = String(node.getAttribute('class') || '').trim();
    if (!className.includes('gl-content-image-wrap')) {
      node.remove();
      return;
    }
    node.setAttribute('class', 'gl-content-image-wrap');
    const img = node.querySelector('img.gl-content-image');
    if (!img) {
      node.remove();
    }
  }
  if (node.tagName === 'ASIDE') {
    const className = String(node.getAttribute('class') || '');
    const isGlEmbed = className.includes('gl-journal-embed');
    const isFmEmbed = className.includes('journal-embed');
    if (!isGlEmbed && !isFmEmbed) {
      node.remove();
      return;
    }
    const embedType = String(
      node.getAttribute('data-embed-type') || node.getAttribute('data-gl-embed-type') || '',
    )
      .trim()
      .toLowerCase();
    const embedRef = String(
      node.getAttribute('data-ref') || node.getAttribute('data-gl-ref') || '',
    ).trim();
    if (!JOURNAL_EMBED_TYPES.has(embedType) || !embedRef) {
      node.remove();
      return;
    }
    if (isFmEmbed && !isGlEmbed) {
      node.setAttribute('class', 'journal-embed');
      node.setAttribute('data-embed-type', embedType);
      node.setAttribute('data-ref', embedRef);
      node.removeAttribute('data-gl-embed-type');
      node.removeAttribute('data-gl-ref');
    } else {
      node.setAttribute('class', 'gl-journal-embed');
      node.setAttribute('data-gl-embed-type', embedType);
      node.setAttribute('data-gl-ref', embedRef);
    }
  }
});

/**
 * @param {string} markdown
 * @param {{ allowImages?: boolean }} [options]
 * @returns {string} HTML sécurisé (chaîne vide si entrée vide)
 */
export { classifyLinkHref, EXTERNAL_LINK_HINT };

/**
 * Message d'aide unique pour la saisie d'une URL (barre d'outils de l'éditeur riche,
 * documentation d'API). Aligné mot pour mot sur `classifyLinkHref` — un seul endroit à
 * corriger si la politique de lien bouge.
 */
export const LINK_INPUT_HELP =
  'Adresse externe (https://…, ouverte dans un nouvel onglet), page de l’application ' +
  '(/tutoriels/3) ou contact (mailto: / tel:).';

export function renderMarkdownToSafeHtml(markdown, options = {}) {
  const raw = repairSupplementaryPlaneEmojiMojibake(String(markdown ?? '').trim());
  if (!raw) return '';
  const html = parseMarkdownCached(raw);
  return sanitizeRichHtml(html, {
    allowImages: options?.allowImages,
    allowJournalEmbeds: options?.allowJournalEmbeds,
    allowGlossaryLinks: options?.allowGlossaryLinks,
  });
}

/**
 * Insère un encart de carnet. Par défaut format neutre FM (`journal-embed`) ;
 * passer `variant: 'gl'` pour le format historique GL.
 */
export function applyJournalEmbed(value, selectionStart, selectionEnd, type, ref, options = {}) {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const safeType = String(type || '')
    .trim()
    .toLowerCase();
  const safeRef = String(ref || '')
    .trim()
    .replace(/"/g, '');
  const variant = options?.variant === 'fm' ? 'fm' : 'gl';
  const snippet =
    variant === 'fm'
      ? `\n\n<aside class="journal-embed" data-embed-type="${safeType}" data-ref="${safeRef}"></aside>\n\n`
      : `\n\n<aside class="gl-journal-embed" data-gl-embed-type="${safeType}" data-gl-ref="${safeRef}"></aside>\n\n`;
  const nextValue = `${text.slice(0, start)}${snippet}${text.slice(end)}`;
  const cursor = start + snippet.length;
  return { value: nextValue, selectionStart: cursor, selectionEnd: cursor };
}

/**
 * @param {string} html
 * @param {{ allowImages?: boolean, relayImages?: boolean }} [options] `relayImages: false` pour
 *   un HTML destiné à être ENREGISTRÉ : les images gardent leur adresse d'origine.
 * @returns {string}
 */
export function sanitizeRichHtml(html, options = {}) {
  const allowImages = Boolean(options?.allowImages);
  const relayImages = options?.relayImages !== false;
  const allowJournalEmbeds = Boolean(options?.allowJournalEmbeds);
  const allowGlossaryLinks = Boolean(options?.allowGlossaryLinks);
  let tags = ALLOWED_TAGS;
  let attrs = ALLOWED_ATTR;
  if (allowJournalEmbeds) {
    tags = ALLOWED_TAGS_WITH_JOURNAL;
    attrs = ALLOWED_ATTR_WITH_JOURNAL;
  } else if (allowImages) {
    tags = ALLOWED_TAGS_WITH_IMAGES;
    attrs = ALLOWED_ATTR_WITH_IMAGES;
  }
  if (allowGlossaryLinks) {
    attrs = Array.from(new Set([...attrs, ...ALLOWED_ATTR_WITH_GLOSSARY]));
  }
  let sanitized;
  const previousRelay = richRelayImages;
  richRelayImages = relayImages;
  richSanitizeDepth += 1;
  try {
    sanitized = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: tags,
      ALLOWED_ATTR: attrs,
      ALLOW_DATA_ATTR: allowJournalEmbeds || allowGlossaryLinks || allowImages,
    });
  } finally {
    richSanitizeDepth -= 1;
    richRelayImages = previousRelay;
  }
  if (allowImages) {
    return wrapMarkdownContentImages(sanitized);
  }
  return sanitized;
}

/**
 * Insère ou entoure la sélection avec un préfixe/suffixe Markdown.
 * @param {string} value
 * @param {number} selectionStart
 * @param {number} selectionEnd
 * @param {string} prefix
 * @param {string} [suffix]
 * @param {string} [placeholder]
 * @returns {{ value: string, selectionStart: number, selectionEnd: number }}
 */
export function applyMarkdownWrap(
  value,
  selectionStart,
  selectionEnd,
  prefix,
  suffix = prefix,
  placeholder = '',
) {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const selected = text.slice(start, end) || placeholder;
  const wrapped = `${prefix}${selected}${suffix}`;
  const nextValue = `${text.slice(0, start)}${wrapped}${text.slice(end)}`;
  const innerStart = start + prefix.length;
  const innerEnd = innerStart + selected.length;
  return { value: nextValue, selectionStart: innerStart, selectionEnd: innerEnd };
}

/**
 * Préfixe chaque ligne sélectionnée (ou la ligne courante) pour une liste.
 * @param {string} value
 * @param {number} selectionStart
 * @param {number} selectionEnd
 * @param {'ul'|'ol'} listType
 * @returns {{ value: string, selectionStart: number, selectionEnd: number }}
 */
export function applyMarkdownList(value, selectionStart, selectionEnd, listType) {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  let blockStart = start;
  let blockEnd = end;
  if (start === end) {
    blockStart = text.lastIndexOf('\n', start - 1) + 1;
    blockEnd = text.indexOf('\n', start);
    if (blockEnd === -1) blockEnd = text.length;
  } else {
    blockStart = text.lastIndexOf('\n', start - 1) + 1;
    const afterEnd = text.indexOf('\n', end);
    blockEnd = afterEnd === -1 ? text.length : afterEnd;
  }
  const block = text.slice(blockStart, blockEnd);
  const lines = block.split('\n');
  const prefix = listType === 'ol' ? (i) => `${i + 1}. ` : () => '- ';
  const transformed = lines
    .map((line, i) => {
      const trimmed = line.replace(/^(\d+\.\s+|-\s+)/, '');
      return `${prefix(i)}${trimmed}`;
    })
    .join('\n');
  const nextValue = `${text.slice(0, blockStart)}${transformed}${text.slice(blockEnd)}`;
  return {
    value: nextValue,
    selectionStart: blockStart,
    selectionEnd: blockStart + transformed.length,
  };
}

/**
 * Insère un lien Markdown [texte](url).
 */
/**
 * Insère une image Markdown ![alt](url) à la position du curseur.
 */
export function applyMarkdownImage(value, selectionStart, selectionEnd, url, alt = 'Image') {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const safeUrl = String(url || '').trim();
  const safeAlt = String(alt || 'Image').replace(/[\[\]]/g, '');
  const snippet = `\n\n![${safeAlt}](${safeUrl})\n\n`;
  const nextValue = `${text.slice(0, start)}${snippet}${text.slice(end)}`;
  const cursor = start + snippet.length;
  return { value: nextValue, selectionStart: cursor, selectionEnd: cursor };
}

export function applyMarkdownHtmlImage(
  value,
  selectionStart,
  selectionEnd,
  url,
  alt = 'Image',
  frame = null,
) {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const safeUrl = String(url || '').trim();
  const safeAlt = String(alt || 'Image').replace(/"/g, '&quot;');
  const frameAttr = serializeGlImageFrameAttr(frame, 'markdown').replace(/'/g, '&apos;');
  const snippet = `\n\n<img src="${safeUrl}" alt="${safeAlt}" class="gl-content-image" data-gl-frame='${frameAttr}' loading="lazy" />\n\n`;
  const nextValue = `${text.slice(0, start)}${snippet}${text.slice(end)}`;
  const cursor = start + snippet.length;
  return { value: nextValue, selectionStart: cursor, selectionEnd: cursor };
}

export function applyMarkdownLink(value, selectionStart, selectionEnd) {
  const text = String(value ?? '');
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const selected = text.slice(start, end) || 'texte';
  const wrapped = `[${selected}](https://)`;
  const nextValue = `${text.slice(0, start)}${wrapped}${text.slice(end)}`;
  const urlStart = start + selected.length + 3;
  const urlEnd = urlStart + 8;
  return { value: nextValue, selectionStart: urlStart, selectionEnd: urlEnd };
}
