/**
 * Références de scènes de récit dans le markdown de l'Histoire — utilitaire **unique**, partagé
 * par la page élève (`GLHistoryView`) et l'aperçu de l'éditeur des chapitres
 * (`glMarkdownEditorDisplay.js`).
 *
 * Deux formes sont comprises :
 * - markdown : `![légende](scene:REF)` ;
 * - HTML, celle qu'écrit l'éditeur riche à l'enregistrement : `<img src="scene:REF" alt="…">`.
 *
 * `REF` est :
 * - un **nom** de scène : la clé médiathèque sans son préfixe `recit_0N-chapN_`
 *   (`scene:point-d-eau-tari`). Il se cherche d'abord parmi les scènes du chapitre, puis parmi
 *   toutes les scènes `recit_0N-chapN_<nom>` de la médiathèque (`lookupByName`) : le plateau 4,
 *   qui a fusionné les anciens chapitres 4 et 5, cite ainsi les scènes de la toundra ;
 * - un **rang** (1-based) dans la liste triée des scènes du chapitre (`scene:3`), forme
 *   historique, toujours comprise.
 *
 * Une référence introuvable (nom inconnu, rang hors liste, médiathèque vide) est retirée du
 * texte de la page élève ; l'aperçu de l'éditeur la garde telle quelle.
 */

const NAME_PATTERN = '[a-z0-9][a-z0-9-]*';
const MD_SCENE_RE = new RegExp(`!\\[([^\\]]*)\\]\\(\\s*scene:(${NAME_PATTERN})\\s*\\)`, 'gi');
const HTML_IMG_RE = /<img\b[^>]*>/gi;
// `(?<![\w-])` : ne pas lire `data-gl-md-src="…"` comme l'attribut `src`.
const HTML_SRC_ATTR_RE = /(?<![\w-])src=(?:"\s*([^"]*?)\s*"|'\s*([^']*?)\s*')/i;
// Une légende peut porter une apostrophe (« Le point d'eau tari ») : guillemets appariés.
const HTML_ALT_ATTR_RE = /(?<![\w-])alt=(?:"([^"]*)"|'([^']*)')/i;

function attrValue(tag, re) {
  const m = String(tag).match(re);
  return m ? (m[1] ?? m[2] ?? '') : '';
}
const SCENE_SRC_RE = new RegExp(`^scene:(${NAME_PATTERN})$`, 'i');
const RECIT_PREFIX_RE = /^recit_0\d-chap\d_/i;

function decodeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Nom d'une scène : sa clé sans le préfixe `recit_0N-chapN_`. */
export function storySceneName(key) {
  return String(key ?? '')
    .trim()
    .replace(RECIT_PREFIX_RE, '')
    .toLowerCase();
}

/**
 * Toutes les références de scènes d'un texte, dans l'ordre, sous les deux formes.
 * @param {string} markdown
 * @returns {Array<{ index: number, length: number, raw: string, ref: string, alt: string, form: 'md'|'html' }>}
 */
export function findStorySceneRefs(markdown) {
  const raw = String(markdown ?? '');
  const refs = [];
  for (const m of raw.matchAll(MD_SCENE_RE)) {
    refs.push({
      index: m.index,
      length: m[0].length,
      raw: m[0],
      ref: m[2].toLowerCase(),
      alt: m[1],
      form: 'md',
    });
  }
  for (const m of raw.matchAll(HTML_IMG_RE)) {
    const src = attrValue(m[0], HTML_SRC_ATTR_RE).trim();
    const sceneMatch = src.match(SCENE_SRC_RE);
    if (!sceneMatch) continue;
    refs.push({
      index: m.index,
      length: m[0].length,
      raw: m[0],
      ref: sceneMatch[1].toLowerCase(),
      alt: decodeHtmlAttr(attrValue(m[0], HTML_ALT_ATTR_RE)),
      form: 'html',
    });
  }
  return refs.sort((a, b) => a.index - b.index);
}

/**
 * Scène désignée par une référence (`3` ou `point-d-eau-tari`), ou `null`.
 * @param {string} ref
 * @param {Array<{ key: string, url: string, caption?: string|null }>} scenes scènes du chapitre
 * @param {(name: string) => ({ key: string, url: string, caption?: string|null }|null)} [lookupByName]
 */
export function resolveStoryScene(ref, scenes = [], lookupByName = null) {
  const value = String(ref ?? '')
    .trim()
    .toLowerCase();
  if (!value) return null;
  const list = Array.isArray(scenes) ? scenes : [];
  if (/^\d+$/.test(value)) {
    const scene = list[Number(value) - 1];
    return scene?.url ? scene : null;
  }
  const local = list.find((scene) => scene?.url && storySceneName(scene.key) === value);
  if (local) return local;
  if (typeof lookupByName === 'function') {
    const found = lookupByName(value);
    if (found?.url) return found;
  }
  return null;
}

/**
 * Remplace chaque référence par ce que renvoie `replace` (référence résolue ou non).
 * @param {string} markdown
 * @param {Array} scenes
 * @param {{ lookupByName?: Function, replace: (info: object) => string }} options
 */
export function replaceStorySceneRefs(markdown, scenes, { lookupByName = null, replace }) {
  const raw = String(markdown ?? '');
  const refs = findStorySceneRefs(raw);
  if (!refs.length) return raw;
  let out = '';
  let cursor = 0;
  for (const info of refs) {
    if (info.index < cursor) continue;
    out += raw.slice(cursor, info.index);
    const scene = resolveStoryScene(info.ref, scenes, lookupByName);
    out += replace({ ...info, scene });
    cursor = info.index + info.length;
  }
  return out + raw.slice(cursor);
}

/** Légende d'une figure : le texte de la référence, sinon `recitCaption`, sinon rien. */
export function storySceneCaption(alt, scene) {
  return String(alt || '').trim() || String(scene?.caption || '').trim() || '';
}

/**
 * Remplace les références par l'URL résolue (markdown) ; retire celles qu'on ne résout pas.
 * @returns {{ markdown: string, usedKeys: string[] }}
 */
export function applyStorySceneRefs(markdown, scenes = [], { lookupByName = null } = {}) {
  const usedKeys = [];
  const replaced = replaceStorySceneRefs(markdown, scenes, {
    lookupByName,
    replace: ({ scene, alt }) => {
      if (!scene?.url) return '';
      if (!usedKeys.includes(scene.key)) usedKeys.push(scene.key);
      return `![${storySceneCaption(alt, scene)}](${scene.url})`;
    },
  });
  return { markdown: replaced, usedKeys };
}

/**
 * Coupe le récit aux références de scènes : morceaux de texte et figures, dans l'ordre.
 * Une référence introuvable est retirée ; un morceau de texte vide (blancs seuls) est omis.
 * @returns {{ segments: Array<{ type: 'text', markdown: string } | { type: 'scene', key: string, url: string, caption: string }>, usedKeys: string[] }}
 */
export function splitStoryByScenes(markdown, scenes = [], { lookupByName = null } = {}) {
  const raw = String(markdown ?? '');
  const segments = [];
  const usedKeys = [];
  let cursor = 0;
  const pushText = (text) => {
    if (String(text).trim()) segments.push({ type: 'text', markdown: text });
  };
  for (const info of findStorySceneRefs(raw)) {
    if (info.index < cursor) continue;
    pushText(raw.slice(cursor, info.index));
    cursor = info.index + info.length;
    const scene = resolveStoryScene(info.ref, scenes, lookupByName);
    if (!scene?.url) continue;
    if (!usedKeys.includes(scene.key)) usedKeys.push(scene.key);
    segments.push({
      type: 'scene',
      key: scene.key,
      url: scene.url,
      caption: storySceneCaption(info.alt, scene),
    });
  }
  pushText(raw.slice(cursor));
  return { segments, usedKeys };
}

/** Le texte contient-il au moins une référence de scène (rang ou nom, markdown ou HTML) ? */
export function hasStorySceneRefs(markdown) {
  return findStorySceneRefs(markdown).length > 0;
}
