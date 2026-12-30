import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import {
  acquireGlSocket,
  subscribeGlGame,
  setGlSocketIoAllowWebsocket,
} from '../realtime/glSocketClient.js';
import { jitteredRefreshDelay } from '../../shared/realtime/realtimeRefreshDelay.js';
import { relireSansTempsReel } from '../realtime/glRelectureSansTempsReel.js';
import { GL_TEMPS_REEL_REFUSE } from '../constants/tempsReel.js';
import { registerSkipMarkerArrival } from '../utils/glMarkerArrivalSkip.js';
import { GL_MODULE_DEFAULTS, normalizeGlModules, isModuleEnabled } from '../constants/modules.js';
import { toGameViewModel } from '../utils/glAppShellHelpers.js';
import {
  GL_DEFAULT_GAMEPLAY,
  computeCanRequestAction,
  computeCanSpellCast,
  computeMarkerArrivalEnabled,
} from '../utils/glGameplayRules.js';
import {
  resolveBoardMovementConfig,
  sortMarkersByPath,
  targetMarkerAfterDice,
} from '../utils/glBoardPath.js';
import { buildSpellCastResultViewModel } from '../utils/glSpellCastRules.js';
import { clampDiceCount, rollDice } from '../utils/glVirtualDice.js';
import {
  compteDeLaPartie,
  lirePartieOuverte,
  noterPartieOuverte,
} from '../utils/glPartieOuverte.js';

/**
 * Chapitre servi à un invité (vitrine, décision I8 du 24/11/2026) : celui du plus petit
 * `plateau_number` non nul, soit le premier monde ; à défaut, le premier de la liste.
 */
export function pickGuestChapter(chaptersData) {
  const list = Array.isArray(chaptersData) ? chaptersData : [];
  let best = null;
  for (const chapter of list) {
    const plateau = Number(chapter?.plateau_number);
    if (!Number.isFinite(plateau) || plateau <= 0) continue;
    if (!best || plateau < Number(best.plateau_number)) best = chapter;
  }
  return best || list[0] || null;
}

/**
 * Runtime de partie GL, extrait d'AppGL (audit §3.5) sans changement de comportement :
 * - état de partie (gameState, partie active, équipe sélectionnée) et données de
 *   référence (chapitres, classes, modules, config, profil, chapitre invité) ;
 * - chargement initial (chapitres/config/profil/classes, variante invité) et
 *   rechargements ciblés (reloadGame, reloadProfile, reloadGameplaySettings, reloadClasses) ;
 * - socket temps réel (connexion unique par jeton via `glSocketClient`, cleanup identique) ;
 * - dés / déplacements / tours et droits gameplay dérivés.
 *
 * Les toasts restent possédés par AppGL (useGlToasts) : leurs setters sont injectés
 * (setters useState, références stables), tout comme setError (bandeau global) et
 * les drapeaux de vue staff (dérivés de glViewMode, orchestré par AppGL).
 *
 * Zéro JSX : le hook retourne exactement ce qu'AppGL consomme pour le rendu.
 */
export function useGlGameRuntime({
  token,
  auth,
  isGuest,
  isAdmin,
  updateSession,
  setError,
  isMjMapControls,
  showStaffAdminUi,
  showsPlayerChrome,
  setNarrationToast,
  setTurnToast,
  setRoundToast,
  setSpellRejectedToast,
}) {
  const [chapters, setChapters] = useState([]);
  const [classes, setClasses] = useState([]);
  // Un prof retrouve, au rechargement, la partie qu'il avait ouverte dans cet onglet.
  const compteProf = isAdmin && token ? compteDeLaPartie(auth) : null;
  const [activeGameId, setActiveGameId] = useState(() => lirePartieOuverte(compteProf));
  // Partie rouverte d'office, pas encore relue : refusée ou disparue, elle s'oublie sans erreur.
  const [partieRouverte, setPartieRouverte] = useState(activeGameId);
  const [gameState, setGameState] = useState(null);
  const [gameplaySettings, setGameplaySettings] = useState(GL_DEFAULT_GAMEPLAY);
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  // Un autre compte de prof se connecte sans que le shell se démonte (autre onglet du
  // navigateur) : la partie du précédent ne reste pas à l'écran. La vue d'un élève prise par le
  // prof (`compteProf` nul) garde, elle, la partie.
  const [dernierCompteProf, setDernierCompteProf] = useState(compteProf);
  if (compteProf && compteProf !== dernierCompteProf) {
    setDernierCompteProf(compteProf);
    if (dernierCompteProf || !activeGameId) {
      const notee = lirePartieOuverte(compteProf);
      setPartieRouverte(notee);
      setActiveGameId(notee);
      setGameState(null);
      setSelectedTeamId(null);
    }
  }
  const partieNoteeRef = useRef(activeGameId);
  useEffect(() => {
    if (!compteProf || partieNoteeRef.current === activeGameId) return;
    partieNoteeRef.current = activeGameId;
    noterPartieOuverte(compteProf, activeGameId);
  }, [compteProf, activeGameId]);
  const [mapNextTurnBusy, setMapNextTurnBusy] = useState(false);
  const [modules, setModules] = useState(GL_MODULE_DEFAULTS);
  const [glProfile, setGlProfile] = useState(null);
  const [glConfig, setGlConfig] = useState({});
  /** Le chapitre de la vitrine et ses cases (`{ chapter, markers }`), lus une seule fois (D15). */
  const [guestPlateau, setGuestPlateau] = useState(null);
  const guestChapter = guestPlateau?.chapter || null;
  /** Ce qui est arrivé du serveur (réponse ou échec) : modules et profil, réglages, partie. */
  const [compteLu, setCompteLu] = useState(false);
  const [reglagesLus, setReglagesLus] = useState(false);
  const [partieLue, setPartieLue] = useState(false);
  const [spellCastResult, setSpellCastResult] = useState(null);
  const lastShownSpellCastEventIdRef = useRef(null);

  const boardMovement = useMemo(
    () => resolveBoardMovementConfig(gameState?.game || {}),
    [gameState?.game],
  );
  const canMoveMascotFree = isMjMapControls && !boardMovement.isNumberedPath;
  // « Tenir à deux » : les dés se lancent depuis l'écran « Jouer le tour » (`POST …/tenir/lancer`).
  // Le lanceur classique du plateau n'y menait qu'à un refus (409 `TENIR_LANCER`), ou restait
  // grisé sans rien dire (tour non ouvert, équipe déjà lancée) : il ne se montre plus dans une
  // partie « Tenir » (retour d'un prof, 12/2026).
  const virtualDiceEnabled =
    isModuleEnabled(modules, 'virtualDiceEnabled') && !gameState?.tenir?.enabled;
  const canDiceAdvancePath =
    isMjMapControls &&
    boardMovement.isNumberedPath &&
    virtualDiceEnabled &&
    Boolean(gameState?.game?.id);
  const turnsEnabled = !!gameplaySettings.turnsEnabled;
  const currentRoundNumber = Number(gameState?.game?.current_round_number) || 0;

  const reloadGameplaySettings = useCallback(async () => {
    if (!token || isGuest) return;
    try {
      const data = await apiGL('/api/gl/gameplay-settings');
      const next = data?.settings || {};
      setGameplaySettings({ ...GL_DEFAULT_GAMEPLAY, ...next });
    } catch (_) {
      // toggles silencieusement défaut
    } finally {
      setReglagesLus(true);
    }
  }, [token, isGuest]);

  const reloadProfile = useCallback(async () => {
    if (!token || isGuest) return;
    try {
      const data = await apiGL('/api/gl/auth/me');
      setGlProfile(data?.profile || null);
      if (data?.auth) {
        updateSession({ auth: data.auth });
        const nextGameId =
          data.auth.gameId != null
            ? Number(data.auth.gameId)
            : data.profile?.activeGameId != null
              ? Number(data.profile.activeGameId)
              : null;
        if (!isAdmin && nextGameId != null && Number.isFinite(nextGameId) && nextGameId > 0) {
          setActiveGameId(nextGameId);
        }
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Chargement profil impossible');
    }
  }, [token, isAdmin, updateSession, isGuest, setError]);

  const reloadClasses = useCallback(
    async (preloaded) => {
      if (!isAdmin) return;
      if (Array.isArray(preloaded)) {
        setClasses(preloaded);
        return;
      }
      try {
        const data = await apiGL('/api/gl/admin/classes');
        setClasses(Array.isArray(data) ? data : []);
      } catch (_) {
        // conserve silencieusement la liste précédente
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    if (isGuest) {
      Promise.all([
        apiGL('/api/gl/chapters').catch(() => []),
        apiGL('/api/gl/auth/config').catch(() => ({})),
      ]).then(async ([chaptersData, configData]) => {
        if (cancelled) return;
        setChapters(Array.isArray(chaptersData) ? chaptersData : []);
        setModules(normalizeGlModules(configData?.modules));
        setGlConfig(configData || {});
        setGlSocketIoAllowWebsocket(configData?.realtime?.allow_websocket === true);
        const first = pickGuestChapter(chaptersData);
        if (first?.slug) {
          try {
            const detail = await apiGL(`/api/gl/chapters/${encodeURIComponent(first.slug)}`);
            if (!cancelled) {
              setGuestPlateau(
                detail?.chapter
                  ? {
                      chapter: detail.chapter,
                      markers: Array.isArray(detail.markers) ? detail.markers : [],
                    }
                  : null,
              );
            }
          } catch {
            if (!cancelled) setGuestPlateau(null);
          }
        } else if (!cancelled) {
          setGuestPlateau(null);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    const classListPromise = isAdmin
      ? apiGL('/api/gl/admin/classes').catch(() => [])
      : Promise.resolve([]);
    Promise.all([
      apiGL('/api/gl/chapters').catch(() => []),
      apiGL('/api/gl/auth/config').catch(() => ({})),
      apiGL('/api/gl/auth/me').catch(() => ({})),
      classListPromise,
    ]).then(([chaptersData, configData, profileData, classesData]) => {
      if (cancelled) return;
      setChapters(Array.isArray(chaptersData) ? chaptersData : []);
      setClasses(Array.isArray(classesData) ? classesData : []);
      setModules(normalizeGlModules(configData?.modules));
      setGlConfig(configData || {});
      setGlSocketIoAllowWebsocket(configData?.realtime?.allow_websocket === true);
      setGlProfile(profileData?.profile || null);
      setCompteLu(true);
      if (profileData?.auth) {
        updateSession({ auth: profileData.auth });
        const nextGameId =
          profileData.auth.gameId != null
            ? Number(profileData.auth.gameId)
            : profileData.profile?.activeGameId != null
              ? Number(profileData.profile.activeGameId)
              : null;
        if (!isAdmin && nextGameId != null && Number.isFinite(nextGameId) && nextGameId > 0) {
          setActiveGameId(nextGameId);
        }
      }
    });
    reloadGameplaySettings();
    return () => {
      cancelled = true;
    };
  }, [token, reloadGameplaySettings, isAdmin, updateSession, isGuest]);

  useEffect(() => {
    if (isGuest) return;
    if (isAdmin) return;
    if (activeGameId) return;
    const hintedGameId = auth?.gameId != null ? Number(auth.gameId) : null;
    if (hintedGameId != null && Number.isFinite(hintedGameId) && hintedGameId > 0) {
      setActiveGameId(hintedGameId);
    }
  }, [isAdmin, activeGameId, auth?.gameId, isGuest]);

  // « Dernière réponse gagne » (audit 30/11/2026, lot 4) : deux relectures croisées peuvent
  // revenir dans le désordre (temps réel, geste, changement de partie active). Chaque appel prend
  // un numéro ; seule la réponse du plus récent s'applique, erreur comprise.
  // Rend `'ok'` ou `'erreur'` quand la réponse s'applique, `null` sinon (relecture dépassée).
  const reloadSeqRef = useRef(0);
  const partieRouverteRef = useRef(null);
  partieRouverteRef.current = partieRouverte;
  const reloadGame = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    if (isGuest || !activeGameId) return null;
    // Lot reseau-1 (DEC-128) : instant de la demande, que l'écran d'équipe compare à celui du
    // tour relu après un geste (le plus frais des deux fait foi).
    const demandeA = Date.now();
    try {
      const data = await apiGL(`/api/gl/games/${activeGameId}`);
      if (seq !== reloadSeqRef.current) return null;
      setPartieRouverte(null);
      const vm = toGameViewModel(data);
      setGameState(vm ? { ...vm, demandeA } : vm);
      setPartieLue(true);
      setError('');
      return 'ok';
    } catch (err) {
      if (seq !== reloadSeqRef.current) return null;
      setPartieLue(true);
      if (partieRouverteRef.current === activeGameId && [403, 404].includes(err?.status)) {
        setPartieRouverte(null);
        setActiveGameId(null);
        return null;
      }
      setError(err.message || 'Chargement partie impossible');
      return 'erreur';
    }
  }, [activeGameId, isGuest, setError]);

  const showSpellCastResult = useCallback((source) => {
    const vm = buildSpellCastResultViewModel(source);
    if (!vm.eventId || vm.eventId === lastShownSpellCastEventIdRef.current) return;
    lastShownSpellCastEventIdRef.current = vm.eventId;
    setSpellCastResult(vm);
  }, []);

  useEffect(() => {
    if (isGuest) return;
    reloadGame();
  }, [reloadGame, isGuest]);

  useEffect(() => {
    if (isGuest || !token || !activeGameId) return undefined;
    const { socket, release } = acquireGlSocket(token);
    if (!socket) return undefined;
    let vivant = true;
    // A26 (audit du 02/12) : sorti de la salle par le serveur, l'écran le dit et se relit ; si la
    // relecture passe, l'abonnement est réessayé tout de suite. Rendu à la salle, il se relit
    // (les évènements manqués ne sont pas rejoués), ce qui efface le message.
    const unsubGame = subscribeGlGame(token, activeGameId, {
      onRefused: (detail) => {
        setError(GL_TEMPS_REEL_REFUSE);
        reloadGame().then((etat) => {
          if (!vivant || !etat) return;
          if (etat === 'ok') detail?.reessayer?.();
          setError(GL_TEMPS_REEL_REFUSE);
        });
      },
      onRetour: () => {
        reloadGame();
      },
    });
    let reloadTimer = null;
    const onEvent = (evt) => {
      if (Number(evt?.gameId) !== Number(activeGameId)) return;
      const type = String(evt?.eventType || '');
      if (type === 'narration') {
        const text = String(evt?.payload?.text || '').trim();
        if (text) setNarrationToast({ text, ts: Date.now() });
      } else if (type === 'turn_change') {
        const nextTeamId = evt?.payload?.teamId != null ? Number(evt.payload.teamId) : null;
        if (nextTeamId != null) setTurnToast({ teamId: nextTeamId, ts: Date.now() });
      } else if (type === 'round_start') {
        const roundNumber =
          evt?.payload?.roundNumber != null ? Number(evt.payload.roundNumber) : null;
        if (roundNumber != null) setRoundToast({ roundNumber, ts: Date.now() });
      } else if (type === 'spell_cast') {
        showSpellCastResult({ event: evt });
      } else if (type === 'spell_cast_rejected') {
        const spellName = String(evt?.payload?.spellName || evt?.payload?.spellCode || 'sort');
        setSpellRejectedToast({ spellName, ts: Date.now() });
      } else if (type === 'move' && evt?.payload?.skipDestinationEffects) {
        const targetMarkerId = evt?.payload?.markerId != null ? Number(evt.payload.markerId) : null;
        const moveTeamId = evt?.teamId != null ? Number(evt.teamId) : null;
        if (moveTeamId != null && targetMarkerId != null) {
          registerSkipMarkerArrival(moveTeamId, targetMarkerId);
        }
      }
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadTimer = null;
        reloadGame();
      }, jitteredRefreshDelay(0));
    };
    socket.on('gl:game:event', onEvent);
    // Plusieurs appareils par équipe (M13) : la main a changé, ou une tablette demande à
    // rejoindre une équipe — signal sans donnée, l'état se relit.
    const onEquipe = (evt) => {
      if (Number(evt?.gameId) !== Number(activeGameId)) return;
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadTimer = null;
        reloadGame();
      }, jitteredRefreshDelay(0));
    };
    socket.on('gl:game:equipe', onEquipe);
    // Lot reseau-1 (DEC-128) : temps réel coupé plus de 10 s → relecture toutes les 5 s.
    const arreterRelecture = relireSansTempsReel(socket, reloadGame);
    return () => {
      vivant = false;
      if (reloadTimer) clearTimeout(reloadTimer);
      arreterRelecture();
      socket.off('gl:game:event', onEvent);
      socket.off('gl:game:equipe', onEquipe);
      unsubGame();
      release();
    };
    // Les setters issus de useGlToasts sont des setters useState : références stables.
  }, [
    token,
    activeGameId,
    reloadGame,
    showSpellCastResult,
    isGuest,
    setNarrationToast,
    setTurnToast,
    setRoundToast,
    setSpellRejectedToast,
    setError,
  ]);

  function resolveTargetTeamId() {
    const teams = Array.isArray(gameState?.teams) ? gameState.teams : [];
    const fallbackTeamId = teams.length > 0 ? Number(teams[0].id) : null;
    return selectedTeamId != null ? Number(selectedTeamId) : fallbackTeamId;
  }

  const activeDiceTeamId = useMemo(() => {
    if (isMjMapControls) {
      const teams = Array.isArray(gameState?.teams) ? gameState.teams : [];
      const fallbackTeamId = teams.length > 0 ? Number(teams[0].id) : null;
      return selectedTeamId != null ? Number(selectedTeamId) : fallbackTeamId;
    }
    if (auth?.teamId != null) return Number(auth.teamId);
    return null;
  }, [isMjMapControls, selectedTeamId, gameState?.teams, auth?.teamId]);

  const activeDiceTeam = useMemo(() => {
    if (activeDiceTeamId == null) return null;
    return (
      (gameState?.teams || []).find((team) => Number(team.id) === Number(activeDiceTeamId)) || null
    );
  }, [activeDiceTeamId, gameState?.teams]);

  const activeTeamHasRolledDice = activeDiceTeam?.hasRolledDiceThisRound === true;

  const canRollDiceThisRound = useMemo(() => {
    if (!virtualDiceEnabled || !gameState?.game?.id) return false;
    if (!turnsEnabled) return true;
    if (currentRoundNumber <= 0) return false;
    if (activeDiceTeamId == null) return false;
    return !activeTeamHasRolledDice;
  }, [
    virtualDiceEnabled,
    gameState?.game?.id,
    turnsEnabled,
    currentRoundNumber,
    activeDiceTeamId,
    activeTeamHasRolledDice,
  ]);

  /** MJ : déplacement libre de la mascotte de l'équipe active sélectionnée. */
  async function moveMascotToPct(point) {
    if (!isMjMapControls || !gameState?.game?.id || !point) return;
    const teamId = resolveTargetTeamId();
    if (teamId == null) return;
    try {
      await apiGL(`/api/gl/games/${gameState.game.id}/events`, 'POST', {
        teamId,
        eventType: 'move',
        payload: { xp: point.xp, yp: point.yp },
      });
      await reloadGame();
    } catch (err) {
      setError(err.message || 'Déplacement impossible');
    }
  }

  /**
   * MJ : déplace la mascotte vers le marker cliqué — de l'équipe sélectionnée, ou de
   * `options.teamId` quand il est fourni (J24 : l'équipe du jet de dés).
   * Lot J (audit du 03/12) : `options.compterArrivee === true` — le prof a choisi de compter la
   * pose sur le camp d'une partie « Tenir » comme une arrivée ; le serveur rend alors `summary`.
   * @returns {Promise<object|null>} l'évènement rendu par le serveur, `null` en cas d'échec.
   */
  async function moveMascotToMarker(marker, options = {}) {
    if (!isMjMapControls || !gameState?.game?.id || !marker?.id) return null;
    const teamId = options?.teamId != null ? Number(options.teamId) : resolveTargetTeamId();
    if (teamId == null) return null;
    try {
      const created = await apiGL(`/api/gl/games/${gameState.game.id}/events`, 'POST', {
        teamId,
        eventType: 'move',
        payload: {
          markerId: marker.id,
          markerLabel: marker.label,
          xp: marker.x_pct,
          yp: marker.y_pct,
        },
        ...(options?.compterArrivee === true ? { compterArrivee: true } : {}),
      });
      await reloadGame();
      return created || {};
    } catch (err) {
      setError(err.message || 'Déplacement impossible');
      return null;
    }
  }

  /** Joueur (mode classique, acteur = joueurs) : déplace sa propre mascotte sur un repère. */
  async function movePlayerMascotToMarker(marker) {
    if (!gameState?.game?.id || !marker?.id || auth?.teamId == null) return;
    try {
      await apiGL(`/api/gl/games/${gameState.game.id}/teams/${Number(auth.teamId)}/move`, 'POST', {
        markerId: marker.id,
      });
      await reloadGame();
    } catch (err) {
      setError(err.message || 'Déplacement impossible');
    }
  }

  /** Joueur (mode classique, acteur = joueurs) : déplacement libre de sa propre mascotte. */
  async function movePlayerMascotToPct(point) {
    if (!gameState?.game?.id || !point || auth?.teamId == null) return;
    try {
      await apiGL(`/api/gl/games/${gameState.game.id}/teams/${Number(auth.teamId)}/move`, 'POST', {
        xp: point.xp,
        yp: point.yp,
      });
      await reloadGame();
    } catch (err) {
      setError(err.message || 'Déplacement impossible');
    }
  }

  /**
   * MJ — mode repères numérotés : avance du score obtenu aux dés l'équipe du jet (`roll.teamId`,
   * J24), à défaut l'équipe active sélectionnée.
   */
  async function handleDiceRollAdvance(roll) {
    if (!canDiceAdvancePath || !gameState?.game?.id) return;
    const teamId = roll?.teamId != null ? Number(roll.teamId) : resolveTargetTeamId();
    if (teamId == null) return;
    const teams = Array.isArray(gameState?.teams) ? gameState.teams : [];
    const team = teams.find((item) => Number(item.id) === Number(teamId));
    const sortedMarkers = sortMarkersByPath(gameState?.markers || []);
    const target = targetMarkerAfterDice(
      sortedMarkers,
      team,
      roll?.total,
      boardMovement.startIndex,
    );
    if (!target?.marker) return;
    await moveMascotToMarker(target.marker, { teamId });
  }

  /** Rafraîchit l'état après un jet joueur (sans avancement automatique). */
  async function refreshAfterDiceRoll() {
    await reloadGame();
  }

  /**
   * Lance les dés d'une équipe (audit sécurité 2026-09-30, GL4) : en partie EN COURS, c'est le
   * serveur qui tire (`POST …/dice-roll { count }`) et le résultat renvoyé est celui affiché —
   * 1× par équipe et par tour quand les tours sont actifs. Hors partie en cours (démo,
   * préparation), tirage local sans enregistrement.
   *
   * @param {{ count?: number, values?: number[] }} request nombre de dés demandé
   * @returns {Promise<{ values: number[], total: number, teamId: number|null } | null>}
   *   `null` = jet refusé ; `teamId` (J24) = l'équipe pour laquelle le jet est fait, que
   *   l'avancée réutilise au lieu de relire la sélection à l'arrivée du résultat.
   */
  async function recordDiceRoll(request) {
    const count = clampDiceCount(request?.count ?? request?.values?.length ?? 1);
    const gameId = gameState?.game?.id;
    const live = String(gameState?.game?.status || '').toLowerCase() === 'live';
    const teamId = activeDiceTeamId;
    if (turnsEnabled && gameId && teamId == null) {
      setError('Choisissez une équipe avant de lancer les dés.');
      return null;
    }
    if (!gameId || !live || teamId == null) return { ...rollDice(count), teamId };
    try {
      const event = await apiGL(`/api/gl/games/${gameId}/teams/${teamId}/dice-roll`, 'POST', {
        count,
      });
      const values = Array.isArray(event?.payload?.values) ? event.payload.values : null;
      if (!values) {
        setError('Lancer les dés impossible');
        return null;
      }
      return { values: values.map(Number), total: Number(event.payload.total), teamId };
    } catch (err) {
      setError(err.message || 'Lancer les dés impossible');
      return null;
    }
  }

  /** MJ : lance un nouveau tour global depuis la carte. */
  async function startNextGameRoundFromMap() {
    if (!showStaffAdminUi || !gameState?.game?.id || !turnsEnabled) return;
    setMapNextTurnBusy(true);
    try {
      const data = await apiGL(`/api/gl/games/${gameState.game.id}/turn/next`, 'POST');
      await reloadGame();
      if (data?.roundNumber != null) {
        setRoundToast({ roundNumber: Number(data.roundNumber), ts: Date.now() });
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Lancement du tour impossible');
    } finally {
      setMapNextTurnBusy(false);
    }
  }

  /** Joueur : soumet une demande d'action (validée par le MJ). */
  async function submitPlayerActionRequest({ marker, actionType }) {
    if (!gameState?.game?.id) return;
    try {
      await apiGL(`/api/gl/games/${gameState.game.id}/actions`, 'POST', {
        actionType: String(actionType || 'explore'),
        payload: {
          markerId: marker?.id || null,
          markerLabel: marker?.label || null,
        },
      });
    } catch (err) {
      setError(err.message || 'Demande d’action refusée');
    }
  }

  async function joinSelectedTeam() {
    if (showStaffAdminUi || !gameState?.game?.id) return;
    const teamId = resolveTargetTeamId();
    if (teamId == null) {
      setError('Choisissez une équipe avant de rejoindre.');
      return;
    }
    try {
      await apiGL(`/api/gl/games/${gameState.game.id}/join-team`, 'POST', { teamId });
      const me = await apiGL('/api/gl/auth/me');
      if (me?.auth) {
        updateSession({ auth: me.auth });
        const nextGameId =
          me.auth.gameId != null ? Number(me.auth.gameId) : Number(gameState.game.id);
        if (Number.isFinite(nextGameId) && nextGameId > 0) setActiveGameId(nextGameId);
      } else {
        updateSession({ auth: { ...auth, teamId, gameId: Number(gameState.game.id) } });
        setActiveGameId(Number(gameState.game.id));
      }
      await reloadGame();
      setError('');
    } catch (err) {
      setError(err.message || 'Impossible de rejoindre cette équipe');
    }
  }

  const currentTeamId = useMemo(() => {
    const value = gameState?.game?.current_team_id;
    return value != null ? Number(value) : null;
  }, [gameState]);

  // Mode classique : le joueur déplace lui-même sa mascotte (1×/tour) si le réglage l'autorise.
  const myTeamHasMovedThisRound = useMemo(() => {
    const myId = auth?.teamId != null ? Number(auth.teamId) : null;
    if (myId == null) return false;
    const myTeam = (gameState?.teams || []).find((team) => Number(team.id) === myId);
    return myTeam?.hasMovedThisRound === true;
  }, [auth, gameState]);

  const canPlayerMoveMascot =
    showsPlayerChrome &&
    !isMjMapControls &&
    gameplaySettings.mascotMoveActor === 'players' &&
    auth?.teamId != null &&
    gameState?.game?.status === 'live' &&
    !boardMovement.isNumberedPath &&
    !myTeamHasMovedThisRound;

  // En « Tenir à deux », le plateau d'un élève n'ouvre plus ses propres fenêtres de case, ni
  // « Proposer une action » : chaque geste passe par la carte du moment.
  const tenirEnabled = !!gameState?.tenir?.enabled;
  const canRequestAction = useMemo(
    () =>
      !isGuest &&
      !tenirEnabled &&
      computeCanRequestAction({ showStaffAdminUi, gameplaySettings, auth, currentTeamId }),
    [isGuest, tenirEnabled, showStaffAdminUi, gameplaySettings, auth, currentTeamId],
  );

  const markerArrivalEnabled = useMemo(
    () =>
      computeMarkerArrivalEnabled({
        showStaffAdminUi,
        gameplaySettings: { qcmMjOnly: gameplaySettings.qcmMjOnly },
        gameState: { tenir: { enabled: tenirEnabled } },
      }),
    [showStaffAdminUi, gameplaySettings.qcmMjOnly, tenirEnabled],
  );

  const canSpellCast = useMemo(
    () =>
      !isGuest &&
      computeCanSpellCast({
        modules,
        gameplaySettings,
        gameState,
        auth,
        currentTeamId,
        showsPlayerChrome,
        showStaffAdminUi,
      }),
    [
      isGuest,
      modules,
      gameplaySettings,
      gameState,
      auth,
      currentTeamId,
      showsPlayerChrome,
      showStaffAdminUi,
    ],
  );

  /** Sait-on quels onglets existent ? Sans partie, il n'y en a pas à attendre. */
  const donneesConnues = useMemo(
    () => ({
      modules: compteLu,
      reglages: reglagesLus,
      partie: compteLu && (!activeGameId || partieLue),
    }),
    [compteLu, reglagesLus, partieLue, activeGameId],
  );

  return {
    donneesConnues,
    // Données de référence & état de partie
    chapters,
    classes,
    modules,
    glConfig,
    glProfile,
    setGlProfile,
    guestChapter,
    guestPlateau,
    activeGameId,
    setActiveGameId,
    gameState,
    setGameState,
    gameplaySettings,
    selectedTeamId,
    setSelectedTeamId,
    mapNextTurnBusy,
    // Rechargements
    reloadGame,
    reloadGameplaySettings,
    reloadProfile,
    reloadClasses,
    // Résultat de sort (socket temps réel / assistant de lancement)
    spellCastResult,
    setSpellCastResult,
    showSpellCastResult,
    // Dérivés plateau / tours / dés
    boardMovement,
    canMoveMascotFree,
    virtualDiceEnabled,
    turnsEnabled,
    currentRoundNumber,
    currentTeamId,
    canDiceAdvancePath,
    activeDiceTeam,
    activeTeamHasRolledDice,
    canRollDiceThisRound,
    // Droits gameplay dérivés
    canPlayerMoveMascot,
    canRequestAction,
    markerArrivalEnabled,
    canSpellCast,
    // Actions gameplay
    moveMascotToPct,
    moveMascotToMarker,
    movePlayerMascotToMarker,
    movePlayerMascotToPct,
    handleDiceRollAdvance,
    refreshAfterDiceRoll,
    recordDiceRoll,
    startNextGameRoundFromMap,
    submitPlayerActionRequest,
    joinSelectedTeam,
  };
}
