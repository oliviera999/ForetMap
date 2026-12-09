/**
 * Nettoyage du markdown biotope / biocénose pour l’onglet Écosystèmes :
 * retrait des images déjà affichées via le registre catalogue et des titres redondants.
 */

import { biomeAssetSlug } from '../data/biomes.registry.js';
import {
  LEGACY_BASENAME_ALIASES,
  legacyMediaBasename,
  normalizeLegacyMediaBasename,
  resolveLegacyGlStableKey,
} from './glLegacyMediaUrl.js';

const MD_IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/g;

/**
 * Titres génériques exacts `## Biotope` / `## Biocénose`, retirés du markdown. L’écran ne rend
 * aucun titre « Biotope » / « Biocénose » (biotope et biocénose sont fusionnés en un bloc) ; les
 * titres longs restent : ils sont le seul séparateur visible entre les deux, et se disent avec
 * les mots du cycle 3 (`DEC-118`, ci-dessous).
 */
const REDUNDANT_HEADING_RE = /^##\s+biotope\s*$|^##\s+bioc[eé]nose\s*$/gim;

/**
 * `DEC-118` : « Le biotope — milieu de vie » s'affiche « Le milieu de vie », « La biocénose —
 * communauté du vivant » s'affiche « Les êtres vivants qui y vivent ». Le texte des chapitres
 * (et ses clés) ne change pas : le titre est renommé à l'affichage, tiret court, moyen ou long.
 */
const BIOTOPE_HEADING_RE = /^(#{2,3})\s+le\s+biotope\s*[—–-]\s*milieu\s+de\s+vie\s*$/gim;
const BIOCENOSE_HEADING_RE =
  /^(#{2,3})\s+la\s+bioc[eé]nose\s*[—–-]\s*communaut[eé]\s+du\s+vivant\s*$/gim;

/** Renomme les titres « biotope » / « biocénose » des chapitres pour l'écran d'un élève. */
export function renameEcosystemHeadings(markdown) {
  return String(markdown ?? '')
    .replace(BIOTOPE_HEADING_RE, '$1 Le milieu de vie')
    .replace(BIOCENOSE_HEADING_RE, '$1 Les êtres vivants qui y vivent');
}

/**
 * @param {string} biomeSlug
 * @param {Array<'biome'|'realiste'|'biocenose'>} kinds
 * @returns {Set<string>}
 */
export function collectBiomeIllustrationKeys(
  biomeSlug,
  kinds = ['biome', 'realiste', 'biocenose'],
) {
  const keys = new Set();
  for (const kind of kinds) {
    const stable = biomeAssetSlug(biomeSlug, kind);
    if (stable) keys.add(stable);
  }
  for (const [legacy, stable] of Object.entries(LEGACY_BASENAME_ALIASES)) {
    if (keys.has(stable)) keys.add(legacy);
  }
  return keys;
}

/**
 * @param {string} href
 * @param {Set<string>} keys
 */
export function markdownImageMatchesCatalogKeys(href, keys) {
  if (!keys?.size) return false;
  const raw = String(href || '').trim();
  if (!raw || raw.startsWith('scene:')) return false;

  const basename = raw.includes('/') ? legacyMediaBasename(raw) : raw;
  const normalized = normalizeLegacyMediaBasename(basename);
  const stableKey = resolveLegacyGlStableKey(raw) || normalized;

  for (const key of keys) {
    const normalizedKey = normalizeLegacyMediaBasename(key);
    if (stableKey === key || stableKey === normalizedKey) return true;
    if (normalized === key || normalized === normalizedKey) return true;
    if (raw.includes(key) || raw.includes(normalizedKey)) return true;
  }
  return false;
}

/**
 * @param {string} markdown
 * @param {Set<string>} keys
 */
export function stripMarkdownCatalogImages(markdown, keys) {
  const raw = String(markdown ?? '');
  if (!raw || !keys?.size) return raw.trim();
  const cleaned = raw
    .replace(MD_IMAGE_RE, (match, _alt, href) =>
      markdownImageMatchesCatalogKeys(href, keys) ? '' : match,
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned;
}

/** Retire les titres `## Biotope` / `## Biocénose` redondants avec l’UI. */
export function stripRedundantEcosystemHeadings(markdown) {
  return String(markdown ?? '')
    .replace(REDUNDANT_HEADING_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * @param {string} markdown
 * @param {string|null} biomeSlug
 * @param {Array<'biome'|'realiste'|'biocenose'>} stripKinds
 */
export function prepareEcosystemMarkdown(markdown, biomeSlug, stripKinds = []) {
  let text = renameEcosystemHeadings(stripRedundantEcosystemHeadings(markdown));
  if (biomeSlug && stripKinds.length > 0) {
    const keys = collectBiomeIllustrationKeys(biomeSlug, stripKinds);
    text = stripMarkdownCatalogImages(text, keys);
  }
  return text;
}

/**
 * Fusionne biotope et biocénose d’un écosystème pour un seul bloc markdown.
 * @param {string} biotopeMarkdown
 * @param {string} biocenoseMarkdown
 * @param {string|null} biomeSlug
 * @param {{ showBiomeHero?: boolean, showBiocenoseArt?: boolean }} options
 */
export function prepareEcosystemSectionMarkdown(
  biotopeMarkdown,
  biocenoseMarkdown,
  biomeSlug,
  { showBiomeHero = false, showBiocenoseArt = false } = {},
) {
  const biotopeStripKinds = showBiomeHero ? ['biome', 'realiste'] : [];
  const biocenoseStripKinds = showBiocenoseArt ? ['biocenose'] : [];
  const parts = [
    prepareEcosystemMarkdown(biotopeMarkdown, biomeSlug, biotopeStripKinds),
    prepareEcosystemMarkdown(biocenoseMarkdown, biomeSlug, biocenoseStripKinds),
  ].filter((part) => String(part || '').trim().length > 0);
  return parts.join('\n\n').trim();
}
