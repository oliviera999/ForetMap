/**
 * Constantes et placement % de la mascotte sur le plan carte (forêt / visite).
 */

import { VISIT_MASCOT_STATE } from './visitMascotState.js';
import { VISIT_MASCOT_INTERACTION_EVENT } from './visitMascotInteractionEventIds.js';

/**
 * Durée du déplacement de la mascotte — **source unique** côté JS (Visite, carte de travail,
 * plateaux GL, e2e) ; miroir de `--motion-map-mascot-move` (`motion.css`), qui pilote la
 * transition CSS. Un test vérifie l'égalité.
 */
export const MAP_VIEW_MASCOT_MOVE_MS = 550;
/** Joie : `visitMascotHappyBounce` dure 0,42 s et se joue trois fois (`visit-map-mascot.css`). */
export const MAP_VIEW_MASCOT_HAPPY_BOUNCE_MS = 420;
export const MAP_VIEW_MASCOT_HAPPY_MS = MAP_VIEW_MASCOT_HAPPY_BOUNCE_MS * 3;
export const MAP_VIEW_MASCOT_DIALOG_MS = 2600;
export const MAP_VIEW_MASCOT_DIALOG_MOVE_COOLDOWN_MS = 4200;
export const MAP_VIEW_MASCOT_ESTIMATED_HEIGHT_PX = 78;

/** Seuils % plan carte — alignés visite (`useMapViewMascot`). */
export const MAP_VIEW_MASCOT_RUN_DIST_PCT = 15;
export const MAP_VIEW_MASCOT_SURPRISE_DIST_PCT = 9;

export const MAP_VIEW_MASCOT_RUN_TRANSIENT_MS = 1000;
export const MAP_VIEW_MASCOT_SURPRISE_TRANSIENT_MS = 900;
export const MAP_VIEW_MASCOT_INSPECT_TRANSIENT_MS = 1200;

/**
 * État transitoire mascotte selon la distance parcourue (course / surprise).
 *
 * Conservé pour le **plateau GL** (`useGLBoardMascotMotion`), qui n'a pas de profil
 * d'interaction par pack. Côté ForetMap, le plan carte passe désormais par
 * `pickMapMascotMoveInteraction` → profil d'interaction du pack (émetteurs déclaratifs).
 *
 * @param {number} distPct distance euclidienne en % du plan
 * @returns {{ state: string, durationMs: number } | null}
 */
export function pickMapMascotMoveTransient(distPct) {
  const dist = Number(distPct);
  if (!Number.isFinite(dist) || dist < MAP_VIEW_MASCOT_SURPRISE_DIST_PCT) return null;
  if (dist > MAP_VIEW_MASCOT_RUN_DIST_PCT) {
    return { state: VISIT_MASCOT_STATE.RUNNING, durationMs: MAP_VIEW_MASCOT_RUN_TRANSIENT_MS };
  }
  return { state: VISIT_MASCOT_STATE.SURPRISE, durationMs: MAP_VIEW_MASCOT_SURPRISE_TRANSIENT_MS };
}

/**
 * Palier de déplacement → **événement d'interaction** (et bulle associée), au lieu d'un état
 * câblé en dur : c'est le profil du pack (`interactionProfile`) qui décide de l'animation.
 * Mêmes seuils que le plan de visite (`useVisitMapMascotController`), donc même ressenti.
 *
 * @param {number} distPct distance euclidienne en % du plan
 * @returns {{ event: string, dialog: string } | null}
 */
export function pickMapMascotMoveInteraction(distPct) {
  const dist = Number(distPct);
  if (!Number.isFinite(dist)) return null;
  if (dist > MAP_VIEW_MASCOT_RUN_DIST_PCT) {
    return { event: VISIT_MASCOT_INTERACTION_EVENT.MASCOT_DRAG_VERY_LARGE, dialog: 'running' };
  }
  if (dist > MAP_VIEW_MASCOT_SURPRISE_DIST_PCT) {
    return { event: VISIT_MASCOT_INTERACTION_EVENT.MASCOT_DRAG_LARGE, dialog: 'surprise' };
  }
  return null;
}

/**
 * Contre-échelle de la mascotte dans un calque monde zoomé (`committed.s`).
 *
 * **Ne jamais descendre sous 1** : sur SharedMapStage (`contentMode: 'stage'`), un focus sur
 * un lieu (tâche, recherche, parcours) pousse `s` au-dessus de 1. Une contre-échelle naïve
 * `1/s` rétrécissait alors la mascotte jusqu'à la rendre invisible — précisément sur la carte
 * de travail associée aux tâches. L'ancien calque utilisait déjà `Math.max(1, 1/s)` ; la
 * Visite, elle, ne contre-échelle pas du tout (la mascotte grossit au zoom).
 *
 * @param {number} worldScale échelle monde (`committed.s`)
 * @returns {number} facteur à appliquer sur `.visit-map-mascot-inner`
 */
export function resolveMapViewMascotFitScale(worldScale) {
  const s = Number(worldScale);
  if (!(s > 0) || !Number.isFinite(s)) return 1;
  return Math.max(1, 1 / s);
}

/** Ordonnée % maximale : la mascotte garde les pieds sur le plan, jamais sous son bord bas. */
export const MAP_VIEW_MASCOT_MAX_Y_PCT = 99.2;

/**
 * Évite que la mascotte soit coupée en bas du viewport (repère %, pieds en bas du sprite).
 *
 * **Le résultat reste toujours DANS le plan** (`yp` ≤ `MAP_VIEW_MASCOT_MAX_Y_PCT`) : la marge
 * basse est une fraction de la hauteur du plan, or une hauteur non encore mesurée (le
 * `{ w: 1, h: 1 }` initial de `usePctMapViewport`) la portait à 7800 % — la mascotte partait à
 * 25 000 px sous la carte, donc invisible, précisément sur la carte de travail des tâches.
 * Une marge qui dépasse le plan n'a pas de sens : on la plafonne au lieu de la propager.
 *
 * @param {number} xp
 * @param {number} yp
 * @param {number} fitHeightPx hauteur affichée du plan en px
 * @returns {{ xp: number, yp: number }}
 */
export function clampMapMascotPctForViewport(xp, yp, fitHeightPx = 0) {
  const nx = Math.max(0, Math.min(100, Number(xp) || 0));
  const rawY = Math.max(0, Math.min(100, Number(yp) || 0));
  if (!(fitHeightPx > 0)) return { xp: nx, yp: rawY };
  const minVisibleY = Math.min(
    MAP_VIEW_MASCOT_MAX_Y_PCT,
    Math.max(6, (MAP_VIEW_MASCOT_ESTIMATED_HEIGHT_PX / Math.max(1, fitHeightPx)) * 100),
  );
  const ny = Math.max(minVisibleY, Math.min(MAP_VIEW_MASCOT_MAX_Y_PCT, rawY));
  return { xp: nx, yp: ny };
}
