/**
 * Rectangle de rendu d'une image en `object-fit: contain` dans une boîte (noyau carte partagé).
 * Implémentation canonique, ré-exportée par `src/utils/mapImageFit.js` sous son nom historique
 * `computeMapImageContainRect`.
 *
 * La carte visite et la carte biodiversité s'en servent pour aligner SVG et repères en % sur
 * le rectangle que l'image occupe vraiment. La carte tâches (`map-views.jsx`) applique une
 * logique plus riche (`measureAndFit`, viewport mobile, paddings) : les % stockés restent
 * valides si la même image remplit le cadre de la même façon ; en cas d'écart de cadre,
 * comparer les deux vues à l'œil après une synchronisation carte ↔ visite.
 * @param {number} nw largeur naturelle de l'image (0 → la boîte entière).
 * @param {number} nh hauteur naturelle.
 * @param {number} cw largeur de la boîte.
 * @param {number} ch hauteur de la boîte.
 * @returns {{ offsetX: number, offsetY: number, width: number, height: number }}
 */
export function computeContainRect(nw, nh, cw, ch) {
  const boxW = Math.max(1, cw);
  const boxH = Math.max(1, ch);
  if (!nw || !nh) {
    return { offsetX: 0, offsetY: 0, width: boxW, height: boxH };
  }
  const scale = Math.min(boxW / nw, boxH / nh);
  const width = nw * scale;
  const height = nh * scale;
  const offsetX = (boxW - width) / 2;
  const offsetY = (boxH - height) / 2;
  return { offsetX, offsetY, width, height };
}

export { computeContainRect as computeMapImageContainRect };
