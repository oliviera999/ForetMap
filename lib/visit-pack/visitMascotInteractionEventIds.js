/* Fichier généré par scripts/sync-visit-pack-server-lib.js — ne pas éditer. */
/* Source : src/shared/mascot/visitMascotInteractionEventIds.js — régénérer avec `npm run sync:visit-pack-lib`. */
/**
 * Clés stables du profil d’interaction mascotte visite (pack v2) : la partie **sans Zod**.
 * Les schémas restent dans `visitMascotInteractionEvents.js`, qui réexporte ce fichier.
 *
 * Séparées le 17/12/2026 (chantier G&L « projection », lot allege-2) : le déplacement de la
 * mascotte sur un plan (`mapViewMascotMotion.js`, carte de la Visite et plateau de Gnomes &
 * Licornes) n'a besoin que de ces clés, et n'a plus à charger Zod.
 */
export const VISIT_MASCOT_INTERACTION_EVENT = {
  MASCOT_DRAG_VERY_LARGE: 'mascotDragVeryLarge',
  MASCOT_DRAG_LARGE: 'mascotDragLarge',
  MARKER_MARKED_SEEN: 'markerMarkedSeen',
  MARKER_MARKED_SEEN_HAPPY: 'markerMarkedSeenHappy',
  MAP_READ_OPEN: 'mapReadOpen',
  MARKER_INSPECT_OPEN: 'markerInspectOpen',
  // Déclencheur général (palette élargie) : tap/clic direct sur la mascotte.
  MASCOT_TAP: 'mascotTap',
};

/** @type {string[]} */
export const VISIT_MASCOT_INTERACTION_EVENT_KEYS = Object.freeze(
  Object.values(VISIT_MASCOT_INTERACTION_EVENT),
);
