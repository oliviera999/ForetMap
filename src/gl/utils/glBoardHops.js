/**
 * Planificateur pur des sauts de mascotte sur un chemin numéroté (lot ecrans-3).
 *
 * Le serveur ne transmet que la case d'arrivée ; l'écran reconstitue le trajet case par case
 * à partir des repères déjà triés par `sortMarkersByPath` (src/shared/glBoardPathCore.js).
 */

/** Au-delà de cet écart, la mascotte est placée d'un coup (pas de saut). */
export const GL_BOARD_HOP_MAX_CASES = 12;

function indexOfMarker(sortedMarkers, markerId) {
  if (markerId == null || markerId === '') return -1;
  const id = Number(markerId);
  if (!Number.isFinite(id)) return -1;
  return sortedMarkers.findIndex((marker) => Number(marker?.id) === id);
}

/**
 * Repères à franchir de `fromMarkerId` à `toMarkerId`, case de départ exclue, case d'arrivée
 * incluse, dans l'ordre du déplacement (vers l'arrière : dans l'ordre du recul).
 *
 * @returns {object[] | null} `[]` si départ = arrivée ; `null` si l'un des deux repères est absent
 *   du chemin (ou `null`), ou si l'écart dépasse `maxCases`.
 */
export function planBoardHops({
  sortedMarkers,
  fromMarkerId,
  toMarkerId,
  maxCases = GL_BOARD_HOP_MAX_CASES,
} = {}) {
  const list = Array.isArray(sortedMarkers) ? sortedMarkers : [];
  const fromIdx = indexOfMarker(list, fromMarkerId);
  const toIdx = indexOfMarker(list, toMarkerId);
  if (fromIdx < 0 || toIdx < 0) return null;
  if (fromIdx === toIdx) return [];
  const limit = Number(maxCases);
  if (Number.isFinite(limit) && Math.abs(toIdx - fromIdx) > limit) return null;
  if (toIdx > fromIdx) return list.slice(fromIdx + 1, toIdx + 1);
  return list.slice(toIdx, fromIdx).reverse();
}
