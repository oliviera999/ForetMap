/**
 * Résolution des clés audio plateau — aligné sur les fichiers GL_plateau-* uploadés.
 *
 * Les clés audio sont des identifiants stables (`data/gl/audio-pack/MANIFEST.json`) : leur
 * préfixe `plateau-N_` date d'un découpage du voyage antérieur et ne dit plus sur quel
 * plateau la piste joue. La piste se choisit donc **par biome**, le plateau ne fournissant
 * que la piste par défaut quand le biome est inconnu ou absent :
 *
 * | Plateau | Biomes                         | Première piste                                            |
 * | ------- | ------------------------------ | --------------------------------------------------------- |
 * | 1       | jungle_afc / savane            | plateau-1_jungle / plateau-2_savane                       |
 * | 2       | sahara / foret_mediterraneenne | plateau-1_desert-chaud / plateau-2_mediterranee           |
 * | 3       | foret_caducifoliee / landes    | plateau-4_foret-caducifoliee / plateau-3_landes           |
 * | 4       | taiga / toundra                | plateau-5_taiga / plateau-5_toundra-jour puis -nuit       |
 *
 * La médiathèque de prod a importé les pistes sous leur **nom d'origine** (`jungle`,
 * `savane`, `desert`, `mediterranee (1)`…, constat du 24/11, lot G&L ecrans-5) : chaque biome
 * porte donc une **liste de morceaux** qui se relaient (deux par milieu, chacun son tour), et
 * chaque morceau une **liste de clés candidates**, la clé `plateau-N_*` d'abord, puis le nom de la
 * médiathèque. Une clé n'est retenue que si c'est un son : quand l'index des clés est fourni,
 * son `relativePath` doit passer par `/audio/` (une image homonyme ne devient jamais une
 * musique).
 */
import { resolveBiome, normalizeBiomeSlugKey } from '../data/biomes.registry.js';

/**
 * Biome canonique → morceaux, dans l'ordre où ils se relaient ; un morceau = ses clés candidates
 * (`_toundra` : jour ou nuit selon la saison). Mesures et provenance de chaque clé :
 * `glPistesAudio.js` et `data/gl/audio-pack/PISTES.json`.
 */
const AUDIO_BY_BIOME = {
  jungle_afc: [['plateau-1_jungle', 'jungle'], ['jungle (1)']],
  savane: [['plateau-2_savane', 'savane'], ['savane (1)']],
  sahara: [['plateau-1_desert-chaud', 'desert'], ['desert (2)']],
  // La piste « (2) » passe avant la « (1) » (choix par défaut du lot ecrans-5).
  foret_mediterraneenne: [['plateau-2_mediterranee', 'mediterranee (2)'], ['mediterranee (1)']],
  foret_caducifoliee: [
    ['plateau-4_foret-caducifoliee', 'foret caducifolie'],
    ['foret caducifolie (2)'],
  ],
  landes: [['plateau-3_landes', 'landes'], ['landes (2)']],
  taiga: [['plateau-5_taiga', 'taiga'], ['taiga (2)']],
  toundra: '_toundra',
  // Hors trajet : pistes historiques conservées (clé unique) pour un chapitre qui les porterait
  // encore.
  mangrove: [['plateau-1_jungle']],
  prairie_steppe: [['plateau-4_foret-caducifoliee']],
  desert_froid: [['plateau-4_desert-froid']],
};

/** Toundra : morceaux selon la saison (été → jour, hiver → nuit polaire). */
const TOUNDRA_AUDIO = {
  ete: [['plateau-5_toundra-jour', 'toundra jour'], ['toundra jour (2)']],
  hiver: [['plateau-5_toundra-nuit', 'toundra nuit'], ['toundra nuit (2)']],
};

/**
 * Biome dont la piste joue par défaut sur un plateau (biome absent ou inconnu) : la piste par
 * défaut suit la même liste de clés candidates que ce biome.
 */
const DEFAULT_BIOME_BY_PLATEAU = {
  1: 'jungle_afc',
  2: 'sahara',
  3: 'foret_caducifoliee',
  4: 'taiga',
  // Plus aucun chapitre narratif sur le plateau 5 (fusion des chapitres 4 et 5) ;
  // gardé pour un chapitre qu'un administrateur y rattacherait encore.
  5: 'taiga',
};

export function inferSaisonFromBiomeSlug(biomeSlug) {
  const raw = String(biomeSlug || '')
    .trim()
    .toLowerCase();
  if (!raw) return null;
  if (raw.includes('hiver')) return 'hiver';
  if (raw.includes('ete') || raw.includes('été')) return 'ete';
  return null;
}

function toSet(knownSlugs) {
  return knownSlugs instanceof Set ? knownSlugs : new Set(knownSlugs || []);
}

function toIndex(keyIndex) {
  return keyIndex && typeof keyIndex === 'object' ? keyIndex : null;
}

/**
 * Une clé de la médiathèque est-elle un son ?
 *
 * - `strict: false` (défaut, musique de plateau) : sans index, ou pour une clé sans
 *   `relativePath`, on laisse passer (rien ne dit que c'est une image) ;
 * - `strict: true` : il faut un `relativePath` qui passe par `/audio/`.
 *
 * @param {string} slug
 * @param {Record<string, { relativePath?: string }>|null} keyIndex
 * @param {{ strict?: boolean }} [options]
 */
export function isAudioMediaKey(slug, keyIndex, { strict = false } = {}) {
  const index = toIndex(keyIndex);
  const rel = index?.[slug]?.relativePath;
  if (!rel) return !strict;
  return String(rel).replace(/\\/g, '/').includes('/audio/');
}

function pickExistingKey(candidates, set, isAudio) {
  for (const key of candidates) {
    if (key && set.has(key) && isAudio(key)) return key;
  }
  return null;
}

/** Toutes les clés que le jeu peut choisir (test de provenance). */
export function toutesLesClesAudio() {
  const morceaux = [
    ...Object.values(AUDIO_BY_BIOME).filter(Array.isArray).flat(),
    ...Object.values(TOUNDRA_AUDIO).flat(),
  ];
  return [...new Set(morceaux.flat())];
}

/** Un morceau = une clé, la première connue ; un morceau absent de la médiathèque est sauté. */
function clesDesMorceaux(morceaux, set, isAudio) {
  return morceaux.map((candidates) => pickExistingKey(candidates, set, isAudio)).filter(Boolean);
}

function morceauxDuBiome(canon, saison) {
  const mapped = canon ? AUDIO_BY_BIOME[canon] : null;
  if (mapped === '_toundra') {
    return saison === 'hiver' ? TOUNDRA_AUDIO.hiver : TOUNDRA_AUDIO.ete;
  }
  return Array.isArray(mapped) ? mapped : [];
}

/** Le milieu canonique et ses morceaux (`toundra_hiver` : la nuit polaire). */
function morceauxDuMilieu(biomeSlug, saison = null) {
  const biome = biomeSlug ? resolveBiome(biomeSlug) : null;
  const canon = biome?.slugCanonique || normalizeBiomeSlugKey(biomeSlug);
  return morceauxDuBiome(canon, saison || inferSaisonFromBiomeSlug(biomeSlug));
}

/**
 * Les musiques propres à un milieu, sans le repli sur celles du plateau : `cles` présentes dans la
 * médiathèque, `attendue` la première clé cherchée (contrôle de la médiathèque).
 */
export function musiquesDuMilieu(biomeSlug, keyIndex) {
  const morceaux = morceauxDuMilieu(biomeSlug);
  const cles = clesDesMorceaux(morceaux, new Set(Object.keys(keyIndex || {})), (slug) =>
    isAudioMediaKey(slug, keyIndex, { strict: true }),
  );
  return { cles, attendue: morceaux[0]?.[0] || null };
}

/**
 * Clés audio de la musique de plateau, dans l'ordre où les morceaux se relaient (vide : aucune).
 *
 * @param {number} plateauNumber plateau du chapitre (1–5)
 * @param {string|null} biomeSlug biome (slug catalogue, alias ou sous-biome de case :
 *   `toundra_hiver` donne la nuit polaire)
 * @param {'ete'|'hiver'|null} saison force la saison de la toundra
 * @param {string[]|Set<string>} knownSlugs clés connues de la médiathèque
 * @param {Record<string, { relativePath?: string }>|null} keyIndex index des clés : quand il
 *   est fourni, seules des clés de fichiers audio sont retenues (une image de plateau
 *   `plateau-N_fond`, ou une image homonyme d'une piste, ne doit jamais devenir une musique)
 * @returns {string[]}
 */
export function resolvePlateauAudioSlugs(
  plateauNumber,
  biomeSlug = null,
  saison = null,
  knownSlugs = [],
  keyIndex = null,
) {
  const n = Number(plateauNumber);
  if (!Number.isFinite(n) || n < 1 || n > 5) return [];

  const set = toSet(knownSlugs);
  const isAudio = (slug) => isAudioMediaKey(slug, keyIndex);

  const duBiome = clesDesMorceaux(morceauxDuMilieu(biomeSlug, saison), set, isAudio);
  if (duBiome.length) return duBiome;
  const parDefaut = clesDesMorceaux(
    morceauxDuBiome(DEFAULT_BIOME_BY_PLATEAU[n] || null, null),
    set,
    isAudio,
  );
  if (parDefaut.length) return parDefaut;

  const prefix = `plateau-${n}_`;
  const prefixMatches = [...set].filter((slug) => slug.startsWith(prefix) && isAudio(slug)).sort();
  return prefixMatches.slice(0, 1);
}

/** La première clé de `resolvePlateauAudioSlugs`, ou `null`. */
export function resolvePlateauAudioSlug(...args) {
  return resolvePlateauAudioSlugs(...args)[0] || null;
}

/**
 * Clé audio de la musique d'intro de l'app, ou `null`.
 *
 * Seule une clé dont le `relativePath` passe par `/audio/` est retenue (`intro_01_la-boite`
 * est une **image** de l'intro, lot ecrans-5) : sans index des clés, rien n'est retenu.
 *
 * @param {string[]|Set<string>} knownSlugs clés connues de la médiathèque
 * @param {Record<string, { relativePath?: string }>|null} keyIndex index des clés
 */
export function resolveIntroAudioSlug(knownSlugs = [], keyIndex = null) {
  const set = toSet(knownSlugs);
  const isAudio = (slug) => isAudioMediaKey(slug, keyIndex, { strict: true });
  const intro = [...set].filter((slug) => slug.startsWith('intro_') && isAudio(slug));
  return (
    pickExistingKey(['intro_ambiance', 'intro_loop', 'intro_01_la-boite'], set, isAudio) ||
    intro.find((slug) => slug.includes('audio')) ||
    intro.sort()[0] ||
    null
  );
}
