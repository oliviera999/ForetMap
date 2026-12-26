/**
 * Rectangle de rendu de l’image du plan en `object-fit: contain`.
 *
 * Implémentation canonique dans le noyau carte partagé (`src/shared/pct-map/pctMapFit.js`) :
 * ré-exportée ici sous son nom historique pour ne casser aucun importateur (alias
 * `computeBiodivMapFitRect` de `biodivMapGeometry.js`).
 */
export { computeMapImageContainRect } from '../shared/pct-map/pctMapFit.js';
