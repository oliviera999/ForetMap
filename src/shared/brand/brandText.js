import { getBuildBrand } from './brandNames.js';

// Module à part de `brandNames.js` : l'écran de connexion charge les noms, pas ce gabarit
// (budget de poids, `scripts/check-bundle-budget.js`).

/**
 * Texte de marque : substitue `{app}`, `{appShort}`, `{org}`, `{orgShort}`, `{gl}`, `{glShort}`.
 * Même règle que `brandText` de `lib/brand.js` : dès qu'un nom utilisé est vide, c'est
 * `fallback` qui est rendu, pour ne jamais laisser une phrase trouée.
 * @param {string} template Gabarit principal, ex. `'Plan {orgShort}'`.
 * @param {string} [fallback] Formulation sans ce nom, ex. `'Plan'`.
 * @returns {string}
 */
export function brandText(template, fallback = '') {
  const brand = getBuildBrand();
  let hasEmptyName = false;
  const text = template.replace(/\{((?:app|org|gl)(?:Short)?)\}/g, (_, token) => {
    const name = brand[`${token}Name`];
    if (!name) hasEmptyName = true;
    return name;
  });
  return hasEmptyName && fallback ? brandText(fallback) : text;
}
