/**
 * Noms de marque côté front — constante `__FORETMAP_BUILD_BRAND__` compilée dans les bundles
 * par Vite (`define`, `vite.config.js`), elle-même alimentée par `lib/brand.js`.
 *
 * Pourquoi une constante de build plutôt que les réglages publics : le colophon du carnet et
 * les autres mentions structurelles de l'établissement s'affichent dans les **quatre**
 * produits, dont G&L et le Plan, qui ne consomment pas `publicSettings`. Faire descendre le nom
 * par accessoires depuis chaque racine aurait demandé de traverser des arbres entiers pour une
 * chaîne constante.
 *
 * Jusqu'au 28/09/2026, la valeur passait par un script inline `window.__FORETMAP_BRAND__` : ce
 * script empêchait d'imposer `script-src 'self'` (audit RGPD, S-5). Le global reste lu en repli
 * (outillage, tests qui le posent).
 *
 * Les textes **éditables par un administrateur** ne passent pas par ici : ils restent servis
 * par l'API (`publicSettings.content.brand.*`, cf. `lib/settings.js`), qui peut les surcharger
 * en base sans reconstruire le front.
 *
 * Aucun import : ce module vit sous `src/shared/`, dont l'étanchéité interdit de remonter vers
 * `src/utils/`, `src/components/` ou `src/gl/`.
 */

/* global __FORETMAP_BUILD_BRAND__ */

const BRAND_FIELDS = [
  'appName',
  'appShortName',
  'orgName',
  'orgShortName',
  'glName',
  'glShortName',
];

function readInjectedBrand() {
  if (typeof __FORETMAP_BUILD_BRAND__ !== 'undefined') return __FORETMAP_BUILD_BRAND__;
  return globalThis.__FORETMAP_BRAND__;
}

/**
 * Identité de marque du build. Champs toujours présents, éventuellement vides — une
 * installation sans établissement rattaché a un `orgName` vide, et c'est une valeur valide.
 * @returns {{ appName: string, appShortName: string, orgName: string, orgShortName: string, glName: string, glShortName: string }}
 */
export function getBuildBrand() {
  let injected = null;
  try {
    injected = readInjectedBrand();
  } catch {
    // Accès au global refusé (contexte isolé) : la marque n'est jamais critique à l'affichage.
  }
  // Noms vides quand la constante est absente : tests unitaires, rendu hors page (outillage).
  const names = {};
  for (const field of BRAND_FIELDS) names[field] = String(injected?.[field] || '');
  return names;
}

/** Pseudo donné en exemple dans les formulaires : `momo_` suivi de l'établissement. */
export function getPseudoExample() {
  const suffix = getBuildBrand()
    .orgShortName.normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g);
  return ['momo', ...(suffix || [])].join('_');
}

/** Nom de l'établissement, ou chaîne vide. Raccourci du cas d'usage le plus fréquent. */
export function getBrandOrgName() {
  return getBuildBrand().orgName;
}
