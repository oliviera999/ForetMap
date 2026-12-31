// Feuilles du jeu chargées avec l'application, pas à l'écran de connexion (`DEC-146`).
import '../../styles/gl-tenir.css';
// La table de jeu (lot ecrans-7) : après `gl-tenir.css`, elle l'habille sous `.gl-table`.
import '../../styles/gl-table.css';
import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { apiGL, getGlSession } from '../../services/apiGL.js';
import { useGlSessionState } from '../../hooks/useGlSessionState.js';
import { useGlGameRuntime } from '../../hooks/useGlGameRuntime.js';
import { useGlLogout } from '../../hooks/useGlLogout.js';
import { oublierPartieOuverte } from '../../utils/glPartieOuverte.js';
import {
  GL_TAB_STORAGE_KEY,
  GL_VALID_TABS,
  GL_CARNET_TAB,
  GL_NATURE_TAB,
  GL_CARAVANE_TAB,
  GL_ADMIN_EXTRA_TABS,
  GL_ADMIN_TAB,
  GL_MONDE_TAB,
  GL_SEUIL_TAB,
  GL_MJ_TAB,
  GL_COMPRENDRE_LABEL,
} from '../../constants/app-runtime.js';
import { isModuleEnabled } from '../../constants/modules.js';
import {
  tableDeJeuActive,
  plateauDeLaTable,
  useGlTableDeJeu,
  useGlTableSurLeCorps,
} from '../../utils/glTableDeJeu.js';
import {
  readStoredGlTab,
  isGlAdminRole,
  defaultTabForGlAuth,
  toGameViewModel,
  filterGlTabs,
  filterGlSubTabs,
  glTabLabel,
  resolveGlNavActiveTab,
  resolveGlMainTabChange,
  resolveGlSubTab,
  resolveGlTabDestination,
  glOngletEnAttente,
  GL_ATTENTE_ONGLET_MS,
} from '../../utils/glAppShellHelpers.js';
import { resolveGlNotificationCible } from '../../utils/glNotificationCible.js';
import { useTabBrowserHistory } from '../../../shared/platform/useTabBrowserHistory.js';
import { computePlayerVitality, findPlayerMascotId } from '../../utils/glGameplayRules.js';
import { gemmesSeules } from '../../utils/glMonnaie.js';
import { resolvePlateauMapVisibility } from '../../utils/glPlateauMapVisibility.js';
import { markerBackgroundStyleFromSettings } from '../../utils/glMarkerBackgrounds.js';
import { resolveBoardFocusSettings } from '../../utils/glBoardFocus.js';
import { GLAuthView } from '../GLAuthView.jsx';
import { AppStatusSticky } from '../../../shared/components/AppStatusSticky.jsx';
import { GLTopBar, GL_TAB_ID_PREFIX, GL_TABPANEL_ID_PREFIX } from '../GLTopBar.jsx';
import { useGlBarreDuBas } from '../../hooks/useGlBarreDuBas.js';
import { useGlModeSeance } from '../../utils/glModeSeance.js';
import { useGLOverlays } from '../../hooks/useGLOverlays.js';
import { GLMapView } from '../GLMapView.jsx';
import { DialogShell } from '../../../shared/components/DialogShell.jsx';
import { useGLSpellCast } from '../../hooks/useGLSpellCast.js';
// Onglets d'un compte, projection et panneaux par-dessus la table : chargés à la demande (lot
// allege-2, `DEC-155`) ; la tablette d'équipe n'en a pas besoin pour afficher son plateau.
import {
  GLCaravaneViewADemande as GLCaravaneView,
  GLCarnetViewADemande as GLCarnetView,
  GLComprendrePagesADemande as GLComprendrePages,
  GLGlossaryPopoverADemande as GLGlossaryPopover,
  GLGuestDemoBoardADemande as GLGuestDemoBoard,
  GLInstallInviteADemande as GLInstallInvite,
  GLIntroOverlayADemande as GLIntroOverlay,
  GLLoreGlossaryPopoverADemande as GLLoreGlossaryPopover,
  GLNatureViewADemande as GLNatureView,
  GLProfileModalADemande as GLProfileModal,
  GLProjectionViewADemande as GLProjectionView,
  GLSpellCastResultPopoverADemande as GLSpellCastResultPopover,
  GLSpellCastWizardADemande as GLSpellCastWizard,
  GLSpellPopoverADemande as GLSpellPopover,
  GLSpellsViewADemande as GLSpellsView,
  GLStatsViewADemande as GLStatsView,
  MORCEAUX_DU_COMPTE,
} from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert, useGlPrechargeAuRepos } from '../../utils/lazyAvecReprise.jsx';
import { useGlToasts } from '../../hooks/useGlToasts.js';
// Vues d'onglet chargees a la demande (lazy) : restent hors du chunk gl initial.
// Vues staff/admin (rarement chargees par un joueur) + onglets secondaires souvent module-gated.
const GLUsersAdminView = lazy(() =>
  import('../GLUsersAdminView.jsx').then((m) => ({ default: m.GLUsersAdminView })),
);
const GLContentsAdminView = lazy(() =>
  import('../GLContentsAdminView.jsx').then((m) => ({ default: m.GLContentsAdminView })),
);
const GLSettingsView = lazy(() =>
  import('../GLSettingsView.jsx').then((m) => ({ default: m.GLSettingsView })),
);
const GLMascotsAdminView = lazy(() =>
  import('../GLMascotsAdminView.jsx').then((m) => ({ default: m.GLMascotsAdminView })),
);
const GLGameMasterConsole = lazy(() =>
  import('../GLGameMasterConsole.jsx').then((m) => ({ default: m.GLGameMasterConsole })),
);
import { useGLMascotStateMachine } from '../../hooks/useGLMascotStateMachine.js';
import {
  glNotificationAccountKey,
  useGLNotificationCenter,
} from '../../hooks/useGLNotificationCenter.js';
const GLJournalView = lazy(() =>
  import('../GLJournalView.jsx').then((m) => ({ default: m.GLJournalView })),
);
const GLSeuilView = lazy(() =>
  import('../GLSeuilView.jsx').then((m) => ({ default: m.GLSeuilView })),
);
import { GLSousOnglets, panneauDeSousOnglet } from '../GLSousOnglets.jsx';
import { GLCheminSansPartie } from '../mj/GLCheminSansPartie.jsx';
import { FloatingDock } from '../../../shared/components/FloatingDock.jsx';
import { GLNotificationsCenter } from '../GLNotificationsCenter.jsx';
import { GLVoyageurGainToast } from '../GLVoyageurGainToast.jsx';
import { setVoyageurSoundsAllowed } from '../../utils/glVoyageurSounds.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLAppBanners } from '../GLAppBanners.jsx';
import { installInviteAllowed } from '../../utils/glInstallInvite.js';
import { GLKioskAttractOverlay } from '../GLKioskAttractOverlay.jsx';
import { retenirLienDeSortie } from '../../../shared/kiosk/kioskLinks.js';
import { useKioskIdleReset } from '../../../shared/kiosk/useKioskIdleReset.js';
import {
  GL_DEMO_TOUR_SEEN_STORAGE_KEY,
  glDemoLandingTab,
  isGlDemoRequested,
  readGlDemoModeFromUrl,
} from '../../utils/glDemoMode.js';
import { getBuildBrand } from '../../../shared/brand/brandNames.js';
import { useGlDemoAutoEntry } from '../../hooks/useGlDemoAutoEntry.js';
const GLParentsDemoView = lazy(() =>
  import('../parents/GLParentsDemoView.jsx').then((m) => ({
    default: m.GLParentsDemoView,
  })),
);
import { GLHelpDock, GL_COMPRENDRE_BUTTON_ID } from '../GLHelpDock.jsx';
import {
  GLTourProvider,
  GL_SEEN_STORAGE_KEY,
  glTourStorageKeyFor,
} from '../../context/GLTourContext.jsx';
import { GLPasswordResetGate } from '../GLPasswordResetGate.jsx';
import { useGLBrandTheme } from '../../hooks/useGLBrandTheme.js';
import {
  normalizeExternalAssetsMode,
  setExternalAssetsMode,
} from '../../../shared/privacy/externalAssets.js';
import { GLMascotCatalogProvider } from '../../context/GLMascotCatalogContext.jsx';
import { GlMapOverlaySettingsProvider } from '../../context/GlMapOverlaySettingsContext.jsx';
import { loadGlAssetRuntime } from '../../assets/index.js';
import { useGlFeuilletZones } from '../../hooks/useGlFeuilletZones.js';
import { isFeuilletZoneEditMode } from '../../utils/glFeuilletZoneEditMode.js';
import { useAppVersion } from '../../../shared/hooks/useAppVersion.js';
import { useGlLearningProgress } from '../../hooks/useGlLearningProgress.js';
import { useGlGlossaryLinkIndex } from '../../hooks/useGlGlossaryLinkIndex.js';
import { glGlossaryDepthMax } from '../../utils/glGlossaryDepth.js';
import { useGlLoreGlossaryLinkIndex } from '../../hooks/useGlLoreGlossaryLinkIndex.js';
import {
  isGlStaffAuth,
  canGlStaffImpersonate,
  glImpersonationBannerCopy,
} from '../../utils/glStaffView.js';
import { isGlGuest, isGlProjection } from '../../utils/glGuestMode.js';
import { GLTeamSessionView } from '../tenir/GLTeamSessionView.jsx';
import { isGlTeamSession } from '../../utils/glTeamSession.js';
import { GLTenirEcranEquipe } from '../tenir/GLTenirEcranEquipe.jsx';
import { importTargetNav } from '../../utils/glJournalImportMeta.js';
import { useGlOverlayActiveKind } from '../../utils/glOverlayQueue.js';
import { useDeclarerTourOuvert } from '../../utils/glTourOuvert.js';
import { useGlChasse } from '../../hooks/useGlChasse.js';
import { reportUsage } from '../../../shared/usage/reportUsage.js';
import { ImageLightboxProvider } from '../../../shared/components/ImageLightboxProvider.jsx';
import { AppDialogsProvider } from '../../../shared/components/AppDialogsProvider.jsx';

/**
 * Point d'entrée du morceau chargé à la demande : le shell et les fournisseurs que seul le jeu
 * connecté consomme (dialogues de confirmation, visionneuse d'images), montés jusqu'ici par
 * `src/gl/main.jsx` autour de tout le jeu, écran de connexion compris.
 */
export function GLConnectedApp(props) {
  return (
    <AppDialogsProvider>
      <ImageLightboxProvider>
        <GLAppShell {...props} />
      </ImageLightboxProvider>
    </AppDialogsProvider>
  );
}

/**
 * Shell **connecté** de Gnomes & Licornes, chargé à la demande par `src/gl/AppGL.jsx` (lot
 * `allege-1`, `DEC-125`) : barre, onglets, plateau, temps réel, écran d'équipe, projection… Tant
 * qu'aucune session n'est ouverte, l'écran de connexion n'en charge rien.
 *
 * Ce qui précède une session (lien de classe, jeton de projection, retour OAuth) est lu par
 * `AppGL` ; il passe ici la session (`sessionApi`, une seule instance de `useGLSession`), l'onglet
 * d'arrivée choisi à la connexion (`initialTab`) et de quoi rouvrir l'entrée d'une tablette
 * d'équipe (`onOpenClassLink`).
 *
 * @param {object} props
 * @param {ReturnType<typeof import('../../hooks/useGLSession.js').useGLSession>} props.sessionApi
 * @param {(notice?: string) => void} props.onOpenClassLink
 * @param {string|null} [props.initialTab]
 */
export function GLAppShell({ sessionApi, onOpenClassLink, initialTab = null, installPromptRef }) {
  const { session, auth, token, updateSession, logout } = sessionApi;
  const isGuest = isGlGuest(auth);
  const isProjection = isGlProjection(auth);
  const isTeamSession = isGlTeamSession(auth);
  /*
   * Modes de démonstration (`?demo=parents`, `?kiosque=1`, `src/gl/utils/glDemoMode.js`) :
   * lus une fois, actifs seulement sur une session invitée — l'URL n'ouvre jamais une
   * session par-dessus un compte connecté, et ne déconnecte personne.
   */
  const demoMode = useMemo(() => readGlDemoModeFromUrl(), []);
  const demoActive = isGuest && isGlDemoRequested(demoMode);
  const kioskMode = demoActive && demoMode.kiosk;
  const guestDemoProfile = demoActive ? demoMode.profile : null;
  const [kioskAttract, setKioskAttract] = useState(() => demoMode.kiosk);
  // Console du prof : l'écran « Jouer le tour » réduit la barre du haut à une ligne.
  const modeSeance = useGlModeSeance();
  const learningProgress = useGlLearningProgress(isGuest ? null : token);
  const [tab, setTab] = useState(() =>
    isGlDemoRequested(demoMode) && isGlGuest(getGlSession()?.auth)
      ? glDemoLandingTab(demoMode)
      : initialTab || readStoredGlTab(),
  );
  const isKnownGlTab = useCallback((id) => GL_VALID_TABS.has(id), []);
  /** Retour navigateur / smartphone → onglet précédent (après fermeture des surcouches). */
  const { navigateTab } = useTabBrowserHistory({
    tab,
    setTab,
    isKnownTab: isKnownGlTab,
  });
  /**
   * Compteur d'usage anonyme (lot 8 du plan de convergence) : une ouverture par session, puis
   * l'onglet consulté. Aucun identifiant de joueur n'est envoyé — seulement le nom de
   * l'événement et l'onglet.
   */
  const glUsageOpenedRef = useRef(false);
  const glVisiteCompteeRef = useRef(false);
  useEffect(() => {
    // Une visite sans compte se compte à part, une fois (audit du 28/12/2026, D14) : mêlée aux
    // joueurs, elle gonflait leurs ouvertures, et la vitrine des parents ou la borne restaient
    // invisibles. Borne : à chaque visiteur, puisque la remise à zéro recharge la page.
    if (isGuest && !isProjection && !isTeamSession) {
      if (!glVisiteCompteeRef.current && !(kioskMode && kioskAttract)) {
        glVisiteCompteeRef.current = true;
        reportUsage('gl', 'guest_open', kioskMode ? 'borne' : guestDemoProfile || 'decouverte');
      }
      return;
    }
    if (!glUsageOpenedRef.current) {
      glUsageOpenedRef.current = true;
      reportUsage('gl', 'open');
    }
    reportUsage('gl', 'tab_open', String(tab || ''));
  }, [tab, isGuest, isProjection, isTeamSession, kioskMode, kioskAttract, guestDemoProfile]);

  const {
    narrationToast,
    setNarrationToast,
    turnToast,
    setTurnToast,
    roundToast,
    setRoundToast,
    spellRejectedToast,
    setSpellRejectedToast,
  } = useGlToasts();
  const [error, setError] = useState('');
  /*
   * Entrée automatique en Mode Découverte quand l'URL demande une démo : rouverte d'elle-même
   * si la session invitée est perdue sans « Quitter » (M3), phrase quand elle est fermée (M2).
   */
  const { demoNotice, guestQuit, markGuestQuit } = useGlDemoAutoEntry({
    demoMode,
    sessionToken: session?.token || null,
    updateSession,
    setTab,
    setError,
  });

  // Borne : la remise à zéro est un rechargement — l'URL garde `?kiosque=1`, la session
  // invitée est réutilisée, et le plateau (état local) repart du départ.
  useKioskIdleReset({
    enabled: kioskMode && !kioskAttract,
    idleMs: demoMode.idleSeconds * 1000,
    onIdle: () => window.location.reload(),
  });
  const [oauthNotice, setOauthNotice] = useState(null);
  const { showProfile, setShowProfile, showPlayerStats, setShowPlayerStats } = useGLOverlays();
  const [glossaryFocusCode, setGlossaryFocusCode] = useState(null);
  const [glossaryPopoverCode, setGlossaryPopoverCode] = useState(null);
  const [loreGlossaryPopoverCode, setLoreGlossaryPopoverCode] = useState(null);
  const [loreGlossaryFocusCode, setLoreGlossaryFocusCode] = useState(null);
  // Cibles de « deep-link » depuis le carnet (« Voir » d'un élément importé) : on ouvre
  // l'élément précis dans sa vue (pas seulement l'onglet). null = aucune cible en attente.
  const [ecosystemFocusSlug, setEcosystemFocusSlug] = useState(null);
  const [feuilletFocusCode, setFeuilletFocusCode] = useState(null);
  const [speciesFocusCode, setSpeciesFocusCode] = useState(null);
  // Où descendre dans « Mon sac » depuis un avis de la cloche : `badges`, `sorts` ou rien.
  const [endroitDuSac, setEndroitDuSac] = useState(null);
  const [spellPopoverCode, setSpellPopoverCode] = useState(null);
  const [spellCastOpen, setSpellCastOpen] = useState(false);
  const [spellCastInitialCode, setSpellCastInitialCode] = useState(null);
  const [kingdomZones, setKingdomZones] = useState([]);
  const [glViewMode, setGlViewMode] = useState('native'); // native | player

  const isAdmin = isGlAdminRole(auth);
  const appVersion = useAppVersion(apiGL);
  const isImpersonating = !!auth?.impersonating;
  const isStaff = isGlStaffAuth(auth);
  const isStaffPlayerPreview = isStaff && glViewMode === 'player';
  const showStaffAdminUi = isAdmin && !isStaffPlayerPreview;
  const isMjMapControls = showStaffAdminUi;
  const showsPlayerChrome = !isAdmin || isStaffPlayerPreview;

  // Runtime de partie (état, chargement chapitres/config/profil, socket temps réel,
  // reloadGame, dés/déplacements/tours) — extrait d'AppGL, audit §3.5.
  const {
    donneesConnues,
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
    reloadGame,
    reloadGameplaySettings,
    reloadProfile,
    reloadClasses,
    spellCastResult,
    setSpellCastResult,
    showSpellCastResult,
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
    canPlayerMoveMascot,
    canRequestAction,
    markerArrivalEnabled,
    canSpellCast,
    moveMascotToPct,
    moveMascotToMarker,
    movePlayerMascotToMarker,
    movePlayerMascotToPct,
    handleDiceRollAdvance,
    recordDiceRoll,
    startNextGameRoundFromMap,
    submitPlayerActionRequest,
    joinSelectedTeam,
  } = useGlGameRuntime({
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
  });

  const { applyGlImpersonation, stopGlImpersonation } = useGlSessionState({
    updateSession,
    setError,
    setTab,
    setGlViewMode,
    setActiveGameId,
  });

  const themeChapterId = useMemo(() => {
    if (gameState?.game?.chapter_id) return Number(gameState.game.chapter_id);
    return null;
  }, [gameState]);

  const themeChapter = useMemo(() => {
    if (!themeChapterId) return null;
    return chapters.find((c) => Number(c.id) === themeChapterId) || null;
  }, [chapters, themeChapterId]);

  const externalAssetsMode = normalizeExternalAssetsMode(glConfig?.externalAssetsMode);
  // Posé pendant le rendu : les vues enfants résolvent leurs URL d'images dans ce même passage.
  setExternalAssetsMode(externalAssetsMode);
  const { brand: glBrand, style: glBrandStyle } = useGLBrandTheme(
    glConfig?.brand,
    themeChapter?.theme,
    externalAssetsMode,
  );

  const glAppStyle = useMemo(
    () => ({
      ...glBrandStyle,
      ...markerBackgroundStyleFromSettings(gameplaySettings),
    }),
    [glBrandStyle, gameplaySettings],
  );
  const boardFocusSettings = useMemo(
    () => resolveBoardFocusSettings(gameplaySettings),
    [gameplaySettings],
  );

  const chapterBiomeSlugs = useMemo(() => {
    const biomes = gameState?.game?.chapter_biomes;
    if (!Array.isArray(biomes)) return [];
    return biomes.map((b) => b.slug).filter(Boolean);
  }, [gameState?.game?.chapter_biomes]);

  const glossaryLinkItems = useGlGlossaryLinkIndex(
    token,
    chapterBiomeSlugs,
    glGlossaryDepthMax(showStaffAdminUi),
  );
  const loreGlossaryLinkItems = useGlLoreGlossaryLinkIndex(isGuest ? null : token);

  const openGlossaryPopover = useCallback((code) => {
    const trimmed = String(code || '').trim();
    setGlossaryPopoverCode(trimmed || null);
  }, []);

  const closeGlossaryPopover = useCallback(() => {
    setGlossaryPopoverCode(null);
  }, []);

  const openLoreGlossaryPopover = useCallback((code) => {
    const trimmed = String(code || '').trim();
    setLoreGlossaryPopoverCode(trimmed || null);
  }, []);

  const closeLoreGlossaryPopover = useCallback(() => {
    setLoreGlossaryPopoverCode(null);
  }, []);

  const openLoreGlossaryFullTab = useCallback(() => {
    navigateTab('lore-glossary');
    setLoreGlossaryFocusCode(loreGlossaryPopoverCode);
  }, [loreGlossaryPopoverCode, navigateTab]);

  const clearLoreGlossaryFocus = useCallback(() => {
    setLoreGlossaryFocusCode(null);
  }, []);

  const openSpellPopover = useCallback((code) => {
    const trimmed = String(code || '')
      .trim()
      .toUpperCase();
    setSpellPopoverCode(trimmed || null);
  }, []);

  const closeSpellPopover = useCallback(() => {
    setSpellPopoverCode(null);
  }, []);

  const openGlossaryFullTab = useCallback(
    (code) => {
      const trimmed = String(code || '').trim();
      setGlossaryPopoverCode(null);
      setGlossaryFocusCode(trimmed || null);
      navigateTab('glossary');
    },
    [navigateTab],
  );

  const clearGlossaryFocus = useCallback(() => {
    setGlossaryFocusCode(null);
  }, []);

  const clearEcosystemFocus = useCallback(() => setEcosystemFocusSlug(null), []);
  const clearFeuilletFocus = useCallback(() => setFeuilletFocusCode(null), []);
  const oublierEndroitDuSac = useCallback(() => setEndroitDuSac(null), []);
  // Sac quitté avant d'y être arrivé (badges illisibles) : rien ne se dépliera au retour.
  useEffect(() => {
    if (tab !== GL_SEUIL_TAB.id) setEndroitDuSac(null);
  }, [tab]);
  const clearSpeciesFocus = useCallback(() => setSpeciesFocusCode(null), []);

  // Navigation « profonde » depuis le carnet : reçoit soit un id d'onglet (string, rétro-
  // compatible), soit une cible { tab, focusType, focusRef }. Pose la cible de focus puis
  // change d'onglet ; la vue destinataire ouvre l'élément via son useEffect de focus.
  const handleNavigateFromImport = useCallback(
    (target) => {
      if (!target) return;
      const t = typeof target === 'string' ? { tab: target } : target;
      if (!t.tab) return;
      switch (t.focusType) {
        case 'glossary':
          setGlossaryPopoverCode(null);
          setGlossaryFocusCode(t.focusRef || null);
          break;
        case 'lore_glossary':
          setLoreGlossaryFocusCode(t.focusRef || null);
          break;
        case 'ecosystem':
          setEcosystemFocusSlug(t.focusRef || null);
          break;
        case 'feuillet':
          setFeuilletFocusCode(t.focusRef || null);
          break;
        case 'species':
          setSpeciesFocusCode(t.focusRef || null);
          break;
        default:
          break;
      }
      navigateTab(t.tab);
    },
    [navigateTab],
  );

  // « Tenir à deux » : chasse (carnet de la caravane, fouilles, pages) d'une partie en cours.
  const tenirChasseEnabled =
    !!gameState?.tenir?.enabled && String(gameState?.game?.status || '') === 'live';
  /*
   * Un sous-onglet vide est absent, pas grisé (lot ecrans-8, surcouches) : un forum sans aucun
   * message ne se montre pas à un élève. Le prof le garde — c'est lui qui y écrit le premier.
   * Relu à chaque changement d'onglet ; en cas d'erreur, le forum reste montré.
   */
  const forumAVerifier =
    !!token && !isGuest && !showStaffAdminUi && isModuleEnabled(modules, 'forumEnabled');
  const [forumVide, setForumVide] = useState(false);
  useEffect(() => {
    if (!forumAVerifier) {
      setForumVide(false);
      return undefined;
    }
    let annule = false;
    apiGL('/api/gl/forum/threads?page=1&page_size=1')
      .then((data) => {
        if (!annule) setForumVide(Number(data?.total) === 0);
      })
      .catch(() => {
        if (!annule) setForumVide(false);
      });
    return () => {
      annule = true;
    };
  }, [forumAVerifier, tab]);
  /** Ce qui ouvre ou ferme un sous-onglet : un sous-onglet fermé est absent, jamais grisé. */
  const navOptions = useMemo(
    () => ({
      vitalityEnabled: !!gameplaySettings.vitalityEnabled,
      chasse: tenirChasseEnabled,
      forumVide,
      invite: isGuest,
    }),
    [gameplaySettings.vitalityEnabled, tenirChasseEnabled, forumVide, isGuest],
  );
  const handleTabChange = useCallback(
    (tabId) => {
      navigateTab(resolveGlMainTabChange(tabId, modules, navOptions));
    },
    [modules, navOptions, navigateTab],
  );
  const navActiveTab = resolveGlNavActiveTab(tab);
  const carnetSubTabs = useMemo(
    () => filterGlSubTabs(GL_CARNET_TAB.id, modules, navOptions),
    [modules, navOptions],
  );
  const caravaneSubTabs = useMemo(
    () => filterGlSubTabs(GL_CARAVANE_TAB.id, modules, navOptions),
    [modules, navOptions],
  );
  const comprendreSubTabs = useMemo(
    () => filterGlSubTabs(GL_MONDE_TAB.id, modules, navOptions),
    [modules, navOptions],
  );
  // « Revoir l'intro » (entrée de « Comprendre le jeu ») rejoue l'intro de l'écran de connexion.
  const [introRevue, setIntroRevue] = useState(false);
  const impersonationBanner = useMemo(
    () => (isImpersonating ? glImpersonationBannerCopy(auth?.impersonatedBy) : null),
    [isImpersonating, auth?.impersonatedBy],
  );
  const feuilletZoneEditMode = isFeuilletZoneEditMode() && showStaffAdminUi;
  const chapterPlateauNumber = gameState?.game?.chapter_plateau_number ?? null;
  // La musique (piste du biome) joue sur la projection seule (lot ecrans-5,
  // `GLProjectionView`) : ni lecteur ni bouton de musique ici, ni musique des zones.

  useEffect(() => {
    if (!token) return undefined;
    loadGlAssetRuntime().catch(() => {});
    return undefined;
  }, [token]);
  // Chargées à la demande, avec leur validateur (lot allege-2).
  const feuilletZones = useGlFeuilletZones(chapterPlateauNumber);

  const plateauMapVisibility = useMemo(
    () =>
      resolvePlateauMapVisibility({
        gameplaySettings,
        chapter: gameState?.game,
      }),
    [gameplaySettings, gameState?.game],
  );

  const kingdomZonesRuntimeActive = Boolean(gameState?.game?.chapter_id);

  useEffect(() => {
    if (!token || !kingdomZonesRuntimeActive) {
      setKingdomZones([]);
      return undefined;
    }
    const chapterId = gameState?.game?.chapter_id;
    if (!chapterId) {
      setKingdomZones([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await apiGL(`/api/gl/kingdom-map/zones?chapterId=${chapterId}`);
        if (!cancelled) {
          setKingdomZones(Array.isArray(data?.zones) ? data.zones : []);
        }
      } catch (_) {
        if (!cancelled) setKingdomZones([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, kingdomZonesRuntimeActive, gameState?.game?.chapter_id]);

  const tabs = useMemo(
    () =>
      filterGlTabs({
        modules,
        vitalityEnabled: gameplaySettings.vitalityEnabled,
        chasse: tenirChasseEnabled,
        forumVide,
        showStaffAdminUi,
        isGuest,
        guestProfile: guestDemoProfile,
      }),
    [
      showStaffAdminUi,
      modules,
      gameplaySettings.vitalityEnabled,
      tenirChasseEnabled,
      forumVide,
      isGuest,
      guestDemoProfile,
    ],
  );

  useEffect(() => {
    try {
      localStorage.setItem(GL_TAB_STORAGE_KEY, tab);
    } catch (_) {
      // noop
    }
  }, [tab]);

  /*
   * Au rechargement, un onglet peut n'exister qu'une fois les réglages ou la partie lus : on
   * l'attend, sur « Chargement… », au lieu de le remplacer. Pas au-delà de quelques secondes.
   */
  const [attenteFinie, setAttenteFinie] = useState(false);
  const ongletEnAttente =
    !attenteFinie &&
    glOngletEnAttente(tab, {
      modules,
      options: navOptions,
      showStaffAdminUi,
      connus: donneesConnues,
    });
  useEffect(() => {
    if (!ongletEnAttente) return undefined;
    const minuteur = setTimeout(() => setAttenteFinie(true), GL_ATTENTE_ONGLET_MS);
    return () => clearTimeout(minuteur);
  }, [ongletEnAttente]);

  /*
   * Garde de la navigation (lot ecrans-8) : tout identifiant d'onglet — d'aujourd'hui, mémorisé
   * avant ce lot, ou venu d'un lien de piste — mène à un écran qui existe pour cette session
   * (`resolveGlTabDestination`), sinon à l'onglet d'accueil. Jamais d'écran vide.
   */
  useEffect(() => {
    if (ongletEnAttente) return;
    const destination = resolveGlTabDestination(tab, {
      tabs,
      modules,
      options: navOptions,
      staff: showStaffAdminUi,
    });
    if (destination === tab) return;
    // « Statistiques » n'est plus un onglet d'élève : sa bourse ouvre « Ma bourse et mes progrès ».
    if (tab === 'stats' && showsPlayerChrome && !isGuest) setShowPlayerStats(true);
    setTab(destination || defaultTabForGlAuth(auth, modules));
  }, [
    ongletEnAttente,
    tabs,
    tab,
    auth,
    modules,
    navOptions,
    showStaffAdminUi,
    showsPlayerChrome,
    isGuest,
    setShowPlayerStats,
  ]);

  // Sons du voyageur : l'admin peut les couper pour toute la plateforme (module).
  useEffect(() => {
    setVoyageurSoundsAllowed(isModuleEnabled(modules, 'voyageurSoundsEnabled'));
  }, [modules]);
  // Table de jeu (lot ecrans-7) : posée sur la racine du compte d'un élève, jamais pour le staff
  // ni pour un invité (vitrine, borne : lot ecrans-8). L'écran d'équipe la pose lui-même.
  // Son bois est celui du monde de la partie (lot fonds-1, `DEC-173`) : `null` tant qu'elle se
  // charge, `GL_table_bois` pour un élève sans partie.
  const partieAttendue = !glProfile || !!activeGameId;
  const plateauTable =
    gameState?.game || partieAttendue ? plateauDeLaTable(gameState?.game) : undefined;
  const tableCompte = useGlTableDeJeu(
    !isGuest && !isStaff && tableDeJeuActive(modules),
    plateauTable,
  );
  const compactNav = useGlBarreDuBas(tableCompte.active);
  // Un seul habillage (lot charte-1, `DEC-161`) : les feuilles d'un élève s'ouvrent hors de la
  // racine (portails sur `body`) ; elles y lisent la table.
  useGlTableSurLeCorps(tableCompte.active);
  // Sur « Le chemin », l'élément du bandeau du compte où se loge celui de l'équipe : un seul
  // bandeau (lot charte-1).
  const [emplacementBandeau, setEmplacementBandeau] = useState(null);

  useEffect(() => {
    const nextTitle = String(glConfig?.title || '').trim();
    if (!nextTitle) return;
    document.title = nextTitle;
  }, [glConfig?.title]);

  const turnToastTeam = useMemo(() => {
    if (!turnToast?.teamId || !gameState?.teams) return null;
    return gameState.teams.find((team) => Number(team.id) === Number(turnToast.teamId)) || null;
  }, [turnToast, gameState]);

  const spellCast = useGLSpellCast({
    token,
    gameId: gameState?.game?.id,
    enabled: canSpellCast && spellCastOpen,
    onCastComplete: async (data) => {
      // Mode classique : si le sort est en attente de validation MJ, pas d'animation de lancement.
      if (data?.event && !data?.pending) {
        showSpellCastResult({ event: data.event, draft: data.draft });
      }
      await reloadGame();
      await reloadProfile();
    },
  });

  const openSpellCastWizard = useCallback((code = null) => {
    setSpellCastInitialCode(code ? String(code).trim().toUpperCase() : null);
    setSpellCastOpen(true);
    if (code) setSpellPopoverCode(null);
  }, []);
  const mascotStateMachine = useGLMascotStateMachine({
    gameState,
    selectedTeamId,
    currentTeamId,
  });

  const playerMascotId = useMemo(
    () => findPlayerMascotId({ showsPlayerChrome, auth, teams: gameState?.teams }),
    [showsPlayerChrome, auth, gameState],
  );

  const playerVitality = useMemo(
    () =>
      computePlayerVitality({
        showsPlayerChrome,
        vitalityEnabled: gameplaySettings.vitalityEnabled,
        auth,
        gameState,
        profile: glProfile,
      }),
    [showsPlayerChrome, gameplaySettings.vitalityEnabled, auth, gameState, glProfile],
  );

  // Ensemble unifié (M1) : une seule monnaie — aucun cœur à l'écran dès que la partie joue
  // « Tenir à deux », ou que le serveur le dit pour la classe (`monnaieUnique`).
  const monnaieUnique = gemmesSeules({ gameplaySettings, gameState });

  const chasse = useGlChasse({
    gameId: gameState?.game?.id,
    enabled: tenirChasseEnabled,
    onChanged: reloadGame,
    enScene: true,
  });
  // Un seul écran d'équipe, deux entrées (lot 2) : quand un tour s'ouvre, l'élève connecté
  // arrive directement sur l'écran de son équipe ; ailleurs dans l'app, un bandeau l'y ramène.
  const tourOuvertNumero =
    gameState?.tenir?.enabled &&
    showsPlayerChrome &&
    !isGuest &&
    auth?.teamId != null &&
    String(gameState?.game?.status || '') === 'live' &&
    gameState.tenir.surface !== 'tableau' &&
    gameState.tenir.round?.phase &&
    gameState.tenir.round.phase !== 'clos'
      ? Number(gameState.tenir.round.number) || 0
      : 0;
  const tourOuvertPourMoi = tourOuvertNumero > 0;
  /*
   * « Mon sac », deux états (lot ecrans-8) : fermé tant qu'un tour est ouvert pour la partie de
   * l'élève — phase présente et différente de `clos`, partie en cours —, **quelle que soit la
   * surface** (la condition de surface de `tourOuvertNumero` ne vaut pas ici). Sans partie
   * « Tenir à deux », c'est la veillée.
   * Une question est en cours pour son équipe quand un appareil de l'équipe tient la main pour
   * répondre, fouiller ou tenir une page (`tenir.equipe.main`, servi aux membres), ou quand une
   * question de page est restée ouverte sur cet appareil : le sac se réduit alors à la Loupe.
   */
  const phaseDuTour =
    gameState?.tenir?.enabled && String(gameState?.game?.status || '') === 'live'
      ? gameState.tenir.round?.phase || null
      : null;
  const tourDuSac = useMemo(() => {
    const ouvert = !!phaseDuTour && phaseDuTour !== 'clos';
    const main = gameState?.tenir?.equipe?.main || null;
    return {
      ouvert,
      question:
        ouvert &&
        (!!chasse.question ||
          !!chasse.trouvaille ||
          ['repondre', 'fouiller', 'tenir'].includes(main?.geste)),
      gameId: gameState?.game?.id ?? null,
    };
  }, [
    phaseDuTour,
    gameState?.tenir?.equipe?.main,
    gameState?.game?.id,
    chasse.question,
    chasse.trouvaille,
  ]);
  const tourRejointRef = useRef(0);
  useEffect(() => {
    if (!tourOuvertNumero || tourRejointRef.current === tourOuvertNumero) return;
    tourRejointRef.current = tourOuvertNumero;
    navigateTab('maps');
  }, [tourOuvertNumero, navigateTab]);
  // Écran d'équipe d'un compte élève (onglet du plateau, partie en cours) : l'écran en trois
  // choses, qui prend toute la hauteur de la fenêtre, quelle que soit la surface (un seul écran
  // d'équipe, décision du 23/11/2026). Au tableau, sa carte du moment dit « Le tour se joue au
  // tableau. » : le prof porte les gestes depuis son poste.
  // Sans l'équipe du compte dans la partie affichée, l'écran d'équipe n'aurait rien à montrer
  // (et le plateau, qu'il porte, disparaîtrait avec lui) : le plateau classique reste alors.
  const ecranEquipeEnTrois =
    !!gameState?.tenir?.enabled &&
    showsPlayerChrome &&
    auth?.teamId != null &&
    String(gameState?.game?.status || '') === 'live' &&
    (gameState.teams || []).some((t) => Number(t.id) === Number(auth.teamId));
  const ecranEquipePleinEcran = ecranEquipeEnTrois && tab === 'maps';
  const bandeauDansLaBarre = ecranEquipePleinEcran && tableCompte.active;
  // Surcouches (lot ecrans-8) : pendant un tour ouvert, sur l'écran d'équipe, ni visite guidée ni
  // toast de gain ; pendant une question, rien n'est consultable.
  const tourSurEcranEquipe = ecranEquipePleinEcran && tourDuSac.ouvert;
  const surcoucheOuverte = useGlOverlayActiveKind();
  useDeclarerTourOuvert(gameState?.tenir?.round);
  const tenirLayers = useMemo(
    () =>
      tenirChasseEnabled
        ? {
            carnet: chasse.carnet,
            trouvaille: chasse.trouvaille,
            voilePosition: gameState?.tenir?.state?.voilePosition ?? -1,
          }
        : null,
    [tenirChasseEnabled, chasse.carnet, chasse.trouvaille, gameState?.tenir?.state?.voilePosition],
  );

  // Centre mémorisé par compte : sur une tablette partagée, l'élève suivant ne voit pas les
  // narrations du précédent. Ce qui est adressé au joueur vient du serveur (module allumé).
  const notifications = useGLNotificationCenter(
    glNotificationAccountKey(auth),
    isModuleEnabled(modules, 'notificationsEnabled') ? token : null,
  );
  const pushNotification = notifications.push;
  // Une narration = une entrée : l'effet ne dépend que de la narration et de `push` (stable), et
  // l'id est tiré de l'horodatage de la narration pour que la déduplication par id joue.
  useEffect(() => {
    if (narrationToast) {
      pushNotification({
        id: narrationToast.ts != null ? `narration-${narrationToast.ts}` : undefined,
        category: 'narration',
        title: 'Narration du prof',
        body: narrationToast.text,
        ts: narrationToast.ts,
      });
    }
  }, [narrationToast, pushNotification]);

  const activeChapter = useMemo(() => {
    if (gameState?.game?.chapter_id) {
      return chapters.find((c) => Number(c.id) === Number(gameState.game.chapter_id)) || null;
    }
    return chapters[0] || null;
  }, [chapters, gameState]);

  const effectiveGameState = useMemo(() => {
    if (!isGuest) return gameState;
    if (!guestChapter) return null;
    return {
      game: {
        biotope_markdown: guestChapter.biotope_markdown,
        biocenose_markdown: guestChapter.biocenose_markdown,
        chapter_biomes: guestChapter.biomes || [],
        chapter_plateau_number: guestChapter.plateau_number ?? 1,
      },
    };
  }, [isGuest, gameState, guestChapter]);

  // Callbacks stables vers la console du prof (audit §3.2 : des arrows inline
  // cassaient toute mémoïsation aval du composant lazy).
  const onConsoleGameStateChange = useCallback(
    (state) => {
      const vm = toGameViewModel(state);
      setGameState(vm);
      const nextId = vm?.game?.id ? Number(vm.game.id) : null;
      setActiveGameId((prevId) => {
        if (Number(prevId) !== Number(nextId)) {
          setSelectedTeamId(null);
        }
        return nextId;
      });
      reloadGameplaySettings();
    },
    [setGameState, setActiveGameId, setSelectedTeamId, reloadGameplaySettings],
  );
  const onConsoleReloadGame = useCallback(async () => {
    await reloadGame();
    await reloadGameplaySettings();
  }, [reloadGame, reloadGameplaySettings]);

  const quitGuestMode = useCallback(() => {
    markGuestQuit();
    logout();
    setGameState(null);
    setActiveGameId(null);
    setGlProfile(null);
    setShowProfile(false);
    setGlViewMode('native');
    setTab('world');
    setError('');
    // Setters issus de useGlGameRuntime : setters useState, références stables.
  }, [logout, markGuestQuit, setShowProfile, setGameState, setActiveGameId, setGlProfile]);

  const quitAccount = useGlLogout({
    clearLocalData: glConfig?.clearLocalDataOnLogout !== false,
    onLeave: () => {
      logout();
      oublierPartieOuverte();
      setGameState(null);
      setActiveGameId(null);
      setGlProfile(null);
      setShowProfile(false);
      setGlViewMode('native');
    },
  });

  // Les panneaux d'un compte se préchargent au repos, une fois l'écran affiché (lot allege-2).
  useGlPrechargeAuRepos(MORCEAUX_DU_COMPTE, !!session?.token && !isTeamSession && !isProjection);

  if (session?.token && isTeamSession) {
    return (
      <div className="gl-app gl-app--guest gl-app--team-session" style={glAppStyle}>
        <AppStatusSticky />
        <GLTeamSessionView
          auth={auth}
          token={token}
          modules={modules}
          onQuit={() => {
            logout();
            onOpenClassLink('');
          }}
          onEnded={(message) => {
            logout();
            onOpenClassLink(message || '');
          }}
        />
      </div>
    );
  }

  if (session?.token && isProjection) {
    return (
      <div className="gl-app gl-app--guest gl-app--projection" style={glAppStyle}>
        {/* Session invitée : le runtime ne charge pas `gameState` pour elle — la vue s'abonne
            elle-même aux évènements de la partie. */}
        <Suspense fallback={null}>
          <GLProjectionView
            gameId={Number(auth.projection.gameId)}
            token={token}
            modules={modules}
          />
        </Suspense>
      </div>
    );
  }

  // Borne sans session (entrée en cours, découverte fermée) : jamais le formulaire de connexion
  // devant le public — un écran neutre, qui se rouvre seul (M2, M3).
  if (!session?.token && demoMode.kiosk && !guestQuit) {
    return (
      <div className="gl-app gl-app--guest gl-app--kiosque" style={glAppStyle}>
        <main className="gl-auth auth-wrap">
          <div className="gl-auth-card" data-testid="gl-kiosque-attente">
            <p className="gl-hint" role="status">
              {demoNotice || 'Un instant, le voyage se prépare…'}
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!session?.token) {
    return (
      <div className="gl-app gl-app--guest" style={glAppStyle}>
        <AppStatusSticky />
        <GLAuthView
          notice={guestQuit ? '' : demoNotice}
          config={glConfig}
          oauthNotice={oauthNotice}
          onClassCode={() => onOpenClassLink('')}
          onLogin={(data) => {
            updateSession({ token: data.authToken, auth: data.auth });
            setTab(defaultTabForGlAuth(data?.auth));
            setError('');
            setOauthNotice(null);
          }}
        />
      </div>
    );
  }

  /**
   * Onglet du plateau. Le plateau est le même partout ; seule sa présentation change : épurée
   * (`tenir`) dans l'écran d'équipe en trois choses, classique sinon.
   */
  const ongletDuPlateau = () => {
    const plateau = (presentation) => (
      <GLMapView
        gameState={gameState}
        onMoveMascot={
          isMjMapControls
            ? moveMascotToMarker
            : canPlayerMoveMascot
              ? movePlayerMascotToMarker
              : undefined
        }
        onMoveMascotToPct={
          isMjMapControls
            ? moveMascotToPct
            : canPlayerMoveMascot
              ? movePlayerMascotToPct
              : undefined
        }
        onPlayerActionRequest={submitPlayerActionRequest}
        onSelectTeam={setSelectedTeamId}
        onOpenGlossaryTerm={openGlossaryPopover}
        glossaryLinkItems={glossaryLinkItems}
        onOpenLoreTerm={openLoreGlossaryPopover}
        loreGlossaryLinkItems={loreGlossaryLinkItems}
        loreCarnetEnabled={isModuleEnabled(modules, 'loreCarnetEnabled')}
        onQcmAnswered={reloadGame}
        canMoveMascot={canMoveMascotFree || canPlayerMoveMascot}
        boardMovement={boardMovement}
        onDiceRollResult={canDiceAdvancePath ? handleDiceRollAdvance : null}
        canRequestAction={canRequestAction}
        markerArrivalEnabled={markerArrivalEnabled}
        canSpellCast={canSpellCast}
        onLaunchSpell={() => openSpellCastWizard(null)}
        selectedTeamId={
          canPlayerMoveMascot && selectedTeamId == null ? Number(auth.teamId) : selectedTeamId
        }
        currentTeamId={currentTeamId}
        playerTeamId={auth?.teamId != null ? Number(auth.teamId) : null}
        mascotStateMachine={mascotStateMachine}
        kingdomZones={kingdomZones}
        brandThemeStyle={glBrandStyle}
        virtualDiceEnabled={virtualDiceEnabled}
        turnsEnabled={turnsEnabled}
        roundNumber={currentRoundNumber}
        canManageTurn={showStaffAdminUi && turnsEnabled}
        onNextTurn={startNextGameRoundFromMap}
        nextTurnBusy={mapNextTurnBusy}
        activeTeamRolled={turnsEnabled && activeTeamHasRolledDice}
        activeTeamName={activeDiceTeam?.name || null}
        canRollDice={canRollDiceThisRound}
        disableDiceReroll={turnsEnabled}
        onRecordDiceRoll={recordDiceRoll}
        feuilletZones={feuilletZones}
        feuilletZoneEditMode={feuilletZoneEditMode}
        feuilletZoneTraversalEnabled={gameplaySettings.feuilletZoneTraversalEnabled !== false}
        showPlateauMarkers={plateauMapVisibility.markersVisible}
        showPlateauZones={plateauMapVisibility.zonesVisible}
        showMarkerPathNumbers={plateauMapVisibility.markerNumbersVisible}
        boardFocus={boardFocusSettings}
        roster={gameState?.roster || []}
        vitalityEnabled={!!gameplaySettings.vitalityEnabled}
        vitalityByPlayerId={gameState?.vitality?.byPlayerId || null}
        playerId={
          auth?.userType === 'gl_player' && auth?.userId != null ? Number(auth.userId) : null
        }
        tenirLayers={tenirLayers}
        fouilleMode={chasse.fouilleMode}
        onFouille={chasse.fouiller}
        presentation={presentation}
        tableDeJeu={tableCompte.active}
        tourCourant={gameState?.tenir?.round?.number ?? null}
        // DEC-128 : sur l'écran de son équipe, l'élève voit son pion devant les autres.
        equipeMiseEnAvant={
          auth?.userType === 'gl_player' && auth?.teamId != null ? Number(auth.teamId) : null
        }
      />
    );
    const ouvrirPiste = (piste) =>
      handleNavigateFromImport(
        importTargetNav(piste?.type === 'fiche' ? 'species' : 'glossary', piste?.code),
      );
    const jeterUnSort = canSpellCast ? (code) => openSpellCastWizard(code || null) : null;
    // Écran d'équipe en trois choses : le plateau y est reçu, épuré.
    if (ecranEquipeEnTrois) {
      return (
        <GLTenirEcranEquipe
          gameState={gameState}
          tenir={gameState.tenir}
          teamId={auth.teamId}
          onReloadGame={reloadGame}
          onJeter={jeterUnSort}
          chasse={chasse}
          modules={modules}
          onOuvrirPiste={ouvrirPiste}
          token={token}
          board={plateau('tenir')}
          emplacementBandeau={bandeauDansLaBarre ? emplacementBandeau : null}
        />
      );
    }
    return (
      <>
        {plateau('standard')}
        {showsPlayerChrome && gameState?.game && auth?.teamId == null && (
          <section className="gl-panel">
            <h3>Rejoindre une équipe</h3>
            <p className="gl-hint" style={{ marginTop: 0 }}>
              Sélectionnez une équipe sur la carte, puis confirmez l’affectation.
            </p>
            <GLButton type="button" onClick={joinSelectedTeam}>
              Rejoindre l’équipe sélectionnée
            </GLButton>
          </section>
        )}
      </>
    );
  };

  // Le bouton « Comprendre le jeu » du dock (module d'aide) : aide de l'écran, monde, règles,
  // lexique, intro et visite d'Olu.
  // Pendant une question, rien n'est consultable : le bouton s'efface (décision I3).
  const helpDockVisible =
    isModuleEnabled(modules, 'helpEnabled') && surcoucheOuverte !== 'question';
  /*
   * « Comprendre le jeu » et la cloche. Sur l'écran d'un élève (compte, aperçu du staff,
   * découverte), ils montent dans la barre du haut, à droite, en icônes : plus aucun bouton
   * flottant ne se pose sur la carte du moment (`DEC-111`, lot compte-1). Le staff garde son
   * empilement flottant.
   */
  const commandesEnBarre = showsPlayerChrome;
  const cibleDeLAvis = (avis) =>
    resolveGlNotificationCible(avis.cible, {
      tabs,
      modules,
      options: navOptions,
      staff: showStaffAdminUi,
      tour: tourDuSac.ouvert,
      question: tourDuSac.question || surcoucheOuverte === 'question',
    });
  const ouvrirAvis = (avis, cible) => {
    notifications.markRead(avis.id);
    setEndroitDuSac(cible.tab === GL_SEUIL_TAB.id ? cible.endroit : null);
    navigateTab(cible.tab);
  };
  const cloche =
    isModuleEnabled(modules, 'notificationsEnabled') && !isGuest ? (
      <GLNotificationsCenter
        items={notifications.items}
        unreadCount={notifications.unreadCount}
        onMarkAllRead={notifications.markAllRead}
        onClear={notifications.clear}
        cibleDe={cibleDeLAvis}
        onOuvrir={ouvrirAvis}
      />
    ) : null;
  const aide = helpDockVisible ? (
    <GLHelpDock
      tab={tab}
      tabLabel={glTabLabel(tab)}
      isStaff={showStaffAdminUi}
      // « Mon journal » porte déjà son aide dans la page.
      aideDeLOnglet={tab !== 'my-journal'}
      // Pendant un tour ouvert, sur l'écran d'équipe : pas de visite guidée.
      visiteFermee={tourSurEcranEquipe}
      pages={comprendreSubTabs}
      onOuvrirPage={navigateTab}
      onRevoirIntro={isModuleEnabled(modules, 'introEnabled') ? () => setIntroRevue(true) : null}
    />
  ) : null;
  const commandesDeLaBarre =
    commandesEnBarre && (aide || cloche) ? (
      <>
        {aide}
        {cloche}
      </>
    ) : null;
  /*
   * Hors « Tenir à deux », les sortilèges du chapitre vivent dans « Mon sac » (ils ont quitté la
   * barre de l'élève avec « L'aventure ») : le bloc n'existe que si le chapitre en propose. En
   * « Tenir », « Mon sac » ne le monte pas (`DEC-108`) : le grimoire du chapitre est sur la
   * tablette de l'équipe, et le sac ne garde que les sorts qui se jouent d'ici.
   */
  const chapitreADesSorts =
    (gameState?.game?.chapter_spells || []).length > 0 ||
    !!String(gameState?.game?.sortileges_markdown || '').trim();
  const sortsDuChapitre = chapitreADesSorts ? (
    <GLSpellsView
      gameState={gameState}
      brandSlots={glBrand?.slots}
      onOpenSpell={openSpellPopover}
      canSpellCast={canSpellCast}
      onLaunchSpell={openSpellCastWizard}
      glossaryLinkItems={glossaryLinkItems}
      onOpenGlossaryTerm={openGlossaryPopover}
      headingLevel={3}
    />
  ) : null;

  return (
    <GlMapOverlaySettingsProvider>
      <GLMascotCatalogProvider token={isGuest ? null : token}>
        {/*
          Visite guidée : désactivée pour un invité (sa progression est éphémère, lui
          imposer un parcours à chaque passage serait une porte qui claque) et quand le
          module d'aide est éteint — l'aide et la visite s'allument ensemble.
          Exception : la vitrine parents, où OLU est précisément le guide attendu ; sa
          mémoire est à part et remise à zéro à chaque ouverture. Jamais sur une borne.
        */}
        <GLTourProvider
          tab={tab}
          isStaff={showStaffAdminUi}
          enabled={
            // Jamais sur une tablette d'équipe (session d'appareil, `DEC-111`) : quatre élèves
            // n'ont pas à se faire présenter Olu à chaque passage. Son écran ne monte d'ailleurs
            // pas ce fournisseur (`GLTeamSessionView`) ; la garde reste explicite ici.
            !isTeamSession &&
            (!isGuest || (guestDemoProfile === 'parents' && !kioskMode)) &&
            isModuleEnabled(modules, 'helpEnabled')
          }
          // Une fois par compte (`DEC-111`) : mémoire propre au compte ; la vitrine garde la sienne.
          storageKey={guestDemoProfile ? GL_DEMO_TOUR_SEEN_STORAGE_KEY : glTourStorageKeyFor(auth)}
          legacyStorageKey={guestDemoProfile ? null : GL_SEEN_STORAGE_KEY}
          paused={tourOuvertPourMoi || ecranEquipePleinEcran}
        >
          <div
            className={`gl-app${compactNav ? ' gl-app--has-bottom-nav' : ''}${isGuest ? ' gl-app--discovery' : ''}${kioskMode ? ' gl-app--kiosque' : ''}${ecranEquipePleinEcran ? ' gl-app--ecran-equipe' : ''}${tableCompte.active ? ` ${tableCompte.className}` : ''}`}
            style={tableCompte.style ? { ...glAppStyle, ...tableCompte.style } : glAppStyle}
            // Borne : aucun lien n'ouvre un onglet que la remise à zéro n'atteindrait pas (D5).
            onClickCapture={kioskMode ? retenirLienDeSortie : undefined}
            onAuxClickCapture={kioskMode ? retenirLienDeSortie : undefined}
          >
            <AppStatusSticky />
            {kioskMode && kioskAttract ? (
              <GLKioskAttractOverlay
                title={glConfig?.title}
                subtitle={glConfig?.subtitle}
                onStart={() => {
                  setKioskAttract(false);
                  setTab('discovery');
                }}
              />
            ) : null}
            <GLPasswordResetGate
              open={!isGuest && !isAdmin && auth?.passwordMustReset === true}
              onCompleted={() => {
                updateSession({ auth: { ...auth, passwordMustReset: false } });
              }}
            />
            <GLTopBar
              tabs={tabs}
              activeTab={navActiveTab}
              onTabChange={handleTabChange}
              auth={auth}
              platformTitle={glConfig?.title}
              platformSubtitle={glConfig?.subtitle}
              brandLogoUrl={glBrand?.logoUrl}
              playerMascotId={playerMascotId}
              vitalityEnabled={!!gameplaySettings.vitalityEnabled}
              playerHealthPoints={playerVitality?.health}
              playerPowerPoints={playerVitality?.power}
              gemmesSeules={monnaieUnique}
              playerPlume={!!gameState?.tenir?.plume}
              onOpenProfile={() => setShowProfile(true)}
              onOpenStats={
                showsPlayerChrome && !isGuest ? () => setShowPlayerStats(true) : undefined
              }
              canSwitchGlPlayerView={isStaff && !isGuest}
              glViewMode={glViewMode}
              onGlViewModeNative={() => {
                setGlViewMode('native');
                setTab(defaultTabForGlAuth(auth));
              }}
              onGlViewModePlayer={() => {
                setGlViewMode('player');
                setTab('maps');
              }}
              onLogout={isGuest ? quitGuestMode : quitAccount}
              isGuestMode={isGuest}
              showVersion={showStaffAdminUi}
              appVersion={appVersion}
              seance={modeSeance}
              table={tableCompte.active}
              actions={commandesDeLaBarre}
              emplacementBandeau={bandeauDansLaBarre ? setEmplacementBandeau : undefined}
            />

            {showsPlayerChrome && !isGuest && isModuleEnabled(modules, 'voyageurEnabled') ? (
              // Pendant un tour ouvert sur l'écran d'équipe, aucun toast de gain : les gains
              // paraissent quand le tour se termine (lot ecrans-8, surcouches).
              <GLVoyageurGainToast retenu={tourSurEcranEquipe} />
            ) : null}
            <GLAppBanners
              error={error}
              onDismissError={() => setError('')}
              isGuestMode={isGuest}
              onQuitGuest={quitGuestMode}
              onGuestLogin={quitGuestMode}
              guestDemoProfile={guestDemoProfile}
              kioskMode={kioskMode}
              kioskIdleSeconds={demoMode.idleSeconds}
              isStaffPlayerPreview={isStaffPlayerPreview}
              impersonationBanner={isImpersonating ? impersonationBanner : null}
              impersonatedDisplayName={auth?.displayName}
              onStopImpersonation={stopGlImpersonation}
              narrationText={narrationToast?.text}
              turnTeamLabel={
                turnToast ? turnToastTeam?.name || `équipe #${turnToast.teamId}` : null
              }
              roundLabel={roundToast ? `n°${roundToast.roundNumber}` : null}
              spellRejectedText={spellRejectedToast?.spellName || null}
              tourOuvertLabel={
                tourOuvertPourMoi && tab !== 'maps'
                  ? 'Ton équipe joue en ce moment : rejoins-la sur le chemin.'
                  : null
              }
              onGoToTour={() => navigateTab('maps')}
            />
            {/* « Mon profil » porte la même proposition : jamais les deux à la fois. */}
            {!showProfile &&
            installInviteAllowed({
              sansCompte: isGuest,
              demoDemandee: isGlDemoRequested(demoMode),
              profilCharge: !!glProfile || isStaff,
              activeGameId,
              game: gameState?.game,
            }) ? (
              <Suspense fallback={null}>
                <GLInstallInvite
                  installPromptRef={installPromptRef}
                  staff={isStaff && !isStaffPlayerPreview}
                />
              </Suspense>
            ) : null}

            <main className="gl-main" id="gl-main-content">
              {/* Titre de niveau 1 de la visite : les écrans commencent au niveau 2 (D11). */}
              {isGuest ? (
                <h1 className="fm-visually-hidden">{glConfig?.title || getBuildBrand().glName}</h1>
              ) : null}
              <div
                className="gl-main-inner fade-in"
                role="tabpanel"
                id={`${GL_TABPANEL_ID_PREFIX}-${navActiveTab}`}
                {...(tabs.some((current) => current.id === navActiveTab)
                  ? { 'aria-labelledby': `${GL_TAB_ID_PREFIX}-${navActiveTab}` }
                  : helpDockVisible
                    ? { 'aria-labelledby': GL_COMPRENDRE_BUTTON_ID }
                    : { 'aria-label': glTabLabel(tab) || GL_COMPRENDRE_LABEL })}
              >
                <Suspense
                  fallback={
                    <div
                      className="gl-tab-loading"
                      role="status"
                      aria-busy="true"
                      aria-label="Chargement"
                    />
                  }
                >
                  {ongletEnAttente ? (
                    <div
                      className="gl-tab-loading"
                      role="status"
                      aria-busy="true"
                      aria-label="Chargement"
                    />
                  ) : null}
                  {/* « Comprendre le jeu » : par le bouton du dock ; pour une session invitée,
                      c'est le contenu de son entrée « Le monde G&L ». */}
                  {navActiveTab === GL_MONDE_TAB.id && !ongletEnAttente ? (
                    <GLComprendrePages
                      activeSubTab={resolveGlSubTab(GL_MONDE_TAB.id, tab, modules, navOptions)}
                      onSubTabChange={navigateTab}
                      subTabs={comprendreSubTabs}
                      sansEmoji={tableCompte.active}
                      auth={auth}
                      brandSlots={glBrand?.slots}
                      glossaryLinkItems={glossaryLinkItems}
                      onNavigateTab={navigateTab}
                      onOpenGlossaryTerm={openGlossaryPopover}
                      loreGlossaryFocusCode={loreGlossaryFocusCode}
                      loreGlossaryPopoverCode={loreGlossaryPopoverCode}
                      onOpenLoreGlossaryPopover={openLoreGlossaryPopover}
                      onLoreGlossaryFocusHandled={clearLoreGlossaryFocus}
                    />
                  ) : null}
                  {tab === 'discovery' && isGuest ? (
                    <GLGuestDemoBoard
                      onExitGuest={quitGuestMode}
                      brandThemeStyle={glBrandStyle}
                      plateauServi={guestPlateau}
                      demoProfile={guestDemoProfile}
                      kioskMode={kioskMode}
                      onRestart={() => window.location.reload()}
                      onNavigate={navigateTab}
                      modules={modules}
                      onClassCode={
                        kioskMode
                          ? null
                          : () => {
                              quitGuestMode();
                              onOpenClassLink('');
                            }
                      }
                    />
                  ) : null}
                  {tab === 'parents' && guestDemoProfile === 'parents' ? (
                    <GLParentsDemoView
                      onNavigate={navigateTab}
                      biomeSlugs={chapterBiomeSlugs}
                      modules={modules}
                      kioskMode={kioskMode}
                    />
                  ) : null}
                  {tab === 'seuil' && isModuleEnabled(modules, 'voyageurEnabled') && (
                    <GLSeuilView
                      onNavigateTab={navigateTab}
                      endroit={endroitDuSac}
                      onEndroitAtteint={oublierEndroitDuSac}
                      modules={modules}
                      sortsDuChapitre={sortsDuChapitre}
                      // Une ligne, pas la liste (`DEC-108`) : elle mène à « Le carnet ».
                      pagesDeLaCaravane={
                        tenirChasseEnabled && chasse.carnet
                          ? { tenues: chasse.carnet.tenues, total: chasse.carnet.total }
                          : null
                      }
                      onLancerSort={canSpellCast ? openSpellCastWizard : null}
                      tour={tourDuSac}
                      plateau={plateauTable}
                      bourse={
                        playerVitality
                          ? {
                              gemmes: playerVitality.power,
                              coeurs: playerVitality.health,
                              gemmesSeules: monnaieUnique,
                            }
                          : null
                      }
                    />
                  )}
                  {tab === 'maps' ? (
                    showStaffAdminUi && !gameState?.game ? (
                      <GLCheminSansPartie
                        chargement={!!activeGameId && !error}
                        onOuvrirLaConsole={() => navigateTab(GL_MJ_TAB.id)}
                      />
                    ) : (
                      ongletDuPlateau()
                    )
                  ) : null}
                  {navActiveTab === GL_CARNET_TAB.id && !ongletEnAttente ? (
                    <GLCarnetView
                      activeSubTab={resolveGlSubTab(GL_CARNET_TAB.id, tab, modules, navOptions)}
                      onSubTabChange={navigateTab}
                      subTabs={carnetSubTabs}
                      sansEmoji={tableCompte.active}
                      gameState={gameState}
                      chasse={chasse}
                      peutLire={!!gameState?.tenir?.permissions?.lire}
                      equipe={
                        (gameState?.teams || []).find(
                          (t) => auth?.teamId != null && Number(t.id) === Number(auth.teamId),
                        ) || null
                      }
                      glossaryLinkItems={glossaryLinkItems}
                      onOpenGlossaryTerm={openGlossaryPopover}
                      feuilletFocusCode={feuilletFocusCode}
                      onFeuilletFocusHandled={clearFeuilletFocus}
                      isMj={showStaffAdminUi}
                    />
                  ) : null}
                  {navActiveTab === GL_NATURE_TAB.id ? (
                    <GLNatureView
                      activeSubTab={resolveGlSubTab(GL_NATURE_TAB.id, tab, modules, navOptions)}
                      onSubTabChange={navigateTab}
                      sansEmoji={tableCompte.active}
                      gameState={effectiveGameState}
                      glossaryLinkItems={glossaryLinkItems}
                      onOpenGlossaryTerm={openGlossaryPopover}
                      glossaryFocusCode={glossaryFocusCode}
                      glossaryPopoverCode={glossaryPopoverCode}
                      onGlossaryFocusHandled={clearGlossaryFocus}
                      ecosystemFocusSlug={ecosystemFocusSlug}
                      onEcosystemFocusHandled={clearEcosystemFocus}
                      speciesFocusCode={speciesFocusCode}
                      onSpeciesFocusHandled={clearSpeciesFocus}
                      enEquipe={isTeamSession}
                      learningProgress={isGuest ? null : learningProgress}
                      loreCarnetEnabled={
                        auth?.userType === 'gl_player' &&
                        isModuleEnabled(modules, 'loreCarnetEnabled')
                      }
                      canManageContent={showStaffAdminUi}
                    />
                  ) : null}
                  {navActiveTab === GL_CARAVANE_TAB.id && !ongletEnAttente ? (
                    <GLCaravaneView
                      activeSubTab={resolveGlSubTab(GL_CARAVANE_TAB.id, tab, modules, navOptions)}
                      onSubTabChange={navigateTab}
                      subTabs={caravaneSubTabs}
                      sansEmoji={tableCompte.active}
                      gameState={gameState}
                      heartsTradable={!monnaieUnique && !!gameplaySettings.marketHeartsEnabled}
                      gemmesSeules={monnaieUnique}
                      includeMarket={showsPlayerChrome}
                      canModerateForum={showStaffAdminUi}
                      auth={auth}
                      token={token}
                      classId={auth?.classId ?? glProfile?.class_id}
                      playerId={auth?.userId}
                      selfHealthPoints={glProfile?.health_points}
                      selfPowerPoints={glProfile?.power_points}
                      onTradeCompleted={reloadProfile}
                      onNavigateFromJournal={handleNavigateFromImport}
                    />
                  ) : null}
                  {/* « Administrer » : ce qui se règle hors séance, sous une seule entrée. */}
                  {navActiveTab === GL_ADMIN_TAB.id && showStaffAdminUi ? (
                    <>
                      <GLSousOnglets
                        groupe={GL_ADMIN_TAB.id}
                        label={GL_ADMIN_TAB.label}
                        subTabs={GL_ADMIN_EXTRA_TABS}
                        activeSubTab={tab}
                        onSubTabChange={navigateTab}
                      />
                      <div {...panneauDeSousOnglet(GL_ADMIN_TAB.id, tab)}>
                        {tab === 'contents' && (
                          <GLContentsAdminView
                            auth={auth}
                            onNavigateTab={navigateTab}
                            glossaryLinkItems={glossaryLinkItems}
                            loreGlossaryLinkItems={loreGlossaryLinkItems}
                            onOpenGlossaryTerm={openGlossaryPopover}
                            onOpenLoreTerm={openLoreGlossaryPopover}
                          />
                        )}
                        {tab === 'users' && (
                          <GLUsersAdminView
                            auth={auth}
                            onImpersonationApplied={applyGlImpersonation}
                            onClassesChange={reloadClasses}
                          />
                        )}
                        {tab === 'mascots' && (
                          <GLMascotsAdminView gameState={gameState} onReloadGame={reloadGame} />
                        )}
                        {tab === 'settings' && <GLSettingsView />}
                      </div>
                    </>
                  ) : null}
                  {/* Vues que le prof garde en onglet (retirées de la barre d'un élève). */}
                  {tab === 'stats' && showStaffAdminUi && (
                    <GLStatsView
                      mode="class"
                      classes={classes}
                      auth={auth}
                      vitalityEnabled={!!gameplaySettings.vitalityEnabled}
                      gemmesSeules={monnaieUnique}
                      modules={modules}
                    />
                  )}
                  {tab === 'spells' && showStaffAdminUi && (
                    <GLSpellsView
                      gameState={gameState}
                      brandSlots={glBrand?.slots}
                      onOpenSpell={openSpellPopover}
                      canSpellCast={canSpellCast}
                      onLaunchSpell={openSpellCastWizard}
                      glossaryLinkItems={glossaryLinkItems}
                      onOpenGlossaryTerm={openGlossaryPopover}
                    />
                  )}
                  {tab === 'mj' && showStaffAdminUi && (
                    <GLGameMasterConsole
                      chapters={chapters}
                      classes={classes}
                      gameState={gameState}
                      gameplaySettings={gameplaySettings}
                      selectedTeamId={selectedTeamId}
                      onSelectTeam={setSelectedTeamId}
                      canImpersonate={canGlStaffImpersonate(auth)}
                      onImpersonationApplied={applyGlImpersonation}
                      onGameStateChange={onConsoleGameStateChange}
                      onReloadGame={onConsoleReloadGame}
                      canSpellCast={canSpellCast}
                      onLaunchSpell={openSpellCastWizard}
                    />
                  )}
                  {tab === 'journal' &&
                    showStaffAdminUi &&
                    isModuleEnabled(modules, 'journalEnabled') && (
                      <GLJournalView
                        gameId={activeGameId}
                        token={token}
                        canEmit={showStaffAdminUi}
                        defaultTeamId={selectedTeamId}
                        narrationEnabled={!!gameplaySettings.narrationEnabled}
                      />
                    )}
                </Suspense>
              </div>
            </main>
            {showStaffAdminUi ? (
              <footer className="gl-app-footer" aria-label="Version de l’application">
                Version {appVersion != null ? appVersion : '…'}
              </footer>
            ) : null}
            <GLMonteQuandOuvert ouvert={!isGuest && showProfile}>
              <GLProfileModal
                open={!isGuest && showProfile}
                onClose={() => setShowProfile(false)}
                auth={auth}
                profile={glProfile}
                config={glConfig}
                installPromptRef={installPromptRef}
                staff={isStaff && !isStaffPlayerPreview}
                onReloadProfile={reloadProfile}
                onOpenStats={
                  showsPlayerChrome
                    ? () => {
                        setShowProfile(false);
                        setShowPlayerStats(true);
                      }
                    : null
                }
                onSessionUpdated={(payload) => {
                  if (payload?.authToken || payload?.auth) {
                    updateSession({
                      token: payload?.authToken || token,
                      auth: payload?.auth || auth,
                    });
                  }
                  if (payload?.profile) setGlProfile(payload.profile);
                }}
              />
            </GLMonteQuandOuvert>
            {showPlayerStats && showsPlayerChrome ? (
              <DialogShell
                open={showPlayerStats}
                onClose={() => setShowPlayerStats(false)}
                overlayClassName="fm-modal-overlay gl-stats-modal-overlay"
                dialogClassName="fm-modal-panel gl-stats-modal-panel animate-pop fm-modal-panel--scroll-body"
                ariaLabel="Ma bourse et mes progrès"
              >
                <Suspense fallback={null}>
                  <GLStatsView
                    gemmesSeules={monnaieUnique}
                    mode="self"
                    auth={auth}
                    vitalityEnabled={!!gameplaySettings.vitalityEnabled}
                    modules={modules}
                    compact
                    onClose={() => setShowPlayerStats(false)}
                  />
                </Suspense>
              </DialogShell>
            ) : null}
            <GLMonteQuandOuvert ouvert={!!glossaryPopoverCode}>
              <GLGlossaryPopover
                open={!!glossaryPopoverCode}
                glossaryCode={glossaryPopoverCode}
                biomeSlugs={chapterBiomeSlugs}
                onClose={closeGlossaryPopover}
                onOpenFullGlossary={openGlossaryFullTab}
                showFullGlossaryLink={tab !== 'glossary'}
                learningProgress={isGuest ? null : learningProgress}
                glossaryLinkItems={glossaryLinkItems}
              />
            </GLMonteQuandOuvert>
            <GLMonteQuandOuvert ouvert={!!loreGlossaryPopoverCode}>
              <GLLoreGlossaryPopover
                open={!!loreGlossaryPopoverCode}
                loreCode={loreGlossaryPopoverCode}
                onClose={closeLoreGlossaryPopover}
                onOpenFullGlossary={openLoreGlossaryFullTab}
                isStaff={showStaffAdminUi}
              />
            </GLMonteQuandOuvert>
            <GLMonteQuandOuvert ouvert={!!spellPopoverCode}>
              <GLSpellPopover
                open={!!spellPopoverCode}
                spellCode={spellPopoverCode}
                onClose={closeSpellPopover}
                canLaunch={canSpellCast}
                onLaunchSpell={() => openSpellCastWizard(spellPopoverCode)}
                chapterSpells={gameState?.game?.chapter_spells}
              />
            </GLMonteQuandOuvert>
            <GLMonteQuandOuvert ouvert={!!spellCastResult}>
              <GLSpellCastResultPopover
                open={!!spellCastResult}
                result={spellCastResult}
                onClose={() => setSpellCastResult(null)}
              />
            </GLMonteQuandOuvert>
            <GLMonteQuandOuvert ouvert={spellCastOpen}>
              <GLSpellCastWizard
                open={spellCastOpen}
                onClose={() => {
                  setSpellCastOpen(false);
                  setSpellCastInitialCode(null);
                  // Plusieurs appareils par équipe (M13) : fermer l'assistant rend la main.
                  if (gameState?.tenir?.enabled && gameState?.game?.id && !isAdmin) {
                    apiGL(`/api/gl/games/${gameState.game.id}/tenir/main/rendre`, 'POST', {}).catch(
                      () => {},
                    );
                  }
                }}
                spellCode={spellCastInitialCode}
                teams={gameState?.teams || []}
                gameId={gameState?.game?.id}
                playerId={auth?.userId != null ? Number(auth.userId) : null}
                playerTeamId={auth?.teamId != null ? Number(auth.teamId) : null}
                currentTeamId={currentTeamId}
                contributionMode={gameplaySettings.spellCastContributionMode || 'self_only'}
                teamScope={gameplaySettings.spellCastTeamScope || 'own_team'}
                isStaff={showStaffAdminUi}
                spellCast={spellCast}
                roster={gameState?.roster || []}
                pagesPalies={(chasse.carnet?.pages || []).filter((p) => p.etat === 'palie')}
                chapterSpells={gameState?.game?.chapter_spells || []}
                onPickSpell={(code) => setSpellCastInitialCode(code)}
              />
            </GLMonteQuandOuvert>
            {/*
             * Staff : les commandes flottantes du coin bas-droit tiennent dans **un seul**
             * empilement (ordre et espacement par le flex, `src/shared/styles/floating-dock.css`),
             * la cloche au plus près du pouce, « Comprendre le jeu » au-dessus. L'écran d'un élève
             * les porte dans sa barre du haut (`commandesDeLaBarre`).
             */}
            {commandesEnBarre ? null : (
              <FloatingDock label="Commandes rapides">
                {cloche}
                {aide}
              </FloatingDock>
            )}
            <GLMonteQuandOuvert ouvert={introRevue}>
              <GLIntroOverlay open={introRevue} onComplete={() => setIntroRevue(false)} />
            </GLMonteQuandOuvert>
          </div>
        </GLTourProvider>
      </GLMascotCatalogProvider>
    </GlMapOverlaySettingsProvider>
  );
}
