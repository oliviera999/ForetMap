/**
 * Découpe le contenu chapitre (biotope / biocénose) par écosystème catalogue
 * lorsque plusieurs biomes sont liés au chapitre.
 */

function normalizeMatchKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ');
}

function biomeMatchKeys(biome) {
  const keys = new Set();
  const slug = normalizeMatchKey(biome?.slug);
  const nom = normalizeMatchKey(biome?.nom);
  if (slug) keys.add(slug);
  if (nom) keys.add(nom);
  if (slug) keys.add(slug.replace(/\s+/g, '-'));
  if (nom) keys.add(nom.replace(/\s+/g, '-'));
  return keys;
}

function resolveBiomeForHeading(heading, biomes) {
  const key = normalizeMatchKey(heading);
  if (!key) return null;
  for (const biome of biomes) {
    const keys = biomeMatchKeys(biome);
    if (keys.has(key)) return biome.slug;
    for (const candidate of keys) {
      if (candidate.includes(key) || key.includes(candidate)) return biome.slug;
    }
  }
  return null;
}

/** Le titre redit exactement une clé du biome (slug ou nom) : l'onglet porte déjà ce nom. */
function isExactBiomeTitle(heading, biome) {
  const key = normalizeMatchKey(heading);
  return !!key && biomeMatchKeys(biome).has(key);
}

const HEADING_LINE_RE = /^(#{2,3})\s+(.+?)\s*$/;
const MD_IMAGE_START_RE = /^!\[([^\]]*)\]\([^)]*\)/;
const HTML_IMAGE_START_RE = /^<img\b[^>]*>/i;
const HTML_ALT_RE = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const CAPTION_RE = /^\*{1,3}[^*].*\*{1,3}$/;

function isCaptionParagraph(paragraph) {
  const lines = paragraph
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 0 && lines.every((l) => CAPTION_RE.test(l));
}

/**
 * Paragraphe « image » : il commence par une image (`![alt](…)` ou `<img … alt="…">`) et ne
 * contient rien d'autre qu'elle, sinon sa légende en italique sur les lignes suivantes (forme des
 * plateaux 3 et 4, où la légende suit l'image sans ligne vide). Renvoie l'`alt`, ou `null`.
 */
function imageParagraphAlt(paragraph) {
  const text = paragraph.trim();
  let alt = null;
  let rest = null;
  const md = text.match(MD_IMAGE_START_RE);
  if (md) {
    alt = md[1];
    rest = text.slice(md[0].length);
  } else {
    const html = text.match(HTML_IMAGE_START_RE);
    if (!html) return null;
    const altMatch = html[0].match(HTML_ALT_RE);
    alt = altMatch ? (altMatch[1] ?? altMatch[2] ?? '') : '';
    rest = text.slice(html[0].length);
  }
  if (rest.trim() && !isCaptionParagraph(rest)) return null;
  return alt;
}

function cleanPart(markdown) {
  return markdown
    .replace(/^[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Répartit le markdown biotope ou biocénose d'un chapitre entre ses biomes (un onglet chacun).
 *
 * Format des chapitres à deux biomes : un préambule facultatif (une image par biome et sa
 * légende), puis un titre commun `## Le biotope — milieu de vie` (ou `## La biocénose —
 * communauté du vivant`), puis un `###` par biome. Ces deux titres s'affichent « Le milieu de
 * vie » et « Les êtres vivants qui y vivent » (`DEC-118`, `renameEcosystemHeadings` de
 * `glEcosystemMarkdown.js`) ; le découpage les lit tels qu'écrits. Lecture ligne à ligne :
 * - un titre `##` ou `###` qui désigne un biome ouvre sa part ; il n'est pas recopié s'il redit
 *   exactement le nom de l'onglet (« Savane », « Taïga »), sinon il reste en `###` (« Le Sahara »,
 *   « Toundra — été polaire ») ;
 * - un titre `##` qui ne désigne aucun biome est un titre commun : il est recopié en tête de
 *   chaque part qui reçoit ensuite du contenu sous lui (seul séparateur visible entre biotope et
 *   biocénose) ;
 * - un titre `###` qui ne désigne aucun biome (« La limite des arbres ») reste dans le biome
 *   courant ;
 * - le contenu commun (préambule, ou texte sous un titre commun avant tout titre de biome) est
 *   lu par paragraphes : une image va au biome que désigne son `alt`, avec la légende en italique
 *   qui la suit ; tout le reste va au premier biome. Le préambule d'un biome se place sous le
 *   premier titre commun de sa part.
 * L'ancien format (`## <nom du biome>` directement) se lit de la même façon.
 *
 * @returns {Map<string, string>} slug biome → markdown
 */
export function splitMarkdownByBiomes(markdown, biomes) {
  const text = String(markdown || '').trim();
  const map = new Map((biomes || []).map((b) => [String(b.slug), '']));
  if (!text || map.size === 0) return map;
  if (map.size === 1) {
    map.set(String(biomes[0].slug), text);
    return map;
  }

  const firstSlug = String(biomes[0].slug);
  const parts = new Map([...map.keys()].map((slug) => [slug, []]));
  const preambles = new Map([...map.keys()].map((slug) => [slug, []]));
  const emitted = new Map([...map.keys()].map((slug) => [slug, new Set()]));
  let commonHeading = null; // { id, line }
  let commonCount = 0;
  let current = null; // slug du biome courant, ou null (niveau commun)
  let block = [];

  // `commun` : contenu du préambule (avant tout titre commun) — il se place sous le premier titre
  // commun de sa part, pour que chaque part commence par ce titre.
  const push = (slug, chunk, { commun = false } = {}) => {
    if (!chunk) return;
    if (!commonHeading) {
      (commun ? preambles : parts).get(slug).push(chunk);
      return;
    }
    const seen = emitted.get(slug);
    if (!seen.has(commonHeading.id)) {
      seen.add(commonHeading.id);
      const part = parts.get(slug);
      part.push(commonHeading.line);
      if (part.length === 1 && preambles.get(slug).length) {
        part.push(...preambles.get(slug));
        preambles.set(slug, []);
      }
    }
    parts.get(slug).push(chunk);
  };

  const flush = () => {
    const content = block.join('\n').trim();
    block = [];
    if (!content) return;
    if (current) {
      push(current, content);
      return;
    }
    let follow = null; // biome de la dernière image : sa légende la suit
    for (const raw of content.split(/\n\s*\n/)) {
      const paragraph = raw.trim();
      if (!paragraph) continue;
      const alt = imageParagraphAlt(paragraph);
      if (alt !== null) {
        const slug = resolveBiomeForHeading(alt, biomes) || firstSlug;
        push(slug, paragraph, { commun: true });
        follow = slug;
        continue;
      }
      if (follow && isCaptionParagraph(paragraph)) {
        push(follow, paragraph, { commun: true });
        follow = null;
        continue;
      }
      follow = null;
      push(firstSlug, paragraph, { commun: true });
    }
  };

  for (const line of text.split('\n')) {
    const heading = line.match(HEADING_LINE_RE);
    if (!heading) {
      block.push(line);
      continue;
    }
    const level = heading[1].length;
    const title = heading[2];
    const slug = resolveBiomeForHeading(title, biomes);
    if (slug) {
      flush();
      current = slug;
      const biome = biomes.find((b) => String(b.slug) === slug);
      if (!isExactBiomeTitle(title, biome)) push(slug, `### ${title}`);
      continue;
    }
    if (level === 2) {
      flush();
      current = null;
      commonCount += 1;
      commonHeading = { id: commonCount, line: `## ${title}` };
      continue;
    }
    // `###` qui ne désigne aucun biome : il reste dans le biome courant (ou au contenu commun).
    block.push(line);
  }
  flush();

  for (const [slug, chunks] of parts) {
    const all = [...preambles.get(slug), ...chunks];
    map.set(slug, cleanPart(all.join('\n\n')));
  }
  return map;
}

/**
 * @param {Array<{ slug: string, nom?: string }>} biomes
 * @param {string} biotopeMarkdown
 * @param {string} biocenoseMarkdown
 */
export function buildEcosystemSections(biomes, biotopeMarkdown, biocenoseMarkdown) {
  const normalizedBiomes = (Array.isArray(biomes) ? biomes : [])
    .filter((b) => b && b.slug)
    .map((b) => ({ slug: String(b.slug), nom: String(b.nom || b.slug) }));

  if (normalizedBiomes.length === 0) {
    return [
      {
        slug: null,
        nom: 'Écosystème',
        biotopeMarkdown: String(biotopeMarkdown || '').trim(),
        biocenoseMarkdown: String(biocenoseMarkdown || '').trim(),
      },
    ];
  }

  const biotopeBySlug = splitMarkdownByBiomes(biotopeMarkdown, normalizedBiomes);
  const biocenoseBySlug = splitMarkdownByBiomes(biocenoseMarkdown, normalizedBiomes);

  return normalizedBiomes.map((biome) => ({
    slug: biome.slug,
    nom: biome.nom,
    biotopeMarkdown: biotopeBySlug.get(biome.slug) || '',
    biocenoseMarkdown: biocenoseBySlug.get(biome.slug) || '',
  }));
}
