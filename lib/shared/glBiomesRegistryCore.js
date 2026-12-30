/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glBiomesRegistryCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Registre canonique des biomes G&L — source unique slugs + assets conventionnels.
 * Slugs assets alignés sur la médiathèque prod (noms GL_* uploadés).
 *
 * Noyau partagé client / serveur : le miroir CJS `lib/shared/glBiomesRegistryCore.js` est
 * généré par `scripts/sync-shared-cores.js` (audit du 13/09/2026, §4.1 — deux copies
 * manuelles divergeaient). Ne pas dupliquer : `src/gl/data/biomes.registry.js` et
 * `lib/glBiomesRegistry.js` ne font que réexporter.
 *
 * `plateau` = plateau de jeu sur lequel le biome est joué (année en 4 plateaux depuis la
 * fusion des chapitres 4 et 5) : jungle_afc et savane 1, sahara et forêt méditerranéenne 2,
 * forêt caducifoliée et landes 3, taïga et toundra 4. `null` pour un biome hors trajet
 * (mangrove, prairie/steppe, désert froid). `assets.board` = clé médiathèque du fond de ce
 * plateau (le fond réellement affiché passe par `resolvePlateauBoardSlug`). Ne pas confondre
 * avec le **pays** du Livre de Sélène (`lib/glBiomePays.js`), qui garde ses cinq pays.
 *
 * `assets.biome` désigne la carte illustrée (`biome_*`, avec gnomes et licornes), ou le dessin réaliste là où
 * cette carte manque ou porte une erreur (la forêt caducifoliée, par exemple). Les cartes du Sahara, de la
 * Méditerranée et de la lande, refaites, servent de nouveau depuis le 30/12/2026.
 */

const GL_BIOME_REGISTRY = [
  {
    slugCanonique: 'sahara',
    nom: 'Désert chaud (Sahara)',
    plateau: 2,
    aliases: ['desert_chaud'],
    assets: {
      board: 'plateau-2_sahara-mediterranee',
      biome: 'biome_sahara',
      realiste: 'biome-realiste_sahara',
      biocenose: 'biocenose_sahara',
    },
  },
  {
    slugCanonique: 'jungle_afc',
    nom: "Jungle d'Afrique centrale",
    plateau: 1,
    aliases: ['jungle', 'jungle-afc'],
    assets: {
      board: 'plateau-1_tropiques-africains',
      biome: 'biome_jungle',
      realiste: 'biome-realiste_jungle',
      biocenose: 'biocenose_jungle',
    },
  },
  {
    slugCanonique: 'mangrove',
    nom: 'Mangrove',
    plateau: null,
    aliases: [],
    assets: {
      board: null,
      biome: 'biome_mangrove',
      biocenose: null,
      realiste: null,
    },
  },
  {
    slugCanonique: 'savane',
    nom: 'Savane tropicale',
    plateau: 1,
    aliases: [],
    assets: {
      board: 'plateau-1_tropiques-africains',
      biome: 'biome_savane-africaine',
      realiste: 'biome_savane-africaine',
      biocenose: 'biocenose_savane',
    },
  },
  {
    slugCanonique: 'foret_mediterraneenne',
    nom: 'Forêt méditerranéenne',
    plateau: 2,
    aliases: ['foret-mediterraneenne'],
    assets: {
      board: 'plateau-2_sahara-mediterranee',
      biome: 'biome_foret-mediterraneenne',
      realiste: 'biome-realiste_foret-mediterraneenne',
      biocenose: 'biocenose_foret-mediterraneenne',
    },
  },
  {
    slugCanonique: 'landes',
    nom: 'Landes atlantiques',
    plateau: 3,
    aliases: [],
    assets: {
      board: 'plateau-3_forets-landes-atlantiques',
      biome: 'biome_landes-atlantiques',
      realiste: 'biome-realiste_landes-atlantiques',
      biocenose: 'biocenose_landes-atlantiques',
    },
  },
  {
    slugCanonique: 'foret_caducifoliee',
    nom: 'Forêt caducifoliée tempérée',
    plateau: 3,
    aliases: ['caduc', 'foret-caducifoliee', 'foret_caducifoliee'],
    assets: {
      board: 'plateau-3_forets-landes-atlantiques',
      biome: 'biome-realiste_foret-caducifoliee',
      realiste: 'biome-realiste_foret-caducifoliee',
      biocenose: 'biocenose_foret-caducifoliee',
    },
  },
  {
    slugCanonique: 'prairie_steppe',
    nom: 'Prairie tempérée / Steppe',
    plateau: null,
    aliases: ['prairie-steppe'],
    assets: {
      board: null,
      biome: 'biome-realiste_prairie-montagne_concept',
      realiste: 'biome-realiste_prairie-montagne_concept',
      biocenose: null,
    },
  },
  {
    slugCanonique: 'taiga',
    nom: 'Taïga (forêt boréale)',
    plateau: 4,
    aliases: [],
    assets: {
      board: 'plateau-4_fond',
      biome: 'biome-realiste_taiga',
      realiste: 'biome-realiste_taiga',
      biocenose: 'biocenose_taiga',
    },
  },
  {
    slugCanonique: 'toundra',
    nom: 'Toundra arctique',
    plateau: 4,
    aliases: ['toundra-hiver', 'toundra_hiver', 'toundra-ete', 'toundra_ete'],
    saison: { ete: 'ete', hiver: 'hiver' },
    assets: {
      board: 'plateau-4_fond',
      biome: 'biome-realiste_toundra-ete',
      realiste: 'biome-realiste_toundra-ete',
      biocenose: 'biocenose_toundra-ete_legendee',
    },
  },
  {
    slugCanonique: 'desert_froid',
    nom: 'Désert froid',
    plateau: null,
    aliases: ['desert-froid'],
    assets: {
      board: null,
      biome: 'biome-realiste_desert-froid',
      realiste: 'biome-realiste_desert-froid',
      biocenose: 'biocenose_desert-froid',
    },
  },
];

function normalizeBiomeSlugKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/-/g, '_');
}

const ALIAS_INDEX = new Map();
for (const biome of GL_BIOME_REGISTRY) {
  ALIAS_INDEX.set(biome.slugCanonique, biome);
  for (const alias of biome.aliases) {
    ALIAS_INDEX.set(normalizeBiomeSlugKey(alias), biome);
  }
}

function resolveBiome(anySlug) {
  const key = normalizeBiomeSlugKey(anySlug);
  if (!key) return null;
  return ALIAS_INDEX.get(key) || null;
}

/** Sous-biome d'une case-charnière entre deux biomes : elle n'appartient à aucun des deux. */
const SOUS_BIOME_TRANSITION = 'transition';

/**
 * Forme rangée du sous-biome d'une case (`gl_chapter_markers.sous_biome_slug`) :
 * `transition`, une variante de saison d'un biome qui en a (`toundra_ete`, `toundra_hiver` —
 * la musique de plateau en tire le jour ou la nuit polaire), sinon le slug canonique du biome
 * (`jungle` → `jungle_afc`). `null` si la valeur est vide ou ne désigne aucun biome.
 */
function normalizeSousBiomeSlug(value) {
  const key = normalizeBiomeSlugKey(value);
  if (!key) return null;
  if (key === SOUS_BIOME_TRANSITION) return key;
  const biome = ALIAS_INDEX.get(key);
  if (!biome) return null;
  if (biome.saison && /_(ete|hiver)$/.test(key)) return key;
  return biome.slugCanonique;
}

function resolveToundraAssetSlug(kind, saison) {
  const s = saison === 'hiver' ? 'hiver' : 'ete';
  if (kind === 'biocenose') return `biocenose_toundra-${s}_legendee`;
  if (kind === 'realiste' || kind === 'biome') return `biome-realiste_toundra-${s}`;
  return null;
}

function biomeAssetSlug(biomeOrSlug, kind = 'biome', saison = null) {
  const biome = typeof biomeOrSlug === 'string' ? resolveBiome(biomeOrSlug) : biomeOrSlug;
  if (!biome?.assets) return null;
  if (
    biome.slugCanonique === 'toundra' &&
    (kind === 'biome' || kind === 'realiste' || kind === 'biocenose')
  ) {
    return resolveToundraAssetSlug(kind, saison);
  }
  const slug = biome.assets[kind];
  return slug || null;
}

function listCanonicalBiomeSlugs() {
  return GL_BIOME_REGISTRY.map((row) => row.slugCanonique);
}

module.exports = {
  GL_BIOME_REGISTRY,
  normalizeBiomeSlugKey,
  resolveBiome,
  SOUS_BIOME_TRANSITION,
  normalizeSousBiomeSlug,
  biomeAssetSlug,
  listCanonicalBiomeSlugs,
};
