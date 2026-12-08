import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { GuidedTourOverlay } from '../../shared/components/GuidedTourOverlay.jsx';
import { useGuidedTour } from '../../shared/hooks/useGuidedTour.js';
import { createTourRegistryApi } from '../../shared/tour/tourRegistryCore.js';
import {
  safeLocalStorageGetItem,
  safeLocalStorageReadJson,
  safeLocalStorageRemoveItem,
  safeLocalStorageSetItem,
  safeLocalStorageWriteJson,
} from '../../shared/platform/browserStorage.js';
import {
  GL_CARNET_SUB_TAB_IDS,
  GL_CARNET_TAB,
  GL_CARAVANE_SUB_TAB_IDS,
  GL_CARAVANE_TAB,
  GL_COMPRENDRE_SUB_TAB_IDS,
  GL_MONDE_TAB,
  GL_NATURE_SUB_TAB_IDS,
  GL_NATURE_TAB,
} from '../constants/app-runtime.js';
import {
  GL_DISCOVERY_TOURS,
  GL_SHARED_STEP_KEYS,
  GL_WELCOME_TOUR_KEY,
} from '../constants/glDiscoveryTour.js';
import { useGlHelpReady } from '../hooks/useGlHelpContent.js';
import { useGlNarrator } from '../hooks/useGlNarrator.js';
import { useGlTourOverrides } from '../hooks/useGlTourOverrides.js';
import { useGlOverlay, useGlOverlayActiveKind } from '../utils/glOverlayQueue.js';

/**
 * Visite guidée **Gnomes & Licornes** : même moteur et même overlay que ForetMap
 * (`src/shared/`), registre et mémoire propres au produit.
 *
 * La clé de stockage est distincte de celle de ForetMap : un élève qui a fait le tour
 * de la carte du verger n'a pas pour autant vu le plateau du royaume.
 */
const GL_SEEN_STORAGE_KEY = 'gl_discovery_seen_v1';

/**
 * Mémoire des visites **par compte** (`DEC-111`, lot compte-1) : le tutoriel d'Olu se tient une
 * fois par compte, pas une fois par appareil. Aucun champ serveur ne la porte pour un compte G&L
 * (la colonne `users.discovery_tour_seen_json` est celle de ForêtMap, hors de `/api/gl`) : elle
 * vit dans le stockage local, sous une clé propre au compte. Sans identité connue, la clé de
 * l'appareil d'avant.
 * @param {{ userType?: string, userId?: string|number }|null} auth
 * @returns {string}
 */
export function glTourStorageKeyFor(auth) {
  const type = String(auth?.userType || '').trim();
  const id = auth?.userId == null ? '' : String(auth.userId).trim();
  if (!type || !id) return GL_SEEN_STORAGE_KEY;
  return `${GL_SEEN_STORAGE_KEY}:${type}:${id}`;
}

/**
 * Reprise de la mémoire d'avant (clé de l'appareil) par le premier compte qui s'ouvre sur cet
 * appareil, une seule fois : elle est ensuite retirée, et le compte suivant part de zéro.
 */
function reprendreMemoireDeLAppareil(storageKey, legacyStorageKey) {
  if (!legacyStorageKey || legacyStorageKey === storageKey) return;
  if (safeLocalStorageGetItem(storageKey, null) != null) return;
  const ancienne = safeLocalStorageGetItem(legacyStorageKey, null);
  if (ancienne == null) return;
  safeLocalStorageSetItem(storageKey, ancienne);
  safeLocalStorageRemoveItem(legacyStorageKey);
}

/**
 * Boutons de la carte de visite au thème du royaume : les classes que rend `GLButton`
 * (l'overlay partagé ne connaît que les `.btn…` de ForetMap, absentes de G&L).
 */
const GL_TOUR_BUTTON_CLASS_NAMES = Object.freeze({
  ghost: 'shared-btn shared-btn--ghost shared-btn--sm gl-btn gl-btn--ghost gl-btn--sm',
  primary: 'shared-btn shared-btn--primary shared-btn--sm gl-btn gl-btn--primary gl-btn--sm',
});

/** Délai avant l'auto-démarrage : laisse l'onglet finir de se peindre. */
const AUTO_START_DELAY_MS = 650;

const glTours = createTourRegistryApi(GL_DISCOVERY_TOURS, {
  sharedStepKeys: GL_SHARED_STEP_KEYS,
});

/**
 * Onglets principaux et leurs sous-onglets (décision I5 de l'addendum 2, 24/11/2026) : **une
 * visite par onglet principal**. `tab` vaut toujours l'identifiant du sous-onglet ; le premier
 * sous-onglet visité d'un regroupement joue son parcours, les autres n'en lancent pas d'eux-mêmes
 * (« Comprendre le jeu » les rouvre). Regroupements du lot ecrans-8 : Le carnet, La nature, La
 * caravane, et les pages de « Comprendre le jeu ».
 */
const GL_TOUR_GROUPS = Object.freeze([
  [GL_CARNET_TAB.id, GL_CARNET_SUB_TAB_IDS],
  [GL_NATURE_TAB.id, GL_NATURE_SUB_TAB_IDS],
  [GL_CARAVANE_TAB.id, GL_CARAVANE_SUB_TAB_IDS],
  [GL_MONDE_TAB.id, GL_COMPRENDRE_SUB_TAB_IDS],
]);

/** Parcours du même onglet principal que `tab` (lui compris). */
function tourGroupOf(tab) {
  const group = GL_TOUR_GROUPS.find(([, ids]) => ids.includes(tab));
  return group ? group[1] : [tab];
}

const GLTourContext = createContext({
  startTour: () => false,
  stopTour: () => {},
  hasSeenTour: () => true,
  hasTour: () => false,
  isActive: false,
});

export function GLTourProvider({
  tab,
  isStaff = false,
  enabled = false,
  /**
   * Un tour est ouvert pour l'élève, ou l'écran de son équipe est monté : aucune visite ne
   * démarre d'elle-même, et une visite partie seule se ferme (décision I5). Elle partira à la
   * visite suivante de l'onglet.
   */
  paused = false,
  // Les démos (`?demo=parents`) lisent une mémoire à part, remise à zéro une fois par session du
  // navigateur : chaque visiteur d'un même téléphone doit voir la visite.
  storageKey = GL_SEEN_STORAGE_KEY,
  /** Clé d'avant, reprise une fois par le premier compte de l'appareil (`glTourStorageKeyFor`). */
  legacyStorageKey = null,
  children,
}) {
  // Avant que le moteur ne lise sa mémoire : la reprise doit précéder sa première lecture.
  useState(() => {
    reprendreMemoireDeLAppareil(storageKey, legacyStorageKey);
    return true;
  });
  // Surcharges éditoriales (`content.tour`) : un MJ peut réécrire une bulle sans
  // déploiement. Absentes ou illisibles, les parcours jouent leurs textes versionnés.
  const overrides = useGlTourOverrides(enabled);
  const getSteps = useCallback(
    (tabKey) => glTours.getSteps(tabKey, isStaff, overrides),
    [isStaff, overrides],
  );
  const tour = useGuidedTour({ getSteps, storageKey });
  /*
   * L'étape de relance de **tous** les parcours vise le bouton « ? », qui n'est rendu
   * qu'une fois l'aide chargée. Démarrer avant, c'est perdre cette bulle sans erreur ni
   * trace — et l'onglet étant alors marqué vu, la perte est définitive.
   */
  const helpReady = useGlHelpReady();
  const {
    startTour: engineStartTour,
    stopTour: engineStopTour,
    hasSeenTour: engineHasSeenTour,
    isActive,
  } = tour;
  const timerRef = useRef(0);

  /*
   * Visite fermée de force (changement d'onglet, tour qui s'ouvre) : elle n'a pas été lue, elle
   * ne compte pas comme vue. Le moteur partagé marque « vu » dès le démarrage (comportement de
   * ForêtMap, inchangé) ; on retire ici la marque, en mémoire (`nonVus`) et dans le stockage,
   * que l'on recorrige après chaque écriture du moteur tant que la visite n'a pas été rejouée.
   */
  const [nonVus, setNonVus] = useState(() => new Set());
  const nonVusRef = useRef(nonVus);
  nonVusRef.current = nonVus;
  const hasSeenTour = useCallback(
    (tabKey) => engineHasSeenTour(tabKey) && !nonVus.has(tabKey),
    [engineHasSeenTour, nonVus],
  );
  useEffect(() => {
    if (nonVus.size === 0) return;
    const stored = safeLocalStorageReadJson(storageKey, null);
    if (!stored || typeof stored !== 'object') return;
    const keys = [...nonVus].filter((key) => stored[key]);
    if (keys.length === 0) return;
    const next = { ...stored };
    for (const key of keys) delete next[key];
    safeLocalStorageWriteJson(storageKey, next);
  }, [nonVus, storageKey, engineHasSeenTour]);

  /** La visite en cours : son parcours, l'onglet où elle est partie, et s'il était déjà vu. */
  const enCoursRef = useRef(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const startTour = useCallback(
    (tabKey, options = {}) => {
      const dejaVu = hasSeenTour(tabKey);
      const rejoue = nonVusRef.current.has(tabKey);
      const ok = engineStartTour(tabKey, rejoue ? { ...options, force: true } : options);
      if (!ok) return false;
      enCoursRef.current = { key: tabKey, tab: tabRef.current, dejaVu, auto: false };
      if (rejoue) {
        // Rejouée : la marque du moteur vaut de nouveau, stockage compris.
        setNonVus((prev) => {
          const next = new Set(prev);
          next.delete(tabKey);
          return next;
        });
        const stored = safeLocalStorageReadJson(storageKey, {}) || {};
        safeLocalStorageWriteJson(storageKey, { ...stored, [tabKey]: true });
      }
      return true;
    },
    [engineStartTour, hasSeenTour, storageKey],
  );

  /**
   * Ferme la visite en cours sans la compter comme vue (si elle ne l'était pas avant). Sauf
   * l'accueil d'Olu (« Salut, moi c'est OLU ») : il se tient **une seule fois par compte**
   * (`DEC-111`) — commencé, il compte, même interrompu ; sinon il repartait sur chaque onglet.
   */
  const fermerSansMarquer = useCallback(() => {
    const enCours = enCoursRef.current;
    enCoursRef.current = null;
    engineStopTour();
    if (!enCours || enCours.dejaVu || enCours.key === GL_WELCOME_TOUR_KEY) return;
    setNonVus((prev) => new Set(prev).add(enCours.key));
  }, [engineStopTour]);

  const stopTour = useCallback(() => {
    enCoursRef.current = null;
    engineStopTour();
  }, [engineStopTour]);

  // Changement d'onglet ou de sous-onglet : la visite en cours se ferme (I5). Sans cela, la bulle
  // gardait le texte de l'onglet quitté.
  // L'accueil ne parle d'aucun onglet (bulles centrées) : il continue par-dessus le suivant.
  useEffect(() => {
    if (!isActive) return;
    const enCours = enCoursRef.current;
    if (enCours && enCours.key !== GL_WELCOME_TOUR_KEY && enCours.tab !== tab) fermerSansMarquer();
  }, [tab, isActive, fermerSansMarquer]);

  // Un tour s'ouvre pour l'élève : la visite partie seule se ferme, sans compter comme vue. Une
  // visite rouverte par le « ? » reste : l'élève l'a demandée.
  useEffect(() => {
    if (paused && isActive && enCoursRef.current?.auto) fermerSansMarquer();
  }, [paused, isActive, fermerSansMarquer]);

  /*
   * File des surcouches (lot ecrans-8) : la visite tient sa place tant qu'elle est ouverte, et
   * n'en démarre pas d'elle-même par-dessus une autre surcouche. Une péripétie ou une question
   * qui arrive la ferme d'office, sans la compter comme vue.
   */
  const sonTour = useGlOverlay('visite', isActive, { onEvict: fermerSansMarquer });
  const surcoucheOuverte = useGlOverlayActiveKind();
  const placePrise = !!surcoucheOuverte && surcoucheOuverte !== 'visite';

  // Le nom du locuteur ne s'affiche que si le narrateur est allumé et nommé (§9.4).
  const { narrator } = useGlNarrator();
  const speakerName = narrator && narrator.enabled !== false ? narrator.speakerName || '' : '';

  /*
   * Auto-démarrage. Deux cas, dans cet ordre :
   *
   * 1. **Première connexion** — OLU se présente (parcours `welcome`, bulles centrées).
   *    Il passe avant tout parcours d'onglet : se faire présenter la carte par quelqu'un
   *    qu'on n'a pas encore rencontré met la charrue avant les bœufs.
   * 2. **Première découverte d'un onglet principal** — le parcours du sous-onglet affiché, si
   *    aucun parcours du même onglet principal n'a encore été vu.
   *
   * Jamais pendant un tour (`paused`) : l'élève joue, la visite attendra.
   */
  useEffect(() => {
    clearTimeout(timerRef.current);
    if (!enabled || !tab || !helpReady || paused) return undefined;
    if (isActive || placePrise) return undefined;
    const accueil = !hasSeenTour(GL_WELCOME_TOUR_KEY);
    const target = accueil ? GL_WELCOME_TOUR_KEY : tab;
    if (hasSeenTour(target)) return undefined;
    if (!accueil && tourGroupOf(tab).some((key) => key !== tab && hasSeenTour(key))) {
      return undefined;
    }
    timerRef.current = setTimeout(() => {
      if (startTour(target) && enCoursRef.current) enCoursRef.current.auto = true;
    }, AUTO_START_DELAY_MS);
    return () => clearTimeout(timerRef.current);
  }, [tab, enabled, helpReady, paused, isActive, placePrise, hasSeenTour, startTour]);

  const value = useMemo(
    () => ({
      startTour,
      stopTour,
      hasSeenTour,
      hasTour: (tabKey) => glTours.hasTour(tabKey, isStaff),
      resetSeen: tour.resetSeen,
      isActive: tour.isActive,
    }),
    [startTour, stopTour, hasSeenTour, tour.resetSeen, tour.isActive, isStaff],
  );

  return (
    <GLTourContext.Provider value={value}>
      {children}
      <GuidedTourOverlay
        active={sonTour ? tour.active : null}
        isStaff={isStaff}
        speakerName={speakerName}
        narrator={narrator}
        buttonClassNames={GL_TOUR_BUTTON_CLASS_NAMES}
        onNext={tour.nextStep}
        onPrev={tour.prevStep}
        onStop={stopTour}
      />
    </GLTourContext.Provider>
  );
}

/** Accès à l'API de visite guidée GL (relance, état). */
export function useGLTour() {
  return useContext(GLTourContext);
}

export { GL_SEEN_STORAGE_KEY };
