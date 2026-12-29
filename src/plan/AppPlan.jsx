import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  safeLocalStorageReadJson,
  safeLocalStorageWriteJson,
} from '../shared/platform/browserStorage.js';
import { readKioskModeFromSearch } from '../shared/kiosk/kioskMode.js';
import { buildPlaceIndex, searchPlaces } from '../shared/search/placeSearch.js';
import { useMapPosition } from '../shared/pct-map/useMapPosition.js';
import { useHeadingUpPreference } from '../shared/pct-map/useHeadingUpPreference.js';
import { useScaleCompassPreference } from '../shared/pct-map/useScaleCompassPreference.js';
import { useBrandTheme } from '../shared/brand/useBrandTheme.js';
import {
  normalizeExternalAssetsMode,
  setExternalAssetsMode,
} from '../shared/privacy/externalAssets.js';
import { PLAN_BRAND_DEFAULTS, PLAN_SCHOOL_LOGO_URL } from './utils/planBrand.js';
import { distanceMetersBetweenPct, formatDistanceFr } from '../shared/pct-map/positionGeometry.js';
import { parsePctPolygonPoints } from '../shared/pct-map/pctPolygon.js';
import { FixedToast } from '../shared/components/FixedToast.jsx';
import { useTimedToastState } from '../shared/hooks/useTimedToastState.js';
import { useBottomSheetInset } from '../shared/ui/useBottomSheetInset.js';
import { PlanCategoryChips } from './components/PlanCategoryChips.jsx';
import { PlanFiltersSheet } from './components/PlanFiltersSheet.jsx';
import { PlanSettingsSheet } from './components/PlanSettingsSheet.jsx';
import { PlanHelp } from './components/PlanHelp.jsx';
import { PlanRoutePicker } from './components/PlanRoutePicker.jsx';
import { PLAN_ROUTE_BAR_FOCUS_INSET_PX, PlanRouteBar } from './components/PlanRouteBar.jsx';
import { PLAN_GUIDE_BAR_FOCUS_INSET_PX, PlanGuideBar } from './components/PlanGuideBar.jsx';
import { useMapGuidance } from '../shared/map-guide/useMapGuidance.js';
import { AccessCodeGate } from '../shared/components/AccessCodeGate.jsx';
import { PlanMapStage } from './components/PlanMapStage.jsx';
import { PlanPlaceSheet } from './components/PlanPlaceSheet.jsx';
import { PlanResultsSheet } from './components/PlanResultsSheet.jsx';
import { PlanTopBar } from './components/PlanTopBar.jsx';
import { usePlanContent } from './hooks/usePlanContent.js';
import {
  reportPlanUsage,
  submitPlanAccessCode,
  submitPlanLogout,
  submitPlaceSuggestion,
} from './planApi.js';
import { purgeCachedPlanApi } from '../shared/pwa/planCachePurge.js';
import { purgeCachedUserMedia } from '../shared/pwa/swCachePurge.js';
import { PLAN_VARIANT, planStorageKeys } from './utils/planVariants.js';
import { accessIntroFor } from './utils/planAccessKind.js';
import { fingerprintCategoryDefaults } from './utils/planCategoryDefaults.js';
import { PlanAccountGate } from './components/PlanAccountGate.jsx';
import {
  buildPlaceUrl,
  countPlacesByCategory,
  filterPlacesByCategories,
  isSecondaryHighlight,
  planPlaceFocusPct,
  readPlaceIdFromLocation,
} from './utils/planPlaces.js';
import { buildMapUrl, readMapIdFromLocation } from './utils/planMaps.js';
import { PLAN_POSITION_MESSAGES } from './utils/planPositionMessages.js';
import { buildRouteUrl, readRouteSlugFromLocation } from './utils/planRoutes.js';
import { readLinkCodeFromSearch, stripLinkCodeFromAddress } from './utils/planAccessLink.js';
import { useMapRouteMode } from '../shared/map-routes/useMapRouteMode.js';
import { buildStageRoute } from '../shared/map-routes/mapRouteSteps.js';
import { resolveRouteSettings } from '../shared/map-routes/routeSettings.js';
import { resolvePlaceFocusSettings } from '../shared/pct-map/placeFocusSettings.js';
import { usePlaceFocusSequence } from '../shared/pct-map/usePlaceFocusSequence.js';
import { usePlaceFocusFx } from '../shared/pct-map/usePlaceFocusFx.js';
import { computeSnapHeights } from '../shared/ui/bottomSheetSnap.js';
import { PrivacyNoticeLink } from '../shared/privacy/PrivacyNoticeLink.jsx';

/**
 * Préférences d'appareil : catégories retenues d'une visite à l'autre, message d'accueil déjà
 * vu, carte orientée à la boussole, échelle et rose des vents. Les clés sont préfixées par
 * variante (`planStorageKeys`) — les deux plans peuvent vivre sur le même téléphone.
 */
/** Nombre de résultats affichés (au-delà, affiner la recherche est plus rapide que défiler). */
const RESULTS_LIMIT = 40;

/** « Aucun filtre », d'identité stable : un `new Set()` par rendu relancerait tous les memos. */
const EMPTY_CATEGORY_IDS = new Set();

/** Idem pour « aucun signalement sur ce lieu ». */
const EMPTY_REPORTS = Object.freeze([]);

/** Idem pour « aucun lieu mis en avant » (tout plan autre que le plan e-nov). */
const EMPTY_PLACES = Object.freeze([]);

/** Plan e-nov : mention d'un lieu mis en avant (fiche, nom accessible sur la carte). */
const HIGHLIGHT_TITLE = 'Innovation e-nov';

/** Plan e-nov : texte de la pastille facultative (`ui.enov_plan.badge_enabled`). */
const HIGHLIGHT_BADGE = 'e-nov';

/**
 * Plan Lyautey (lot 4 du plan de convergence, `docs/AUDIT_PLAN_LYAUTEY_2026-09.md`).
 *
 * Un seul écran : la carte en plein écran, une barre de recherche en haut, des puces de
 * catégories, et deux feuilles basses (résultats, fiche du lieu). Aucun compte, aucune
 * validation de visite, aucune donnée personnelle — seul le compteur d'usage anonyme
 * (`POST /api/usage`) sait qu'un lieu a été ouvert.
 */
export function AppPlan({ variant = PLAN_VARIANT }) {
  /**
   * Clé du plan choisi : elle ne dépend que de la variante, et doit donc être lisible
   * **avant** de savoir quelle carte le serveur va servir — c'est elle qui le décide.
   */
  const MAP_ID_STORAGE_KEY = useMemo(() => planStorageKeys(variant).mapId, [variant]);
  /**
   * Code d'accès porté par un lien (`?code=`, QR code interne) — lu une fois au montage,
   * échangé contre un laissez-passer avant la première lecture, puis retiré de l'adresse
   * (`src/plan/utils/planAccessLink.js`).
   */
  const [linkCode] = useState(() =>
    typeof window === 'undefined' ? '' : readLinkCodeFromSearch(window.location.search),
  );
  /**
   * Plan affiché quand l'établissement en publie plusieurs (« Réglages → Plan affiché »).
   * L'adresse (`?map_id=`, QR code d'annexe) l'emporte sur la mémoire de l'appareil : elle
   * est plus récente et plus explicite. Vide = le plan réglé côté serveur.
   */
  const [mapId, setMapId] = useState(() => {
    if (typeof window === 'undefined') return '';
    const fromUrl = readMapIdFromLocation(window.location.search);
    if (fromUrl) return fromUrl;
    return String(safeLocalStorageReadJson(MAP_ID_STORAGE_KEY, '') || '');
  });
  const {
    content,
    places,
    myReports,
    addMyReport,
    routes,
    categories,
    settings,
    maps,
    map,
    loading,
    error,
    accessRequired,
    authRequired,
    codeAvailable,
    accessKind,
    viewer,
    reload,
    forgetLinkCode,
    lockSession,
    allowContent,
  } = usePlanContent(mapId, variant, {
    linkCode,
    onLinkCodeSettled: stripLinkCodeFromAddress,
  });
  /**
   * La lecture du plan a échoué alors qu'un plan est déjà à l'écran (hors ligne et plan absent
   * du cache, réseau coupé, erreur serveur) : le plan précédent reste consultable, mais il
   * faut le dire et laisser réessayer — sans quoi changer de plan « ne faisait rien », et
   * re-choisir le même plan ne relançait rien (audit du 20/12/2026, B10).
   */
  const mapLoadFailed = Boolean(error && content && mapId !== String(map?.id || ''));
  /** Message refermé : il ne revient qu'avec la prochaine lecture en échec. */
  const [loadErrorDismissed, setLoadErrorDismissed] = useState(false);
  useEffect(() => {
    if (loading) setLoadErrorDismissed(false);
  }, [loading]);
  const loadErrorVisible = Boolean(error && content && !loading && !loadErrorDismissed);
  const requestedMapLabel = useMemo(() => {
    if (!mapLoadFailed) return '';
    const entry = (maps || []).find((item) => String(item.id) === mapId);
    return String(entry?.label || '').trim();
  }, [mapLoadFailed, maps, mapId]);
  /**
   * Clés de stockage **de la carte réellement servie**, et non de celle demandée : `mapId`
   * vaut `''` quand on laisse le serveur choisir, et deux plans partageraient alors la même
   * mémoire de filtres et de parcours.
   */
  const storageKeys = useMemo(() => planStorageKeys(variant, map?.id || ''), [variant, map]);
  const {
    categories: CATEGORIES_STORAGE_KEY,
    categoriesDefaults: CATEGORIES_DEFAULTS_STORAGE_KEY,
    welcome: WELCOME_STORAGE_KEY,
    headingUp: HEADING_UP_STORAGE_KEY,
    scaleCompass: SCALE_COMPASS_STORAGE_KEY,
    route: ROUTE_RESUME_STORAGE_KEY,
  } = storageKeys;
  /** Liste complète des catégories (feuille basse) — la rangée de puces n'en montre que 3. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Réglages du lecteur : plan affiché, déconnexion. */
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Hauteur réellement occupée par la barre d'étape, mesurée par elle (voir `MapRouteBar`). */
  const [routeBarHeight, setRouteBarHeight] = useState(0);
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [query, setQuery] = useState('');
  const [resultsOpen, setResultsOpen] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  /**
   * Filtres de catégories : `null` tant que la personne n'a rien choisi dans cette session —
   * la sélection effective est alors **dérivée** des réglages (voir `defaultCategoryIds`).
   */
  const [chosenCategoryIds, setChosenCategoryIds] = useState(null);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  /** Lieux d'un groupe de repères ouvert depuis la carte (désencombrement, lot 5). */
  const [groupPlaces, setGroupPlaces] = useState(null);
  /** Plan e-nov : la feuille de résultats montre la liste des lieux mis en avant. */
  const [innovationsOpen, setInnovationsOpen] = useState(false);
  const deepLinkAppliedRef = useRef(false);
  /** Parcours actif, lu par les gestionnaires stables (`openPlace`). */
  const activeRouteSlugRef = useRef('');
  const openedOnceRef = useRef(false);
  /**
   * Lieu choisi dont la fiche n'est pas encore ouverte (`null` hors de cet intervalle) : la
   * carte vole vers lui, `selectedPlace` ne changera qu'à l'arrivée, mais l'adresse le nomme déjà.
   */
  const pendingPlaceIdRef = useRef(null);
  /**
   * Remise à zéro du guidage « Y aller », appelée à la sortie d'un parcours. Par référence :
   * `useMapGuidance` est déclaré plus bas — il a besoin des étapes que produit le mode
   * parcours — et une sortie de parcours doit malgré tout l'arrêter.
   */
  const resetGuidanceRef = useRef(null);

  const title = settings?.title || variant.defaultTitle;

  /**
   * Plan e-nov : réglages de mise en avant (`settings.enov`, servis par `/api/enov/content`
   * seulement) et lieux concernés (`map_highlight`, posé par `planPlacesFromContent`). Sur
   * les autres plans, tout ce qui suit reste éteint.
   */
  const enovSettings = variant.highlightPlaces ? settings?.enov || null : null;
  // Espaces retenus d'abord, autres lieux d'innovation ensuite (chacun par nom, l'ordre de
  // `places`) : la liste « Innovations » se lit dans l'ordre du dossier.
  const highlightedPlaces = useMemo(() => {
    if (!enovSettings) return EMPTY_PLACES;
    const highlighted = places.filter((place) => place.map_highlight === true);
    return [
      ...highlighted.filter((place) => !isSecondaryHighlight(place)),
      ...highlighted.filter((place) => isSecondaryHighlight(place)),
    ];
  }, [enovSettings, places]);
  const highlightTierLabels = useMemo(
    () =>
      enovSettings
        ? {
            primary: String(enovSettings.primary_label || '').trim(),
            secondary: String(enovSettings.secondary_label || '').trim(),
          }
        : null,
    [enovSettings],
  );
  const innovationsLabel = String(enovSettings?.innovations_label || '').trim() || 'Innovations';

  /**
   * Droits du lecteur, tels que le serveur les a calculés (`/api/staff-plan/content`). Le plan
   * public ne renvoie pas de `viewer` : tout ce qui suit reste donc éteint chez lui, sans
   * condition supplémentaire à écrire.
   */
  const consoleBaseUrl = String(viewer?.console_base_url || '').replace(/\/+$/, '');
  const canEditLocations = !!viewer?.can_edit_locations && !!consoleBaseUrl;
  const canSuggest = !!viewer?.can_report;

  /**
   * Y a-t-il une session à rendre ?
   *
   * Plan des personnels : toujours — on y entre par un compte ou par un laissez-passer de
   * code. Plan public : seulement quand l'établissement le ferme par un code de diffusion ou
   * un mot de passe ; ouvert à tous, il n'y a rien à quitter, et un bouton « Se déconnecter »
   * n'y voudrait rien dire.
   *
   * Borne (`?kiosque=1`) : jamais, un visiteur fermerait l'écran aux suivants.
   */
  const [kiosk] = useState(
    () => !variant.requiresAccount && readKioskModeFromSearch(window.location.search).kiosk,
  );
  const canLogout =
    !kiosk &&
    Boolean(
      variant.requiresAccount ||
      settings?.access_mode === 'code' ||
      settings?.access_mode === 'password',
    );
  /** Réglages ouvrables : une session à rendre, ou plusieurs plans proposés. */
  const hasSettings = canLogout || (maps || []).length > 1;

  /** Envoi d'un signalement attaché au lieu ouvert (commentaires de contexte). */
  const suggestForPlace = useCallback(
    (place) => {
      if (!canSuggest || !place) return null;
      return async (body) => {
        const sent = await submitPlaceSuggestion(
          {
            contextType: place.kind === 'zone' ? 'zone' : 'marker',
            contextId: String(place.id),
            body,
            // Carte réellement servie : le serveur ne cherchait le lieu que sur la carte par
            // défaut, d'où un 404 sur toute autre carte sélectionnable (audit du 19/11, C6).
            mapId: String(map?.id || ''),
          },
          variant,
        );
        // Le message rejoint aussitôt « Mes signalements » sur la fiche : sans ce retour,
        // l'auteur n'avait aucune trace de ce qu'il venait d'envoyer.
        if (sent?.report) addMyReport(sent.report);
        reportPlanUsage('place_suggest', String(place.id), variant);
      };
    },
    [addMyReport, canSuggest, map, variant],
  );

  /** Mes signalements déjà déposés sur le lieu ouvert, avec leur état de traitement. */
  const reportsForPlace = useCallback(
    (place) => {
      if (!place) return EMPTY_REPORTS;
      const kind = place.kind === 'zone' ? 'zone' : 'marker';
      const id = String(place.id);
      return myReports.filter(
        (report) => report.context_type === kind && String(report.context_id) === id,
      );
    },
    [myReports],
  );

  /**
   * Identité visuelle de l'établissement (lot 7) : réglage `ui.plan.brand`, même mécanique
   * que G&L et ForetMap. Sans réglage, l'apparence par défaut du plan est conservée.
   */
  const externalAssetsMode = normalizeExternalAssetsMode(settings?.external_assets_mode);
  setExternalAssetsMode(externalAssetsMode);
  const { brand, style: brandStyle } = useBrandTheme(settings?.brand, {
    prefix: 'plan-brand',
    defaults: PLAN_BRAND_DEFAULTS,
    fontFallback: "'DM Sans', sans-serif",
    externalAssetsMode,
  });
  /**
   * Variables de la coquille : la marque, plus la couleur du halo e-nov
   * (`ui.enov_plan.highlight_color`) quand ce plan en a une — lue par la carte partagée
   * (`--pct-highlight-color`) et par les feuilles basses.
   */
  const highlightColor = String(enovSettings?.highlight_color || '');
  // Second niveau (autres lieux d'innovation) : `--pct-highlight-secondary-color`, que la
  // classe `is-highlight-secondary` rebranche sur `--pct-highlight-color`.
  const secondaryColor = String(enovSettings?.secondary_color || '');
  const shellStyle = useMemo(() => {
    const style = { ...brandStyle };
    if (highlightColor) style['--pct-highlight-color'] = highlightColor;
    if (secondaryColor) style['--pct-highlight-secondary-color'] = secondaryColor;
    return highlightColor || secondaryColor ? style : brandStyle;
  }, [brandStyle, highlightColor, secondaryColor]);

  /**
   * Les feuilles basses sont montées **en portail sous `body`**, donc hors de `.plan-shell` :
   * les variables de marque posées sur la coquille ne les atteignaient pas, et une identité
   * visuelle d'établissement s'arrêtait au bord de la carte
   * (`docs/AUDIT_PLAN_NAVIGATION_UX_2026-09-16.md` N14). On les repose sur la racine du
   * document, d'où tout descend — portail compris.
   */
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    const entries = Object.entries(shellStyle || {});
    for (const [name, value] of entries) {
      if (name.startsWith('--')) root.style.setProperty(name, String(value));
    }
    return () => {
      for (const [name] of entries) {
        if (name.startsWith('--')) root.style.removeProperty(name);
      }
    };
  }, [shellStyle]);

  /**
   * Position de la personne sur le plan (lot 6) : le point bleu, son halo de précision et le
   * cap viennent du noyau partagé. Rien n'est envoyé au serveur.
   */
  const position = useMapPosition({
    georef: map?.geo_anchors || null,
    gpsEnabled: !!map?.gps_enabled,
  });
  const headingUpAllowed =
    !!settings?.heading_up_enabled && !!map?.heading_up_enabled && !!position.available;
  const headingUpPref = useHeadingUpPreference({
    storageKey: HEADING_UP_STORAGE_KEY,
    allowed: headingUpAllowed,
  });
  const scaleCompassAllowed = !!map?.geo_anchors && !!map?.scale_compass_enabled;
  const scaleCompassPref = useScaleCompassPreference({
    storageKey: SCALE_COMPASS_STORAGE_KEY,
    allowed: scaleCompassAllowed,
  });
  /**
   * Hauteur des feuilles basses ouvertes : elle sert à **recadrer la carte** sur la bande qui
   * reste visible. Sans elle, le lieu dont on venait d'ouvrir la fiche atterrissait dessous
   * trois fois sur quatre (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B2).
   */
  const sheetInsetPx = useBottomSheetInset();
  const [positionToast, setPositionToast] = useTimedToastState();
  /**
   * Ce que le mode parcours a à dire au visiteur — aujourd'hui : le QR code d'une affiche qui
   * annonce un parcours disparu. Sans lui, ce cas était silencieux
   * (`docs/AUDIT_PARCOURS_2026-09.md` §2.6).
   */
  const [routeToast, setRouteToast] = useTimedToastState();
  const categoriesById = useMemo(
    () => new Map((categories || []).map((c) => [String(c.id), c])),
    [categories],
  );

  /**
   * Catégories : choix mémorisé sur l'appareil, sinon défauts d'établissement — **dérivé au
   * rendu**, et non posé par un effet.
   *
   * Posé par un effet, il écrasait le choix que la personne venait de faire : l'effet se
   * rejouait à chaque nouvelle identité de `settings` / `categoriesById` (un rechargement du
   * contenu suffit), et, sur un appareil chargé, il pouvait même être exécuté **après** un
   * appui sur une puce. Les filtres se remettaient alors tout seuls au défaut, sans que rien
   * ne l'explique à l'écran (vu en intégration le 17/09/2026, job `quality`).
   *
   * Exception : si l'établissement **change** `default_category_ids`, l'empreinte diverge et
   * un effet ciblé écrase la mémoire appareil (voir plus bas) — ce n'est pas le même cas que
   * « recharger le même contenu ».
   */
  const defaultCategoryIds = useMemo(() => {
    if (!settings) return EMPTY_CATEGORY_IDS;
    const stored = safeLocalStorageReadJson(CATEGORIES_STORAGE_KEY, null);
    const initial = Array.isArray(stored) ? stored : settings.default_category_ids || [];
    return new Set(initial.map(String).filter((id) => categoriesById.has(id)));
  }, [settings, categoriesById, CATEGORIES_STORAGE_KEY]);
  const selectedCategoryIds = chosenCategoryIds ?? defaultCategoryIds;
  const selectedCategoryIdsRef = useRef(selectedCategoryIds);
  selectedCategoryIdsRef.current = selectedCategoryIds;

  /**
   * Changement admin des catégories cochées d'office → écraser le choix mémorisé sur
   * l'appareil et repartir des nouveaux défauts (même en session).
   * Première pose de l'empreinte : on l'enregistre sans toucher à un choix déjà mémorisé
   * (évite d'écraser tous les appareils au déploiement de cette mécanique).
   */
  useEffect(() => {
    if (!settings) return;
    const adminDefaults = settings.default_category_ids || [];
    const fingerprint = fingerprintCategoryDefaults(adminDefaults);
    const storedDefaults = safeLocalStorageReadJson(CATEGORIES_DEFAULTS_STORAGE_KEY, null);
    const storedFingerprint =
      storedDefaults === null ? null : fingerprintCategoryDefaults(storedDefaults);
    if (storedFingerprint === fingerprint) return;
    if (storedDefaults === null) {
      safeLocalStorageWriteJson(CATEGORIES_DEFAULTS_STORAGE_KEY, adminDefaults);
      return;
    }
    const nextDefaults = adminDefaults.map(String).filter((id) => categoriesById.has(id));
    safeLocalStorageWriteJson(CATEGORIES_STORAGE_KEY, nextDefaults);
    safeLocalStorageWriteJson(CATEGORIES_DEFAULTS_STORAGE_KEY, adminDefaults);
    // Poser le choix explicite : le useMemo de `defaultCategoryIds` ne se recalcule pas
    // juste parce que le localStorage a changé.
    setChosenCategoryIds(new Set(nextDefaults));
  }, [settings, categoriesById, CATEGORIES_STORAGE_KEY, CATEGORIES_DEFAULTS_STORAGE_KEY]);
  useEffect(() => {
    if (!settings?.welcome_hint) return;
    if (safeLocalStorageReadJson(WELCOME_STORAGE_KEY, false)) return;
    setWelcomeVisible(true);
  }, [settings, WELCOME_STORAGE_KEY]);

  // Compteur d'usage : une ouverture par chargement de plan.
  useEffect(() => {
    if (!content || openedOnceRef.current) return;
    openedOnceRef.current = true;
    reportPlanUsage('open', String(map?.id || ''), variant);
  }, [content, map, variant]);

  /**
   * Lieux retenus par les puces de catégories. Les lieux **sans catégorie** restent affichés :
   * aucune case à cocher ne peut les ramener, et ce sont en production quatre entrées du lycée
   * et la loge des visiteurs (`docs/AUDIT_PLAN_NAVIGATION_UX_2026-09-16.md` N3).
   */
  const filteredPlaces = useMemo(
    () => filterPlacesByCategories(places, selectedCategoryIds, { keepUncategorized: true }),
    [places, selectedCategoryIds],
  );
  const filteredKeys = useMemo(
    () => new Set(filteredPlaces.map((place) => `${place.kind}:${place.id}`)),
    [filteredPlaces],
  );
  const counts = useMemo(() => countPlacesByCategory(places), [places]);
  /**
   * L'index de recherche porte sur **tous** les lieux, pas seulement sur ceux que le filtre
   * laisse passer : un filtre doit retirer des lieux de la carte, jamais les rendre
   * introuvables. Les résultats hors filtre sont signalés comme tels et restent ouvrables
   * (`docs/AUDIT_PLAN_NAVIGATION_UX_2026-09-16.md` N3).
   */
  const searchIndex = useMemo(
    () =>
      buildPlaceIndex(places, {
        getCategoryLabels: (place) =>
          (place.category_ids || [])
            .map((id) => categoriesById.get(String(id))?.label || '')
            .filter(Boolean),
      }),
    [places, categoriesById],
  );
  const searchMatches = useMemo(
    () => (query.trim() ? searchPlaces(searchIndex, query) : null),
    [query, searchIndex],
  );
  const results = useMemo(() => {
    if (groupPlaces) return groupPlaces.map((place) => ({ place }));
    if (innovationsOpen) return highlightedPlaces.map((place) => ({ place }));
    if (!searchMatches) {
      return filteredPlaces.slice(0, RESULTS_LIMIT).map((place) => ({ place }));
    }
    return searchMatches.slice(0, RESULTS_LIMIT).map((match) => ({
      place: match.place,
      matchedFields: match.matchedFields,
      hiddenByFilter: !filteredKeys.has(`${match.place.kind}:${match.place.id}`),
    }));
  }, [
    groupPlaces,
    innovationsOpen,
    highlightedPlaces,
    searchMatches,
    filteredPlaces,
    filteredKeys,
  ]);
  /** Nombre de lieux que la liste pourrait montrer, limite d'affichage mise à part (N9). */
  const resultsTotal = useMemo(() => {
    if (groupPlaces) return groupPlaces.length;
    if (innovationsOpen) return highlightedPlaces.length;
    return searchMatches ? searchMatches.length : filteredPlaces.length;
  }, [groupPlaces, innovationsOpen, highlightedPlaces, searchMatches, filteredPlaces]);

  const categoriesOf = useCallback(
    (place) =>
      (place?.category_ids || []).map((id) => categoriesById.get(String(id))).filter(Boolean),
    [categoriesById],
  );

  // Les six états de position sont annoncés en toast discret, jamais en bandeau permanent.
  const positionFeedback = position.active ? position.feedback : null;
  useEffect(() => {
    if (!positionFeedback || positionFeedback === 'ok') return;
    const message = PLAN_POSITION_MESSAGES[positionFeedback];
    if (message) setPositionToast(message);
  }, [positionFeedback, setPositionToast]);

  /**
   * Mode parcours — le **noyau partagé** avec la Visite et la carte de travail
   * (`src/shared/map-routes/useMapRouteMode.js`). Le plan portait sa propre copie de cet
   * état ; les trois choses qu'il faisait en plus lui restent, passées en rappels : le toast
   * de rappel après « Quitter », la mesure d'usage, et la fermeture de la liste de résultats
   * au démarrage (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.5). La reprise à l'étape quittée
   * (§2.2) vit désormais dans le noyau seul, et y gagne de survivre à un rechargement.
   *
   * `onStepPlace` : l'étape courante **est** le lieu sélectionné — la carte recadre dessus et
   * sa fiche suit.
   */
  const onRouteStepPlace = useCallback((entry) => {
    if (entry?.place) setSelectedPlace(entry.place);
  }, []);
  const onRouteStartExtra = useCallback(() => {
    setResultsOpen(false);
    setGroupPlaces(null);
    setInnovationsOpen(false);
  }, []);
  const onRouteExitExtra = useCallback(() => {
    setSelectedPlace(null);
    resetGuidanceRef.current?.();
  }, []);
  const onRouteOverviewExtra = useCallback(() => setSelectedPlace(null), []);
  const onRouteExit = useCallback(() => {
    setRouteToast('Pour reprendre : puce Parcours, ou Reprendre.');
  }, [setRouteToast]);
  /** Réglages « Parcours guidés » (vue d'ensemble, caméra, tracé), servis avec le contenu. */
  const routeSettings = useMemo(() => resolveRouteSettings(settings?.routes), [settings]);
  const onRouteUsage = useCallback(
    (event, detail) => reportPlanUsage(event, detail, variant),
    [variant],
  );
  const {
    activeRoute,
    activeRouteSlug,
    routeSteps,
    routeIndex,
    currentRouteEntry,
    routePickerOpen,
    setRoutePickerOpen,
    resumableRouteSlug,
    peekPlace: routePeekPlace,
    setPeekPlace: setRoutePeekPlace,
    startRoute,
    exitRoute,
    resumeRoute,
    goToRouteIndex,
    routePhase,
    beginRouteSteps,
    showRouteOverview,
    resetForMapChange,
  } = useMapRouteMode({
    routes,
    places,
    onStepPlace: onRouteStepPlace,
    onStartExtra: onRouteStartExtra,
    onExitExtra: onRouteExitExtra,
    onOverviewExtra: onRouteOverviewExtra,
    onExit: onRouteExit,
    onUsage: onRouteUsage,
    storageKey: ROUTE_RESUME_STORAGE_KEY,
    overviewEnabled: routeSettings.overviewEnabled,
  });

  /** Habillage du parcours sur la carte : tracé fléché, étapes numérotées, caméra. */
  const stageRoute = useMemo(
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

  activeRouteSlugRef.current = activeRouteSlug;

  /**
   * Zoom sur le lieu avant sa fiche, puis retour à la vue d'avant à la fermeture
   * (`ui.place_focus.*`). Pendant un parcours, la caméra guidée garde la main.
   */
  const placeFocusSettings = useMemo(
    () => resolvePlaceFocusSettings(settings?.place_focus),
    [settings],
  );
  const planViewportApiRef = useRef({});
  const onPlanViewportChange = useCallback((api) => {
    planViewportApiRef.current = api || {};
  }, []);
  const getPlanViewport = useCallback(() => planViewportApiRef.current, []);
  const planPlaceFocusActive = placeFocusSettings.planEnabled && !activeRoute;
  const planPlaceFx = usePlaceFocusFx(placeFocusSettings.fx.plan);
  const placeFocus = usePlaceFocusSequence({
    getViewport: getPlanViewport,
    enabled: planPlaceFocusActive,
    durationMs: placeFocusSettings.durationMs,
    maxZoom: placeFocusSettings.maxZoom,
    restoreOnClose: placeFocusSettings.restoreOnClose,
    resetKey: mapId,
    onFx: planPlaceFx.onFx,
  });
  /** Le lien direct `?lieu=` a cadré un lieu sans vue d'avant : fermer revient au plan entier. */
  const deepLinkFocusedRef = useRef(false);
  const deepLinkTimerRef = useRef(null);
  /** Marges de recadrage courantes (barres basses), calculées plus bas. */
  const mapFocusInsetsRef = useRef(null);

  const openPlace = useCallback(
    (place) => {
      // Pendant un parcours, l'étape courante garde la sélection : le lieu consulté passe par
      // `routePeekPlace`, sans quoi le tap restait sans effet visible (N5).
      if (activeRouteSlugRef.current) {
        setRoutePeekPlace(place);
        setResultsOpen(false);
        setGroupPlaces(null);
        setInnovationsOpen(false);
        reportPlanUsage('place_open', String(place?.id || ''), variant);
        return;
      }
      setResultsOpen(false);
      setGroupPlaces(null);
      setInnovationsOpen(false);
      reportPlanUsage('place_open', String(place?.id || ''), variant);
      pendingPlaceIdRef.current = String(place.id);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', buildPlaceUrl(window.location, String(place.id)));
      }
      // La fiche s'ouvre à mi-hauteur : le lieu est cadré dans la bande qui restera visible.
      const halfSheetPx =
        typeof window !== 'undefined'
          ? computeSnapHeights({ viewportHeight: window.innerHeight || 0 }).half || 0
          : 0;
      const bottom = Math.max(Math.round(halfSheetPx), mapFocusInsetsRef.current?.bottom || 0);
      placeFocus.focusThenOpen(place, () => setSelectedPlace(place), {
        insets: bottom > 0 ? { bottom } : null,
      });
    },
    [setRoutePeekPlace, variant, placeFocus],
  );

  /**
   * Fermer la fiche ne **coupe plus le guidage** : « Y aller » vivait dans la fiche, donc
   * refermer celle-ci arrêtait la direction en cours sans le dire — et la fiche, haute de
   * 55 % de l'écran, cachait justement le point bleu qu'on cherchait à suivre
   * (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B4 et B5). Le guidage s'arrête désormais
   * sur « Arrêter », et nulle part ailleurs.
   */
  const closePlace = useCallback(() => {
    setSelectedPlace(null);
    pendingPlaceIdRef.current = null;
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', buildPlaceUrl(window.location, ''));
    }
    if (placeFocus.hasSnapshot()) {
      placeFocus.restore();
    } else if (
      deepLinkFocusedRef.current &&
      planPlaceFocusActive &&
      placeFocusSettings.restoreOnClose
    ) {
      planViewportApiRef.current.fitMapAnimated?.();
    }
    deepLinkFocusedRef.current = false;
  }, [placeFocus, planPlaceFocusActive, placeFocusSettings.restoreOnClose]);

  /**
   * Réaffirme `?lieu=` après un retour d'historique.
   *
   * Les feuilles basses empilent une entrée d'historique à l'ouverture et la dépilent à la
   * fermeture (`useDialogA11y`). Or `openPlace` écrit l'URL **sur l'entrée courante**,
   * qui est justement celle de la feuille de résultats : la fermer déclenche `history.back()`,
   * et l'adresse revient à celle d'avant — sans le lieu. Conséquence visible : après avoir
   * tapé un résultat de recherche, l'adresse ne portait plus le lieu, donc recharger la page
   * ou copier l'URL de la barre d'adresse perdait la sélection. (Le bouton « Partager », lui,
   * construit son lien depuis l'état : il n'était pas touché, ce qui explique que personne
   * ne l'ait vu.)
   *
   * L'écriture immédiate reste utile — elle suffit quand aucune surcouche n'est ouverte, par
   * exemple en cliquant directement sur la carte. Cet effet ne fait que la rétablir quand une
   * fermeture de feuille vient de l'emporter.
   *
   * Le recul arrive quelques millisecondes après le choix, donc **pendant** le zoom vers un lieu
   * dessiné : `selectedPlace` vaut encore l'ancien lieu, ou aucun. `pendingPlaceIdRef` passe
   * donc avant la sélection — sans lui, l'adresse restait sans lieu ou nommait le précédent.
   */
  useEffect(() => {
    // La sélection a rejoint le choix : c'est elle qui fait foi désormais.
    pendingPlaceIdRef.current = null;
    if (typeof window === 'undefined' || !window.history?.replaceState) return undefined;
    const syncPlaceParam = () => {
      const wanted = pendingPlaceIdRef.current ?? (selectedPlace ? String(selectedPlace.id) : '');
      if (readPlaceIdFromLocation(window.location.search) === wanted) return;
      window.history.replaceState(null, '', buildPlaceUrl(window.location, wanted));
    };
    // Le listener de `overlayHistory` est posé avant celui-ci : la feuille a donc déjà traité
    // le retour quand nous réaffirmons l'adresse.
    window.addEventListener('popstate', syncPlaceParam);
    return () => window.removeEventListener('popstate', syncPlaceParam);
  }, [selectedPlace]);

  /**
   * Même traitement pour `?map_id=`, et pour la même raison : le changement de plan se fait
   * **depuis une feuille basse**, dont la fermeture dépile une entrée d'historique et emporte
   * l'adresse qu'on venait d'écrire. Sans cette réaffirmation, le plan choisi disparaissait
   * de la barre d'adresse aussitôt les réglages refermés — donc du lien qu'on y copie.
   */
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history?.replaceState) return undefined;
    const syncMapParam = () => {
      if (readMapIdFromLocation(window.location.search) === mapId) return;
      window.history.replaceState(null, '', buildMapUrl(window.location, mapId));
    };
    syncMapParam();
    window.addEventListener('popstate', syncMapParam);
    return () => window.removeEventListener('popstate', syncMapParam);
  }, [mapId]);

  // Lien profond `?lieu=` : une seule fois, au premier contenu reçu.
  useEffect(() => {
    if (deepLinkAppliedRef.current || places.length === 0) return;
    deepLinkAppliedRef.current = true;
    const wanted = readPlaceIdFromLocation(
      typeof window === 'undefined' ? '' : window.location.search,
    );
    if (!wanted) return;
    const found = places.find((place) => String(place.id) === wanted);
    if (!found) return;
    setSelectedPlace(found);
    // Le cadrage automatique est coupé quand le zoom sur le lieu est actif : c'est donc ici
    // qu'on centre le lieu, une fois le plan mesuré (première charge).
    if (planPlaceFocusActive) {
      deepLinkFocusedRef.current = true;
      const pct = planPlaceFocusPct(found, parsePctPolygonPoints);
      if (pct) {
        deepLinkTimerRef.current = setTimeout(() => {
          deepLinkTimerRef.current = null;
          planViewportApiRef.current.focusOnPct?.(pct, {
            insets: mapFocusInsetsRef.current,
          });
        }, 250);
      }
    }
  }, [places, planPlaceFocusActive]);
  // Annulée au démontage seulement : l'effet ci-dessus se relance (et sort aussitôt) à chaque
  // changement de `places`, ce qui ne doit pas perdre le centrage en attente.
  useEffect(
    () => () => {
      if (deepLinkTimerRef.current != null) clearTimeout(deepLinkTimerRef.current);
    },
    [],
  );

  // Recherche : compteur d'usage (mots tapés) + recherche vide (mots manquants au plan).
  const searchReportedRef = useRef('');
  const emptyReportedRef = useRef('');
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    if (searchReportedRef.current !== trimmed) {
      searchReportedRef.current = trimmed;
      reportPlanUsage('search', trimmed.slice(0, 60), variant);
    }
    if (results.length > 0 || emptyReportedRef.current === trimmed) return;
    emptyReportedRef.current = trimmed;
    reportPlanUsage('search_empty', trimmed.slice(0, 60), variant);
  }, [query, results, variant]);

  const onQueryChange = useCallback((next) => {
    setQuery(next);
    setGroupPlaces(null);
    setInnovationsOpen(false);
    setResultsOpen(Boolean(next.trim()));
  }, []);

  /**
   * Plan e-nov : la puce « Innovations » ouvre la liste des lieux mis en avant, dans la même
   * feuille basse que les résultats — on les parcourt un à un, la carte restant visible.
   */
  const openInnovations = useCallback(() => {
    if (!highlightedPlaces.length) return;
    setGroupPlaces(null);
    setQuery('');
    setInnovationsOpen(true);
    setResultsOpen(true);
    reportPlanUsage('innovations_open', String(highlightedPlaces.length), variant);
  }, [highlightedPlaces, variant]);

  /**
   * Tap sur un groupe de repères qui ne se sépare pas au zoom : ses lieux montent dans la
   * feuille basse. C'est l'option accessible de l'« éventail » des cartes web — au doigt,
   * une liste vaut mieux que des pastilles qui s'écartent en cercle.
   */
  const openGroup = useCallback(
    (groupMarkers) => {
      const ids = new Set((groupMarkers || []).map((m) => String(m.id)));
      const list = places.filter((place) => place.kind === 'marker' && ids.has(String(place.id)));
      if (list.length === 0) return;
      setInnovationsOpen(false);
      setGroupPlaces(list);
      setResultsOpen(true);
    },
    [places],
  );

  const toggleCategory = useCallback(
    (id) => {
      // Part de la sélection **effective** (choix explicite ou défaut dérivé), jamais d'un
      // état qui serait encore `null` : le premier appui doit ajouter une catégorie au défaut
      // affiché, pas à un ensemble vide invisible.
      const next = new Set(selectedCategoryIdsRef.current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      safeLocalStorageWriteJson(CATEGORIES_STORAGE_KEY, [...next]);
      setChosenCategoryIds(next);
    },
    [CATEGORIES_STORAGE_KEY],
  );

  const resetCategories = useCallback(() => {
    safeLocalStorageWriteJson(CATEGORIES_STORAGE_KEY, []);
    setChosenCategoryIds(EMPTY_CATEGORY_IDS);
  }, [CATEGORIES_STORAGE_KEY]);

  /**
   * « Y aller » : la carte trace une **ligne droite** entre la position et le lieu, avec la
   * distance. Ce n'est pas un itinéraire — le plan ne connaît pas encore les chemins, et
   * mieux vaut une direction honnête qu'un trajet inventé. L'état vit dans le hook partagé
   * `shared/map-guide/useMapGuidance` (la Visite ForetMap montre le même guidage).
   *
   * Viser un lieu **rend la carte** : la fiche se referme, la barre de guidage la remplace.
   * C'est tout l'objet du geste — voir où l'on est par rapport au lieu, ce qu'une feuille
   * couvrant 55 % de l'écran interdisait (B4).
   */
  /** « Commencer le parcours » : l'étape choisie, et « Me situer » allumé si possible. */
  const onBeginRoute = useCallback(
    (index) => {
      beginRouteSteps(index);
      if (routeSettings.autoLocate && position.available && !position.active) {
        reportPlanUsage('locate', 'on', variant);
        position.toggle();
      }
    },
    [beginRouteSteps, routeSettings.autoLocate, position, variant],
  );
  const onGuidanceStart = useCallback(
    (place) => {
      reportPlanUsage('go', String(place.id), variant);
      if (!position.active) position.toggle();
      // « Y aller » : la carte reste sur le lieu visé, pas sur la vue d'avant le zoom.
      placeFocus.forget();
      deepLinkFocusedRef.current = false;
      if (!activeRouteSlugRef.current) closePlace();
    },
    [position, closePlace, variant, placeFocus],
  );
  const onGuidanceStop = useCallback(() => {
    reportPlanUsage('go_stop', '', variant);
  }, [variant]);
  const {
    guidedPlace: guidanceTargetPlace,
    goTo: goToPlace,
    stop: stopGuidance,
    isTarget: isGuidanceTarget,
    reset: resetGuidance,
  } = useMapGuidance({ places, onGoTo: onGuidanceStart, onStop: onGuidanceStop });
  resetGuidanceRef.current = resetGuidance;

  // En mode parcours, la cible est l'étape courante : « Y aller » suit le parcours.
  const targetPlace = currentRouteEntry ? currentRouteEntry.place : guidanceTargetPlace;
  const targetPct = useMemo(
    () => (targetPlace ? planPlaceFocusPct(targetPlace, parsePctPolygonPoints) : null),
    [targetPlace],
  );
  /**
   * Lieux dessinés sur la carte : ceux du filtre, **plus** le lieu ouvert et le lieu visé s'ils
   * en sortent. Ouvrir un résultat hors filtre (ou un lien profond) montrait sinon une fiche
   * sans rien sur la carte (`docs/AUDIT_PLAN_NAVIGATION_UX_2026-09-16.md` N3).
   *
   * Identités stables : `filter` recrée un tableau à chaque rendu, ce qui relancerait le
   * regroupement et le rendu des repères pour rien.
   */
  const shownPlaces = useMemo(() => {
    const extra = [selectedPlace, routePeekPlace, targetPlace].filter(
      (place) => place && !filteredKeys.has(`${place.kind}:${place.id}`),
    );
    if (extra.length === 0) return filteredPlaces;
    const seen = new Set();
    return [...filteredPlaces, ...extra].filter((place) => {
      const key = `${place.kind}:${place.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [filteredPlaces, filteredKeys, selectedPlace, routePeekPlace, targetPlace]);
  const mapZones = useMemo(() => shownPlaces.filter((p) => p.kind === 'zone'), [shownPlaces]);
  const mapMarkers = useMemo(() => shownPlaces.filter((p) => p.kind === 'marker'), [shownPlaces]);

  const targetDistanceM = useMemo(
    () =>
      position.positionPct && targetPct
        ? distanceMetersBetweenPct(position.positionPct, targetPct, position.planSize)
        : null,
    [position.positionPct, position.planSize, targetPct],
  );

  /**
   * Lieu guidé hors parcours : c'est lui qui porte la barre de guidage. Pendant un parcours,
   * la barre d'étape fait déjà ce travail.
   */
  const guidedPlace = activeRoute ? null : targetPlace;

  /**
   * Marges de recadrage de la carte : tout ce qui mange le bas de l'écran (feuille basse
   * ouverte, barre d'étape, barre de guidage). Sans elles, la carte centrait le lieu
   * sélectionné au milieu de la **scène** — c'est-à-dire sous la feuille
   * (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B2).
   */
  /**
   * Feuille si haute qu'aucune commande de carte ne tient plus au-dessus (cran plein) : mieux
   * vaut les effacer que les laisser sous la feuille, visibles et intouchables (B1). Le seuil
   * passe au-dessus du cran `half` (55 %), qui reste le cran d'ouverture des deux feuilles.
   */
  const controlsHidden =
    sheetInsetPx > 0 &&
    typeof window !== 'undefined' &&
    sheetInsetPx > (window.innerHeight || 0) * 0.66;

  const mapFocusInsets = useMemo(() => {
    // Barre d'étape : sa hauteur **mesurée**, qui varie avec le texte de l'étape et son
    // dépliage. La constante ne sert que le premier rendu, avant la première mesure
    // (`docs/AUDIT_PARCOURS_2026-09-17.md` §2.7).
    const bars = activeRoute
      ? routeBarHeight || PLAN_ROUTE_BAR_FOCUS_INSET_PX
      : guidedPlace
        ? PLAN_GUIDE_BAR_FOCUS_INSET_PX
        : 0;
    const bottom = Math.max(bars, Math.round(sheetInsetPx) || 0);
    return bottom > 0 ? { bottom } : null;
  }, [activeRoute, guidedPlace, sheetInsetPx, routeBarHeight]);
  mapFocusInsetsRef.current = mapFocusInsets;

  /**
   * Distance à vol d'oiseau d'un lieu quelconque, formatée — pour la liste de résultats
   * (`docs/AUDIT_PLAN_AFFICHAGE_2026-09-13.md` N4). Chaîne vide tant que la position n'est
   * pas active : mieux vaut ne rien dire qu'annoncer une distance depuis un point inconnu.
   */
  const distanceOfPlace = useCallback(
    (place) => {
      if (!position.positionPct || !place) return '';
      const pct = planPlaceFocusPct(place, parsePctPolygonPoints);
      if (!pct) return '';
      return formatDistanceFr(
        distanceMetersBetweenPct(position.positionPct, pct, position.planSize),
      );
    },
    [position.positionPct, position.planSize],
  );

  /**
   * Lien profond `?parcours=` : ouvre le parcours dès que le contenu est là — et **le dit**
   * quand le slug ne correspond à rien. Une affiche imprimée survit à la dépublication, à la
   * suppression et au changement de slug du parcours qu'elle annonce : le visiteur qui scanne
   * doit apprendre que le parcours n'existe plus, pas arriver sur un plan nu
   * (`docs/AUDIT_PARCOURS_2026-09.md` §2.6). La garde porte sur le contenu chargé, et non plus
   * sur `routes.length` : un plan sans aucun parcours publié restait muet.
   */
  const routeLinkAppliedRef = useRef(false);
  useEffect(() => {
    if (routeLinkAppliedRef.current || !content) return;
    routeLinkAppliedRef.current = true;
    const wanted = readRouteSlugFromLocation(
      typeof window === 'undefined' ? '' : window.location.search,
    );
    if (!wanted) return;
    const found = routes.find((route) => route.slug === wanted);
    if (found) {
      // Comme depuis la puce : vue d'ensemble d'abord si le réglage le prévoit.
      startRoute(found);
      return;
    }
    setRouteToast('Ce parcours n’est plus disponible.');
  }, [content, routes, setRouteToast, startRoute]);

  /**
   * Aligne `?parcours=` après les history.back() des feuilles qui se ferment au démarrage.
   * Placé après l'effet lien profond pour ne pas effacer `?parcours=` avant lecture.
   */
  useEffect(() => {
    if (!routeLinkAppliedRef.current) return;
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    const wanted = activeRouteSlug || '';
    const current = readRouteSlugFromLocation(window.location.search);
    if (current === wanted) return;
    window.history.replaceState(null, '', buildRouteUrl(window.location, wanted));
  }, [activeRouteSlug, content]);

  // Bandeau « hors ligne » : le plan reste consultable grâce au service worker.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const goOnline = () => setOffline(false);
    const goOffline = () => {
      setOffline(true);
      reportPlanUsage('offline_view', String(map?.id || ''), variant);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [map, variant]);

  const submitAccessCode = useCallback(
    async (code) => {
      await submitPlanAccessCode(code, variant);
      // Le laissez-passer (cookie) est posé par la réponse du `POST` : la charge se relit sans
      // le code, qui n'a rien à faire dans l'adresse d'une lecture (cache du service worker,
      // journaux de requêtes).
      allowContent();
      reload();
    },
    [allowContent, reload, variant],
  );

  const dismissWelcome = useCallback(() => {
    setWelcomeVisible(false);
    safeLocalStorageWriteJson(WELCOME_STORAGE_KEY, true);
  }, [WELCOME_STORAGE_KEY]);

  /**
   * Changement de plan (« Réglages → Plan affiché »).
   *
   * Tout ce qui décrivait le plan quitté s'en va : recherche, sélection, groupe ouvert,
   * guidage, parcours en cours. Les identifiants de lieux et les slugs de parcours ne sont
   * uniques que sur leur carte — garder l'état reviendrait à viser un lieu qui n'existe plus
   * ici. Les filtres repartent des défauts de l'établissement (`setChosenCategoryIds(null)`),
   * la mémoire de chaque plan restant dans sa propre clé (`planStorageKeys`).
   *
   * L'adresse suit, débarrassée de `?lieu=` et `?parcours=` : un lien copié après changement
   * de plan doit rouvrir ce plan-là, et rien de l'ancien.
   */
  const selectMap = useCallback(
    (nextMapId) => {
      const id = String(nextMapId || '').trim();
      // Le plan affiché ne se re-choisit pas — sauf quand la lecture d'un autre a échoué :
      // y revenir réaligne alors le plan demandé (mémoire, adresse) sur celui qu'on voit.
      if (!id || (id === String(map?.id || '') && !mapLoadFailed)) return;
      safeLocalStorageWriteJson(MAP_ID_STORAGE_KEY, id);
      // Re-choisir le plan dont la lecture a échoué : `setMapId` ne changerait rien, on relance.
      if (id === mapId) {
        if (mapLoadFailed) reload();
      } else {
        setMapId(id);
      }
      setSettingsOpen(false);
      setFiltersOpen(false);
      setResultsOpen(false);
      setGroupPlaces(null);
      setInnovationsOpen(false);
      setQuery('');
      setSelectedPlace(null);
      pendingPlaceIdRef.current = null;
      setChosenCategoryIds(null);
      resetForMapChange();
      resetGuidanceRef.current?.();
      // Les liens profonds ont déjà été appliqués — et ils désignaient l'autre plan : ils ne
      // doivent pas se rejouer sur celui-ci.
      deepLinkAppliedRef.current = true;
      routeLinkAppliedRef.current = true;
      reportPlanUsage('map_switch', id, variant);
      // `?lieu=` et `?parcours=` s'en vont ici ; `?map_id=` est (ré)affirmé par son propre
      // effet, qui survit au `history.back()` de la feuille qui se referme.
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', buildRouteUrl(window.location, ''));
      }
    },
    [MAP_ID_STORAGE_KEY, map, mapId, mapLoadFailed, reload, resetForMapChange, variant],
  );

  /**
   * Renoncer au plan qui n'a pas pu être chargé : le plan demandé (mémoire de l'appareil,
   * adresse) redevient celui qu'on voit, pour qu'un rechargement de page — hors ligne surtout —
   * ne retombe pas sur un plan illisible. Rien d'autre n'est réinitialisé : on reste où l'on est.
   */
  const keepDisplayedMap = useCallback(() => {
    const id = String(map?.id || '');
    if (!id) return;
    safeLocalStorageWriteJson(MAP_ID_STORAGE_KEY, id);
    setMapId(id);
  }, [MAP_ID_STORAGE_KEY, map]);

  /**
   * Déconnexion. Le serveur oublie le laissez-passer (cookie `HttpOnly`), l'appareil oublie
   * le jeton du compte, puis l'UI ferme la session tout de suite (`lockSession`) : le cache
   * stale-while-revalidate du service worker (plan / e-nov) pouvait sinon resservir la charge
   * et laisser le plan ouvert. La purge SW est attendue, puis une relecture `no-store`
   * confirme la 401 sans rouvrir sur une copie périmée. Pas de `location.reload()`.
   *
   * Le code d'un lien (`?code=`) a quitté l'adresse dès son échange. S'il est encore en
   * attente (échange interrompu par le réseau), il part avec la session : rejoué au
   * rechargement, il reposerait le laissez-passer et la déconnexion n'aurait rien déconnecté.
   */
  const logout = useCallback(async () => {
    await submitPlanLogout(variant);
    variant.clearToken?.();
    forgetLinkCode();
    stripLinkCodeFromAddress();
    setSettingsOpen(false);
    // Charge hors ligne du plan/e-nov : ne doit pas survivre au rendu du laissez-passer.
    // Staff : aucune API en cache (`PWA_PROFILES.staff`) — purge idempotente. Les photos des
    // lieux (`/uploads/`), elles, sont gardées sur tous les plans, lieux réservés compris.
    await Promise.all([purgeCachedPlanApi(), purgeCachedUserMedia()]);
    lockSession();
    await reload({ bypassCache: true });
  }, [forgetLinkCode, lockSession, reload, variant]);

  /**
   * Un plan mémorisé qui n'est plus proposé (retiré des réglages, dépublié) répond `400`.
   * On retombe alors sur le plan réglé par l'établissement plutôt que de laisser l'écran
   * « Le plan n'a pas pu être chargé » à quelqu'un qui n'a rien fait de mal.
   */
  useEffect(() => {
    if (!mapId || error?.status !== 400) return;
    safeLocalStorageWriteJson(MAP_ID_STORAGE_KEY, '');
    // L'adresse suit toute seule (effet de synchronisation de `?map_id=`) : sinon le plan
    // disparu reviendrait au prochain chargement de la page.
    setMapId('');
  }, [error, mapId, MAP_ID_STORAGE_KEY]);

  // Plan des personnels : le serveur n'a reconnu ni compte ni laissez-passer. On propose la
  // connexion, et la saisie du code seulement si un administrateur l'a activée.
  if (authRequired) {
    return (
      <div className="plan-shell plan-shell--state">
        <PlanAccountGate
          title={title}
          intro={variant.accessIntro}
          codeAvailable={codeAvailable}
          codeKind={accessKind}
          onSubmitCode={submitAccessCode}
        />
      </div>
    );
  }

  if (accessRequired) {
    return (
      <div className="plan-shell plan-shell--state">
        <AccessCodeGate
          className="plan-access-gate"
          title={title}
          intro={accessIntroFor(variant, accessKind)}
          kind={accessKind}
          onSubmit={submitAccessCode}
        />
        {/* Notice publique, lisible sans le code (audit RGPD du 30/09/2026, RG1). */}
        <PrivacyNoticeLink className="plan-access-gate__privacy" />
      </div>
    );
  }

  if (loading && !content) {
    return (
      <div className="plan-shell plan-shell--state">
        <p className="plan-state">Chargement du plan…</p>
      </div>
    );
  }

  if (error && !content) {
    return (
      <div className="plan-shell plan-shell--state">
        <p className="plan-state plan-state--error">Le plan n’a pas pu être chargé.</p>
        <button type="button" className="shared-btn shared-btn--primary" onClick={reload}>
          Réessayer
        </button>
      </div>
    );
  }

  const hasMapImage = Boolean(map?.map_image_url);
  /**
   * Lieu dont la fiche est ouverte : l'étape d'un parcours reste pilotée par sa barre, mais un
   * lieu consulté en cours de parcours a droit à sa fiche (N5).
   */
  const sheetPlace = activeRoute ? routePeekPlace : selectedPlace;
  // Lien direct du lieu ouvert : c'est l'URL que porte un QR code interne, la fiche doit
  // pouvoir la montrer (`PlanPlaceSheet` savait l'afficher, personne ne la lui passait).
  const shareUrl =
    sheetPlace && typeof window !== 'undefined'
      ? `${window.location.origin}${buildPlaceUrl(window.location, String(sheetPlace.id))}`
      : '';

  return (
    <div className="plan-shell" style={shellStyle}>
      <PlanTopBar
        title={title}
        logoUrl={brand.logoUrl}
        labelLogo={variant.labelLogo || null}
        query={query}
        onQueryChange={onQueryChange}
        onFocusSearch={() => setResultsOpen(true)}
        resultCount={results.length}
        help={
          <PlanHelp
            welcomeHint={settings?.welcome_hint || ''}
            canLocate={position.available}
            hasRoutes={(routes || []).some((r) => (r?.steps || []).length > 0)}
            onOpen={() => reportPlanUsage('help_open', 'plan', variant)}
            highlightListLabel={highlightedPlaces.length ? innovationsLabel : ''}
          />
        }
        tools={
          /* Pas de bouton quand il n'y aurait rien derrière : un plan public unique n'a ni
             session à rendre ni autre plan à proposer. */
          hasSettings ? (
            <button
              type="button"
              className="plan-topbar__tool"
              aria-expanded={settingsOpen}
              aria-label="Réglages"
              title="Réglages"
              data-testid="plan-settings-button"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <span aria-hidden>⚙️</span>
            </button>
          ) : null
        }
      />

      {/*
        Plan e-nov : bascule directe entre les cartes publiées (lycée, complexe sportif…).
        Ailleurs, le choix reste dans « Réglages → Plan affiché » ; ici, le visiteur (un jury)
        ne doit pas avoir à deviner qu'un second site existe.
      */}
      {variant.mapSwitcher && (maps || []).length > 1 && (maps || []).length <= 4 ? (
        <nav className="plan-map-switch" aria-label="Plan affiché" data-testid="plan-map-switch">
          {(maps || []).map((entry) => {
            const id = String(entry.id);
            const current = id === String(map?.id || '');
            return (
              <button
                key={id}
                type="button"
                className={`plan-map-switch__btn${current ? ' is-active' : ''}`}
                aria-pressed={current}
                title={entry.label || id}
                onClick={() => selectMap(id)}
              >
                {entry.label || id}
              </button>
            );
          })}
        </nav>
      ) : null}

      {/*
        La puce Parcours reste hors du bandeau scrollable : `overflow-x: auto` +
        `overflow-y: hidden` y coupait la liste déroulante, qui s'ouvrait alors
        sous la carte (empilement). Les puces de catégories gardent le défilement.
      */}
      <div className="plan-filters">
        <div className="plan-filters__row">
          {highlightedPlaces.length > 0 ? (
            <button
              type="button"
              className={`plan-chip plan-chip--innovations${
                innovationsOpen && resultsOpen ? ' is-active' : ''
              }`}
              aria-expanded={innovationsOpen && resultsOpen}
              data-testid="plan-innovations-button"
              onClick={openInnovations}
            >
              <span aria-hidden>💡</span> {innovationsLabel}
              <span className="plan-chip__count">{highlightedPlaces.length}</span>
            </button>
          ) : null}
          <PlanRoutePicker
            routes={routes}
            places={places}
            onStart={startRoute}
            open={routePickerOpen}
            onToggle={setRoutePickerOpen}
          />
          <div className="plan-filters__scroll">
            {(categories || []).length > 0 ? (
              <button
                type="button"
                className={`plan-chip plan-chip--filters${selectedCategoryIds.size > 0 ? ' is-active' : ''}`}
                aria-expanded={filtersOpen}
                data-testid="plan-filters-button"
                onClick={() => setFiltersOpen((open) => !open)}
              >
                Filtres
                {selectedCategoryIds.size > 0 ? (
                  <span className="plan-chip__count">{selectedCategoryIds.size}</span>
                ) : null}
              </button>
            ) : null}
            <PlanCategoryChips
              categories={categories}
              selectedIds={selectedCategoryIds}
              onToggle={toggleCategory}
              onReset={resetCategories}
              counts={counts}
            />
          </div>
        </div>
      </div>

      <main className="plan-main" role="main">
        {hasMapImage && filteredPlaces.length === 0 ? (
          <p className="plan-empty" role="status">
            Aucun lieu dans cette sélection de catégories.{' '}
            <button type="button" className="plan-empty__reset" onClick={resetCategories}>
              Tout afficher
            </button>
          </p>
        ) : null}
        {hasMapImage ? (
          <PlanMapStage
            map={map}
            zones={mapZones}
            markers={mapMarkers}
            /* Le lieu visé reste mis en avant même fiche refermée : pendant le guidage, la
               carte doit montrer *où l'on va*, pas seulement d'où part le trait (B4). */
            selectedPlace={routePeekPlace || selectedPlace || guidedPlace}
            autoFocusSelected={!planPlaceFocusActive}
            placeFocusFx={planPlaceFx.fx}
            placeFocusStatus={placeFocus.statusMessage}
            onViewportChange={onPlanViewportChange}
            onSelectPlace={openPlace}
            onOpenGroup={openGroup}
            labelsClickable
            highlightBadge={enovSettings?.badge_enabled ? HIGHLIGHT_BADGE : ''}
            highlightLabel={enovSettings ? HIGHLIGHT_TITLE : ''}
            revealOnClose={variant.revealOnClose === true}
            categoriesById={categoriesById}
            position={position}
            onLocateToggle={() => {
              reportPlanUsage('locate', position.active ? 'off' : 'on', variant);
              position.toggle();
            }}
            headingUpAllowed={headingUpAllowed}
            headingUpEffective={headingUpPref.effective && position.active}
            headingUpUserEnabled={headingUpPref.userEnabled}
            onHeadingUpToggle={() => {
              const next = !headingUpPref.userEnabled;
              reportPlanUsage('heading_up', next ? 'on' : 'off', variant);
              headingUpPref.setEnabled(next);
            }}
            scaleCompassAllowed={scaleCompassAllowed}
            scaleCompassEffective={scaleCompassPref.effective}
            onScaleCompassToggle={scaleCompassPref.toggle}
            targetPct={targetPct}
            routeLineAnimated={routeSettings.lineAnimated}
            focusInsets={mapFocusInsets}
            route={stageRoute}
            attribution={settings?.attribution || ''}
            schoolLogoUrl={PLAN_SCHOOL_LOGO_URL}
            /* Feuille ouverte : la colonne de commandes ne tient pas dans la bande de carte
               qui reste (122 px pour 252 px de colonne sur un iPhone 13) — elle se replie en
               rangée juste au-dessus (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B1). */
            controlsClassName={`plan-map-controls fm-pct-map-controls${
              sheetInsetPx > 0 ? ' is-compact' : ''
            }${controlsHidden ? ' is-hidden' : ''}`}
          />
        ) : (
          <p className="plan-state">Aucun fond de plan n’est encore publié pour ce lieu.</p>
        )}

        {/* Le bandeau d'accueil vit **dans la carte**, pas sur la coquille : posé sur
            `.plan-shell`, il recouvrait intégralement le bouton d'aide de la barre haute — la
            seule explication du produit, au moment exact où le visiteur est neuf
            (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` G1). */}
        {welcomeVisible && settings?.welcome_hint ? (
          <div className="plan-welcome" role="status">
            <p className="plan-welcome__text">{settings.welcome_hint}</p>
            <button type="button" className="plan-welcome__close" onClick={dismissWelcome}>
              J’ai compris
            </button>
          </div>
        ) : null}
      </main>

      {offline ? (
        <p className="plan-offline" role="status">
          Hors ligne — plan mémorisé sur cet appareil.
        </p>
      ) : null}

      {loadErrorVisible ? (
        <div
          className={`plan-load-error${offline ? ' plan-load-error--below-offline' : ''}`}
          role="alert"
          data-testid="plan-load-error"
        >
          <p className="plan-load-error__text">
            {mapLoadFailed
              ? `${requestedMapLabel ? `Le plan « ${requestedMapLabel} »` : 'Ce plan'} n’a pas pu être chargé. Le plan affiché reste le précédent.`
              : 'Le plan n’a pas pu être actualisé.'}
          </p>
          <button type="button" className="plan-load-error__btn" onClick={() => reload()}>
            Réessayer
          </button>
          {mapLoadFailed ? (
            <button type="button" className="plan-load-error__btn" onClick={keepDisplayedMap}>
              Garder le plan affiché
            </button>
          ) : (
            <button
              type="button"
              className="plan-load-error__close"
              aria-label="Fermer ce message"
              onClick={() => setLoadErrorDismissed(true)}
            >
              ×
            </button>
          )}
        </div>
      ) : null}

      {!activeRoute && resumableRouteSlug ? (
        <div className="plan-route-resume">
          <button type="button" className="plan-route-resume__btn" onClick={resumeRoute}>
            Reprendre le parcours
          </button>
        </div>
      ) : null}

      {guidedPlace ? (
        <PlanGuideBar
          place={guidedPlace}
          distanceLabel={position.positionPct ? formatDistanceFr(targetDistanceM) : ''}
          positionActive={position.active && !!position.positionPct}
          canLocate={position.available}
          onStop={stopGuidance}
          onOpenPlace={() => openPlace(guidedPlace)}
          onLocate={() => {
            reportPlanUsage('locate', 'on', variant);
            if (!position.active) position.toggle();
          }}
        />
      ) : null}

      {activeRoute ? (
        <PlanRouteBar
          route={activeRoute}
          steps={routeSteps}
          index={routeIndex}
          phase={routePhase}
          onBegin={onBeginRoute}
          onShowOverview={showRouteOverview}
          onGoToIndex={goToRouteIndex}
          onExit={exitRoute}
          onHeight={setRouteBarHeight}
          canLocate={position.available}
          distanceLabel={
            currentRouteEntry && position.positionPct ? formatDistanceFr(targetDistanceM) : ''
          }
        />
      ) : null}

      <PlanResultsSheet
        open={resultsOpen}
        onClose={() => {
          setResultsOpen(false);
          setGroupPlaces(null);
          setInnovationsOpen(false);
        }}
        title={
          groupPlaces
            ? `Lieux regroupés (${groupPlaces.length})`
            : innovationsOpen
              ? `${innovationsLabel} (${highlightedPlaces.length})`
              : null
        }
        query={query}
        results={results}
        onSelect={openPlace}
        categoriesOf={categoriesOf}
        distanceOf={distanceOfPlace}
        totalCount={resultsTotal}
        filterActive={selectedCategoryIds.size > 0}
        highlightTag={enovSettings ? 'Espace retenu' : ''}
        secondaryHighlightTag={enovSettings ? 'Autre lieu' : ''}
      />

      <PlanFiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        categories={categories}
        selectedIds={selectedCategoryIds}
        onToggle={toggleCategory}
        onReset={resetCategories}
        counts={counts}
        shownCount={filteredPlaces.length}
        totalCount={places.length}
      />

      <PlanSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        maps={maps}
        currentMapId={String(map?.id || '')}
        onSelectMap={selectMap}
        canLogout={canLogout}
        onLogout={logout}
        sessionHint={
          variant.requiresAccount
            ? 'Ferme votre session sur cet appareil : le plan des personnels redemandera la connexion.'
            : 'Oublie le code d’accès mémorisé sur cet appareil : le plan le redemandera.'
        }
      />

      <PlanPlaceSheet
        place={sheetPlace}
        onClose={activeRoute ? () => setRoutePeekPlace(null) : closePlace}
        shareUrl={shareUrl}
        categories={categoriesOf(sheetPlace)}
        canLocate={position.available}
        onGoTo={goToPlace}
        isTarget={isGuidanceTarget(sheetPlace)}
        distanceLabel={isGuidanceTarget(sheetPlace) ? formatDistanceFr(targetDistanceM) : ''}
        secondaryAction={
          activeRoute && routePeekPlace
            ? { label: 'Revenir à l’étape', onClick: () => setRoutePeekPlace(null) }
            : null
        }
        /* Pendant un parcours, la fiche s'ouvre au cran bas : à mi-hauteur elle recouvrait
           entièrement la barre d'étape (B3). La barre reste la commande principale ; la fiche
           se tire vers le haut pour lire. */
        initialSnap={activeRoute && routePeekPlace ? 'peek' : 'half'}
        editUrl={canEditLocations ? consoleBaseUrl : ''}
        onSuggest={suggestForPlace(sheetPlace)}
        myReports={reportsForPlace(sheetPlace)}
        highlightTitle={enovSettings ? HIGHLIGHT_TITLE : ''}
        highlightTierLabels={highlightTierLabels}
      />

      <FixedToast className="plan-toast">{positionToast || routeToast}</FixedToast>
    </div>
  );
}
