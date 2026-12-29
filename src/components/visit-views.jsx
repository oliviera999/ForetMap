import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { api, AccountDeletedError, withAppBase } from '../services/api';
import { MARKER_EMOJIS, parseEmojiListSetting } from '../constants/emojis';
import { getRoleTerms } from '../utils/n3-terminology';
import { useHelp } from '../hooks/useHelp';
import { HelpPanel } from './HelpPanel';
import {
  resolveHelpChrome,
  resolveHelpPanelSection,
  resolveHelpQuickTip,
} from '../utils/helpResolve';
import { getContentText } from '../utils/content';
import { resolveMapOverlayCssVariables } from '../shared/mapOverlayTypography';
import { useMapOverlayTextSizePreference } from '../shared/hooks/useMapOverlayTextSizePreference.js';
import { MAP_OVERLAY_REFERENCE_BOARD_HEIGHT_PX } from '../shared/mapOverlayScale.js';
import { fetchTutorialReadIds } from './TutorialReadAcknowledge';
import {
  TutorialPreviewModal,
  tutorialPreviewPayload,
  tutorialPreviewCanEmbed,
} from './TutorialPreviewModal';
import { buildMapImageCandidates } from '../utils/mapImageCandidates';
import { rememberLastViewedMapId } from '../utils/lastViewedMap.js';
import { visitZoneCentroidPct } from '../utils/visitMapGeometry.js';
import { VisitDetailPanel } from './visit/VisitDetailPanel.jsx';
import { VisitTutorialsSection } from './visit/VisitTutorialsSection.jsx';
import { VisitMapChrome } from './visit/VisitMapChrome.jsx';
import { VisitProfToolsPanel } from './visit/VisitProfToolsPanel.jsx';
import { useFitToViewportHeight } from '../shared/hooks/useFitToViewportHeight.js';
import { VisitMapStage } from './visit/VisitMapStage.jsx';
import { VisitDrawZonePreview } from './VisitDrawZonePreview.jsx';
import { MapRoutePicker } from '../shared/map-routes/MapRoutePicker.jsx';
import { MapRouteBar } from '../shared/map-routes/MapRouteBar.jsx';
import { useMapRouteMode } from '../shared/map-routes/useMapRouteMode.js';
import { MAP_GUIDE_BAR_FOCUS_INSET_PX, MapGuideBar } from '../shared/map-guide/MapGuideBar.jsx';
import { useMapGuidance } from '../shared/map-guide/useMapGuidance.js';
import { mapPlaceKey } from '../shared/map-guide/mapGuidePlace.js';
import {
  buildStageRoute,
  mapRouteResumeStorageKey,
  placesFromZonesAndMarkers,
  routeEntryFocusPct,
} from '../shared/map-routes/mapRouteSteps.js';
import { resolveRouteSettings } from '../shared/map-routes/routeSettings.js';
import { resolvePlaceFocusSettings } from '../shared/pct-map/placeFocusSettings.js';
import { usePlaceFocusSequence } from '../shared/pct-map/usePlaceFocusSequence.js';
import { usePlaceFocusFx } from '../shared/pct-map/usePlaceFocusFx.js';
import { distanceMetersBetweenPct, formatDistanceFr } from '../shared/pct-map/positionGeometry.js';
import {
  shouldShowVisitMapMascot as computeShowVisitMapMascot,
  getVisitMascotVisibilityReason,
} from '../utils/visitMascotVisibility.js';
import {
  computeVisitMascotFocusPoints,
  prepareVisitDetailFocusInsets,
} from '../utils/visitPlaceFocusFraming.js';
import { useMapPosition } from '../shared/pct-map/useMapPosition.js';
import { useHeadingUpPreference } from '../shared/pct-map/useHeadingUpPreference.js';
import { useScaleCompassPreference } from '../shared/pct-map/useScaleCompassPreference.js';
import { useMapFullscreen } from '../shared/hooks/useMapFullscreen.js';
import { usePrefersReducedMotion } from '../shared/hooks/usePrefersReducedMotion.js';
import { useMediaQuery } from '../shared/hooks/useMediaQuery.js';
import { MEDIA } from '../shared/breakpoints.js';
import { MapFullscreenShell } from '../shared/components/MapFullscreenShell.jsx';
import { VisitMapMascot } from './VisitMapMascot.jsx';
import { buildPlaceIndex, searchPlaces } from '../shared/search/placeSearch.js';
import { countPlacesByCategory, filterPlacesByCategories } from '../plan/utils/planPlaces.js';
import { parseCategoryIdsSetting } from '../utils/categoryIdsSetting.js';
import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { useSession } from '../contexts/SessionContext.jsx';
import { DataProvider, useData } from '../contexts/DataContext.jsx';
import { useGlossaryLinkIndex } from '../hooks/useGlossaryLinkIndex.js';
import { useVisitPlantCatalog } from '../hooks/useVisitPlantCatalog.js';

import { VISIT_MASCOT_INTERACTION_EVENT } from '../utils/visitMascotInteractionEvents.js';
import {
  computeVisitCartographyProgress,
  buildVisitNetworkStatusLabel,
} from '../utils/visitViewStatus.js';
import { useVisitContent } from '../hooks/useVisitContent.js';
import { useVisitSeenSync } from '../hooks/useVisitSeenSync.js';
import { useVisitMapMascotController } from '../hooks/useVisitMapMascotController.js';
// Import direct (même défaut useOverlayHistory=false que l'ancien wrapper Lightbox
// de map-views) : évite de tirer tout le graphe carte dans le chunk visite.
import { ImageLightbox } from '../shared/components/ImageLightbox.jsx';
import {
  safeLocalStorageGetItem,
  safeLocalStorageSetItem,
} from '../shared/platform/browserStorage.js';
import { lazyScreen } from '../shared/lazyScreen.jsx';
import { useAppDialogs } from '../shared/components/AppDialogsProvider.jsx';
import { IconVisit } from '../shared/icons.jsx';

/**
 * Fiche rapide d'un terme du glossaire et fiche espèce : chargées à la demande.
 *
 * En visite **connectée**, l'application monte déjà ces deux surfaces à sa racine
 * (`App.jsx`) et la visite ne fait que remonter l'intention (`onOpenGlossaryTerm`,
 * `onOpenPlantCatalogPreview`). En visite **invitée**, cette racine n'existe pas : la vue
 * les monte elle-même, sans alourdir le chunk visite de ceux qui n'ouvrent aucune fiche.
 */
const GlossaryPopoverLazy = lazyScreen(() =>
  import('./pedago/GlossaryPopover.jsx').then((m) => ({ default: m.GlossaryPopover })),
);
const PlantCatalogPreviewModalLazy = lazyScreen(() =>
  import('./biodiv/PlantCatalogPreview.jsx').then((m) => ({
    default: m.PlantCatalogPreviewModal,
  })),
);

/**
 * Zoom de mise au point de la Visite plafonné (U6) : la zone ET ses voisines restent visibles,
 * on garde le repère en refermant la fiche. Le réglage `ui.place_focus.max_zoom_percent`
 * (4× par défaut) vaut pour la carte de travail ; la Visite ne dépasse pas 2×.
 */
const VISIT_PLACE_FOCUS_MAX_ZOOM = 2;

/**
 * Les identifiants cochés couvrent-ils toutes les catégories de la carte ? (puces U9)
 * @param {string[]} ids
 * @param {Array<{ id: string|number }>} catalog
 */
function coversAllCategories(ids, catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  if (list.length === 0) return false;
  const set = new Set((ids || []).map(String));
  return list.every((c) => set.has(String(c.id)));
}

function VisitViewImpl({
  student = null,
  isTeacher = false,
  onForceLogout,
  initialMapId = 'foret',
  availableTutorials = [],
  onBackToAuth,
  /** Prof : ouvre l’onglet dédié « Packs mascotte » dans l’app principale. */
  onOpenMascotPackStudioTab,
  /** Carte source : mêmes IDs que la visite — pour biodiversité / tutos comme en mode carte. */
  mapZones = [],
  mapMarkers = [],
  /** Catalogue tutoriels (liens lieu + missions), distinct de la sélection `visit_tutorials`. */
  catalogTutorials = [],
  onOpenPlantCatalogPreview = null,
  /** Fiche rapide du glossaire montée par l'app (absente en visite invitée). */
  onOpenGlossaryTerm = null,
  profileVisitMascotId = null,
  onPersistVisitMascotId = null,
  requireGuestMascotChoice = false,
  onGuestMascotChoiceDone = null,
  /** Mode borne (`?kiosque=1`) : pas d'invitation à continuer avec un compte. */
  borne = false,
}) {
  const publicSettings = usePublicSettings();
  const { prompt, notify } = useAppDialogs();
  const { isN3Affiliated = false, canParticipateContextComments = true } = useSession();
  const { tasks = [], plants: contextPlants = [] } = useData();
  /** Catalogue biodiversité : contexte de données, ou route publique en visite invitée. */
  const { plants, ensurePlantCatalog } = useVisitPlantCatalog(contextPlants);
  const contextCommentsEnabled = publicSettings?.modules?.context_comments_enabled !== false;
  const configuredLocationEmojis = String(
    publicSettings?.ui?.map?.location_emojis || publicSettings?.map?.location_emojis || '',
  );
  const markerEmojis = useMemo(
    () => parseEmojiListSetting(configuredLocationEmojis, MARKER_EMOJIS),
    [configuredLocationEmojis],
  );
  const roleTerms = getRoleTerms(isN3Affiliated);
  const visitTitle = getContentText(publicSettings, 'visit.title', '🧭 Visite de la carte');
  const helpChrome = resolveHelpChrome(publicSettings);
  const helpHintPrefix = helpChrome.hintPrefix;
  const helpPanelTitlePrefix = helpChrome.panelTitlePrefix;
  const helpPanelCloseCta = helpChrome.panelCloseCta;
  const helpPanelDismissCta = helpChrome.panelDismissCta;
  const visitQuickTip = resolveHelpQuickTip('visit', publicSettings);
  const helpVisit = resolveHelpPanelSection('visit', publicSettings);
  const visitEmptySelection = getContentText(
    publicSettings,
    'visit.empty_selection',
    'Sélectionne une zone ou un repère pour afficher les détails.',
  );
  const visitTutorialsTitle = getContentText(
    publicSettings,
    'visit.tutorials_title',
    '📘 Tutoriels de la visite',
  );
  const visitTutorialsEmpty = getContentText(
    publicSettings,
    'visit.tutorials_empty',
    'Aucun tutoriel sélectionné pour le moment.',
  );
  const [mapId, setMapId] = useState(() => String(initialMapId || '').trim());
  /** Pont vers useVisitSeenSync (appelé plus bas) : loadData transmet la progression brute via cette ref. */
  const applyServerProgressRef = useRef(null);
  const onVisitProgressLoaded = useCallback((progressBody) => {
    applyServerProgressRef.current?.(progressBody);
  }, []);
  const {
    maps,
    content,
    loading,
    initialLoading,
    loadData,
    selected,
    setSelected,
    selectedType,
    setSelectedType,
  } = useVisitContent({
    mapId,
    setMapId,
    onForceLogout,
    onProgressLoaded: onVisitProgressLoaded,
  });
  /** Fiche glossaire / fiche espèce ouvertes par la visite elle-même (mode invité). */
  const [guestGlossaryCode, setGuestGlossaryCode] = useState(null);
  const [guestPlantPreview, setGuestPlantPreview] = useState(null);

  /**
   * Termes du glossaire hyperliés dans les textes du lieu ouvert. L'index n'est demandé
   * qu'à la première ouverture d'un lieu (une requête par session, mémoïsée) : une carte
   * seulement survolée ne le charge pas.
   */
  const glossaryItems = useGlossaryLinkIndex({ enabled: !!selected });

  /** Ouverture d'un terme : remontée à l'app si elle porte la fiche, sinon fiche locale. */
  const openGlossaryTermFromVisit = useCallback(
    (code) => {
      const next = String(code || '').trim();
      if (!next) return;
      if (onOpenGlossaryTerm) onOpenGlossaryTerm(next);
      else setGuestGlossaryCode(next);
    },
    [onOpenGlossaryTerm],
  );

  /** Ouverture d'une fiche espèce : idem — modale de l'app, ou modale locale en invité. */
  const openPlantFromVisit = useCallback(
    (plantId) => {
      if (onOpenPlantCatalogPreview) {
        onOpenPlantCatalogPreview(plantId);
        return;
      }
      const id = Number(plantId);
      if (!Number.isFinite(id) || id <= 0) return;
      const plant = (plants || []).find((p) => Number(p.id) === id);
      if (plant) setGuestPlantPreview(plant);
    },
    [onOpenPlantCatalogPreview, plants],
  );

  /** Le lieu ouvert porte des espèces : le catalogue devient nécessaire (invité). */
  const selectedHasSpecies = !!(
    selected &&
    ((Array.isArray(selected.species) && selected.species.length > 0) ||
      (Array.isArray(selected.living_beings_list) && selected.living_beings_list.length > 0))
  );
  useEffect(() => {
    if (selectedHasSpecies) ensurePlantCatalog();
  }, [selectedHasSpecies, ensurePlantCatalog]);

  /**
   * Données lues par la fiche espèce locale : zones et repères **du contenu de visite**
   * (ils portent `living_beings_list` et leur géométrie), pour que le bloc « Sur la carte »
   * de la fiche fonctionne aussi sans session.
   */
  const guestPlantPreviewData = useMemo(
    () => ({
      zones: content.zones || [],
      markers: content.markers || [],
      plants,
      // Espèces du site (définition commune : registre, zones, repères) : la fiche dit si
      // l'espèce est présente sur cette carte, et par où, sans nouvelle requête.
      activeMapId: content.map_id || mapId || null,
      mapSpeciesPresence: Array.isArray(content.site_species) ? content.site_species : null,
    }),
    [content.zones, content.markers, content.map_id, content.site_species, mapId, plants],
  );

  /** Premier tutoriel « visite » ouvrable en modale (ordre API / sélection prof). */
  const visitPresentationTutorial = useMemo(() => {
    const list = content.tutorials || [];
    for (const t of list) {
      if (tutorialPreviewCanEmbed(t)) return t;
    }
    return null;
  }, [content.tutorials]);
  const [tutorialReadIds, setTutorialReadIds] = useState(() => new Set());
  const [visitTutorialPreview, setVisitTutorialPreview] = useState(null);
  const [visitMediaLightbox, setVisitMediaLightbox] = useState(null);
  const [mode, setMode] = useState('view');
  const [drawPoints, setDrawPoints] = useState([]);
  const [creating, setCreating] = useState(false);
  const {
    percent: mapTextSizePercent,
    label: mapTextSizeLabel,
    cycle: cycleMapTextSize,
  } = useMapOverlayTextSizePreference();
  const prefersReducedMotion = usePrefersReducedMotion();
  const {
    isHelpEnabled,
    showContextHints,
    pulseUnseenPanels,
    hasSeenSection,
    markSectionSeen,
    trackPanelOpen,
    trackPanelDismiss,
  } = useHelp({ publicSettings, isTeacher });
  const isGuestPublicVisit = !student && typeof onBackToAuth === 'function';

  /**
   * Plus de fenêtre bloquante pour choisir la mascotte (audit UI/UX du 19/11/2026, U4) : le
   * guide par défaut (`ui.visit.mascot.default_id`) est présélectionné et la carte s'affiche
   * tout de suite ; le choix reste dans la barre (« Choisir la mascotte affichée sur le
   * plan »). L'étape « choix confirmé » est validée d'emblée, ce qui laisse la visite
   * découverte démarrer comme avant après l'ancienne fenêtre.
   */
  useEffect(() => {
    if (isGuestPublicVisit && requireGuestMascotChoice) onGuestMascotChoiceDone?.();
  }, [isGuestPublicVisit, requireGuestMascotChoice, onGuestMascotChoiceDone]);

  const VISIT_IMMERSION_LS_KEY = 'foretmap_visit_immersion';
  const VISIT_TEACHER_PREVIEW_LS_KEY = 'foretmap_visit_teacher_preview_student';
  const VISIT_COMFORTABLE_READING_LS_KEY = 'foretmap_visit_comfortable_reading';

  const {
    mapFullscreen: visitImmersion,
    setMapFullscreen: setVisitImmersion,
    toggleMapFullscreen: toggleVisitImmersion,
  } = useMapFullscreen({
    persistKey: VISIT_IMMERSION_LS_KEY,
    escapeBlocked: Boolean(selected || visitMediaLightbox || visitTutorialPreview),
  });
  const [teacherPreviewAsStudent, setTeacherPreviewAsStudent] = useState(() => {
    if (!isTeacher) return false;
    return safeLocalStorageGetItem(VISIT_TEACHER_PREVIEW_LS_KEY, null) === '1';
  });
  const [comfortableReading, setComfortableReading] = useState(() => {
    return safeLocalStorageGetItem(VISIT_COMFORTABLE_READING_LS_KEY, null) === '1';
  });

  useEffect(() => {
    if (!isTeacher) setTeacherPreviewAsStudent(false);
  }, [isTeacher]);

  useEffect(() => {
    if (!isTeacher) return;
    safeLocalStorageSetItem(VISIT_TEACHER_PREVIEW_LS_KEY, teacherPreviewAsStudent ? '1' : '0');
  }, [isTeacher, teacherPreviewAsStudent]);

  useEffect(() => {
    safeLocalStorageSetItem(VISIT_COMFORTABLE_READING_LS_KEY, comfortableReading ? '1' : '0');
  }, [comfortableReading]);

  /** Tutoriels sous la carte : réservés au prof en édition (pas invité, pas élève, pas aperçu élève). */
  const showVisitMapTutorialsSection = isTeacher && !teacherPreviewAsStudent;
  /** Progression : atténuation + donut + « Marquer comme vu » ; pas de libellés « À découvrir » sur le plan. */
  const showVisitSeenStatus = true;

  useEffect(() => {
    const next = String(initialMapId || '').trim();
    if (!next) return;
    setMapId((prev) => (prev === next ? prev : next));
  }, [initialMapId]);

  /**
   * Plan choisi **par l'utilisateur** dans le sélecteur de la visite : mémorisé sur
   * l'appareil comme un choix fait depuis la carte, pour être rouvert à la
   * reconnexion (`src/utils/lastViewedMap.js`). Le repli automatique de
   * `useVisitContent` (plan demandé absent) passe par `setMapId` et n'écrit rien.
   */
  const handleSelectMapId = useCallback((nextMapId) => {
    const next = String(nextMapId || '').trim();
    if (!next) return;
    rememberLastViewedMapId(next);
    setMapId((prev) => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const ids = await fetchTutorialReadIds();
      if (!cancelled) setTutorialReadIds(new Set(ids));
    };
    load();
    if (typeof window !== 'undefined') {
      window.addEventListener('foretmap_session_changed', load);
      return () => {
        cancelled = true;
        window.removeEventListener('foretmap_session_changed', load);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [content.tutorials]);

  const currentMap = useMemo(() => maps.find((m) => m.id === mapId), [maps, mapId]);
  const visitMapImageCandidates = useMemo(() => buildMapImageCandidates(currentMap), [currentMap]);
  const [visitMapImageIdx, setVisitMapImageIdx] = useState(0);
  useEffect(() => {
    setVisitMapImageIdx(0);
  }, [mapId, currentMap?.map_image_url]);
  const visitMapImageSrc =
    visitMapImageCandidates[Math.min(visitMapImageIdx, visitMapImageCandidates.length - 1)];
  const canPanAndZoom = mode === 'view';

  /**
   * Pont viewport depuis VisitMapStage / SharedMapStage : mascotte, parcours et édition
   * (toImagePct) restent pilotés ici sans dupliquer usePctMapViewport.
   */
  const visitViewportApiRef = useRef({
    fitRect: { offsetX: 0, offsetY: 0, width: 0, height: 0 },
    committed: { x: 0, y: 0, s: 1 },
    focusOnPct: () => {},
    consumeSkipClick: () => false,
    toImagePct: () => null,
    fitMap: () => {},
    fitMapAnimated: () => {},
    zoomBy: () => {},
    imgSize: { w: 0, h: 0 },
  });
  const [visitMapFit, setVisitMapFit] = useState({
    offsetX: 0,
    offsetY: 0,
    width: 0,
    height: 0,
  });
  const [visitImgNatural, setVisitImgNatural] = useState({ w: 0, h: 0 });
  const onVisitViewportChange = useCallback((api) => {
    visitViewportApiRef.current = { ...visitViewportApiRef.current, ...api };
    if (api.fitRect) setVisitMapFit(api.fitRect);
    if (api.imgSize) setVisitImgNatural(api.imgSize);
  }, []);
  const focusOnPct = useCallback((pct, opts) => {
    visitViewportApiRef.current.focusOnPct?.(pct, opts);
  }, []);
  const toImagePct = useCallback((clientX, clientY, opts) => {
    return visitViewportApiRef.current.toImagePct?.(clientX, clientY, opts) || null;
  }, []);
  const fitMap = useCallback(() => {
    visitViewportApiRef.current.fitMap?.();
  }, []);

  const [placeSearchQuery, setPlaceSearchQuery] = useState('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(() => new Set());
  const [categoryDefaultsApplied, setCategoryDefaultsApplied] = useState(false);
  const categoryCatalog = useMemo(
    () => (Array.isArray(content.categories) ? content.categories : []),
    [content.categories],
  );
  const categoriesById = useMemo(
    () => new Map(categoryCatalog.map((c) => [String(c.id), c])),
    [categoryCatalog],
  );

  // Catégories cochées d'office (réglage admin `ui.visit.default_category_ids`).
  useEffect(() => {
    if (categoryDefaultsApplied || !categoryCatalog.length) return;
    const raw =
      publicSettings?.visit?.default_category_ids ??
      publicSettings?.ui?.visit?.default_category_ids ??
      '';
    const ids = parseCategoryIdsSetting(raw).filter((id) => categoriesById.has(id));
    // Toutes les catégories de la carte cochées = aucun filtre : l'état « tout affiché » se lit
    // « Tout » actif et puces non pleines (U9). En prod, le réglage liste les catégories de
    // toutes les cartes : sans cette normalisation, chaque puce était pleine et « Tout » blanc.
    if (ids.length && !coversAllCategories(ids, categoryCatalog)) {
      setSelectedCategoryIds(new Set(ids));
    }
    setCategoryDefaultsApplied(true);
  }, [categoryDefaultsApplied, categoryCatalog, categoriesById, publicSettings]);

  const visitPlaces = useMemo(() => {
    const zones = (content.zones || []).map((zone) => ({
      ...zone,
      kind: 'zone',
      name: String(zone.name || '').trim(),
    }));
    const markers = (content.markers || []).map((marker) => ({
      ...marker,
      kind: 'marker',
      name: String(marker.label || '').trim(),
    }));
    return [...zones, ...markers];
  }, [content.zones, content.markers]);
  const filteredPlaces = useMemo(
    () => filterPlacesByCategories(visitPlaces, selectedCategoryIds),
    [visitPlaces, selectedCategoryIds],
  );
  const filteredZones = useMemo(
    () => filteredPlaces.filter((p) => p.kind === 'zone'),
    [filteredPlaces],
  );
  const filteredMarkers = useMemo(
    () => filteredPlaces.filter((p) => p.kind === 'marker'),
    [filteredPlaces],
  );
  const categoryCounts = useMemo(() => countPlacesByCategory(visitPlaces), [visitPlaces]);
  const placeSearchIndex = useMemo(
    () =>
      buildPlaceIndex(filteredPlaces, {
        getCategoryLabels: (place) =>
          (place.category_ids || [])
            .map((id) => categoriesById.get(String(id))?.label || '')
            .filter(Boolean),
      }),
    [filteredPlaces, categoriesById],
  );
  const placeSearchResults = useMemo(() => {
    if (!String(placeSearchQuery || '').trim()) return [];
    return searchPlaces(placeSearchIndex, placeSearchQuery, { limit: 12 });
  }, [placeSearchIndex, placeSearchQuery]);
  const onToggleCategory = useCallback(
    (id) => {
      setSelectedCategoryIds((prev) => {
        const next = new Set(prev);
        const key = String(id);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        // Cocher la dernière catégorie manquante revient à tout afficher : retour à « Tout ».
        return coversAllCategories([...next], categoryCatalog) ? new Set() : next;
      });
    },
    [categoryCatalog],
  );
  const onResetCategories = useCallback(() => setSelectedCategoryIds(new Set()), []);

  const routePlaces = useMemo(
    () => placesFromZonesAndMarkers(content.zones || [], content.markers || []),
    [content.zones, content.markers],
  );
  /**
   * Hauteur réellement occupée par la barre d'étape (elle se mesure elle-même) : la carte
   * recadre **au-dessus** d'elle. Sans cet écart, le lieu de l'étape courante était centré
   * dans la scène entière, donc sous la barre une fois sur deux
   * (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.7).
   */
  const [routeBarHeight, setRouteBarHeight] = useState(0);
  const routeFocusInsets = useMemo(
    () => (routeBarHeight > 0 ? { bottom: routeBarHeight } : null),
    [routeBarHeight],
  );
  /** Réglages du mode parcours (`ui.routes.*`), bornés. */
  const routeSettings = useMemo(
    () => resolveRouteSettings(publicSettings?.routes),
    [publicSettings?.routes],
  );
  const onRouteStepPlace = useCallback(
    (entry) => {
      if (!entry?.place) return;
      const place = entry.place;
      // Caméra guidée : c'est la scène qui cadre l'étape, avec la position.
      const focusOptions = routeFocusInsets ? { insets: routeFocusInsets } : undefined;
      const recenter = !routeSettings.cameraEnabled;
      if (place.kind === 'zone') {
        setSelected(place);
        setSelectedType('zone');
        const c = recenter ? visitZoneCentroidPct(place) : null;
        if (c) focusOnPct({ xp: c.xp, yp: c.yp }, focusOptions);
      } else {
        setSelected(place);
        setSelectedType('marker');
        if (
          recenter &&
          Number.isFinite(Number(place.x_pct)) &&
          Number.isFinite(Number(place.y_pct))
        ) {
          focusOnPct({ xp: Number(place.x_pct), yp: Number(place.y_pct) }, focusOptions);
        }
      }
    },
    [setSelected, setSelectedType, focusOnPct, routeFocusInsets, routeSettings.cameraEnabled],
  );
  const onRouteExitExtra = useCallback(() => {
    setSelected(null);
    setSelectedType(null);
  }, [setSelected, setSelectedType]);
  const {
    activeRoute,
    routeSteps,
    routeIndex,
    routePhase,
    currentRouteEntry,
    routePickerOpen,
    setRoutePickerOpen,
    resumableRouteSlug,
    startRoute,
    exitRoute,
    resumeRoute,
    goToRouteIndex,
    beginRouteSteps,
    showRouteOverview,
    resetForMapChange,
  } = useMapRouteMode({
    routes: content.routes || [],
    places: routePlaces,
    onStepPlace: onRouteStepPlace,
    onExitExtra: onRouteExitExtra,
    onOverviewExtra: onRouteExitExtra,
    // Reprise mémorisée sur l'appareil : « Reprendre » rend la main à l'étape quittée, même
    // après un rechargement (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.2).
    storageKey: mapRouteResumeStorageKey('visit', mapId),
    overviewEnabled: routeSettings.overviewEnabled,
  });
  const visitStageRoute = useMemo(
    () =>
      buildStageRoute({
        route: activeRoute,
        phase: routePhase,
        steps: routeSteps,
        index: routeIndex,
        entry: currentRouteEntry,
        settings: routeSettings,
      }),
    [activeRoute, routePhase, routeSteps, routeIndex, currentRouteEntry, routeSettings],
  );
  useEffect(() => {
    resetForMapChange();
  }, [mapId, resetForMapChange]);

  const visitPosition = useMapPosition({
    georef: currentMap?.georef ?? null,
    gpsEnabled: !!currentMap?.gps_enabled && mode === 'view',
  });
  const visitHeadingUpAllowed =
    !!publicSettings?.visit?.heading_up_enabled &&
    !!currentMap?.heading_up_enabled &&
    !!visitPosition.available &&
    mode === 'view';
  const visitHeadingUpPref = useHeadingUpPreference({
    storageKey: 'visit:heading-up',
    allowed: visitHeadingUpAllowed,
  });
  const visitHeadingUpEffective = visitHeadingUpPref.effective && visitPosition.active;
  /** « Commencer le parcours » : première étape (ou celle choisie) et position allumée. */
  const onBeginRoute = useCallback(
    (index) => {
      beginRouteSteps(index);
      if (routeSettings.autoLocate && visitPosition.available && !visitPosition.active) {
        visitPosition.toggle();
      }
    },
    [beginRouteSteps, routeSettings.autoLocate, visitPosition],
  );
  const visitScaleCompassAllowed =
    !!currentMap?.georef && !!currentMap?.scale_compass_enabled && mode === 'view';
  const visitScaleCompassPref = useScaleCompassPreference({
    storageKey: 'visit:scale-compass',
    allowed: visitScaleCompassAllowed,
  });
  // Heading-up / suivi de position : gérés dans SharedMapStage (plus de useEffect locaux).

  const visitMapImageReady = visitImgNatural.w > 1 && visitImgNatural.h > 1;
  /** Rect « contain » courant en lecture impérative (contrôleur de la mascotte). */
  const visitMapFitRef = useRef(visitMapFit);
  visitMapFitRef.current = visitMapFit;

  // Zoom sur le lieu avant sa fiche (pendant la marche de la mascotte), puis retour à la vue
  // d'avant. Pendant un parcours, la caméra guidée garde la main.
  const placeFocusSettings = useMemo(
    () => resolvePlaceFocusSettings(publicSettings?.place_focus),
    [publicSettings?.place_focus],
  );
  const getVisitViewport = useCallback(() => visitViewportApiRef.current, []);
  const visitPlaceFocusActive = placeFocusSettings.visitEnabled && mode === 'view' && !activeRoute;
  const visitPlaceFx = usePlaceFocusFx(placeFocusSettings.fx.visit);
  const placeFocus = usePlaceFocusSequence({
    getViewport: getVisitViewport,
    enabled: visitPlaceFocusActive,
    durationMs: placeFocusSettings.durationMs,
    maxZoom: Math.min(placeFocusSettings.maxZoom, VISIT_PLACE_FOCUS_MAX_ZOOM),
    restoreOnClose: placeFocusSettings.restoreOnClose,
    resetKey: String(mapId || ''),
    onFx: visitPlaceFx.onFx,
  });
  /** Bords recouverts (barre de guidage) : lus à l'ouverture, calculés plus bas. */
  const visitMapFocusInsetsRef = useRef(null);
  /** Mise en page de la fiche : panneau latéral (≥ 1024 px) ou feuille basse. */
  const isDesktopLayout = useMediaQuery(MEDIA.desktop);
  const isDesktopRef = useRef(isDesktopLayout);
  isDesktopRef.current = isDesktopLayout;
  /** Cadre de la carte (repère des marges de recadrage) et calque mascotte. */
  const visitMapStageHostRef = useRef(null);
  /**
   * Cale sous la visite (px) : en visite sans compte sur mobile, la page est trop courte pour
   * faire remonter la carte au-dessus de la feuille basse. Posée à l'ouverture d'un lieu,
   * retirée à la fermeture de la fiche.
   */
  const [visitSheetSpacerPx, setVisitSheetSpacerPx] = useState(0);
  const ensureVisitScrollRoom = useCallback((px) => {
    flushSync(() => setVisitSheetSpacerPx((prev) => prev + Math.max(0, Math.ceil(px))));
  }, []);
  /** Destination de la mascotte (% plan), lue au moment du zoom : renseignée plus bas. */
  const visitMascotDestinationRef = useRef(null);
  /**
   * Zoom sur la mascotte arrivée au lieu, puis fiche. Les marges recouvertes par la fiche sont
   * mesurées **dans le cadre de la carte** (et la page défile si la feuille basse devait la
   * cacher presque entière) ; la silhouette de la mascotte à destination entre dans le cadrage.
   * `holdMs` : l'ouverture attend aussi l'arrivée de la mascotte et son animation.
   */
  const openVisitSelection = useCallback(
    (item, itemType, { holdMs = 0 } = {}) => {
      const host = visitMapStageHostRef.current;
      const detailInsets = prepareVisitDetailFocusInsets(host, {
        isDesktop: isDesktopRef.current,
        prefersReducedMotion,
        ensureScrollRoom: ensureVisitScrollRoom,
      });
      const barInsets = visitMapFocusInsetsRef.current || {};
      const insets = {
        top: Math.max(detailInsets?.top || 0, barInsets.top || 0),
        right: Math.max(detailInsets?.right || 0, barInsets.right || 0),
        bottom: Math.max(detailInsets?.bottom || 0, barInsets.bottom || 0),
        left: Math.max(detailInsets?.left || 0, barInsets.left || 0),
      };
      const mascotEl = host?.querySelector?.('.visit-map-mascot-inner') || null;
      const layerEl = host?.querySelector?.('.visit-map-fit-layer') || null;
      // Mascotte masquée : rien à garder à l'écran, le lieu seul est cadré.
      const extraPoints = mascotEl
        ? computeVisitMascotFocusPoints({
            anchorPct: visitMascotDestinationRef.current?.(),
            mascotSize: mascotEl.getBoundingClientRect?.() || null,
            layerSize: layerEl?.getBoundingClientRect?.() || null,
          })
        : [];
      placeFocus.focusThenOpen(
        { ...item, kind: itemType },
        () => {
          setSelected(item);
          setSelectedType(itemType);
        },
        { insets, extraPoints, holdMs },
      );
    },
    [placeFocus, setSelected, setSelectedType, prefersReducedMotion, ensureVisitScrollRoom],
  );
  useEffect(() => {
    if (!visitPlaceFocusActive) placeFocus.forget();
  }, [visitPlaceFocusActive, placeFocus]);

  // Mascotte du plan : états, minuteries, placement par carte, dialogues et
  // interactions data-driven regroupés dans le contrôleur dédié (timings identiques).
  const {
    visitMascotId,
    visitMascotOptions,
    visitMascotVariantOfById,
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
  } = useVisitMapMascotController({
    mapId,
    loading,
    content,
    prefersReducedMotion,
    profileVisitMascotId,
    onPersistVisitMascotId,
    visitMapFitRef,
    viewportFitHeight: visitMapFit.height,
    setSelected,
    setSelectedType,
    openSelection: openVisitSelection,
    // Zoom sur le lieu pendant la marche de la mascotte, pas après.
    openSelectionInParallel: visitPlaceFocusActive,
  });

  // Destination courante de la mascotte (déjà à jour quand `openVisitSelection` est appelé).
  visitMascotDestinationRef.current = () => visitMapMascotPctRef.current;

  const closeVisitSelection = useCallback(() => {
    cancelScheduledDetailPanelOpen();
    setSelected(null);
    setSelectedType(null);
    setVisitSheetSpacerPx(0);
    placeFocus.restore();
  }, [cancelScheduledDetailPanelOpen, setSelected, setSelectedType, placeFocus]);
  /**
   * Guidage « Y aller » : depuis la fiche d'un lieu, la carte trace une **ligne droite** entre
   * la position et ce lieu, avec la distance. Ce n'est pas un itinéraire — la visite ne connaît
   * pas les chemins de la parcelle, et une direction honnête vaut mieux qu'un trajet inventé.
   * Même socle que le Plan Lyautey (`shared/map-guide`), mêmes mots, mêmes gestes.
   *
   * Viser un lieu **rend la carte** : sur mobile, la feuille basse se referme et la barre de
   * guidage la remplace ; sur ordinateur, le panneau latéral reste ouvert (il ne recouvre pas
   * la barre). Seul « Arrêter » interrompt le guidage
   * (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B4/B5).
   */
  const onVisitGuidanceStart = useCallback(() => {
    if (visitPosition.available && !visitPosition.active) visitPosition.toggle();
    // « Y aller » : la carte cadre le guidage, pas la vue d'avant le zoom.
    placeFocus.forget();
    // Sur ordinateur, le panneau latéral ne recouvre ni la carte ni la barre de guidage : il
    // reste ouvert. Sur mobile, la feuille basse laisse la place à la barre.
    if (!isDesktopRef.current) closeVisitSelection();
  }, [visitPosition, closeVisitSelection, placeFocus]);
  const {
    guidedPlace: visitGuidedPlaceRaw,
    goTo: goToVisitPlace,
    stop: stopVisitGuidance,
    isTarget: isVisitGuidanceTarget,
    reset: resetVisitGuidance,
  } = useMapGuidance({ places: visitPlaces, onGoTo: onVisitGuidanceStart });

  /** Lieu de la fiche ouverte, au format « lieu » (`kind` + `name`) attendu par le guidage. */
  const visitSelectedPlace = useMemo(
    () => (selected ? { ...selected, kind: selectedType === 'marker' ? 'marker' : 'zone' } : null),
    [selected, selectedType],
  );
  const goToVisitSelection = useCallback(() => {
    if (visitSelectedPlace) goToVisitPlace(visitSelectedPlace);
  }, [visitSelectedPlace, goToVisitPlace]);

  /**
   * Pendant un parcours, c'est la barre d'étape qui guide : pas deux barres à la fois. Hors
   * consultation (tracé de zone, pose de repère), la position est coupée : une barre de guidage
   * qui survivrait au passage en édition promettrait une direction que plus rien n'alimente.
   */
  const visitGuidedPlace = activeRoute || mode !== 'view' ? null : visitGuidedPlaceRaw;
  /** Cible de la ligne droite : l'étape courante en parcours, sinon le lieu visé. */
  const visitTargetPct = useMemo(
    () =>
      activeRoute
        ? routeEntryFocusPct(currentRouteEntry)
        : routeEntryFocusPct(visitGuidedPlace ? { place: visitGuidedPlace } : null),
    [activeRoute, currentRouteEntry, visitGuidedPlace],
  );
  const visitTargetDistanceLabel = useMemo(() => {
    if (!visitPosition.positionPct || !visitTargetPct || !visitPosition.planSize) return '';
    const meters = distanceMetersBetweenPct(
      visitPosition.positionPct,
      visitTargetPct,
      visitPosition.planSize,
    );
    return meters != null ? formatDistanceFr(meters) : '';
  }, [visitTargetPct, visitPosition.positionPct, visitPosition.planSize]);
  /** Recadrage de la carte au-dessus de la barre affichée (étape de parcours ou guidage). */
  const visitMapFocusInsets = useMemo(() => {
    if (activeRoute) return routeFocusInsets || { bottom: 96 };
    return visitGuidedPlace ? { bottom: MAP_GUIDE_BAR_FOCUS_INSET_PX } : null;
  }, [activeRoute, routeFocusInsets, visitGuidedPlace]);
  visitMapFocusInsetsRef.current = visitMapFocusInsets;
  /**
   * Le lieu visé reste dessiné même si les filtres de catégories l'excluent : sans cela, « Y
   * aller » guidait vers un repère invisible (même constat que `shownPlaces` côté Plan).
   */
  const visitShownZones = useMemo(() => {
    if (!visitGuidedPlace || visitGuidedPlace.kind !== 'zone') return filteredZones;
    const key = mapPlaceKey(visitGuidedPlace);
    return filteredZones.some((zone) => mapPlaceKey({ ...zone, kind: 'zone' }) === key)
      ? filteredZones
      : [...filteredZones, visitGuidedPlace];
  }, [filteredZones, visitGuidedPlace]);
  const visitShownMarkers = useMemo(() => {
    if (!visitGuidedPlace || visitGuidedPlace.kind !== 'marker') return filteredMarkers;
    const key = mapPlaceKey(visitGuidedPlace);
    return filteredMarkers.some((marker) => mapPlaceKey({ ...marker, kind: 'marker' }) === key)
      ? filteredMarkers
      : [...filteredMarkers, visitGuidedPlace];
  }, [filteredMarkers, visitGuidedPlace]);

  /**
   * Styles typo overlay (taille Aa) sur le calque fit SharedMapStage.
   * `plateauAsTransform: false` : tailles en px écran (le plateau est déjà dans la
   * typo) ; `--pct-inv` gère le zoom. Sans cela, les fontes sont divisées par le
   * facteur plateau (prévu pour `scale(--map-overlay-scale)` de l’ancien calque) et
   * une carte plus basse qu’en visite anonyme gonfle icônes et libellés.
   */
  const visitFitExtraStyle = useMemo(() => {
    const mapSettings =
      publicSettings?.map && typeof publicSettings.map === 'object' ? publicSettings.map : null;
    const fitH =
      visitMapFit.height > 0 ? visitMapFit.height : MAP_OVERLAY_REFERENCE_BOARD_HEIGHT_PX;
    return resolveMapOverlayCssVariables(mapSettings, fitH, {
      fitWidthPx: visitMapFit.width > 0 ? visitMapFit.width : 360,
      userTextSizePercent: mapTextSizePercent,
      plateauAsTransform: false,
    });
  }, [publicSettings, visitMapFit.width, visitMapFit.height, mapTextSizePercent]);

  /** Sélection d'un lieu depuis la scène partagée (mascotte + fiche différée en vue). */
  const onSelectPlaceFromStage = useCallback(
    (place) => {
      if (activeRoute) return;
      if (!place) return;
      const kind = place.kind === 'marker' ? 'marker' : 'zone';
      if (mode === 'view') {
        // La mascotte marche jusqu'au lieu pendant que la caméra zoome sur elle ; à l'arrivée
        // elle lit la carte (zone) ou inspecte (repère), puis la fiche s'ouvre.
        const fromPct = { ...visitMapMascotPctRef.current };
        if (kind === 'zone') {
          const c = visitZoneCentroidPct(place);
          const onArrive = () => {
            emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MAP_READ_OPEN);
            showMascotDialog('map_read');
          };
          if (c) {
            moveVisitMapMascotTo(c.xp, c.yp);
            scheduleVisitDetailPanelOpen(place, 'zone', c.xp, c.yp, fromPct, { onArrive });
          } else {
            onArrive();
            openVisitSelection(place, 'zone');
          }
        } else {
          moveVisitMapMascotTo(Number(place.x_pct), Number(place.y_pct));
          scheduleVisitDetailPanelOpen(
            place,
            'marker',
            Number(place.x_pct),
            Number(place.y_pct),
            fromPct,
            {
              onArrive: () => {
                emitMascotEvent(VISIT_MASCOT_INTERACTION_EVENT.MARKER_INSPECT_OPEN);
                showMascotDialog('inspect');
              },
            },
          );
        }
      } else {
        setSelected(place);
        setSelectedType(kind);
      }
    },
    [
      activeRoute,
      mode,
      moveVisitMapMascotTo,
      emitMascotEvent,
      showMascotDialog,
      scheduleVisitDetailPanelOpen,
      openVisitSelection,
      setSelected,
      setSelectedType,
      visitMapMascotPctRef,
    ],
  );

  const onSelectSearchResult = useCallback(
    (place) => {
      setPlaceSearchQuery('');
      onSelectPlaceFromStage(place);
    },
    [onSelectPlaceFromStage],
  );

  // Changement de carte : la vue repasse en consultation ; filtres recherche remis à zéro.
  useEffect(() => {
    setDrawPoints([]);
    setMode('view');
    setPlaceSearchQuery('');
    setSelectedCategoryIds(new Set());
    resetVisitGuidance();
  }, [mapId, resetVisitGuidance]);

  // Immersion (plein écran) : réajustement une fois le portail posé (double rAF, comme avant).
  useLayoutEffect(() => {
    if (!visitImmersion) return undefined;
    fitMap();
    let innerRaf = null;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => fitMap());
    });
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf != null) cancelAnimationFrame(innerRaf);
    };
  }, [visitImmersion, fitMap]);

  // Progression « vu » (online/offline) : états + effets orchestrés par le hook dédié ;
  // loadData (useVisitContent) lui transmet la progression serveur via applyServerProgressRef.
  const {
    seen,
    savingSeen,
    isOnline,
    pendingSyncCount,
    syncStatus,
    onToggleSeen,
    setItemSeen,
    applyServerProgress,
  } = useVisitSeenSync({
    onForceLogout,
    loading,
    selected,
    selectedType,
    onMascotSeenCelebration,
  });
  /**
   * Panneau latéral (≥ 1024 px) : son haut s'aligne sur celui de la carte, pour ne couvrir ni
   * la barre de l'application ni le bandeau de la Visite. Mesuré à l'ouverture, au
   * redimensionnement et au défilement ; en plein écran, la valeur CSS par défaut s'applique.
   */
  const visitMapCardRef = useRef(null);
  /**
   * Plan calé sur la hauteur d'écran restante sous le bandeau (variable `--fm-map-fit-h`), en
   * Visite connectée comme invitée : le plafond en `dvh` ignorait l'en-tête et les onglets du
   * shell connecté, et le plan débordait sous le pli sur un écran de portable.
   */
  useFitToViewportHeight(visitMapCardRef, visitMapStageHostRef, {
    // La carte n'est montée qu'après le premier chargement (loader plein écran avant).
    enabled: !visitImmersion && !initialLoading,
  });
  const [visitSidePanelTop, setVisitSidePanelTop] = useState(null);
  const hasVisitSelection = !!selected;
  // Fiche refermée (quel qu'en soit le geste) : la cale de défilement n'a plus lieu d'être.
  const hadVisitSelectionRef = useRef(false);
  useEffect(() => {
    if (hadVisitSelectionRef.current && !hasVisitSelection) setVisitSheetSpacerPx(0);
    hadVisitSelectionRef.current = hasVisitSelection;
  }, [hasVisitSelection]);
  useLayoutEffect(() => {
    if (!hasVisitSelection || !isDesktopLayout || visitImmersion) {
      setVisitSidePanelTop(null);
      return undefined;
    }
    const measure = () => {
      const el = visitMapCardRef.current;
      if (!el || typeof el.getBoundingClientRect !== 'function') return;
      const top = Math.max(8, Math.round(el.getBoundingClientRect().top));
      setVisitSidePanelTop((prev) => (prev === top ? prev : top));
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [hasVisitSelection, isDesktopLayout, visitImmersion]);

  /** « Vu » automatique (U6) : délai réglable, 8 s par défaut, 0 = jamais automatique. */
  const autoSeenDelayMs = useMemo(() => {
    const raw = Number(publicSettings?.visit?.auto_seen_delay_seconds);
    const seconds = Number.isFinite(raw) ? Math.min(60, Math.max(0, raw)) : 8;
    return seconds * 1000;
  }, [publicSettings?.visit?.auto_seen_delay_seconds]);
  applyServerProgressRef.current = applyServerProgress;

  /** Zones affichées sur le plan (polygone valide) + repères : aligné sur ce que l’utilisateur peut parcourir sur la carte courante. */
  const visitCartographyProgress = useMemo(
    () => computeVisitCartographyProgress(content.zones, content.markers, seen),
    [content.zones, content.markers, seen],
  );

  /**
   * Fin de carte (U6) : tous les lieux vus → message, et lien vers une séance guidée publiée de
   * cette carte s'il en existe (`?seance=slug` ; un visiteur sans compte est invité à se
   * connecter par l'écran d'accueil). Liste publique, demandée seulement à la fin.
   */
  const visitMapCompleted =
    visitCartographyProgress.total > 0 &&
    visitCartographyProgress.seenCount >= visitCartographyProgress.total;
  const [visitCompletionSession, setVisitCompletionSession] = useState(null);
  useEffect(() => {
    setVisitCompletionSession(null);
    if (!visitMapCompleted || !mapId) return undefined;
    let cancelled = false;
    api('/api/pedago-sessions')
      .then((body) => {
        if (cancelled) return;
        const items = Array.isArray(body?.items) ? body.items : [];
        const found = items.find((item) => String(item?.mapId || '') === String(mapId));
        setVisitCompletionSession(found?.slug ? { slug: found.slug, title: found.title } : null);
      })
      .catch(() => {
        if (!cancelled) setVisitCompletionSession(null);
      });
    return () => {
      cancelled = true;
    };
  }, [visitMapCompleted, mapId]);
  const visitCompletionLink = useMemo(() => {
    if (!visitCompletionSession || borne) return null;
    const title = String(visitCompletionSession.title || '').trim();
    return {
      href: withAppBase(`/?seance=${encodeURIComponent(visitCompletionSession.slug)}`),
      label: `Poursuivre avec la séance${title ? ` « ${title} »` : ''}${isGuestPublicVisit ? ' (avec ton compte)' : ''}`,
    };
  }, [visitCompletionSession, isGuestPublicVisit, borne]);

  /** Bandeau carte : ouverture du premier tutoriel « présentation » (tous les profils en navigation). */
  const showVisitPresentationButton = mode === 'view' && !!visitPresentationTutorial;
  const visitNetworkStatusLabel = useMemo(
    () => buildVisitNetworkStatusLabel(isOnline, syncStatus, pendingSyncCount),
    [isOnline, syncStatus, pendingSyncCount],
  );

  /** Mascotte : zones/repères visibles, total parcourable, ou tutoriels du plan (évite plan « vide » côté API alors que la visite est animée). */
  const showVisitMapMascot = computeShowVisitMapMascot(
    mode,
    visitCartographyProgress.total,
    content.zones,
    content.markers,
    (content.tutorials || []).length,
  );
  const visitMascotVisibilityReason = getVisitMascotVisibilityReason(
    mode,
    visitCartographyProgress.total,
    content.zones,
    content.markers,
    (content.tutorials || []).length,
  );

  const createZoneFromPoints = async () => {
    if (!visitMapImageReady || drawPoints.length < 3) return;
    const name = await prompt({
      message: 'Titre de la zone ? (elle sera aussi ajoutée à la carte)',
      required: true,
    });
    if (!name || !name.trim()) return;
    setCreating(true);
    try {
      await api('/api/visit/zones', 'POST', {
        map_id: mapId,
        name: name.trim(),
        points: drawPoints,
      });
      setDrawPoints([]);
      setMode('view');
      await loadData();
    } catch (err) {
      if (err instanceof AccountDeletedError) onForceLogout?.();
      else notify(err.message || 'Erreur création zone');
    } finally {
      setCreating(false);
    }
  };

  const onMapBackgroundClick = async (event) => {
    if (!visitMapImageReady) return;
    const p = toImagePct(event.clientX, event.clientY, { clamp: true, decimals: 2 });
    if (!p) return;

    /* Clic sur le fond du plan : déplace la mascotte — élève et prof en mode vue. */
    if (mode === 'view') {
      moveVisitMapMascotTo(p.xp, p.yp);
      return;
    }

    if (!isTeacher) return;

    if (mode === 'draw-zone') {
      setDrawPoints((prev) => [...prev, p]);
      return;
    }

    if (mode === 'add-marker') {
      const label = await prompt({
        message: 'Titre du repère ? (il sera aussi ajouté à la carte)',
        required: true,
      });
      if (!label || !label.trim()) return;
      setCreating(true);
      try {
        await api('/api/visit/markers', 'POST', {
          map_id: mapId,
          x_pct: p.xp,
          y_pct: p.yp,
          label: label.trim(),
          emoji: '',
        });
        setMode('view');
        await loadData();
      } catch (err) {
        if (err instanceof AccountDeletedError) onForceLogout?.();
        else notify(err.message || 'Erreur création repère');
      } finally {
        setCreating(false);
      }
    }
  };

  /**
   * Échap sur le panneau détail : géré par `useDialogA11y` côté `VisitDetailPanel` (avec le
   * piège de focus). La garde reste ici — une lightbox ou un aperçu de tutoriel ouvert
   * par-dessus doit se fermer seul, sans emporter le panneau.
   */
  const onRequestCloseVisitSelection = useCallback(() => {
    if (visitMediaLightbox || visitTutorialPreview) return;
    closeVisitSelection();
  }, [visitMediaLightbox, visitTutorialPreview, closeVisitSelection]);

  // Loader plein écran réservé au **premier** chargement : les rechargements (changement de
  // carte, sauvegarde prof via `onSaved`) gardent la carte à l'écran et n'affichent qu'un
  // indicateur discret — auparavant la vue entière disparaissait à chaque enregistrement.
  if (initialLoading) {
    return (
      <div className="loader">
        <div className="loader-leaf">
          <IconVisit size={48} />
        </div>
        <p>Préparation de la visite…</p>
      </div>
    );
  }

  return (
    <>
      <div
        className={`visit-view fade-in${isGuestPublicVisit ? ' visit-view--guest-public' : ''} visit-view--map-forward${visitImmersion ? ' visit-view--immersion' : ''}${teacherPreviewAsStudent ? ' visit-view--teacher-preview-student' : ''}`}
      >
        {visitTutorialPreview && (
          <TutorialPreviewModal
            tutorial={visitTutorialPreview}
            onClose={() => setVisitTutorialPreview(null)}
            addressing="tu"
            readAcknowledge={{
              isRead: tutorialReadIds.has(Number(visitTutorialPreview.id)),
              onAcknowledged: (id) => setTutorialReadIds((prev) => new Set([...prev, id])),
              onForceLogout,
            }}
          />
        )}
        {visitMediaLightbox && (
          <ImageLightbox
            src={visitMediaLightbox.src}
            caption={visitMediaLightbox.caption}
            onClose={() => setVisitMediaLightbox(null)}
          />
        )}
        {guestGlossaryCode ? (
          <Suspense fallback={null}>
            <GlossaryPopoverLazy
              open
              glossaryCode={guestGlossaryCode}
              onClose={() => setGuestGlossaryCode(null)}
              showFullGlossaryLink={false}
            />
          </Suspense>
        ) : null}
        {guestPlantPreview ? (
          <Suspense fallback={null}>
            <DataProvider value={guestPlantPreviewData}>
              <PlantCatalogPreviewModalLazy
                plant={guestPlantPreview}
                maps={maps}
                onClose={() => setGuestPlantPreview(null)}
                onForceLogout={onForceLogout}
                onOpenPlant={openPlantFromVisit}
                onOpenGlossaryTerm={openGlossaryTermFromVisit}
              />
            </DataProvider>
          </Suspense>
        ) : null}
        <div className="visit-grid visit-grid--map-forward">
          <div className="visit-map-card" ref={visitMapCardRef}>
            {!visitImmersion ? (
              <VisitMapChrome
                title={visitTitle}
                titleLevel={isGuestPublicVisit ? 1 : 2}
                showPresentationButton={showVisitPresentationButton}
                onOpenPresentation={() =>
                  setVisitTutorialPreview(tutorialPreviewPayload(visitPresentationTutorial))
                }
                refreshing={loading}
                networkStatusLabel={mode === 'view' ? visitNetworkStatusLabel : null}
                isOnline={isOnline}
                syncStatus={syncStatus}
                pendingSyncCount={pendingSyncCount}
                visitImmersion={visitImmersion}
                onToggleImmersion={toggleVisitImmersion}
                mapTextSizeLabel={mapTextSizeLabel}
                onCycleMapTextSize={cycleMapTextSize}
                isTeacher={isTeacher}
                teacherPreviewAsStudent={teacherPreviewAsStudent}
                onToggleTeacherPreview={() => setTeacherPreviewAsStudent((v) => !v)}
                visitMascotId={visitMascotId}
                visitMascotOptions={visitMascotOptions}
                visitMascotVariantOfById={visitMascotVariantOfById}
                onChangeVisitMascotId={onChangeVisitMascotId}
                cartographyProgress={visitCartographyProgress}
                mapLabel={String(currentMap?.label || '').trim()}
                completionLink={visitCompletionLink}
                showSeenProgress={showVisitSeenStatus}
                helpPanelSlot={
                  isHelpEnabled ? (
                    <HelpPanel
                      sectionId="visit"
                      title={helpVisit.title}
                      entries={helpVisit.items}
                      isTeacher={isTeacher}
                      isPulsing={pulseUnseenPanels && !hasSeenSection('visit')}
                      panelTitlePrefix={helpPanelTitlePrefix}
                      closeButtonText={helpPanelCloseCta}
                      dismissButtonText={helpPanelDismissCta}
                      onMarkSeen={markSectionSeen}
                      onOpen={trackPanelOpen}
                      onDismiss={trackPanelDismiss}
                    />
                  ) : null
                }
                onBackToAuth={!student && onBackToAuth ? onBackToAuth : null}
                maps={maps}
                mapId={mapId}
                onSelectMapId={handleSelectMapId}
                quickTipPrefix={helpHintPrefix}
                quickTipText={
                  isHelpEnabled && showContextHints && visitQuickTip ? visitQuickTip : null
                }
                routesSlot={
                  <MapRoutePicker
                    routes={content.routes || []}
                    places={routePlaces}
                    open={routePickerOpen}
                    onToggle={setRoutePickerOpen}
                    onStart={startRoute}
                  />
                }
                searchQuery={placeSearchQuery}
                onSearchQueryChange={setPlaceSearchQuery}
                searchResults={placeSearchResults}
                onSelectSearchResult={onSelectSearchResult}
                categoryCatalog={categoryCatalog}
                selectedCategoryIds={selectedCategoryIds}
                onToggleCategory={onToggleCategory}
                onResetCategories={onResetCategories}
                categoryCounts={categoryCounts}
              />
            ) : null}
            <MapFullscreenShell
              active={visitImmersion}
              onClose={() => setVisitImmersion(false)}
              layerClassName="visit-map-fullscreen-shell"
            >
              <div
                ref={visitMapStageHostRef}
                className={`visit-map-stage-host${visitImmersion ? ' visit-map-stage-host--fullscreen' : ''}`}
                data-visit-mascot-visibility={showVisitMapMascot ? 'visible' : 'hidden'}
                data-visit-mascot-reason={visitMascotVisibilityReason}
                style={{
                  cursor:
                    isTeacher && mode !== 'view' && !visitMapImageReady
                      ? 'wait'
                      : isTeacher && mode !== 'view'
                        ? 'crosshair'
                        : canPanAndZoom
                          ? 'grab'
                          : 'default',
                  position: 'relative',
                  flex: 1,
                  minHeight: 0,
                }}
              >
                <VisitMapStage
                  map={{
                    id: mapId,
                    map_image_url: visitMapImageSrc,
                    label: currentMap?.label,
                    georef: currentMap?.georef,
                    geo_anchors: currentMap?.georef,
                  }}
                  zones={visitShownZones}
                  markers={visitShownMarkers}
                  categoriesById={categoriesById}
                  selectedPlace={
                    selected && selectedType ? { ...selected, kind: selectedType } : null
                  }
                  autoFocusSelected={!visitPlaceFocusActive}
                  placeFocusFx={visitPlaceFx.fx}
                  placeFocusStatus={placeFocus.statusMessage}
                  onSelectPlace={onSelectPlaceFromStage}
                  seen={showVisitSeenStatus ? seen : null}
                  position={visitPosition}
                  onLocateToggle={visitPosition.toggle}
                  editMode={mode !== 'view'}
                  gesturesEnabled={canPanAndZoom}
                  headingUpAllowed={visitHeadingUpAllowed}
                  headingUpEffective={visitHeadingUpEffective}
                  headingUpUserEnabled={visitHeadingUpPref.userEnabled}
                  onHeadingUpToggle={() =>
                    visitHeadingUpPref.setEnabled(!visitHeadingUpPref.userEnabled)
                  }
                  scaleCompassAllowed={visitScaleCompassAllowed}
                  scaleCompassEffective={visitScaleCompassPref.effective}
                  onScaleCompassToggle={visitScaleCompassPref.toggle}
                  fitExtraStyle={visitFitExtraStyle}
                  focusInsets={visitMapFocusInsets}
                  targetPct={visitTargetPct}
                  routeLineAnimated={routeSettings.lineAnimated}
                  route={mode === 'view' ? visitStageRoute : null}
                  onViewportChange={onVisitViewportChange}
                  onBackgroundClick={onMapBackgroundClick}
                  onMapImageError={() =>
                    setVisitMapImageIdx((idx) =>
                      idx < visitMapImageCandidates.length - 1 ? idx + 1 : idx,
                    )
                  }
                  className={`visit-map-stage${visitImmersion ? ' visit-map-stage--fullscreen' : ''}`}
                  overlaySlot={
                    <>
                      {showVisitMapMascot ? (
                        <VisitMapMascot
                          renderPct={visitMapMascotRenderPct}
                          walking={visitMapMascotWalking}
                          happy={visitMapMascotHappy}
                          prefersReducedMotion={prefersReducedMotion}
                          faceRight={visitMapMascotFaceRight}
                          mascotState={visitMascotAnimationState}
                          mascotId={visitMascotId}
                          extraCatalogEntries={visitMascotCatalogExtras}
                          dialogVisible={visitMascotDialogVisible}
                          dialog={visitMascotDialog}
                          onMascotTap={onMascotTap}
                        />
                      ) : null}
                      {mode === 'draw-zone' && drawPoints.length > 0 ? (
                        <svg
                          className="visit-draw-preview-svg"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          aria-hidden
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            pointerEvents: 'none',
                            overflow: 'visible',
                          }}
                        >
                          <VisitDrawZonePreview points={drawPoints} />
                        </svg>
                      ) : null}
                    </>
                  }
                />
                {!activeRoute && resumableRouteSlug ? (
                  <div
                    className={`map-route-resume${visitGuidedPlace ? ' map-route-resume--above-guide' : ''}`}
                  >
                    <button
                      type="button"
                      className="btn btn-sm btn-primary map-route-resume__btn"
                      onClick={resumeRoute}
                    >
                      Reprendre le parcours
                    </button>
                  </div>
                ) : null}
                {activeRoute ? (
                  <MapRouteBar
                    route={activeRoute}
                    steps={routeSteps}
                    index={routeIndex}
                    phase={routePhase}
                    onBegin={onBeginRoute}
                    onShowOverview={showRouteOverview}
                    onGoToIndex={goToRouteIndex}
                    onExit={exitRoute}
                    onHeight={setRouteBarHeight}
                    canLocate={!!visitPosition.available}
                    distanceLabel={visitTargetDistanceLabel}
                    hintLocate="Le lieu est mis en avant sur la carte. Utilise « Me situer » puis avance."
                    hintManual="Le lieu est mis en avant sur la carte. Avance puis Suivant."
                  />
                ) : null}
                {visitGuidedPlace ? (
                  <MapGuideBar
                    place={visitGuidedPlace}
                    distanceLabel={visitTargetDistanceLabel}
                    positionActive={!!visitPosition.active}
                    canLocate={!!visitPosition.available}
                    onStop={stopVisitGuidance}
                    onOpenPlace={() =>
                      openVisitSelection(
                        visitGuidedPlace,
                        visitGuidedPlace.kind === 'marker' ? 'marker' : 'zone',
                      )
                    }
                    onLocate={visitPosition.toggle}
                    unavailableHint="Le lieu est mis en avant sur la carte ; la localisation n’est pas disponible ici."
                    testId="visit-guide-bar"
                  />
                ) : null}
              </div>
              {!selected && !activeRoute ? (
                <p className="visit-map-empty-hint section-sub">{visitEmptySelection}</p>
              ) : null}
            </MapFullscreenShell>
          </div>
        </div>

        {selected ? (
          <VisitDetailPanel
            selected={selected}
            selectedType={selectedType}
            onClose={closeVisitSelection}
            onRequestClose={onRequestCloseVisitSelection}
            comfortableReading={comfortableReading}
            onToggleComfortableReading={() => setComfortableReading((v) => !v)}
            onOpenLightbox={setVisitMediaLightbox}
            onOpenTutorialPreview={setVisitTutorialPreview}
            seen={seen}
            savingSeen={savingSeen}
            onToggleSeen={onToggleSeen}
            onSetItemSeen={setItemSeen}
            autoSeenDelayMs={autoSeenDelayMs}
            sidePanelTop={visitSidePanelTop}
            showSeenStatus={showVisitSeenStatus}
            plants={plants}
            onOpenPlantCatalogPreview={openPlantFromVisit}
            glossaryItems={glossaryItems}
            onOpenGlossaryTerm={openGlossaryTermFromVisit}
            mapId={mapId}
            mapZones={mapZones}
            mapMarkers={mapMarkers}
            tasks={tasks}
            catalogTutorials={catalogTutorials}
            isTeacher={isTeacher}
            canGuide={!!visitPosition.available}
            onGoTo={mode === 'view' && !activeRoute ? goToVisitSelection : null}
            isGuideTarget={isVisitGuidanceTarget(visitSelectedPlace)}
            guideDistanceLabel={visitTargetDistanceLabel}
            canEditVisit={isTeacher && !teacherPreviewAsStudent}
            onSaved={loadData}
            onForceLogout={onForceLogout}
            roleTerms={roleTerms}
            markerEmojis={markerEmojis}
          />
        ) : null}

        {showVisitMapTutorialsSection ? (
          <VisitTutorialsSection
            visitImmersion={visitImmersion}
            title={visitTutorialsTitle}
            emptyText={visitTutorialsEmpty}
            isTeacher={isTeacher}
            availableTutorials={availableTutorials}
            tutorials={content.tutorials || []}
            mapId={mapId}
            onSaved={loadData}
            onForceLogout={onForceLogout}
            tutorialReadIds={tutorialReadIds}
            onTutorialAcknowledged={(id) => setTutorialReadIds((prev) => new Set([...prev, id]))}
            onOpenTutorialPreview={setVisitTutorialPreview}
            contextCommentsEnabled={contextCommentsEnabled}
            studentId={student?.id}
            canParticipateContextComments={canParticipateContextComments}
          />
        ) : null}

        {isTeacher && !teacherPreviewAsStudent && (
          <VisitProfToolsPanel
            isTeacher={isTeacher}
            loading={loading}
            visitMapImageReady={visitMapImageReady}
            mode={mode}
            onSetMode={(nextMode) => {
              setMode(nextMode);
              if (nextMode === 'view') setDrawPoints([]);
            }}
            drawPointsCount={drawPoints.length}
            creating={creating}
            onCreateZone={createZoneFromPoints}
            onUndoDrawPoint={() => setDrawPoints((prev) => prev.slice(0, -1))}
            onClearDrawPoints={() => setDrawPoints([])}
            mapId={mapId}
            onSynced={loadData}
            onForceLogout={onForceLogout}
            onOpenMascotPackStudioTab={onOpenMascotPackStudioTab}
          />
        )}
        {/* Cale de défilement (mobile) : laisse la carte remonter au-dessus de la feuille basse. */}
        {visitSheetSpacerPx > 0 ? (
          <div
            className="visit-sheet-scroll-spacer"
            aria-hidden="true"
            style={{ '--visit-sheet-spacer-h': `${visitSheetSpacerPx}px` }}
          />
        ) : null}
      </div>
    </>
  );
}

/** Mémoïsation (comparaison shallow par défaut) : évite le re-render de cette vue lourde
 *  à chaque tick du polling global d'App.jsx quand ses props ne changent pas. */
const VisitView = React.memo(VisitViewImpl);
VisitView.displayName = 'VisitView';

export { VisitView };
