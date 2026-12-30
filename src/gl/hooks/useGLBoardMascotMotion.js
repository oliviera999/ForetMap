import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VISIT_MASCOT_STATE } from '../../shared/mascot/visitMascotState.js';
import { useMascotTransientState } from '../../shared/mascot/useMascotTransientState.js';
import { sortMarkersByPath } from '../../shared/glBoardPathCore.js';
import { planBoardHops } from '../utils/glBoardHops.js';
import {
  MAP_VIEW_MASCOT_MOVE_MS,
  MAP_VIEW_MASCOT_HAPPY_MS,
  MAP_VIEW_MASCOT_INSPECT_TRANSIENT_MS,
  clampMapMascotPctForViewport,
  pickMapMascotMoveTransient,
} from '../../shared/mascot/mapViewMascotMotion.js';

const DEFAULT_PCT = { xp: 50, yp: 50 };
const EMPTY_MARKERS = Object.freeze([]);

function clampPctBounds(xp, yp) {
  return {
    xp: Math.max(0, Math.min(100, Number(xp) || 0)),
    yp: Math.max(0, Math.min(100, Number(yp) || 0)),
  };
}

function teamPct(team, boardHeightPx) {
  const xp = Number(team?.position_x_pct ?? 50);
  const yp = Number(team?.position_y_pct ?? 50);
  const onMarker = team?.position_marker_id != null;
  if (onMarker) return clampPctBounds(xp, yp);
  return clampMapMascotPctForViewport(xp, yp, boardHeightPx);
}

function markerPct(marker) {
  return clampPctBounds(Number(marker?.x_pct), Number(marker?.y_pct));
}

function serverMarkerId(team) {
  return team?.position_marker_id != null ? Number(team.position_marker_id) : null;
}

/** Empreinte de la position servie (repère + pourcentages) : repère un changement côté serveur. */
function serverSignature(team) {
  return `${serverMarkerId(team)}|${team?.position_x_pct ?? ''}|${team?.position_y_pct ?? ''}`;
}

function pathIndexOf(sortedMarkers, markerId) {
  return sortedMarkers.findIndex((marker) => Number(marker?.id) === Number(markerId));
}

/**
 * Positions animées des mascottes sur le plateau GL (même logique que la visite ForetMap).
 *
 * Sur un chemin numéroté (`boardMovement.isNumberedPath`), un changement de case servi par le
 * serveur (1 à `GL_BOARD_HOP_MAX_CASES` cases, vers l'avant ou l'arrière) fait sauter la mascotte
 * de case en case depuis la case où elle est affichée (lot ecrans-3). Sinon : placement direct.
 */
export function useGLBoardMascotMotion({
  teams = [],
  boardHeightPx = 0,
  prefersReducedMotion = false,
  markers = EMPTY_MARKERS,
  boardMovement = null,
}) {
  const positionsRef = useRef(new Map());
  const [positions, setPositions] = useState(() => new Map());
  const [motionByTeam, setMotionByTeam] = useState(() => new Map());
  const animatingRef = useRef(new Set());
  const moveTimeoutRef = useRef(new Map());
  const happyTimeoutRef = useRef(new Map());
  const pathChainRef = useRef(new Map());
  /** Équipe → minuterie de l'étape en cours d'une chaîne de sauts (et sa résolution). */
  const chainTimerRef = useRef(new Map());
  /** Équipe → repère où la mascotte est affichée (`null` : hors repère ou inconnu). */
  const shownMarkerByTeamRef = useRef(new Map());
  /** Équipe → dernière position serveur prise en compte ({ markerId, sig }). */
  const lastServerByTeamRef = useRef(new Map());
  /** Équipes dont la position serveur a changé pendant une animation (rattrapage à la fin). */
  const pendingSyncRef = useRef(new Set());
  const teamsRef = useRef([]);
  const syncTeamsRef = useRef(null);
  const mountedRef = useRef(true);

  const sortedMarkers = useMemo(
    () => sortMarkersByPath(Array.isArray(markers) ? markers : EMPTY_MARKERS),
    [markers],
  );
  // Lu par la synchronisation, qui ne se relance que sur `teams` / `boardHeightPx` (comme avant).
  const syncContextRef = useRef(null);
  syncContextRef.current = { sortedMarkers, boardMovement, prefersReducedMotion };

  useEffect(() => {
    mountedRef.current = true;
    const moveTimeouts = moveTimeoutRef.current;
    const happyTimeouts = happyTimeoutRef.current;
    const chainTimers = chainTimerRef.current;
    const pathChains = pathChainRef.current;
    const pendingSync = pendingSyncRef.current;
    return () => {
      mountedRef.current = false;
      for (const id of moveTimeouts.values()) clearTimeout(id);
      for (const id of happyTimeouts.values()) clearTimeout(id);
      for (const { timer, resolve } of chainTimers.values()) {
        clearTimeout(timer);
        resolve(false);
      }
      moveTimeouts.clear();
      happyTimeouts.clear();
      chainTimers.clear();
      pathChains.clear();
      pendingSync.clear();
    };
  }, []);

  const patchMotion = useCallback((teamId, patch) => {
    setMotionByTeam((prev) => {
      const next = new Map(prev);
      const id = Number(teamId);
      const cur = next.get(id) || {
        walking: false,
        happy: false,
        faceRight: true,
        transientState: '',
        snapCenter: false,
      };
      next.set(id, { ...cur, ...patch });
      return next;
    });
  }, []);

  // Mécanique transitoire (état + timeout + garde anti-idle) factorisée avec le runtime visite
  // (étape 7). Arité N : la clé du registre de timers est l'identifiant d'équipe.
  const { trigger: triggerTransientByTeam, reset: resetTransient } = useMascotTransientState({
    idleState: VISIT_MASCOT_STATE.IDLE,
    defaultDurationMs: 900,
    setTransient: (id, wanted) => patchMotion(id, { transientState: wanted }),
    clearTransient: (id) => patchMotion(id, { transientState: '' }),
  });

  const triggerTransient = useCallback(
    (teamId, state, durationMs) => triggerTransientByTeam(Number(teamId), state, durationMs),
    [triggerTransientByTeam],
  );

  const montrerLaJoie = useCallback(
    (id) => {
      clearTimeout(happyTimeoutRef.current.get(id));
      patchMotion(id, { happy: true });
      happyTimeoutRef.current.set(
        id,
        window.setTimeout(() => {
          happyTimeoutRef.current.delete(id);
          patchMotion(id, { happy: false });
        }, MAP_VIEW_MASCOT_HAPPY_MS),
      );
    },
    [patchMotion],
  );

  /** Fin d'animation : libère l'équipe et rattrape une position serveur arrivée entre-temps. */
  const finishAnimation = useCallback((teamId) => {
    const id = Number(teamId);
    animatingRef.current.delete(id);
    if (!mountedRef.current || !pendingSyncRef.current.has(id)) return;
    pendingSyncRef.current.delete(id);
    const team = (Array.isArray(teamsRef.current) ? teamsRef.current : []).find(
      (item) => Number(item?.id) === id,
    );
    if (team) syncTeamsRef.current?.([team]);
  }, []);

  const moveTeamTo = useCallback(
    (
      teamId,
      xp,
      yp,
      {
        triggerHappy = false,
        arrival = '',
        keepAnimating = false,
        markerId = null,
        /** Une autre case suit : la marche continue, sans pause ni geste d'arrivée. */
        enChemin = false,
      } = {},
    ) => {
      const id = Number(teamId);
      if (!Number.isFinite(id) || id <= 0) return false;
      if (!Number.isFinite(xp) || !Number.isFinite(yp)) return false;

      const onMarker = arrival === 'marker';
      shownMarkerByTeamRef.current.set(id, onMarker && markerId != null ? Number(markerId) : null);
      // Un déplacement demandé par l'écran remplace une position serveur en attente de rattrapage.
      if (!keepAnimating) pendingSyncRef.current.delete(id);
      const target = onMarker
        ? clampPctBounds(xp, yp)
        : clampMapMascotPctForViewport(xp, yp, boardHeightPx);
      const prev = positionsRef.current.get(id) || DEFAULT_PCT;
      const dist = Math.hypot(target.xp - prev.xp, target.yp - prev.yp);

      animatingRef.current.add(id);

      if (dist < 0.08) {
        positionsRef.current.set(id, target);
        setPositions(new Map(positionsRef.current));
        patchMotion(id, { walking: false, snapCenter: onMarker });
        if (!keepAnimating) finishAnimation(id);
        return onMarker;
      }

      const dx = target.xp - prev.xp;
      if (Math.abs(dx) > 0.12) {
        patchMotion(id, { faceRight: dx > 0 });
      }

      positionsRef.current.set(id, target);
      setPositions(new Map(positionsRef.current));

      const prevMove = moveTimeoutRef.current.get(id);
      if (prevMove) clearTimeout(prevMove);

      if (prefersReducedMotion) {
        patchMotion(id, { walking: false, snapCenter: onMarker });
        if (!keepAnimating) finishAnimation(id);
      } else {
        clearTimeout(happyTimeoutRef.current.get(id));
        happyTimeoutRef.current.delete(id);
        resetTransient(id);
        patchMotion(id, { walking: true, happy: false, snapCenter: false });
        const moveTransient = pickMapMascotMoveTransient(dist);
        if (moveTransient) {
          triggerTransient(id, moveTransient.state, moveTransient.durationMs);
        }
        moveTimeoutRef.current.set(
          id,
          window.setTimeout(() => {
            moveTimeoutRef.current.delete(id);
            if (enChemin) return;
            patchMotion(id, { walking: false, snapCenter: onMarker });
            // Le geste d'arrivée vient à l'arrivée : lancé au départ, il remplaçait la marche, et
            // le pion glissait de case en case dans la pose « regarder ». La joie, sinon le regard.
            if (triggerHappy) montrerLaJoie(id);
            else if (onMarker) {
              triggerTransient(
                id,
                VISIT_MASCOT_STATE.INSPECT,
                MAP_VIEW_MASCOT_INSPECT_TRANSIENT_MS,
              );
            }
            if (!keepAnimating) finishAnimation(id);
          }, MAP_VIEW_MASCOT_MOVE_MS),
        );
      }

      return true;
    },
    [
      boardHeightPx,
      patchMotion,
      prefersReducedMotion,
      triggerTransient,
      finishAnimation,
      montrerLaJoie,
      resetTransient,
    ],
  );

  const moveTeamAlongPath = useCallback(
    (teamId, markers, { triggerHappy = false } = {}) =>
      new Promise((resolve) => {
        const id = Number(teamId);
        const list = Array.isArray(markers) ? markers : [];
        if (!Number.isFinite(id) || id <= 0 || !list.length) {
          resolve(false);
          return;
        }

        const chainId = (pathChainRef.current.get(id) || 0) + 1;
        pathChainRef.current.set(id, chainId);
        const previous = chainTimerRef.current.get(id);
        if (previous) {
          clearTimeout(previous.timer);
          chainTimerRef.current.delete(id);
          previous.resolve(false);
        }
        pendingSyncRef.current.delete(id);
        animatingRef.current.add(id);

        const runStep = (index) => {
          if (pathChainRef.current.get(id) !== chainId) {
            resolve(false);
            return;
          }

          const marker = list[index];
          const { xp, yp } = markerPct(marker);
          const isLast = index === list.length - 1;
          moveTeamTo(id, xp, yp, {
            triggerHappy: isLast && triggerHappy,
            arrival: 'marker',
            keepAnimating: true,
            markerId: marker?.id ?? null,
            enChemin: !isLast,
          });

          const delay = prefersReducedMotion ? 0 : MAP_VIEW_MASCOT_MOVE_MS;
          const timer = window.setTimeout(() => {
            if (chainTimerRef.current.get(id)?.timer === timer) chainTimerRef.current.delete(id);
            if (pathChainRef.current.get(id) !== chainId) {
              resolve(false);
              return;
            }
            if (isLast) {
              finishAnimation(id);
              resolve(true);
            } else {
              runStep(index + 1);
            }
          }, delay);
          chainTimerRef.current.set(id, { timer, resolve });
        };

        runStep(0);
      }),
    [moveTeamTo, prefersReducedMotion, finishAnimation],
  );

  /**
   * Aligne les mascottes sur les positions servies : sauts case par case quand c'est possible,
   * sinon placement direct (comportement historique). Une équipe en animation est rattrapée à la
   * fin de son animation si sa position serveur a changé entre-temps.
   */
  const syncTeams = useCallback(
    (list) => {
      const {
        sortedMarkers: path,
        boardMovement: movement,
        prefersReducedMotion: reduced,
      } = syncContextRef.current;
      const nextPos = new Map(positionsRef.current);
      const placed = [];
      const hops = [];
      for (const team of list) {
        const id = Number(team.id);
        const markerId = serverMarkerId(team);
        const sig = serverSignature(team);
        const last = lastServerByTeamRef.current.get(id);
        if (animatingRef.current.has(id)) {
          if (!last || last.sig !== sig) pendingSyncRef.current.add(id);
          continue;
        }
        lastServerByTeamRef.current.set(id, { markerId, sig });
        const shown = shownMarkerByTeamRef.current.get(id);
        // Seul un vrai changement de case servi fait sauter : une relecture identique (sondage)
        // garde le placement direct historique.
        const serverMoved = last != null && last.markerId !== markerId;
        if (
          movement?.isNumberedPath &&
          !reduced &&
          serverMoved &&
          shown != null &&
          markerId != null &&
          shown !== markerId
        ) {
          const plan = planBoardHops({
            sortedMarkers: path,
            fromMarkerId: shown,
            toMarkerId: markerId,
          });
          if (plan && plan.length) {
            const forward = pathIndexOf(path, markerId) > pathIndexOf(path, shown);
            hops.push({ id, plan, forward });
            continue;
          }
        }
        nextPos.set(id, teamPct(team, boardHeightPx));
        shownMarkerByTeamRef.current.set(id, markerId);
        placed.push({ id, onMarker: markerId != null });
      }
      setMotionByTeam((prev) => {
        const nextMotion = new Map(prev);
        for (const { id, onMarker } of placed) {
          if (!nextMotion.has(id)) {
            nextMotion.set(id, {
              walking: false,
              happy: false,
              faceRight: true,
              transientState: '',
              snapCenter: onMarker,
            });
          } else if (onMarker) {
            nextMotion.set(id, { ...nextMotion.get(id), snapCenter: true });
          }
        }
        return nextMotion;
      });
      positionsRef.current = nextPos;
      setPositions(new Map(nextPos));
      // Une chaîne par équipe, en parallèle ; un recul se fait sans joie.
      for (const { id, plan, forward } of hops) {
        moveTeamAlongPath(id, plan, { triggerHappy: forward });
      }
    },
    [boardHeightPx, moveTeamAlongPath],
  );
  syncTeamsRef.current = syncTeams;

  useEffect(() => {
    const list = Array.isArray(teams) ? teams : [];
    teamsRef.current = list;
    syncTeamsRef.current?.(list);
  }, [teams, boardHeightPx]);

  const getPositionForTeam = useCallback(
    (teamId) => {
      const id = Number(teamId);
      return positions.get(id) || positionsRef.current.get(id) || DEFAULT_PCT;
    },
    [positions],
  );

  const getMotionForTeam = useCallback(
    (teamId) => {
      const id = Number(teamId);
      return (
        motionByTeam.get(id) || {
          walking: false,
          happy: false,
          faceRight: true,
          transientState: '',
          snapCenter: false,
        }
      );
    },
    [motionByTeam],
  );

  return {
    getPositionForTeam,
    getMotionForTeam,
    moveTeamTo,
    moveTeamAlongPath,
    triggerTransient,
  };
}
