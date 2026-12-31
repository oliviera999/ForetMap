import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clampMapMascotPctForViewport,
  MAP_VIEW_MASCOT_MOVE_MS,
} from '../../shared/mascot/mapViewMascotMotion.js';
import { isQuestionMarker } from '../utils/glMarkerEventConfig.js';
import { shouldPresentMarkerOnArrival } from '../utils/glMarkerEffects.js';
import { GLBoardMarkers } from './GLBoardMarkers.jsx';
import { GLBoardMascot, PION_HAUTEUR } from './GLBoardMascot.jsx';
import {
  AIDE_ARRIVEE_CAMP,
  QUESTION_ARRIVEE_CAMP,
  texteArriveeCamp,
} from '../utils/glArriveeAuCamp.js';
import { GLPctMapCanvas } from './GLPctMapCanvas.jsx';
import { MapFullscreenShell } from '../../shared/components/MapFullscreenShell.jsx';
import { useMapFullscreen } from '../../shared/hooks/useMapFullscreen.js';
import { useGlLoupeDePrecision, useGlPctMapGestures } from '../hooks/useGlPctMapGestures.js';
import { GLBoardFocusFx } from './GLBoardFocusFx.jsx';
import { PlaceFocusStatusLive } from '../../shared/pct-map/PlaceFocusStatusLive.jsx';
import { useGlCadrageDuPlateau, useGlCameraDuPlateau } from '../hooks/useGlCadrageDuPlateau.js';
import { useGLBoardMascotMotion } from '../hooks/useGLBoardMascotMotion.js';
import { eventailDesPions } from '../utils/glEventail.js';
import { coteDuFanion } from '../utils/glFanion.js';
import {
  HAUT_DE_LA_PEINTURE,
  diametresMaxDesCases,
  largeurDuPion,
  zoomMaxDuPion,
} from '../utils/glTailleDesCases.js';
import {
  GLMascottesVivantesProvider,
  useGLMascottesCalme,
  useVieDuPlateau,
} from '../context/GLMascottesVivantesContext.jsx';
import { useGlOverlayActiveKind } from '../utils/glOverlayQueue.js';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';
import { resolveVisitMascotEntry } from '../../shared/mascot/visitMascotCatalog.js';
import { peutMenerAuCamp, useGLMarkerArrival } from '../hooks/useGLMarkerArrival.js';
import { useGLZoneContentArrival } from '../hooks/useGLZoneContentArrival.js';
import { useGLLoreFeuilletArrival } from '../hooks/useGLLoreFeuilletArrival.js';
import { useGLFeuilletZoneArrival } from '../hooks/useGLFeuilletZoneArrival.js';
import { useGLBoardFocus, useGLBoardFocusRestore } from '../hooks/useGLBoardFocus.js';
import { BOARD_FOCUS_DEFAULTS } from '../utils/glBoardFocus.js';
import { GLFeuilletZoneOverlay } from './GLFeuilletZoneOverlay.jsx';
// Panneaux par-dessus la table et éditeur du plateau : chargés à la demande (lot allege-2).
import {
  GLFeuilletPopoverADemande as GLFeuilletPopover,
  GLMarkerEffectPopoverADemande as GLMarkerEffectPopover,
  GLVieDesMascottesADemande as GLVieDesMascottes,
  GLPageArracheeADemande as GLPageArrachee,
  GLRouleauTrouveADemande as GLRouleauTrouve,
  GLQcmPopoverADemande as GLQcmPopover,
  GLZoneContentPopoverADemande as GLZoneContentPopover,
  GLPlateauMapEditorMapLayerADemande as GLPlateauMapEditorMapLayer,
  GLPlateauMapEditorPanelADemande as GLPlateauMapEditorPanel,
  GLPlateauMapEditorProviderADemande as GLPlateauMapEditorProvider,
} from './glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../utils/lazyAvecReprise.jsx';
import { GLFeuilletDiscoveryPopover } from './GLFeuilletDiscoveryPopover.jsx';
import { apiGL } from '../services/apiGL.js';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js';
import { GLBoardChrome } from './GLBoardChrome.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GLGameBoardHud } from './GLGameBoardHud.jsx';
import { plateauBoardImg, chapterIllustration, GL_ASSET_PLACEHOLDER_URL } from '../assets/index.js';

/** Surcouches pendant lesquelles les mascottes ne font que respirer : on y lit, on y répond. */
const SURCOUCHES_CALMES = ['intro', 'visite', 'recit', 'peripetie', 'question'];
/** Le nom d'une équipe touchée reste lisible quelques secondes sur son fanion (`DEC-195`). */
const NOM_AU_TOUCHER_MS = 4000;
/** Un toucher seul attend ce temps avant d'agir : un second en ferait un zoom (double toucher). */
const TOUCHER_SEUL_MS = 300;
import { resolveGlBoardImageUrl } from '../utils/glLegacyMediaUrl.js';
import { useGlAssetsReady } from './GLFeuilletIllustration.jsx';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { GLGameBoardRoster } from './GLGameBoardRoster.jsx';
import {
  buildMarkerPathNumberMap,
  sortMarkersByPath,
  teamPathIndex,
} from '../utils/glBoardPath.js';
import { resolveDicePathAdvance } from '../utils/glDicePathAdvance.js';
import { GLChasseLayer } from './tenir/GLChasseLayer.jsx';
import { GLVoileLayer } from './tenir/GLVoileLayer.jsx';
import { GLTrameFils } from './tenir/GLTrameFils.jsx';
import { GLLanterne, GLRefletDore } from './tenir/GLLanterne.jsx';

/**
 * Défaut STABLE des props tableau : un littéral `[]` par défaut est un tableau neuf à chaque
 * rendu ; les effets `setEditZones(feuilletZones)` / `setEditableMarkers(markers)` s'y
 * réabonnaient à chaque rendu et bouclaient dès qu'un état changeait après le montage.
 */
const EMPTY_LIST = Object.freeze([]);

/**
 * Présentations du plateau (chantier « écrans de séance ») :
 * - `standard` : le plateau avec son en-tête (titre, plein écran), ses outils et le panneau
 *   « Équipes » — le comportement historique, inchangé ;
 * - `tenir` : la scène de l'écran d'équipe — ni en-tête, ni panneau, ni outils ; pincement et
 *   molette conservés, un seul bouton « Recentrer » ; le plateau remplit son conteneur ;
 * - `projection` : la scène du tableau — comme `tenir`, sans aucun bouton, ni pan ni zoom.
 */
export const GL_BOARD_PRESENTATIONS = Object.freeze(['standard', 'tenir', 'projection']);

/** Présentation connue, sinon `standard` (une valeur inconnue ne change rien). */
export function resolveBoardPresentation(presentation) {
  return GL_BOARD_PRESENTATIONS.includes(presentation) ? presentation : 'standard';
}

export function GLGameBoard({
  chapter,
  markers,
  teams,
  gameId,
  watchTeamId,
  onMarkerClick,
  onBoardClick,
  onPlayerActionRequest,
  onSelectTeam,
  onOpenGlossaryTerm,
  glossaryLinkItems = EMPTY_LIST,
  onOpenLoreTerm,
  loreGlossaryLinkItems = EMPTY_LIST,
  loreCarnetEnabled = false,
  onQcmAnswered,
  canMoveMascot,
  boardMovement = null,
  onDiceRollResult = null,
  canRequestAction,
  markerArrivalEnabled = true,
  selectedTeamId,
  currentTeamId,
  mascotStateMachine,
  kingdomZones = EMPTY_LIST,
  brandThemeStyle = null,
  canSpellCast = false,
  onLaunchSpell,
  virtualDiceEnabled = false,
  turnsEnabled = false,
  roundNumber = 0,
  canManageTurn = false,
  onNextTurn = null,
  nextTurnBusy = false,
  activeTeamRolled = false,
  activeTeamName = null,
  canRollDice = true,
  disableDiceReroll = false,
  onRecordDiceRoll = null,
  feuilletZones = EMPTY_LIST,
  feuilletZoneEditMode = false,
  feuilletZoneTraversalEnabled = true,
  showPlateauMarkers = true,
  showPlateauZones = false,
  showMarkerPathNumbers = false,
  roster = EMPTY_LIST,
  vitalityEnabled = false,
  vitalityByPlayerId = null,
  playerId = null,
  boardFocus = BOARD_FOCUS_DEFAULTS,
  /** « Tenir à deux » : `{ carnet, voilePosition }` (calques chasse + voile), `null` sinon. */
  tenirLayers = null,
  fouilleMode = false,
  onFouille = null,
  /** `'standard'` (défaut) | `'tenir'` | `'projection'` : voir `GL_BOARD_PRESENTATIONS`. */
  presentation: presentationProp = 'standard',
  /**
   * Table de jeu (interrupteur `modules.table_de_jeu_enabled`, clé client `tableDeJeuEnabled`,
   * posé par l'appelant pour un élève, une tablette ou la projection). Elle ne vaut qu'en
   * « Tenir » (`tenirLayers` non nul) : symboles gravés, figurines, voile qui pâlit, fils dorés
   * (lot ecrans-9). Faux : l'affichage d'avant.
   */
  tableDeJeu = false,
  /**
   * Numéro du tour servi (« Tenir à deux », lot L2 du tableau) : les plumes des tours passés
   * vieillissent, la dernière du tour porte un anneau. `null` : rien ne vieillit.
   */
  tourCourant = null,
  /**
   * L'équipe de l'écran (sa tablette, ou le compte d'un de ses membres ; DEC-128) : son pion passe
   * au-dessus des autres et son fanion est le seul à porter un nom (`DEC-195`). Ignorée en
   * projection (aucune mise en avant).
   */
  equipeMiseEnAvant = null,
  /** Évènements servis de la partie : les mascottes réagissent à ceux qui arrivent. */
  evenements = null,
  /**
   * `'rempli'` : la vue de repos remplit le cadre et suit le pion (`useGlCadrageDuPlateau`) ;
   * `null` : l'image entière (éditeur, vitrine). La projection montre toujours la zone de jeu
   * entière, quoi qu'on lui donne : aucune case n'y est cachée.
   */
  cadrage: cadrageDemande = null,
  /** Reçoit le moteur du plateau et sa vue de repos, pour qui déplace son cadre. */
  vueRef = null,
  /** `onMarche(bool)` : le pion de l'équipe suivie se met en route, puis s'arrête. */
  onMarche = null,
  /** Un toucher seul sur le paysage, quand rien d'autre ne l'attend. */
  onToucher = null,
}) {
  const presentation = resolveBoardPresentation(presentationProp);
  const table = Boolean(tenirLayers) && tableDeJeu === true;
  // Scène épurée (écran d'équipe, projection) : le plateau seul, à la hauteur de son conteneur.
  const epure = presentation !== 'standard';
  // Au tableau, personne ne touche l'écran : ni pan, ni zoom, ni bouton. Une seule exception,
  // la projection pilotée depuis le poste du prof (lot L6 du tableau) : quand elle arme une sonde
  // ou une fouille (`fouilleMode` et `onFouille`), le toucher du plateau part au serveur — rien
  // d'autre ne s'ouvre (la projection laisse passer le pointeur, classe `is-armee`).
  const figee = presentation === 'projection';
  const estMien = (team) =>
    !figee && equipeMiseEnAvant != null && Number(equipeMiseEnAvant) === Number(team?.id);
  const toucherArme = Boolean(fouilleMode) && typeof onFouille === 'function';
  const assetsReady = useGlAssetsReady();
  const plateauNumber = chapter?.chapter_plateau_number ?? chapter?.plateau_number ?? null;
  const conventionBoard = useMemo(() => {
    if (!assetsReady || !plateauNumber) return null;
    return plateauBoardImg(plateauNumber);
  }, [assetsReady, plateauNumber]);
  const conventionChapter = useMemo(() => {
    if (!assetsReady || plateauNumber == null) return null;
    return chapterIllustration(plateauNumber);
  }, [assetsReady, plateauNumber]);

  const markerPathNumbers = useMemo(() => {
    if (!showMarkerPathNumbers || !boardMovement?.isNumberedPath) return null;
    const sorted = sortMarkersByPath(markers);
    return buildMarkerPathNumberMap(sorted, boardMovement.startIndex);
  }, [showMarkerPathNumbers, boardMovement, markers]);
  const imageUrl = useMemo(
    () =>
      resolveGlBoardImageUrl({
        mapImageUrl: chapter?.map_image_url,
        conventionBoard,
        conventionChapter,
        placeholderUrl: GL_ASSET_PLACEHOLDER_URL,
      }),
    [chapter?.map_image_url, conventionBoard, conventionChapter],
  );
  const [pendingMarker, setPendingMarker] = useState(null);
  // Lot J (audit du 03/12) : le prof pose une équipe sur le camp d'une partie « Tenir » — il
  // choisit si le geste compte comme arrivée. `{ marker, teamId, etape, resultat, erreur }`.
  const [campGeste, setCampGeste] = useState(null);
  /** Table de jeu (lot ecrans-10) : le dernier toucher qui fouille, où la lanterne reste posée. */
  const [lanternePosee, setLanternePosee] = useState(null);
  const [actionType, setActionType] = useState('explore');
  const [boardHeightPx, setBoardHeightPx] = useState(0);
  const [boardWidthPx, setBoardWidthPx] = useState(0);
  const boardHeightPxRef = useRef(0);
  const boardShellRef = useRef(null);
  const cadrage = useGlCadrageDuPlateau({
    cadrage: figee ? 'entier' : cadrageDemande,
    plateau: plateauNumber,
    peint: Boolean(conventionBoard) && imageUrl === conventionBoard,
    markers,
  });
  const mapGestures = useGlPctMapGestures({ enabled: !figee, homeView: cadrage.homeView });
  const prefersReducedMotion = usePrefersReducedMotion();

  const { getPositionForTeam, getMotionForTeam, moveTeamTo, moveTeamAlongPath } =
    useGLBoardMascotMotion({
      teams,
      boardHeightPx,
      prefersReducedMotion,
      markers,
      boardMovement,
    });

  const {
    extraCatalogEntries: glMascotExtras,
    temoin = null,
    temoinCatalogEntries = null,
  } = useGLMascotCatalog();

  const handleEffectAutoMove = useCallback(
    async (autoMove, { teamId }) => {
      const list = Array.isArray(autoMove?.waypoints) ? autoMove.waypoints : [];
      if (!list.length || teamId == null) return;
      const markerObjs = list.map(
        (wp) =>
          (Array.isArray(markers) ? markers : []).find((m) => Number(m.id) === Number(wp.id)) || wp,
      );
      await moveTeamAlongPath(Number(teamId), markerObjs, { triggerHappy: true });
    },
    [markers, moveTeamAlongPath],
  );

  // Mouvement réduit : la mascotte se téléporte, le popover n'attend pas son trajet.
  const arrivalMoveDelayMs = prefersReducedMotion ? 0 : MAP_VIEW_MASCOT_MOVE_MS;
  const {
    beforePresent: boardFocusBeforePresent,
    restore: restoreBoardFocus,
    fx: boardFocusFx,
    statusMessage: boardFocusStatus,
  } = useGLBoardFocus({
    mapGestures,
    settings: boardFocus,
    resetKey: gameId,
  });

  const {
    popover: questionPopover,
    effectPopover,
    closePopover,
    closeEffectPopover,
    repondreArriveeCamp,
    reshuffle,
    setResult,
    schedulePresentOnArrival,
  } = useGLMarkerArrival({
    teams,
    markers,
    gameId,
    watchTeamId,
    enabled: Boolean(gameId && watchTeamId != null && markerArrivalEnabled),
    moveDelayMs: arrivalMoveDelayMs,
    onEffectAutoMove: handleEffectAutoMove,
    beforePresent: boardFocusBeforePresent,
    boardMovement,
    // Lot J : en « Tenir », le prof dit si une case qui pose l'équipe au camp vaut arrivée.
    demanderArriveeCamp: Boolean(tenirLayers) && Boolean(canMoveMascot),
  });

  const qcmOpen = Boolean(questionPopover);
  const effectOpen = Boolean(effectPopover);
  const modalOpen = qcmOpen || effectOpen;

  // Une page, une voie (chantier « pages », DEC-165) : en partie « Tenir », les zones du royaume ne
  // donnent ni contenu ni page à l'arrivée. Les pages du plateau se cherchent dans les zones de
  // chasse ; les autres viennent du Passeur, des fiches, de la Trame et du prologue.
  const zonesDuRoyaume = !tenirLayers && Boolean(gameId && watchTeamId != null);

  const {
    popover: zoneContentPopover,
    closePopover: closeZoneContentPopover,
    handlePositionChange: handleZoneContentPositionChange,
  } = useGLZoneContentArrival({
    kingdomZones,
    gameId,
    watchTeamId,
    enabled: zonesDuRoyaume,
    moveDelayMs: arrivalMoveDelayMs,
    qcmOpen: modalOpen,
    beforePresent: boardFocusBeforePresent,
  });

  const {
    discovery: feuilletDiscovery,
    closeDiscovery: closeFeuilletDiscovery,
    handlePositionChange: handleFeuilletPositionChange,
    markRead: markFeuilletRead,
  } = useGLLoreFeuilletArrival({
    kingdomZones,
    gameId,
    watchTeamId,
    enabled: loreCarnetEnabled && zonesDuRoyaume,
    moveDelayMs: arrivalMoveDelayMs,
    qcmOpen: modalOpen,
    beforePresent: boardFocusBeforePresent,
  });

  const [presentedFeuilletZoneIds, setPresentedFeuilletZoneIds] = useState([]);
  const [presentedFeuilletZonesLoaded, setPresentedFeuilletZonesLoaded] = useState(false);
  const [editZones, setEditZones] = useState(feuilletZones);
  const [editableMarkers, setEditableMarkers] = useState(markers);
  const [plateauPlacement, setPlateauPlacement] = useState({
    handleMapClick: null,
    mapCursor: 'default',
    selectedMarkerId: null,
    selectMarker: null,
  });

  useEffect(() => {
    setEditZones(feuilletZones);
  }, [feuilletZones]);

  useEffect(() => {
    setEditableMarkers(Array.isArray(markers) ? markers : []);
  }, [markers]);

  // Les zones déjà traversées ne servent qu'au jeu classique (et à l'éditeur) : en « Tenir », une
  // page se cherche dans le paysage. Ne pas les demander évite aussi un refus à la tablette
  // d'équipe, qui n'a pas droit à cette route.
  const zonesTraverseesUtiles = !tenirLayers || Boolean(feuilletZoneEditMode);
  useEffect(() => {
    if (!gameId || watchTeamId == null || !zonesTraverseesUtiles) {
      setPresentedFeuilletZoneIds([]);
      setPresentedFeuilletZonesLoaded(false);
      return undefined;
    }
    let cancelled = false;
    setPresentedFeuilletZonesLoaded(false);
    (async () => {
      try {
        const data = await apiGL(
          `/api/gl/games/${gameId}/feuillet-zones/presented?teamId=${Number(watchTeamId)}`,
        );
        if (!cancelled) {
          setPresentedFeuilletZoneIds(Array.isArray(data?.zoneIds) ? data.zoneIds : []);
        }
      } catch {
        if (!cancelled) setPresentedFeuilletZoneIds([]);
      } finally {
        if (!cancelled) setPresentedFeuilletZonesLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, watchTeamId, zonesTraverseesUtiles]);

  const handleFeuilletZonePresented = useCallback((zoneId) => {
    const id = String(zoneId);
    setPresentedFeuilletZoneIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const activeFeuilletZones = feuilletZoneEditMode ? editZones : feuilletZones;
  const displayMarkers = feuilletZoneEditMode || showPlateauMarkers;
  const displayFeuilletZones = feuilletZoneEditMode || showPlateauZones;

  const {
    popover: feuilletZonePopover,
    closePopover: closeFeuilletZonePopover,
    handlePositionChange: handleFeuilletZonePositionChange,
  } = useGLFeuilletZoneArrival({
    feuilletZones: activeFeuilletZones,
    gameId,
    watchTeamId,
    presentedZoneIds: presentedFeuilletZoneIds,
    presentedZonesReady: presentedFeuilletZonesLoaded,
    // Jeu classique seulement : en « Tenir », une page se cherche dans le paysage.
    enabled:
      Boolean(gameId && watchTeamId != null && activeFeuilletZones.length > 0) &&
      !tenirLayers &&
      !feuilletZoneEditMode &&
      feuilletZoneTraversalEnabled !== false,
    moveDelayMs: arrivalMoveDelayMs,
    qcmOpen: modalOpen,
    loreCarnetEnabled,
    onZonePresented: handleFeuilletZonePresented,
    beforePresent: boardFocusBeforePresent,
  });

  useGLBoardFocusRestore(
    Boolean(modalOpen || zoneContentPopover || feuilletDiscovery || feuilletZonePopover),
    restoreBoardFocus,
  );

  useEffect(() => {
    if (!feuilletZonePopover?.zone?.zoneId || feuilletZonePopover?.loading) return;
    setPresentedFeuilletZoneIds((prev) => {
      const id = String(feuilletZonePopover.zone.zoneId);
      return prev.includes(id) ? prev : [...prev, id];
    });
  }, [feuilletZonePopover?.zone?.zoneId, feuilletZonePopover?.loading]);

  const watchPosition = watchTeamId != null ? getPositionForTeam(watchTeamId) : null;

  useEffect(() => {
    if (watchTeamId == null || !watchPosition) return undefined;
    const cleanupZone = handleZoneContentPositionChange({
      xp: watchPosition.xp,
      yp: watchPosition.yp,
    });
    const cleanupFeuillet = handleFeuilletPositionChange({
      xp: watchPosition.xp,
      yp: watchPosition.yp,
    });
    const cleanupFeuilletZone = handleFeuilletZonePositionChange({
      xp: watchPosition.xp,
      yp: watchPosition.yp,
    });
    return () => {
      cleanupZone?.();
      cleanupFeuillet?.();
      cleanupFeuilletZone?.();
    };
  }, [
    watchTeamId,
    watchPosition?.xp,
    watchPosition?.yp,
    handleZoneContentPositionChange,
    handleFeuilletPositionChange,
    handleFeuilletZonePositionChange,
  ]);

  // Plein écran partagé (Échap, classe body, portail) : `MapFullscreenShell` + `useMapFullscreen`,
  // comme la carte ForetMap et la Visite — la réécriture maison a disparu.
  const { mapFullscreen, setMapFullscreen } = useMapFullscreen({ escapeBlocked: modalOpen });
  // `fitMap` seul en dépendance : `mapGestures` change à chaque geste validé, et le réajustement
  // ramenait aussitôt la carte que la main venait de déplacer.
  const { fitMap } = mapGestures;
  useEffect(() => {
    if (!mapFullscreen) return undefined;
    // Réajustement une fois le portail posé (double rAF, comme la Visite).
    fitMap();
    let innerRaf = null;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => fitMap());
    });
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf != null) cancelAnimationFrame(innerRaf);
    };
  }, [mapFullscreen, fitMap]);

  const resolveActiveTeamId = useCallback(() => {
    const list = Array.isArray(teams) ? teams : [];
    if (watchTeamId != null) return Number(watchTeamId);
    if (selectedTeamId != null) return Number(selectedTeamId);
    return list.length > 0 ? Number(list[0].id) : null;
  }, [teams, selectedTeamId, watchTeamId]);

  const handleBoardMove = useCallback(
    (xp, yp) => {
      const teamId = resolveActiveTeamId();
      if (teamId == null) return;
      moveTeamTo(teamId, xp, yp);
      onBoardClick?.({ xp, yp });
    },
    [resolveActiveTeamId, moveTeamTo, onBoardClick],
  );

  const deplacerSurRepere = useCallback(
    (marker, teamId) => {
      const xp = Number(marker.x_pct);
      const yp = Number(marker.y_pct);
      moveTeamTo(teamId, xp, yp, { triggerHappy: true, arrival: 'marker' });
      onMarkerClick?.(marker);
      if (isQuestionMarker(marker) || shouldPresentMarkerOnArrival(marker)) {
        schedulePresentOnArrival(marker, teamId, { force: true });
      }
    },
    [moveTeamTo, onMarkerClick, schedulePresentOnArrival],
  );

  const handleMarkerMove = useCallback(
    (marker) => {
      const teamId = resolveActiveTeamId();
      if (teamId == null) return;
      // Lot J : en « Tenir » (`tenirLayers` non nul), poser une équipe sur le camp — la dernière
      // case du chemin — pose d'abord la question au prof. Déjà au camp : rien à demander.
      if (tenirLayers && gameId != null) {
        const chemin = sortMarkersByPath(markers);
        const campId = chemin.length ? Number(chemin[chemin.length - 1].id) : null;
        const equipe = (Array.isArray(teams) ? teams : []).find(
          (t) => Number(t.id) === Number(teamId),
        );
        const dejaAuCamp = equipe != null && teamPathIndex(equipe, chemin) === chemin.length - 1;
        if (campId != null && Number(marker.id) === campId && !dejaAuCamp) {
          setCampGeste({ marker, teamId, etape: 'question', resultat: null, erreur: '' });
          return;
        }
      }
      deplacerSurRepere(marker, teamId);
    },
    [resolveActiveTeamId, tenirLayers, gameId, markers, teams, deplacerSurRepere],
  );

  /** Lot J : « Non » — simple correction de position, le geste d'avant à l'identique. */
  function campSimpleDeplacement() {
    if (!campGeste) return;
    const { marker, teamId } = campGeste;
    setCampGeste(null);
    deplacerSurRepere(marker, teamId);
  }

  /**
   * Lot J : « Oui » — le déplacement part par le même chemin que tout déplacement du prof
   * (`onMarkerClick`, c.-à-d. `moveMascotToMarker`), avec `compterArrivee: true` ; le serveur
   * compte l'arrivée (Avant-garde, « un seul dé » effacé) sans jouer la case du camp, qui n'est
   * donc pas présentée. Le résultat rendu (`summary`) s'affiche.
   */
  async function campCompterArrivee() {
    if (!campGeste || campGeste.etape === 'envoi') return;
    const { marker, teamId } = campGeste;
    setCampGeste((prev) => (prev ? { ...prev, etape: 'envoi', erreur: '' } : prev));
    moveTeamTo(teamId, Number(marker.x_pct), Number(marker.y_pct), {
      triggerHappy: true,
      arrival: 'marker',
    });
    const reponse = await onMarkerClick?.(marker, { teamId, compterArrivee: true });
    if (reponse == null) {
      setCampGeste((prev) =>
        prev ? { ...prev, etape: 'question', erreur: 'Le déplacement n’a pas abouti.' } : prev,
      );
      return;
    }
    setCampGeste((prev) =>
      prev ? { ...prev, etape: 'resultat', resultat: reponse?.summary || null } : prev,
    );
  }

  const nomDEquipe = (teamId) =>
    (Array.isArray(teams) ? teams : []).find((t) => Number(t.id) === Number(teamId))?.name ||
    'L’équipe';
  const campResultatTexte =
    campGeste?.etape === 'resultat'
      ? texteArriveeCamp(campGeste.resultat || {}, nomDEquipe(campGeste.teamId))
      : '';

  // Lot J : « Appliquer les effets (MJ) » d'une case qui peut poser l'équipe au camp, en
  // « Tenir », demande aussi si l'arrivée compte.
  const effetEquipeId = effectPopover?.teamId ?? watchTeamId;
  const effetPeutMenerAuCamp =
    Boolean(tenirLayers) &&
    Boolean(canMoveMascot) &&
    Boolean(boardMovement?.isNumberedPath) &&
    peutMenerAuCamp({
      marker: effectPopover?.marker,
      team: (Array.isArray(teams) ? teams : []).find((t) => Number(t.id) === Number(effetEquipeId)),
      sortedMarkers: sortMarkersByPath(markers),
    });

  const handleDiceRollResult = useCallback(
    async (roll) => {
      // J24 — l'équipe du jet (enregistré pour elle) avance, pas celle sélectionnée à l'arrivée.
      const rollTeamId = roll?.teamId != null ? Number(roll.teamId) : resolveActiveTeamId();
      const plan = resolveDicePathAdvance({
        markers,
        team: (Array.isArray(teams) ? teams : []).find(
          (item) => Number(item.id) === Number(rollTeamId),
        ),
        roll,
        boardMovement,
        teamId: rollTeamId,
        markerArrivalEnabled,
      });
      if (plan && onDiceRollResult) {
        const waypoints =
          Array.isArray(plan.waypoints) && plan.waypoints.length > 0
            ? plan.waypoints
            : [plan.marker];
        await moveTeamAlongPath(plan.teamId, waypoints, { triggerHappy: true });
        if (plan.shouldPresent) {
          schedulePresentOnArrival(plan.marker, plan.teamId, { force: true });
        }
      }
      await onDiceRollResult?.(roll);
    },
    [
      markers,
      teams,
      boardMovement,
      onDiceRollResult,
      resolveActiveTeamId,
      markerArrivalEnabled,
      moveTeamAlongPath,
      schedulePresentOnArrival,
    ],
  );

  function handleMarkerClick(marker) {
    if (feuilletZoneEditMode) {
      return;
    }
    if (canMoveMascot) {
      handleMarkerMove(marker);
      return;
    }
    if (canRequestAction && !isQuestionMarker(marker)) {
      setPendingMarker(marker);
    }
  }

  const handlePlateauPlacementReady = useCallback((handlers) => {
    setPlateauPlacement(handlers);
  }, []);

  const handleMarkerPositionSave = useCallback(async (markerId, xPct, yPct) => {
    await apiGL(`/api/gl/chapters/admin/markers/${markerId}`, 'PUT', {
      xPct: Number(xPct),
      yPct: Number(yPct),
    });
  }, []);

  function confirmActionRequest() {
    if (!pendingMarker) return;
    onPlayerActionRequest?.({
      marker: pendingMarker,
      actionType: String(actionType || 'explore'),
    });
    setPendingMarker(null);
  }

  const teamList = Array.isArray(teams) ? teams : [];
  // Sur une même case, les pions s'écartent ; l'équipe qui a la main passe devant.
  const eventail = eventailDesPions(teamList, currentTeamId, {
    ecranId: figee ? null : equipeMiseEnAvant,
    versLaGauche: (markerId) =>
      coteDuFanion(
        (Array.isArray(markers) ? markers : []).find((m) => Number(m.id) === markerId)?.x_pct,
      ) === 'gauche',
  });
  // « Tenir à deux », lot 2 : distance au voile, en cases, sous chaque mascotte (donnée
  // publique, calculée à l'affichage). Rien tant que le voile n'est pas sur le plateau.
  const voilePosition = tenirLayers ? Number(tenirLayers.voilePosition ?? -1) : -1;
  const sortedPathMarkers = tenirLayers && voilePosition >= 0 ? sortMarkersByPath(markers) : null;
  const voileEcartForTeam = (team) => {
    if (!sortedPathMarkers) return null;
    const index = teamPathIndex(team, sortedPathMarkers);
    if (index == null || index < 0) return null;
    return index - voilePosition;
  };
  const voileLabelForTeam = (team) => {
    const ecart = voileEcartForTeam(team);
    if (ecart == null) return null;
    if (ecart <= 0) return 'sous le voile';
    return `voile à ${ecart} case${ecart > 1 ? 's' : ''}`;
  };
  // Partie « Tenir » : les cases ne dépassent pas l'écart qui les sépare à l'écran, les pions leur
  // sont proportionnés (audit d'interface du 30/12, B3). Jeu classique et éditeur : inchangés.
  // Où finit, en haut, la bordure peinte : ni tête ni fanion n'y monte (il serait rogné).
  const hautPeint = Math.max(HAUT_DE_LA_PEINTURE, cadrage.zone.y0 / 100);
  const plateauPx = useMemo(
    () => ({ largeur: boardWidthPx, hauteur: boardHeightPx, haut: hautPeint }),
    [boardWidthPx, boardHeightPx, hautPeint],
  );
  const enTenir = Boolean(tenirLayers) && !feuilletZoneEditMode;
  const diametres = useMemo(
    () => (enTenir ? diametresMaxDesCases(markers, plateauPx) : null),
    [enTenir, markers, plateauPx],
  );
  const pionPx = enTenir
    ? largeurDuPion({
        plateau: plateauPx,
        diametreDeCase: diametres?.commun,
        projection: figee,
      })
    : 0;
  const pionZoomMax = zoomMaxDuPion({ largeurPx: pionPx, projection: figee });
  const stylePions = useMemo(() => ({ '--gl-pion-zoom-max': pionZoomMax }), [pionZoomMax]);
  // Mascottes vivantes : un petit geste par moments, chacune à son rythme ; rien que la respiration
  // pendant qu'on lit, qu'on répond ou qu'on vise.
  const surcouche = useGlOverlayActiveKind();
  const lectureEnCours = useGLMascottesCalme();
  const casesDuChemin = useMemo(
    () => (enTenir ? sortMarkersByPath(markers) : null),
    [enTenir, markers],
  );
  const estAuCamp = (team) =>
    enTenir &&
    (String(chapter?.status || '') === 'ended' ||
      (casesDuChemin.length > 1 &&
        teamPathIndex(team, casesDuChemin) === casesDuChemin.length - 1));
  const kraa = table ? tenirLayers?.carnet?.kraa : null;
  const vie = useVieDuPlateau(gameId);
  const vieDesMascottes = {
    vie,
    activeId: currentTeamId,
    equipes: teamList.map((team) => {
      const motion = getMotionForTeam(team.id);
      return {
        id: team.id,
        entree: resolveVisitMascotEntry(team.mascot_id, glMascotExtras),
        peuple: team.type,
        groupe: team.position_marker_id ?? null,
        presDuVoile: (voileEcartForTeam(team) ?? Infinity) <= 1,
        auCamp: estAuCamp(team),
        occupee: Boolean(motion?.walking || motion?.happy || motion?.transientState),
      };
    }),
    oiseau:
      kraa && temoin?.id
        ? {
            entree: (temoinCatalogEntries || []).find((e) => e?.id === temoin.id) || null,
            cle: `${kraa.etat}|${kraa.at}`,
          }
        : null,
    evenements,
    calme:
      lectureEnCours ||
      toucherArme ||
      SURCOUCHES_CALMES.includes(surcouche) ||
      Boolean(
        modalOpen ||
        zoneContentPopover ||
        feuilletDiscovery ||
        feuilletZonePopover ||
        campGeste ||
        pendingMarker,
      ),
    arret: prefersReducedMotion || Boolean(feuilletZoneEditMode),
  };
  const camera = useGlCameraDuPlateau({
    cadrage,
    viewport: mapGestures.viewport,
    team: watchTeamId == null ? null : teamList.find((t) => Number(t.id) === Number(watchTeamId)),
    position: watchPosition,
    positions: teamList.map((t) => getPositionForTeam(t.id)),
    pionPx,
    pionZoomMax,
    pastille: !table,
  });
  useEffect(() => {
    if (!vueRef) return undefined;
    vueRef.current = { ...mapGestures.viewport, rectDeRepos: camera.rectDeRepos };
  });
  const enMarche = watchTeamId != null && getMotionForTeam(watchTeamId).walking === true;
  useEffect(() => {
    onMarche?.(enMarche);
  }, [enMarche, onMarche]);
  // Figurine : un seul fanion porte un nom ; l'épingle garde la sélection, `data-team-id` et le
  // nom pour un lecteur d'écran, avec le titre de l'équipe et le voile, qui ne s'écrivent plus.
  const etiquetteDEpingle = (team) => {
    if (!table) return null;
    const precisions = [team.titre, voileLabelForTeam(team)].filter(Boolean);
    return precisions.length ? `, ${precisions.join(', ')}` : null;
  };
  // Un seul nom à la fois sur le plateau (`DEC-195`) : l'équipe touchée, un moment ; sinon celle
  // de l'écran ; sinon celle dont c'est le tour. Les autres se lisent au toucher.
  const [equipeTouchee, setEquipeTouchee] = useState(null);
  useEffect(() => {
    if (equipeTouchee == null) return undefined;
    const minuteur = setTimeout(() => setEquipeTouchee(null), NOM_AU_TOUCHER_MS);
    return () => clearTimeout(minuteur);
  }, [equipeTouchee]);
  const equipeNommeeId = equipeTouchee ?? (figee ? null : equipeMiseEnAvant) ?? currentTeamId;
  const canSelectTeam = Boolean(onSelectTeam) && teamList.length > 0 && !figee;

  const handleSelectTeam = useCallback(
    (teamId) => {
      setEquipeTouchee(Number(teamId));
      onSelectTeam?.(Number(teamId));
    },
    [onSelectTeam],
  );

  const boardShellClass = mapFullscreen
    ? 'gl-board-shell gl-board-shell--fullscreen'
    : 'gl-board-shell';
  const boardClass = `${mapFullscreen ? 'gl-board gl-board--fullscreen' : 'gl-board'}${
    table ? ' gl-board--table' : ''
  }${toucherArme ? ' gl-board--vise' : ''}`;
  // Épurée, la scène n'est plus une carte posée dans la page (`gl-panel`) : elle prend la place
  // que son conteneur lui donne.
  const sceneClass = epure
    ? `gl-board-scene gl-board-scene--${presentation}`
    : mapFullscreen
      ? 'gl-panel gl-panel--map-fullscreen-active'
      : 'gl-panel';

  const plateauEditorProps = {
    zones: editZones,
    onZonesChange: setEditZones,
    markers: editableMarkers,
    editableMarkers,
    onEditableMarkersChange: setEditableMarkers,
    onMarkerSave: handleMarkerPositionSave,
    presentedZoneIds: presentedFeuilletZoneIds,
    mapGestures,
    plateauNumber,
    showMarkers: true,
    showZones: true,
    panelTitle: 'Édition plateau',
    onPlacementReady: handlePlateauPlacementReady,
  };

  // L'épingle se cale sur la hauteur de son pion.
  const hauteurDuPion = pionPx > 0 ? `${Math.round(pionPx * PION_HAUTEUR)}px` : undefined;

  const boardMapOverlays = (
    <GLMascottesVivantesProvider value={vie}>
      <Suspense fallback={null}>
        <GLVieDesMascottes {...vieDesMascottes} />
      </Suspense>
      {feuilletZoneEditMode ? (
        <GLPlateauMapEditorMapLayer />
      ) : displayFeuilletZones ? (
        <GLFeuilletZoneOverlay
          zones={activeFeuilletZones}
          presentedZoneIds={presentedFeuilletZoneIds}
          watchPosition={watchPosition}
        />
      ) : null}

      {displayMarkers ? (
        <GLBoardMarkers
          markers={feuilletZoneEditMode ? editableMarkers : markers}
          selectedMarkerId={feuilletZoneEditMode ? plateauPlacement.selectedMarkerId : null}
          markerPathNumbers={markerPathNumbers}
          statique={figee}
          graves={table && !feuilletZoneEditMode}
          diametresMax={diametres?.parCase || null}
          onMarkerClick={
            feuilletZoneEditMode
              ? (marker) => plateauPlacement.selectMarker?.(marker.id)
              : handleMarkerClick
          }
        />
      ) : null}

      {tenirLayers && !feuilletZoneEditMode ? (
        <GLVoileLayer
          markers={markers}
          position={tenirLayers.voilePosition ?? -1}
          variante={figee ? 'projection' : null}
          table={table}
          imageUrl={table ? imageUrl : null}
          carnet={table ? tenirLayers.carnet : null}
          prefersReducedMotion={prefersReducedMotion}
        />
      ) : null}
      {table && tenirLayers?.carnet && !feuilletZoneEditMode ? (
        <GLTrameFils
          carnet={tenirLayers.carnet}
          markers={markers}
          prefersReducedMotion={prefersReducedMotion}
          auCamp={String(chapter?.status || '') === 'ended'}
        />
      ) : null}
      {/* Table de jeu (lot ecrans-10) : la fouille armée, la peinture devient jouable. Jamais au
          tableau : la projection ne voit pas la visée. */}
      {table && !figee && !feuilletZoneEditMode ? (
        <GLLanterne
          actif={Boolean(fouilleMode)}
          posee={lanternePosee}
          cibleRef={mapGestures?.containerRef}
        />
      ) : null}
      {/* Table de jeu (lot ecrans-10) : la page trouvée s'arrache du paysage et vole au carnet,
          sur la tablette de l'équipe qui trouve et au tableau. */}
      <Suspense fallback={null}>
        {table && tenirLayers?.carnet && !feuilletZoneEditMode ? (
          <GLPageArrachee
            carnet={tenirLayers.carnet}
            equipeId={watchTeamId ?? null}
            projection={figee}
            bloquee={modalOpen}
            prefersReducedMotion={prefersReducedMotion}
          />
        ) : null}
        {tenirLayers?.trouvaille && !feuilletZoneEditMode ? (
          <GLRouleauTrouve
            trouvaille={tenirLayers.trouvaille}
            prefersReducedMotion={prefersReducedMotion}
          />
        ) : null}
      </Suspense>
      {table && !figee && !feuilletZoneEditMode ? (
        <GLRefletDore actif={Boolean(fouilleMode)} prefersReducedMotion={prefersReducedMotion} />
      ) : null}
      {tenirLayers?.carnet && !feuilletZoneEditMode ? (
        <GLChasseLayer
          carnet={tenirLayers.carnet}
          teams={teams}
          prefersReducedMotion={prefersReducedMotion}
          table={table}
          cheminRecouvert={
            table && sortedPathMarkers ? sortedPathMarkers.slice(0, voilePosition + 1) : null
          }
          tourCourant={tourCourant}
          projection={figee}
          haut={cadrage.zone.y0}
        />
      ) : null}

      {feuilletZoneEditMode ? null : <GLBoardFocusFx fx={boardFocusFx} mapGestures={mapGestures} />}
      {feuilletZoneEditMode ? null : <PlaceFocusStatusLive message={boardFocusStatus} />}

      {teamList.map((team) => {
        const position = getPositionForTeam(team.id);
        const motion = getMotionForTeam(team.id);
        // En « Tenir », la réaction à l'évènement servi remplace l'état du dernier évènement, qui
        // durait jusqu'au suivant et se rejouait au rechargement.
        const mascotState = enTenir ? undefined : mascotStateMachine?.getStateForTeam?.(team.id);
        const isSelected = selectedTeamId != null && Number(selectedTeamId) === Number(team.id);
        return (
          <GLBoardMascot
            key={`mascot-${team.id}`}
            team={team}
            position={position}
            motion={motion}
            mascotState={mascotState}
            prefersReducedMotion={prefersReducedMotion}
            selectable={canSelectTeam}
            isSelected={isSelected}
            onSelect={handleSelectTeam}
            eventail={eventail.get(Number(team.id)) || null}
            // L'équipe qui a la main passe devant, puis celle de l'écran (DEC-128) ; celle qu'on
            // vient de toucher passe devant toutes, le temps de lire son nom.
            zIndex={
              6 +
              (eventail.get(Number(team.id))?.rang || 0) +
              (isSelected ? 2 : 0) +
              (estMien(team) ? 4 : 0) +
              (currentTeamId != null && Number(currentTeamId) === Number(team.id) ? 8 : 0) +
              (equipeTouchee === Number(team.id) ? 16 : 0)
            }
            voileLabel={voileLabelForTeam(team)}
            figurine={table}
            sousVoile={table && (voileEcartForTeam(team) ?? 1) <= 0}
            nomme={table && equipeNommeeId != null && Number(equipeNommeeId) === Number(team.id)}
            largeurPx={pionPx}
            plateau={plateauPx}
            voisins={
              table
                ? teamList
                    .filter((t) => t.id !== team.id)
                    .map((t) => ({
                      ...getPositionForTeam(t.id),
                      eventail: eventail.get(Number(t.id)) || null,
                    }))
                : null
            }
          />
        );
      })}

      {teamList.map((team) => {
        const position = getPositionForTeam(team.id);
        const motion = getMotionForTeam(team.id);
        const isSelected = selectedTeamId != null && Number(selectedTeamId) === Number(team.id);
        const isCurrentTurn = currentTeamId != null && Number(currentTeamId) === Number(team.id);
        const classes = ['gl-board-team-pin'];
        if (motion?.snapCenter) classes.push('is-on-marker');
        if (isSelected) classes.push('is-selected');
        if (isCurrentTurn) classes.push('is-current-turn');
        if (table) classes.push('gl-board-team-pin--figurine');
        if (estMien(team)) classes.push('is-mien');
        // Poste du prof (épingles sans fanion) : un seul nom à la fois, en entier et du côté où il
        // tient ; les autres équipes se réduisent à leur couleur et se lisent au toucher.
        if (epure && !figee && enTenir && !table) {
          classes.push(
            Number(equipeNommeeId) === Number(team.id)
              ? `gl-board-team-pin--nommee is-vers-${coteDuFanion(position.xp)}`
              : 'gl-board-team-pin--muette',
          );
        }
        const etiquette = etiquetteDEpingle(team);
        const etiquetteNode = etiquette ? (
          <span className="gl-visually-hidden">{etiquette}</span>
        ) : null;
        // L'épingle suit son pion, écarté des autres sur une même case.
        const place = eventail.get(Number(team.id));
        if (figee) {
          // Projection : le nom de l'équipe se lit, rien ne se touche (un `span`, pas un bouton).
          // La position passe par des propriétés personnalisées ; la feuille la pose.
          return (
            <span
              key={`pin-${team.id}`}
              className={`${classes.join(' ')} gl-board-team-pin--statique`}
              style={{
                '--gl-pin-x': `${position.xp}%`,
                '--gl-pin-y': `${position.yp}%`,
                '--gl-team-color': team.color || '#22c55e',
                '--gl-board-mascot-h': hauteurDuPion,
                '--gl-eventail-x': place?.x,
                '--gl-eventail-y': place?.y,
              }}
              data-team-id={team.id}
              data-team-mascot={team.mascot_id || ''}
            >
              <span className="gl-board-team-pin-label">{team.name}</span>
              {etiquetteNode}
            </span>
          );
        }
        return (
          <button
            key={`pin-${team.id}`}
            type="button"
            className={classes.join(' ')}
            style={{
              left: `${position.xp}%`,
              top: `${position.yp}%`,
              '--gl-team-color': team.color || '#22c55e',
              '--gl-board-mascot-h': hauteurDuPion,
              '--gl-eventail-x': place?.x,
              '--gl-eventail-y': place?.y,
            }}
            title={table && team.titre ? `${team.name} · ${team.titre}` : team.name}
            // Le nom entier, que le fanion le porte ou non (DEC-128, DEC-195).
            aria-label={`${team.name}${etiquette || ''}`}
            // Un bouton n'accepte pas `aria-selected` (axe, `aria-allowed-attr`) : l'équipe
            // sélectionnée se dit par `aria-pressed`, comme la figurine sélectionnable.
            aria-pressed={isSelected}
            data-team-id={team.id}
            data-team-mascot={team.mascot_id || ''}
            onClick={(event) => {
              event.stopPropagation();
              handleSelectTeam(team.id);
            }}
          >
            <span className="gl-board-team-pin-label">{team.name}</span>
            {etiquetteNode}
          </button>
        );
      })}
    </GLMascottesVivantesProvider>
  );

  /** Un toucher qui fouille (x, y en % du plateau) : le point part au serveur, une fois. */
  const envoyerFouille = (pct) => {
    const x = Math.max(0, Math.min(100, Number(pct.x)));
    const y = Math.max(0, Math.min(100, Number(pct.y)));
    if (table && !figee) setLanternePosee({ x, y, cle: Date.now() });
    onFouille({ x: x / 100, y: y / 100 });
  };
  // Table de jeu (lot ecrans-10) : la loupe de précision, appui long en mode fouille.
  useGlLoupeDePrecision({
    enabled: table && !figee && Boolean(fouilleMode) && Boolean(onFouille),
    containerRef: mapGestures?.containerRef,
    onFouille: envoyerFouille,
  });

  // Toucher le paysage (hors case, pion, bouton, visée armée) : dit au conteneur, une fois sûr que
  // ce n'est pas le début d'un double toucher.
  const toucherSeulRef = useRef(null);
  const oublierLeToucher = () => {
    clearTimeout(toucherSeulRef.current);
    toucherSeulRef.current = null;
  };
  useEffect(() => () => clearTimeout(toucherSeulRef.current), []);
  const toucheUnObjet = (event) =>
    Boolean(
      event?.target?.closest?.(
        '.gl-board-marker, .gl-board-mascot, .gl-board-team-pin, button, a, [data-pct-no-pan]',
      ),
    );
  /** Le prolongement flouté autour de l'image n'est pas du paysage : on n'y fouille pas. */
  const horsDeLImage = (event) => {
    const r = mapGestures.imageRef?.current?.getBoundingClientRect?.();
    if (!r || !(r.width > 0)) return false;
    const { clientX: cx, clientY: cy } = event || {};
    return cx < r.left || cx > r.right || cy < r.top || cy > r.bottom;
  };

  const boardMapCanvas = (
    <GLPctMapCanvas
      imageUrl={imageUrl}
      imageAlt={chapter?.title || 'Carte du monde'}
      mapGestures={mapGestures}
      className={boardClass}
      showZoomControls={!feuilletZoneEditMode && !figee}
      zoomControls={epure ? 'recentrer' : 'complet'}
      camera={cadrage.actif ? camera : null}
      onMapPointerDown={onToucher ? oublierLeToucher : undefined}
      cursor={
        feuilletZoneEditMode
          ? plateauPlacement.mapCursor
          : fouilleMode
            ? 'crosshair'
            : onToucher && !canMoveMascot
              ? 'zoom-in'
              : undefined
      }
      onFitLayout={({ height, fit }) => {
        const largeur = Number(fit?.width);
        if (Number.isFinite(largeur) && largeur > 0) setBoardWidthPx(largeur);
        if (!Number.isFinite(height) || height <= 0) return;
        boardHeightPxRef.current = height;
        setBoardHeightPx(height);
      }}
      onMapClick={(pct, event) => {
        if (feuilletZoneEditMode) {
          plateauPlacement.handleMapClick?.(pct, event);
          return;
        }
        // « Tenir à deux » : en mode fouille, le clic est un point (x, y) normalisé 0–1,
        // la mascotte ne bouge pas.
        if (fouilleMode && onFouille) {
          if (!horsDeLImage(event)) envoyerFouille(pct);
          return;
        }
        if (!canMoveMascot) {
          oublierLeToucher();
          if (onToucher && !toucheUnObjet(event)) {
            toucherSeulRef.current = setTimeout(onToucher, TOUCHER_SEUL_MS);
          }
          return;
        }
        const clamped = clampMapMascotPctForViewport(pct.x, pct.y, boardHeightPxRef.current);
        handleBoardMove(clamped.xp, clamped.yp);
      }}
    >
      {boardMapOverlays}
    </GLPctMapCanvas>
  );

  const boardShell = (
    <div ref={boardShellRef} className={boardShellClass} style={stylePions}>
      {feuilletZoneEditMode ? (
        <Suspense fallback={null}>
          <GLPlateauMapEditorProvider {...plateauEditorProps}>
            {boardMapCanvas}
            <GLPlateauMapEditorPanel />
          </GLPlateauMapEditorProvider>
        </Suspense>
      ) : (
        boardMapCanvas
      )}

      <GLBoardChrome
        masque={epure}
        mapFullscreen={mapFullscreen}
        onCloseFullscreen={() => setMapFullscreen(false)}
        canSpellCast={canSpellCast}
        onLaunchSpell={onLaunchSpell}
        onOpenFullscreen={() => setMapFullscreen(true)}
        virtualDiceEnabled={virtualDiceEnabled}
        onRollResult={handleDiceRollResult}
        gameId={gameId}
        themeStyle={brandThemeStyle}
        boardShellRef={boardShellRef}
        // Table de jeu en « Tenir » (lot ecrans-9) : le tour se lit dans le bandeau, pas sur le
        // dessin. Le compteur reste au prof (« Nouveau tour », outil de la console).
        turnsEnabled={turnsEnabled && (!table || canManageTurn)}
        roundNumber={roundNumber}
        canManageTurn={canManageTurn}
        onNextTurn={onNextTurn}
        nextTurnBusy={nextTurnBusy}
        activeTeamRolled={activeTeamRolled}
        activeTeamName={activeTeamName}
        canRollDice={canRollDice}
        disableDiceReroll={disableDiceReroll}
        onRecordDiceRoll={onRecordDiceRoll}
        arrivalPopoverOpen={modalOpen}
      />

      <GLMonteQuandOuvert ouvert={Boolean(zoneContentPopover)}>
        <GLZoneContentPopover
          open={Boolean(zoneContentPopover)}
          zone={zoneContentPopover?.zone}
          popoverMarkdown={zoneContentPopover?.popoverMarkdown}
          popoverImages={zoneContentPopover?.popoverImages}
          loading={zoneContentPopover?.loading}
          error={zoneContentPopover?.error}
          onClose={closeZoneContentPopover}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          glossaryLinkItems={glossaryLinkItems}
          themeStyle={brandThemeStyle}
        />
      </GLMonteQuandOuvert>

      <GLMonteQuandOuvert ouvert={Boolean(feuilletZonePopover)}>
        <GLFeuilletPopover
          open={Boolean(feuilletZonePopover)}
          titre={feuilletZonePopover?.titre}
          popover={feuilletZonePopover?.popover}
          coutGemme={feuilletZonePopover?.coutGemme}
          gainCoeur={feuilletZonePopover?.gainCoeur}
          loading={feuilletZonePopover?.loading}
          error={feuilletZonePopover?.error}
          onClose={closeFeuilletZonePopover}
          themeStyle={brandThemeStyle}
        />
      </GLMonteQuandOuvert>

      <GLFeuilletDiscoveryPopover
        open={Boolean(feuilletDiscovery)}
        feuillet={feuilletDiscovery?.feuillet}
        loading={feuilletDiscovery?.loading}
        error={feuilletDiscovery?.error}
        gameId={gameId}
        onClose={closeFeuilletDiscovery}
        onMarkRead={markFeuilletRead}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        glossaryLinkItems={glossaryLinkItems}
        themeStyle={brandThemeStyle}
      />

      <GLMonteQuandOuvert ouvert={Boolean(questionPopover)}>
        <GLQcmPopover
          open={Boolean(questionPopover)}
          marker={questionPopover?.marker}
          gameId={gameId}
          teamId={questionPopover?.teamId ?? watchTeamId}
          presentation={questionPopover?.presentation}
          questionCode={questionPopover?.questionCode}
          qcmSet={questionPopover?.qcmSet}
          loading={questionPopover?.loading}
          error={questionPopover?.error}
          result={questionPopover?.result}
          onClose={closePopover}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          onOpenLoreTerm={onOpenLoreTerm}
          glossaryLinkItems={glossaryLinkItems}
          loreGlossaryLinkItems={loreGlossaryLinkItems}
          onAnswered={onQcmAnswered}
          onReshuffle={reshuffle}
          onSubmitResult={setResult}
          themeStyle={brandThemeStyle}
        />
      </GLMonteQuandOuvert>

      <GLMonteQuandOuvert ouvert={Boolean(effectPopover)}>
        <GLMarkerEffectPopover
          open={Boolean(effectPopover)}
          marker={effectPopover?.marker}
          gameId={gameId}
          teamId={effectPopover?.teamId ?? watchTeamId}
          arrival={effectPopover?.arrival}
          vitality={effectPopover?.vitality}
          autoMove={effectPopover?.autoMove}
          loading={effectPopover?.loading}
          error={effectPopover?.error}
          canApplyEffects={canMoveMascot}
          onClose={closeEffectPopover}
          onApplied={onQcmAnswered}
          themeStyle={brandThemeStyle}
          questionCamp={effectPopover?.questionCamp === true}
          onRepondreCamp={repondreArriveeCamp}
          campPossible={effetPeutMenerAuCamp}
        />
      </GLMonteQuandOuvert>
    </div>
  );

  const boardShellNode = (
    <MapFullscreenShell
      active={mapFullscreen}
      onClose={() => setMapFullscreen(false)}
      layerClassName="gl-board-fullscreen-shell"
      layerTestId="gl-map-fullscreen-layer"
    >
      {boardShell}
    </MapFullscreenShell>
  );

  return (
    <section
      className={sceneClass}
      data-presentation={presentation}
      data-fouille-armee={toucherArme ? 'true' : undefined}
    >
      <div className="gl-map-layout">
        <div className="gl-map-layout__board">
          {!mapFullscreen && !epure ? (
            <GLGameBoardHud
              chapterTitle={chapter?.title}
              canSpellCast={canSpellCast}
              onLaunchSpell={onLaunchSpell}
              onOpenFullscreen={() => setMapFullscreen(true)}
            />
          ) : null}
          {boardShellNode}
        </div>
        {!mapFullscreen && !epure ? (
          <GLGameBoardRoster
            teams={teamList}
            roster={roster}
            vitalityEnabled={vitalityEnabled}
            vitalityByPlayerId={vitalityByPlayerId}
            currentTeamId={currentTeamId}
            selectedTeamId={selectedTeamId}
            playerId={playerId}
            turnsEnabled={turnsEnabled}
            onSelectTeam={canSelectTeam ? handleSelectTeam : null}
          />
        ) : null}
      </div>

      <DialogShell
        open={!!pendingMarker}
        onClose={() => setPendingMarker(null)}
        overlayClassName="fm-modal-overlay"
        dialogClassName="fm-modal-panel animate-pop gl-action-modal-body"
        ariaLabel="Proposer une action"
      >
        <h3>Proposer une action sur « {pendingMarker?.label} »</h3>
        <label>
          Type d’action
          <select value={actionType} onChange={(event) => setActionType(event.target.value)}>
            <option value="explore">Explorer</option>
            <option value="quiz">Répondre à un quiz</option>
            <option value="observe">Observer la biodiversité</option>
            <option value="story">Avancer dans l’histoire</option>
          </select>
        </label>
        <div className="gl-inline-actions">
          <GLButton type="button" onClick={confirmActionRequest}>
            Envoyer la demande
          </GLButton>
          <GLButton type="button" variant="secondary" onClick={() => setPendingMarker(null)}>
            Annuler
          </GLButton>
        </div>
      </DialogShell>
      <DialogShell
        open={campGeste != null}
        onClose={() => {
          if (campGeste?.etape !== 'envoi') setCampGeste(null);
        }}
        overlayClassName="fm-modal-overlay"
        dialogClassName="fm-modal-panel animate-pop gl-action-modal-body"
        ariaLabel="Arrivée au camp"
      >
        {campGeste?.etape === 'resultat' ? (
          <>
            <h3>Arrivée au camp</h3>
            <p role="status" data-testid="gl-camp-geste-resultat">
              {campResultatTexte}
            </p>
            <div className="gl-inline-actions">
              <GLButton type="button" onClick={() => setCampGeste(null)}>
                Revenir au jeu
              </GLButton>
            </div>
          </>
        ) : (
          <>
            <h3>{QUESTION_ARRIVEE_CAMP}</h3>
            <p className="gl-hint" data-testid="gl-camp-geste-aide">
              {nomDEquipe(campGeste?.teamId)} — {AIDE_ARRIVEE_CAMP}
            </p>
            {campGeste?.erreur ? (
              <p className="gl-error" role="alert">
                {campGeste.erreur}
              </p>
            ) : null}
            <div className="gl-inline-actions">
              <GLButton
                type="button"
                onClick={campCompterArrivee}
                disabled={campGeste?.etape === 'envoi'}
              >
                Oui, compter l’arrivée
              </GLButton>
              <GLButton
                type="button"
                variant="secondary"
                onClick={campSimpleDeplacement}
                disabled={campGeste?.etape === 'envoi'}
              >
                Non, seulement déplacer
              </GLButton>
              <GLButton
                type="button"
                variant="ghost"
                onClick={() => setCampGeste(null)}
                disabled={campGeste?.etape === 'envoi'}
              >
                Annuler
              </GLButton>
            </div>
          </>
        )}
      </DialogShell>
    </section>
  );
}
