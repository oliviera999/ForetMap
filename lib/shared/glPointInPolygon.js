/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/gl/utils/glPointInPolygon.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Géométrie des zones G&L (coordonnées en % 0–100).
 *
 * Source de vérité : ce module ESM. Miroir CJS `lib/shared/glPointInPolygon.js`, généré par
 * `npm run sync:shared-cores` (enchaîné par le build) : le serveur doit conclure exactement
 * comme l'écran du joueur. Une divergence d'arrondi produirait le pire des cas — une mascotte
 * visiblement dans la zone, refusée par l'API.
 */

/**
 * Ray casting — un point est-il dans un polygone ? Coordonnées en % (0–100).
 * @param {number} x
 * @param {number} y
 * @param {Array<{x:number,y:number}>} points
 * @returns {boolean}
 */
function isPointInPolygon(x, y, points) {
  if (!Array.isArray(points) || points.length < 3) return false;
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;

  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = Number(points[i]?.x);
    const yi = Number(points[i]?.y);
    const xj = Number(points[j]?.x);
    const yj = Number(points[j]?.y);
    if (
      !Number.isFinite(xi) ||
      !Number.isFinite(yi) ||
      !Number.isFinite(xj) ||
      !Number.isFinite(yj)
    ) {
      continue;
    }
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Aire absolue d'un polygone (formule du lacet).
 * @param {Array<{x:number,y:number}>} points
 */
function polygonArea(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = Number(points[i]?.x);
    const yi = Number(points[i]?.y);
    const xj = Number(points[j]?.x);
    const yj = Number(points[j]?.y);
    if (
      !Number.isFinite(xi) ||
      !Number.isFinite(yi) ||
      !Number.isFinite(xj) ||
      !Number.isFinite(yj)
    ) {
      continue;
    }
    sum += (xj + xi) * (yj - yi);
  }
  return Math.abs(sum / 2);
}

module.exports = {
  isPointInPolygon,
  polygonArea,
};
