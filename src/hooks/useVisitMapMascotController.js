import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { buildVisitMascotCatalogExtrasFromContent } from '../utils/visitMascotPackExtras.js';
import { resolveMascotDialogLine } from '../shared/mascot/visitMascotDialogApply.js';
import { VISIT_MASCOT_INTERACTION_EVENT } from '../utils/visitMascotInteractionEvents.js';
import { resolveVisitMascotInteraction } from '../utils/visitMascotInteractionApply.js';
import { getTapActions, runBehaviorAction } from '../shared/mascot/mascotBehaviorEngine.js';
import useAmbientMascotBehavior from './useAmbientMascotBehavior.js';
import { useVisitMascotRegistry } from './useVisitMascotCatalogExtras.js';
import { useVisitMascotLazyPacks } from './useVisitMascotLazyPacks.js';
import useVisitMascotStateMachine from './useVisitMascotStateMachine.js';
import {
  loadVisitMascotPositionPct,
  saveVisitMascotPositionPct,
} from '../utils/visitMascotPositionPersistence.js';
import { computeVisitMascotStartPct } from '../utils/visitMascotPlacement.js';
import { clampVisitMascotPctForViewport } from '../utils/visitMascotGeometry.js';
import {
  MAP_VIEW_MASCOT_DIALOG_MOVE_COOLDOWN_MS as VISIT_MASCOT_DIALOG_MOVE_COOLDOWN_MS,
  MAP_VIEW_MASCOT_DIALOG_MS as VISIT_MASCOT_DIALOG_MS,
  MAP_VIEW_MASCOT_HAPPY_MS as VISIT_MAP_MASCOT_HAPPY_MS,
  MAP_VIEW_MASCOT_MOVE_MS as VISIT_MAP_MASCOT_MOVE_MS,
  MAP_VIEW_MASCOT_RUN_DIST_PCT,
  MAP_VIEW_MASCOT_SURPRISE_DIST_PCT,
} from '../shared/mascot/mapViewMascotMotion.js';

// Durées communes à toutes les cartes (`mapViewMascotMotion.js`), ré-exportées sous leur nom
// historique pour les tests du contrôleur.
export {
  VISIT_MAP_MASCOT_MOVE_MS,
  VISIT_MAP_MASCOT_HAPPY_MS,
  VISIT_MASCOT_DIALOG_MS,
  VISIT_MASCOT_DIALOG_MOVE_COOLDOWN_MS,
};

/** Au-delà de ce déplacement (% du plan), la mascotte annonce qu'elle bouge. */
const VISIT_MASCOT_MOVE_DIALOG_DIST_PCT = 4;

/**
 * Temps laissé à l'animation d'arrivée (lecture de carte, inspection) avant l'ouverture de la
 * fiche : on voit la mascotte arriver et se mettre à lire, puis la fiche s'ouvre.
 */
export const VISIT_MASCOT_ARRIVAL_BEAT_MS = 600;

/**
 * Contrôleur de la mascotte du plan de visite.
 *
 * Extraction iso-comportement de VisitViewImpl (visit-views.jsx) : regroupe les
 * états (position %, orientation, marche, joie, bulle de dialogue), les minuteries
 * (déplacement, joie, bulle, cooldown des bulles « move », ouverture différée du
 * panneau lieu) et les effets associés (placement initial par carte, reset au
 * changement de carte, nettoyage à l'unmount). Les timings sont préservés à
 * l'identique (cf. constantes exportées).
 *
 * @param {object} params
 * @param {string} params.mapId carte courante.
 * @param {boolean} params.loading chargement visite en cours (suspend le placement).
 * @param {{ map_id?: string, markers?: Array, mascot_packs?: Array }} params.content contenu visite.
 * @param {boolean} params.prefersReducedMotion préférence utilisateur (mouvement réduit).
 * @param {string|null} params.profileVisitMascotId mascotte du profil (prioritaire).
 * @param {((mascotId: string) => void)|null} [params.onPersistVisitMascotId] persistance du choix
 *   dans le compte connecté (absent pour un visiteur non connecté → stockage local).
 * @param {{ current: { height?: number }|null }} params.visitMapFitRef rect « contain » courant (lecture impérative).
 * @param {number} params.viewportFitHeight hauteur du rect « contain » (état — pilote le clamp du rendu).
 * @param {(item: object|null) => void} params.setSelected sélection du panneau détail.
 * @param {(type: ('zone'|'marker')|null) => void} params.setSelectedType type de sélection.
 * @param {((item: object, itemType: 'zone'|'marker') => void)|null} [params.openSelection]
 *   ouverture du panneau à l'arrivée de la mascotte (ex. zoom sur le lieu puis sélection) ;
 *   à défaut, la sélection est posée directement.
 * @param {boolean} [params.openSelectionInParallel] lance `openSelection` dès le clic, en même
 *   temps que la marche (zoom sur le lieu actif) : la caméra suit la mascotte pendant qu'elle
 *   marche ; `openSelection` reçoit alors `{ holdMs }` pour n'ouvrir la fiche qu'après son
 *   arrivée et son animation (`VISIT_MASCOT_ARRIVAL_BEAT_MS`).
 */
export function useVisitMapMascotController({
  mapId,
  loading,
  content,
  prefersReducedMotion,
  profileVisitMascotId,
  onPersistVisitMascotId = null,
  visitMapFitRef,
  viewportFitHeight,
  setSelected,
  setSelectedType,
  openSelection = null,
  openSelectionInParallel = false,
}) {
  const publicSettings = usePublicSettings();
  // Vide = mascotte par défaut livrée : `normalizeVisitMascotId` s'en charge (pas d'id en dur ici).
  const visitMascotDefaultId = String(publicSettings?.visit?.mascot?.default_id || '').trim();

  const [visitMapMascotPct, setVisitMapMascotPct] = useState({ xp: 50, yp: 50 });
  const [visitMapMascotFaceRight, setVisitMapMascotFaceRight] = useState(true);
  const [visitMapMascotWalking, setVisitMapMascotWalking] = useState(false);
  const [visitMapMascotHappy, setVisitMapMascotHappy] = useState(false);
  const [visitMascotDialog, setVisitMascotDialog] = useState('');
  const [visitMascotDialogVisible, setVisitMascotDialogVisible] = useState(false);
  const visitMapMascotPctRef = useRef({ xp: 50, yp: 50 });
  const visitMapMascotMoveTimeoutRef = useRef(null);
  /** Ouverture du panneau lieu après la fin du déplacement mascotte (mode vue). */
  const visitDetailPanelAfterMoveTimeoutRef = useRef(null);
  /** Animation d'arrivée de la mascotte sur le lieu (lecture, inspection). */
  const visitMascotArrivalTimeoutRef = useRef(null);
  const visitMapMascotHappyTimeoutRef = useRef(null);
  const visitMascotDialogTimeoutRef = useRef(null);
  const visitMascotMoveDialogCooldownUntilRef = useRef(0);
  const visitMascotStartPlacedForMapRef = useRef(null);

  // Packs de la carte courante (servis avec le contenu) ⊕ registre global des packs publiés :
  // la mascotte choisie reste disponible quelle que soit la carte visitée.
  //
  // `offeredIds` borne le sélecteur au registre — la même liste que le studio. Sans lui, le
  // catalogue livré revenait en entier, dépublier n'ayant alors aucun effet visible côté visite.
  //
  // Contenu allégé (`mascot_catalog`, lot 2 point 3) : le registre complet (tous les packs, JSON
  // compris) n'est plus téléchargé ; le pack d'un guide est chargé quand on le choisit.
  const lazyPacks = useVisitMascotLazyPacks({
    catalog: content.mascot_catalog,
    contentPacks: content.mascot_packs,
  });
  const { extras: registryExtrasFull, offeredIds: registryOfferedIds } = useVisitMascotRegistry({
    enabled: !lazyPacks.active,
  });
  const visitMascotRegistryExtras = lazyPacks.active ? lazyPacks.extras : registryExtrasFull;
  const visitMascotOfferedIds = lazyPacks.active ? lazyPacks.offeredIds : registryOfferedIds;
  const visitMascotCatalogExtras = useMemo(() => {
    if (lazyPacks.active) return lazyPacks.extras;
    const fromContent = buildVisitMascotCatalogExtrasFromContent(content.mascot_packs);
    const seen = new Set(fromContent.map((entry) => String(entry?.id || '').trim()));
    const merged = [...fromContent];
    for (const entry of visitMascotRegistryExtras) {
      const id = String(entry?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      merged.push(entry);
    }
    return merged;
  }, [lazyPacks.active, lazyPacks.extras, content.mascot_packs, visitMascotRegistryExtras]);

  const {
    visitMascotId,
    visitMascotOptions,
    visitMascotAnimationState,
    activeMascotEntry,
    onChangeVisitMascotId,
    triggerMascotTransientState,
    resetMascotTransientState,
  } = useVisitMascotStateMachine({
    walking: visitMapMascotWalking,
    happy: visitMapMascotHappy,
    extraCatalogEntries: visitMascotCatalogExtras,
    preferredMascotId: profileVisitMascotId,
    allowedMascotIds: visitMascotOfferedIds,
    onPersistPreferredMascotId: onPersistVisitMascotId,
    defaultMascotId: visitMascotDefaultId,
  });

  // Guide courant encore provisoire (choix mémorisé, ou nouveau choix) : charger son pack.
  const ensureVisitMascotPack = lazyPacks.ensurePack;
  useEffect(() => {
    if (activeMascotEntry?.isPlaceholder) ensureVisitMascotPack(visitMascotId);
  }, [activeMascotEntry, visitMascotId, ensureVisitMascotPack]);

  /** Changement de carte : coupe minuteries et états transitoires (la vue gère sa part transform/mode). */
  useEffect(() => {
    if (visitMapMascotMoveTimeoutRef.current) {
      clearTimeout(visitMapMascotMoveTimeoutRef.current);
      visitMapMascotMoveTimeoutRef.current = null;
    }
    if (visitDetailPanelAfterMoveTimeoutRef.current) {
      clearTimeout(visitDetailPanelAfterMoveTimeoutRef.current);
      visitDetailPanelAfterMoveTimeoutRef.current = null;
    }
    if (visitMascotArrivalTimeoutRef.current) {
      clearTimeout(visitMascotArrivalTimeoutRef.current);
      visitMascotArrivalTimeoutRef.current = null;
    }
    if (visitMapMascotHappyTimeoutRef.current) {
      clearTimeout(visitMapMascotHappyTimeoutRef.current);
      visitMapMascotHappyTimeoutRef.current = null;
    }
    if (visitMascotDialogTimeoutRef.current) {
      clearTimeout(visitMascotDialogTimeoutRef.current);
      visitMascotDialogTimeoutRef.current = null;
    }
    setVisitMapMascotWalking(false);
    setVisitMapMascotHappy(false);
    resetMascotTransientState();
    setVisitMascotDialogVisible(false);
  }, [mapId, resetMascotTransientState]);

  const visitMascotMarkerPlacementKey = useMemo(() => {
    const markers = Array.isArray(content.markers) ? content.markers : [];
    return markers
      .map(
        (m) =>
          `${m.id ?? ''}:${m.x_pct ?? ''}:${m.y_pct ?? ''}:${String(m.label ?? '')
            .trim()
            .toLowerCase()}`,
      )
      .join('|');
  }, [content.markers]);

  useLayoutEffect(() => {
    visitMascotStartPlacedForMapRef.current = null;
  }, [mapId, visitMascotMarkerPlacementKey]);

  useLayoutEffect(() => {
    if (loading) return;
    if (content.map_id != null && String(content.map_id) !== String(mapId)) return;
    if (visitMascotStartPlacedForMapRef.current === mapId) return;
    visitMascotStartPlacedForMapRef.current = mapId;
    if (visitMapMascotMoveTimeoutRef.current) {
      clearTimeout(visitMapMascotMoveTimeoutRef.current);
      visitMapMascotMoveTimeoutRef.current = null;
    }
    setVisitMapMascotWalking(false);
    setVisitMapMascotHappy(false);
    const stored = loadVisitMascotPositionPct(mapId);
    const fallback = computeVisitMascotStartPct(mapId, content.markers || []);
    const start = stored ?? fallback;
    visitMapMascotPctRef.current = start;
    setVisitMapMascotPct(start);
    saveVisitMascotPositionPct(mapId, start);
  }, [mapId, loading, content.map_id, content.markers]);

  useEffect(() => {
    visitMapMascotPctRef.current = visitMapMascotPct;
  }, [visitMapMascotPct]);

  /** Unmount : coupe toutes les minuteries mascotte. */
  useEffect(
    () => () => {
      if (visitMapMascotMoveTimeoutRef.current) clearTimeout(visitMapMascotMoveTimeoutRef.current);
      if (visitDetailPanelAfterMoveTimeoutRef.current)
        clearTimeout(visitDetailPanelAfterMoveTimeoutRef.current);
      if (visitMascotArrivalTimeoutRef.current) clearTimeout(visitMascotArrivalTimeoutRef.current);
      if (visitMapMascotHappyTimeoutRef.current)
        clearTimeout(visitMapMascotHappyTimeoutRef.current);
      if (visitMascotDialogTimeoutRef.current) clearTimeout(visitMascotDialogTimeoutRef.current);
    },
    [],
  );

  const mascotDialogSettings = useMemo(
    () => publicSettings?.visit?.mascot?.dialog || null,
    [publicSettings?.visit?.mascot?.dialog],
  );

  const showMascotDialog = useCallback(
    (eventKey, { force = false } = {}) => {
      const now = Date.now();
      if (!force && eventKey === 'move' && now < visitMascotMoveDialogCooldownUntilRef.current)
        return;
      const text = resolveMascotDialogLine(eventKey, {
        mascotId: visitMascotId,
        extraCatalogEntries: visitMascotCatalogExtras,
        globalDefaults: mascotDialogSettings?.defaults || null,
        catalogOverrides: mascotDialogSettings?.catalogOverrides || null,
      });
      if (!text) return;
      if (eventKey === 'move') {
        visitMascotMoveDialogCooldownUntilRef.current = now + VISIT_MASCOT_DIALOG_MOVE_COOLDOWN_MS;
      }
      if (visitMascotDialogTimeoutRef.current) clearTimeout(visitMascotDialogTimeoutRef.current);
      setVisitMascotDialog(text);
      setVisitMascotDialogVisible(true);
      visitMascotDialogTimeoutRef.current = window.setTimeout(() => {
        setVisitMascotDialogVisible(false);
        visitMascotDialogTimeoutRef.current = null;
      }, VISIT_MASCOT_DIALOG_MS);
    },
    [visitMascotId, visitMascotCatalogExtras, mascotDialogSettings],
  );

  /** Affiche une bulle à partir de lignes brutes (déclencheurs personnalisés du pack). */
  const showMascotDialogLines = useCallback((lines) => {
    const arr = Array.isArray(lines) ? lines.filter((l) => String(l || '').trim()) : [];
    if (!arr.length) return;
    const text = String(arr[Math.floor(Math.random() * arr.length)] || '').trim();
    if (!text) return;
    if (visitMascotDialogTimeoutRef.current) clearTimeout(visitMascotDialogTimeoutRef.current);
    setVisitMascotDialog(text);
    setVisitMascotDialogVisible(true);
    visitMascotDialogTimeoutRef.current = window.setTimeout(() => {
      setVisitMascotDialogVisible(false);
      visitMascotDialogTimeoutRef.current = null;
    }, VISIT_MASCOT_DIALOG_MS);
  }, []);

  const triggerMascotHappy = useCallback(() => {
    if (visitMapMascotHappyTimeoutRef.current) {
      clearTimeout(visitMapMascotHappyTimeoutRef.current);
      visitMapMascotHappyTimeoutRef.current = null;
    }
    setVisitMapMascotHappy(true);
    visitMapMascotHappyTimeoutRef.current = window.setTimeout(() => {
      setVisitMapMascotHappy(false);
      visitMapMascotHappyTimeoutRef.current = null;
    }, VISIT_MAP_MASCOT_HAPPY_MS);
  }, []);

  /**
   * Émetteur déclaratif : un événement d'interaction nommé est résolu via le
   * profil du pack actif (`interactionProfile`, défaut = comportement historique)
   * puis appliqué. Découple les vues des états/durées câblés en dur.
   */
  const emitMascotEvent = useCallback(
    (eventKey) => {
      const resolved = resolveVisitMascotInteraction(eventKey, {
        mascotId: visitMascotId,
        extraCatalogEntries: visitMascotCatalogExtras,
      });
      if (resolved?.kind === 'happy') {
        triggerMascotHappy();
      } else if (resolved?.kind === 'transient' && resolved.state) {
        triggerMascotTransientState(resolved.state, resolved.durationMs);
      }
    },
    [visitMascotId, visitMascotCatalogExtras, triggerMascotHappy, triggerMascotTransientState],
  );

  const moveVisitMapMascotTo = useCallback(
    (xp, yp) => {
      if (!Number.isFinite(xp) || !Number.isFinite(yp)) return;
      const target = clampVisitMascotPctForViewport(xp, yp, visitMapFitRef.current?.height || 0);
      const nx = target.xp;
      const ny = target.yp;
      const prev = visitMapMascotPctRef.current;
      const dist = Math.hypot(nx - prev.xp, ny - prev.yp);
      if (dist < 0.08) return;

      const dx = nx - prev.xp;
      if (Math.abs(dx) > 0.12) setVisitMapMascotFaceRight(dx > 0);

      if (visitMapMascotMoveTimeoutRef.current) {
        clearTimeout(visitMapMascotMoveTimeoutRef.current);
        visitMapMascotMoveTimeoutRef.current = null;
      }

      if (prefersReducedMotion) {
        setVisitMapMascotWalking(false);
      } else {
        setVisitMapMascotWalking(true);
        if (dist > MAP_VIEW_MASCOT_RUN_DIST_PCT) {
          emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MASCOT_DRAG_VERY_LARGE);
          showMascotDialog('running');
        } else if (dist > MAP_VIEW_MASCOT_SURPRISE_DIST_PCT) {
          emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MASCOT_DRAG_LARGE);
          showMascotDialog('surprise');
        }
        if (dist > VISIT_MASCOT_MOVE_DIALOG_DIST_PCT) showMascotDialog('move');
        visitMapMascotMoveTimeoutRef.current = window.setTimeout(() => {
          setVisitMapMascotWalking(false);
          visitMapMascotMoveTimeoutRef.current = null;
        }, VISIT_MAP_MASCOT_MOVE_MS);
      }

      visitMapMascotPctRef.current = { xp: nx, yp: ny };
      setVisitMapMascotPct({ xp: nx, yp: ny });
      saveVisitMascotPositionPct(mapId, { xp: nx, yp: ny });
    },
    [mapId, prefersReducedMotion, showMascotDialog, emitMascotEvent, visitMapFitRef],
  );

  /**
   * Arrivée de la mascotte sur un lieu, puis ouverture de sa fiche :
   * 1. la mascotte marche (`VISIT_MAP_MASCOT_MOVE_MS`) ;
   * 2. à l'arrivée, `onArrive` joue l'animation du lieu (lecture de carte, inspection) ;
   * 3. la fiche s'ouvre `VISIT_MASCOT_ARRIVAL_BEAT_MS` plus tard.
   * Avec `openSelectionInParallel`, `openSelection` est appelé dès le clic (la caméra zoome
   * pendant la marche) et reçoit `{ holdMs }` : l'ouverture attend le zoom **et** l'arrivée.
   * En mouvement réduit, tout est immédiat.
   * @param {{ xp: number, yp: number }} moveFromPct position mascotte **avant** `moveVisitMapMascotTo` (snapshot ref).
   * @param {{ onArrive?: () => void }} [options]
   */
  const scheduleVisitDetailPanelOpen = useCallback(
    (item, itemType, targetXp, targetYp, moveFromPct, { onArrive = null } = {}) => {
      if (visitDetailPanelAfterMoveTimeoutRef.current) {
        clearTimeout(visitDetailPanelAfterMoveTimeoutRef.current);
        visitDetailPanelAfterMoveTimeoutRef.current = null;
      }
      if (visitMascotArrivalTimeoutRef.current) {
        clearTimeout(visitMascotArrivalTimeoutRef.current);
        visitMascotArrivalTimeoutRef.current = null;
      }
      const prev =
        moveFromPct && Number.isFinite(moveFromPct.xp) && Number.isFinite(moveFromPct.yp)
          ? moveFromPct
          : visitMapMascotPctRef.current;
      const target = clampVisitMascotPctForViewport(
        targetXp,
        targetYp,
        visitMapFitRef.current?.height || 0,
      );
      const dist = Math.hypot(target.xp - prev.xp, target.yp - prev.yp);
      const walkMs = dist < 0.08 || prefersReducedMotion ? 0 : VISIT_MAP_MASCOT_MOVE_MS;
      const openDelayMs = prefersReducedMotion ? 0 : walkMs + VISIT_MASCOT_ARRIVAL_BEAT_MS;
      const parallel = openSelectionInParallel && typeof openSelection === 'function';

      if (typeof onArrive === 'function') {
        if (walkMs === 0) onArrive();
        else {
          visitMascotArrivalTimeoutRef.current = window.setTimeout(() => {
            visitMascotArrivalTimeoutRef.current = null;
            onArrive();
          }, walkMs);
        }
      }

      if (parallel) {
        openSelection(item, itemType, { holdMs: openDelayMs });
        return;
      }

      const applySelection = () => {
        visitDetailPanelAfterMoveTimeoutRef.current = null;
        if (typeof openSelection === 'function') {
          openSelection(item, itemType);
          return;
        }
        setSelected(item);
        setSelectedType(itemType);
      };

      if (openDelayMs === 0) {
        applySelection();
      } else {
        visitDetailPanelAfterMoveTimeoutRef.current = window.setTimeout(
          applySelection,
          openDelayMs,
        );
      }
    },
    [
      prefersReducedMotion,
      setSelected,
      setSelectedType,
      openSelection,
      openSelectionInParallel,
      visitMapFitRef,
    ],
  );

  /** Annule une ouverture différée du panneau lieu (fermeture de sélection, changement de carte). */
  const cancelScheduledDetailPanelOpen = useCallback(() => {
    if (visitDetailPanelAfterMoveTimeoutRef.current) {
      clearTimeout(visitDetailPanelAfterMoveTimeoutRef.current);
      visitDetailPanelAfterMoveTimeoutRef.current = null;
    }
    if (visitMascotArrivalTimeoutRef.current) {
      clearTimeout(visitMascotArrivalTimeoutRef.current);
      visitMascotArrivalTimeoutRef.current = null;
    }
  }, []);

  const visitMapMascotRenderPct = useMemo(
    () =>
      clampVisitMascotPctForViewport(visitMapMascotPct.xp, visitMapMascotPct.yp, viewportFitHeight),
    [visitMapMascotPct.xp, visitMapMascotPct.yp, viewportFitHeight],
  );

  /** « Marquer comme vu » : joie (sauf mouvement réduit, comme sur les plateaux GL) + bulle. */
  const onMascotSeenCelebration = useCallback(() => {
    if (!prefersReducedMotion) {
      emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MARKER_MARKED_SEEN_HAPPY);
      emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MARKER_MARKED_SEEN);
    }
    showMascotDialog('mark_seen', { force: true });
  }, [emitMascotEvent, showMascotDialog, prefersReducedMotion]);

  // Comportements ambiants data-driven (déclencheurs `periodic` du pack actif).
  useAmbientMascotBehavior({
    entry: activeMascotEntry,
    triggerTransientState: triggerMascotTransientState,
    enabled: !prefersReducedMotion,
    prefersReducedMotion,
    showDialog: showMascotDialogLines,
  });

  /** Tap/clic direct sur la mascotte : déclencheur général `mascotTap` + déclencheurs `tap` du pack. */
  const onMascotTap = useCallback(() => {
    emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MASCOT_TAP);
    for (const action of getTapActions(activeMascotEntry)) {
      runBehaviorAction(action, {
        playState: triggerMascotTransientState,
        showDialog: showMascotDialogLines,
      });
    }
  }, [emitMascotEvent, activeMascotEntry, triggerMascotTransientState, showMascotDialogLines]);

  return {
    visitMascotId,
    visitMascotOptions,
    /** Guide → pack de base dont il est la version féminine (option « version féminine »). */
    visitMascotVariantOfById: lazyPacks.variantOfById,
    visitMascotAnimationState,
    onChangeVisitMascotId,
    visitMascotCatalogExtras,
    visitMapMascotRenderPct,
    visitMapMascotFaceRight,
    visitMapMascotWalking,
    visitMapMascotHappy,
    visitMascotDialog,
    visitMascotDialogVisible,
    visitMapMascotPctRef,
    moveVisitMapMascotTo,
    scheduleVisitDetailPanelOpen,
    cancelScheduledDetailPanelOpen,
    emitMascotEvent,
    showMascotDialog,
    onMascotSeenCelebration,
    onMascotTap,
  };
}
