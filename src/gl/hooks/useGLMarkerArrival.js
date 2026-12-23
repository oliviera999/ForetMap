import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { isQuestionMarker } from '../utils/glMarkerEventConfig.js';
import { shouldPresentMarkerOnArrival } from '../utils/glMarkerEffects.js';
import { MAP_VIEW_MASCOT_MOVE_MS } from '../../shared/mascot/mapViewMascotMotion.js';
import {
  consumeSkipMarkerArrival,
  registerSkipMarkerArrival,
  shouldSkipMarkerArrival,
} from '../utils/glMarkerArrivalSkip.js';
import { useGLRecentPresentation } from './useGLZonePresence.js';
import { awaitBeforePresent } from '../utils/glBeforePresent.js';
import { planBoardHops } from '../utils/glBoardHops.js';
import { sortMarkersByPath, teamPathIndex } from '../../shared/glBoardPathCore.js';
import { resolveTenirCaseEffet } from '../../shared/glTenirCaseEffetCore.js';

function presentationKey(teamId, markerId) {
  return `${Number(teamId)}:${Number(markerId)}`;
}

/**
 * Lot J (audit du 03/12/2026) — la case `marker`, jouée pour `team`, PEUT-elle la poser sur le
 * camp (dernière case de `sortedMarkers`) ? Vrai si l'avance de la case pour le peuple de
 * l'équipe (noyau partagé « Tenir », sans recul) atteint le camp depuis la case de l'équipe, et
 * que l'équipe n'y est pas déjà. L'écran ne connaît ni le Sentier ni les réglages du serveur :
 * il peut demander de trop, jamais l'inverse. Une question de trop est sans risque — le serveur
 * ne compte l'arrivée que si l'équipe se retrouve vraiment au camp.
 */
export function peutMenerAuCamp({ marker, team, sortedMarkers }) {
  if (!marker || !team || !Array.isArray(sortedMarkers) || sortedMarkers.length < 2) return false;
  const campIdx = sortedMarkers.length - 1;
  const idx = teamPathIndex(team, sortedMarkers);
  if (idx == null || idx >= campIdx) return false;
  const avance = Number(resolveTenirCaseEffet(marker, team.type ?? null).moveDelta) || 0;
  return avance > 0 && idx + avance >= campIdx;
}

/**
 * Détecte l'arrivée d'une équipe sur un repère et déclenche QCM ou effets plateau.
 *
 * NOTE refactor « arrival » : ce hook ne repose pas sur le noyau useGLZonePresence
 * (détection par identifiant de repère — pas par position % — et timers multiples
 * non annulés entre eux) ; il ne partage que la déduplication (useGLRecentPresentation).
 */
export function useGLMarkerArrival({
  teams = [],
  markers = [],
  gameId,
  watchTeamId,
  enabled = true,
  moveDelayMs = MAP_VIEW_MASCOT_MOVE_MS,
  onEffectAutoMove = null,
  beforePresent = null,
  boardMovement = null,
  /**
   * Lot J : prof d'une partie « Tenir ». Avant de présenter une case qui peut poser l'équipe au
   * camp, la fenêtre demande « Compter comme arrivée au camp ? » (`effectPopover.questionCamp`).
   */
  demanderArriveeCamp = false,
}) {
  const prevMarkerByTeamRef = useRef(new Map());
  const isNumberedPath = Boolean(boardMovement?.isNumberedPath);
  const sortedMarkers = useMemo(
    () => (isNumberedPath ? sortMarkersByPath(Array.isArray(markers) ? markers : []) : []),
    [isNumberedPath, markers],
  );
  const { wasRecentPresentation, markRecentPresentation } = useGLRecentPresentation();
  const [questionPopover, setQuestionPopover] = useState(null);
  const [effectPopover, setEffectPopover] = useState(null);
  const excludeCodesRef = useRef([]);
  // Lot J : les équipes lues au moment de présenter (sans recréer les rappels à chaque relecture).
  const teamsRef = useRef(teams);
  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);

  const presentQuestionAtMarker = useCallback(
    async (marker, options = {}) => {
      if (!gameId || !marker?.id) return;
      const teamId =
        options.teamId != null
          ? Number(options.teamId)
          : watchTeamId != null
            ? Number(watchTeamId)
            : null;
      if (!options.force && wasRecentPresentation(presentationKey(teamId, marker.id))) return;

      const excludeCodes = options.excludeCodes || excludeCodesRef.current || [];
      markRecentPresentation(presentationKey(teamId, marker.id));
      if (beforePresent && !options.skipFocus) await awaitBeforePresent(beforePresent, marker);
      setEffectPopover(null);
      setQuestionPopover({
        marker,
        teamId,
        loading: true,
        error: '',
        presentation: null,
        questionCode: null,
        result: null,
      });
      try {
        // `arrivee: true` (audit du 01/12, M12 A′) : le plateau présente une ARRIVÉE. En « Tenir »,
        // le serveur refuse (409) une question qui n'est pas due par un jet de ce tour — vent,
        // sort, pose à la main — et aucune fenêtre ne s'ouvre ; hors « Tenir », le champ est
        // ignoré. La présentation manuelle du prof passe par `useGlQuestionDeCase`, sans ce champ.
        const body = { excludeCodes, arrivee: true };
        if (teamId != null) body.teamId = teamId;
        const data = await apiGL(
          `/api/gl/games/${gameId}/markers/${marker.id}/present-question`,
          'POST',
          body,
        );
        excludeCodesRef.current = [];
        setQuestionPopover({
          marker,
          teamId,
          loading: false,
          error: '',
          presentation: data?.presentation || null,
          questionCode: data?.questionCode || null,
          qcmSet: data?.qcmSet || data?.presentation?.qcmSet || null,
          result: null,
        });
      } catch (err) {
        if (err?.status === 409 || err?.status === 404) {
          setQuestionPopover(null);
          return;
        }
        setQuestionPopover({
          marker,
          teamId,
          loading: false,
          error: err.message || 'Présentation impossible',
          presentation: null,
          questionCode: null,
          result: null,
        });
      }
    },
    [gameId, watchTeamId, wasRecentPresentation, markRecentPresentation, beforePresent],
  );

  const presentEffectAtMarker = useCallback(
    async (marker, options = {}) => {
      if (!gameId || !marker?.id) return;
      const teamId =
        options.teamId != null
          ? Number(options.teamId)
          : watchTeamId != null
            ? Number(watchTeamId)
            : null;
      if (!options.force && wasRecentPresentation(presentationKey(teamId, marker.id))) return;

      markRecentPresentation(presentationKey(teamId, marker.id));
      if (beforePresent && !options.skipFocus) await awaitBeforePresent(beforePresent, marker);
      setQuestionPopover(null);
      // Lot J : la case peut poser l'équipe au camp — le prof répond d'abord ; rien n'est
      // envoyé avant sa réponse (`repondreArriveeCamp`).
      if (demanderArriveeCamp && options.compterArrivee === undefined && isNumberedPath) {
        const liste = Array.isArray(teamsRef.current) ? teamsRef.current : [];
        const team = liste.find((t) => Number(t.id) === Number(teamId));
        if (peutMenerAuCamp({ marker, team, sortedMarkers })) {
          setEffectPopover({
            marker,
            teamId,
            loading: false,
            error: '',
            arrival: null,
            questionCamp: true,
          });
          return;
        }
      }
      setEffectPopover({
        marker,
        teamId,
        loading: true,
        error: '',
        arrival: null,
      });
      try {
        const body = {};
        if (teamId != null) body.teamId = teamId;
        if (options.compterArrivee === true) body.compterArrivee = true;
        const data = await apiGL(
          `/api/gl/games/${gameId}/markers/${marker.id}/present-arrival`,
          'POST',
          body,
        );
        if (data?.autoMove?.applied && data.autoMove.targetMarkerId != null) {
          registerSkipMarkerArrival(teamId, data.autoMove.targetMarkerId);
          await onEffectAutoMove?.(data.autoMove, { teamId, originMarker: marker });
        }
        setEffectPopover({
          marker,
          teamId,
          loading: false,
          error: '',
          arrival: data,
          vitality: data?.vitality || null,
          autoMove: data?.autoMove || null,
        });
      } catch (err) {
        setEffectPopover({
          marker,
          teamId,
          loading: false,
          error: err.message || 'Présentation impossible',
          arrival: null,
        });
      }
    },
    [
      gameId,
      watchTeamId,
      wasRecentPresentation,
      markRecentPresentation,
      onEffectAutoMove,
      beforePresent,
      demanderArriveeCamp,
      isNumberedPath,
      sortedMarkers,
    ],
  );

  /**
   * Lot J : réponse du prof à « Compter comme arrivée au camp ? ». Oui : la case est présentée
   * avec `compterArrivee: true` ; non : présentée comme avant (simple correction de position).
   */
  const repondreArriveeCamp = useCallback(
    async (oui) => {
      const enAttente = effectPopover;
      if (!enAttente?.questionCamp || !enAttente.marker) return;
      await presentEffectAtMarker(enAttente.marker, {
        teamId: enAttente.teamId,
        force: true,
        skipFocus: true,
        compterArrivee: oui === true,
      });
    },
    [effectPopover, presentEffectAtMarker],
  );

  const presentAtMarker = useCallback(
    async (marker, options = {}) => {
      if (isQuestionMarker(marker)) {
        await presentQuestionAtMarker(marker, options);
        return;
      }
      if (shouldPresentMarkerOnArrival(marker)) {
        await presentEffectAtMarker(marker, options);
      }
    },
    [presentQuestionAtMarker, presentEffectAtMarker],
  );

  const schedulePresentOnArrival = useCallback(
    (marker, teamId, options = {}) => {
      if (!enabled || !gameId || !marker?.id) return undefined;
      const isQ = isQuestionMarker(marker);
      const isEffect = shouldPresentMarkerOnArrival(marker);
      if (!isQ && !isEffect) return undefined;
      const resolvedTeamId =
        teamId != null ? Number(teamId) : watchTeamId != null ? Number(watchTeamId) : null;
      if (resolvedTeamId == null) return undefined;
      if (shouldSkipMarkerArrival(resolvedTeamId, marker.id)) return undefined;
      const delay = Math.max(0, Number(options.moveDelayMs ?? moveDelayMs) || 0);
      const timer = window.setTimeout(() => {
        presentAtMarker(marker, {
          teamId: resolvedTeamId,
          force: options.force === true,
        });
      }, delay);
      return () => window.clearTimeout(timer);
    },
    [enabled, gameId, watchTeamId, moveDelayMs, presentAtMarker],
  );

  // Audit du 01/12, J17 : fermer une question présentée sans réponse le dit au serveur, qui
  // écrit `question_case_fermee` en « Tenir » (la projection lève son flou) et ne fait rien
  // ailleurs (jeu classique, question non due). Une question répondue n'a rien à dire.
  const closeQuestionPopover = useCallback(() => {
    const ouverte = questionPopover;
    setQuestionPopover(null);
    excludeCodesRef.current = [];
    if (!gameId || !ouverte?.marker?.id || !ouverte.questionCode || ouverte.result) return;
    // J26 (audit du 02/12) : le code de la question montrée part avec la fermeture ; le serveur
    // ne referme que la présentation de ce plateau (une tablette qui l'a reprise répond en paix).
    apiGL(`/api/gl/games/${gameId}/tenir/question-case/fermer`, 'POST', {
      markerId: Number(ouverte.marker.id),
      ...(ouverte.teamId != null ? { teamId: Number(ouverte.teamId) } : {}),
      questionCode: String(ouverte.questionCode),
    }).catch(() => {});
  }, [gameId, questionPopover]);

  // Lot J : fermer la fenêtre pendant la question vaut « non » — la case se présente comme
  // avant (ses effets s'appliquent) ; jamais une case laissée sans présentation.
  const closeEffectPopover = useCallback(() => {
    if (effectPopover?.questionCamp) {
      repondreArriveeCamp(false);
      return;
    }
    setEffectPopover(null);
  }, [effectPopover, repondreArriveeCamp]);

  const closePopover = useCallback(() => {
    closeQuestionPopover();
    closeEffectPopover();
  }, [closeQuestionPopover, closeEffectPopover]);

  const reshuffle = useCallback(async () => {
    if (!questionPopover?.marker) return;
    if (questionPopover.questionCode) {
      excludeCodesRef.current = [...excludeCodesRef.current, questionPopover.questionCode];
    }
    await presentQuestionAtMarker(questionPopover.marker, {
      teamId: questionPopover.teamId,
      excludeCodes: excludeCodesRef.current,
      force: true,
      skipFocus: true,
    });
  }, [questionPopover, presentQuestionAtMarker]);

  const setResult = useCallback((result) => {
    setQuestionPopover((prev) => (prev ? { ...prev, result } : prev));
  }, []);

  // Ouverture programmée à l'arrivée de l'équipe suivie. Elle survit aux relectures des données
  // (sauts : jusqu'à 12 × moveDelayMs) ; annulée si l'équipe change encore de case, si le suivi
  // change (partie, équipe, activation) ou au démontage.
  const pendingArrivalRef = useRef(null);
  const cancelPendingArrival = useCallback(() => {
    pendingArrivalRef.current?.();
    pendingArrivalRef.current = null;
  }, []);
  useEffect(() => cancelPendingArrival, [enabled, watchTeamId, gameId, cancelPendingArrival]);

  useEffect(() => {
    if (!enabled || watchTeamId == null || !gameId) return;
    const team = (Array.isArray(teams) ? teams : []).find(
      (t) => Number(t.id) === Number(watchTeamId),
    );
    if (!team) return;

    const markerId = team.position_marker_id != null ? Number(team.position_marker_id) : null;
    const teamKey = Number(watchTeamId);
    const prev = prevMarkerByTeamRef.current.get(teamKey);
    if (!prevMarkerByTeamRef.current.has(teamKey)) {
      prevMarkerByTeamRef.current.set(teamKey, markerId);
      return;
    }
    if (markerId === prev) return;
    prevMarkerByTeamRef.current.set(teamKey, markerId);
    cancelPendingArrival();

    if (!markerId) return;
    const marker = (Array.isArray(markers) ? markers : []).find((m) => Number(m.id) === markerId);
    if (!marker) return;
    if (consumeSkipMarkerArrival(Number(watchTeamId), markerId)) return;
    if (!isQuestionMarker(marker) && !shouldPresentMarkerOnArrival(marker)) return;

    // Chemin numéroté : la mascotte saute de case en case (useGLBoardMascotMotion) ; la fenêtre
    // de la case attend le dernier saut (nombre de sauts × moveDelayMs, 0 sous mouvement réduit).
    const plan = isNumberedPath
      ? planBoardHops({ sortedMarkers, fromMarkerId: prev, toMarkerId: markerId })
      : null;
    const delay = plan?.length ? plan.length * moveDelayMs : moveDelayMs;
    pendingArrivalRef.current =
      schedulePresentOnArrival(marker, Number(watchTeamId), { moveDelayMs: delay }) || null;
  }, [
    teams,
    markers,
    watchTeamId,
    enabled,
    gameId,
    schedulePresentOnArrival,
    cancelPendingArrival,
    isNumberedPath,
    sortedMarkers,
    moveDelayMs,
  ]);

  return {
    popover: questionPopover,
    effectPopover,
    presentAtMarker,
    schedulePresentOnArrival,
    closePopover,
    closeQuestionPopover,
    closeEffectPopover,
    repondreArriveeCamp,
    reshuffle,
    setResult,
  };
}
