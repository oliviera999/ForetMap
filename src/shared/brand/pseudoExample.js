import { getBuildBrand } from './brandNames.js';

// Module à part de `brandNames.js` : l'écran de connexion G&L charge les noms, pas cet exemple
// (budget de poids, `scripts/check-bundle-budget.js`).

/** Pseudo donné en exemple dans les formulaires : `momo_` suivi de l'établissement. */
export function getPseudoExample() {
  const suffix = getBuildBrand()
    .orgShortName.normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g);
  return ['momo', ...(suffix || [])].join('_');
}
