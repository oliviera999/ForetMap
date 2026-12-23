import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VISIT_MASCOT_STATE, resolveVisitMascotState } from '../shared/mascot/visitMascotState.js';
import { getEntryCustomStateKeys } from '../shared/mascot/visitMascotCustomBehaviors.js';
import { useMascotTransientState } from '../shared/mascot/useMascotTransientState.js';
import {
  buildVisitMascotSelectionOptions,
  resolveVisitMascotEntry,
  getVisitMascotSupportedStates,
  normalizeVisitMascotId,
  loadVisitMascotId,
  saveVisitMascotId,
} from '../shared/mascot/visitMascotCatalog.js';

const VISIT_MASCOT_TRANSIENT_STATE_MS = 1500;

/** Clé fixe du runtime mono (arité 1) pour le registre de timers transitoires partagé. */
const VISIT_MASCOT_TRANSIENT_KEY = 'mascot';

const VISIT_MASCOT_PREVIEW_STATE_META = {
  [VISIT_MASCOT_STATE.IDLE]: { label: 'Idle', icon: '🧍' },
  [VISIT_MASCOT_STATE.WALKING]: { label: 'Marche', icon: '🚶' },
  [VISIT_MASCOT_STATE.RUNNING]: { label: 'Course', icon: '🏃' },
  [VISIT_MASCOT_STATE.HAPPY]: { label: 'Heureuse', icon: '🎉' },
  [VISIT_MASCOT_STATE.HAPPY_JUMP]: { label: 'Saut joyeux', icon: '🤸' },
  [VISIT_MASCOT_STATE.SPIN]: { label: 'Rotation', icon: '🌀' },
  [VISIT_MASCOT_STATE.INSPECT]: { label: 'Inspecte', icon: '🔎' },
  [VISIT_MASCOT_STATE.MAP_READ]: { label: 'Lit la carte', icon: '🗺️' },
  [VISIT_MASCOT_STATE.CELEBRATE]: { label: 'Célèbre', icon: '✨' },
  [VISIT_MASCOT_STATE.TALK]: { label: 'Parle', icon: '💬' },
  [VISIT_MASCOT_STATE.ALERT]: { label: 'Alerte', icon: '⚠️' },
  [VISIT_MASCOT_STATE.ANGRY]: { label: 'Colère', icon: '😠' },
  [VISIT_MASCOT_STATE.SURPRISE]: { label: 'Surprise', icon: '😲' },
  [VISIT_MASCOT_STATE.SLEEP]: { label: 'Sommeil', icon: '😴' },
  [VISIT_MASCOT_STATE.WAVE]: { label: 'Salut', icon: '👋' },
  [VISIT_MASCOT_STATE.DANCE]: { label: 'Danse', icon: '💃' },
  [VISIT_MASCOT_STATE.EAT]: { label: 'Repas', icon: '🍃' },
  [VISIT_MASCOT_STATE.SEARCH]: { label: 'Recherche', icon: '🔦' },
  [VISIT_MASCOT_STATE.SAD]: { label: 'Triste', icon: '😢' },
  [VISIT_MASCOT_STATE.LOVE]: { label: 'Cœur', icon: '💚' },
  [VISIT_MASCOT_STATE.POINT]: { label: 'Désigne', icon: '👉' },
};

function useVisitMascotStateMachine({
  walking = false,
  happy = false,
  transientDurationMs = VISIT_MASCOT_TRANSIENT_STATE_MS,
  extraCatalogEntries = [],
  preferredMascotId = null,
  allowedMascotIds = [],
  defaultMascotId = '',
  onPersistPreferredMascotId = null,
} = {}) {
  const mascotSelectionOptions = useMemo(
    () => ({ allowedMascotIds, defaultMascotId }),
    [allowedMascotIds, defaultMascotId],
  );
  /**
   * **Une seule source par contexte.** Compte connecté (`onPersistPreferredMascotId` fourni) :
   * la mascotte vit dans le compte — le stockage local n'est ni lu ni écrit, si bien qu'une
   * tablette partagée ne transmet plus le choix d'un élève au suivant, et que le choix suit
   * l'élève d'un appareil à l'autre. Visiteur non connecté : stockage local de l'appareil.
   */
  const usesProfileStorage = typeof onPersistPreferredMascotId === 'function';
  const [visitMascotId, setVisitMascotId] = useState(() => {
    const preferred = String(preferredMascotId || '').trim();
    if (preferred) {
      return normalizeVisitMascotId(preferred, extraCatalogEntries, mascotSelectionOptions);
    }
    const stored = usesProfileStorage
      ? ''
      : loadVisitMascotId(extraCatalogEntries, mascotSelectionOptions);
    return normalizeVisitMascotId(stored, extraCatalogEntries, mascotSelectionOptions);
  });
  const [visitMascotPreviewState, setVisitMascotPreviewState] = useState(VISIT_MASCOT_STATE.IDLE);
  const [visitMapMascotTransientState, setVisitMapMascotTransientState] = useState('');

  const visitMascotOptions = useMemo(
    () => buildVisitMascotSelectionOptions(extraCatalogEntries, allowedMascotIds),
    [extraCatalogEntries, allowedMascotIds],
  );

  /** Entrée catalogue active (porte d'éventuels états/déclencheurs personnalisés). */
  const activeMascotEntry = useMemo(
    () => resolveVisitMascotEntry(visitMascotId, extraCatalogEntries),
    [visitMascotId, extraCatalogEntries],
  );
  /** Clés d'états personnalisés du pack actif : acceptées comme états transitoires jouables. */
  const activeCustomStateKeys = useMemo(
    () => getEntryCustomStateKeys(activeMascotEntry),
    [activeMascotEntry],
  );

  /**
   * Dernière valeur **observée** de la préférence de profil : **le dernier choix gagne**.
   * La préférence s'impose quand elle *change* (l'utilisateur vient de l'éditer, ou une autre
   * session s'ouvre), jamais en boucle — sinon elle écrasait le choix fait pendant la visite
   * dès qu'une dépendance bougeait (arrivée des packs, rafraîchissement des réglages).
   * `undefined` = jamais observée : la première exécution applique donc bien la préférence.
   */
  const lastSeenPreferredRef = useRef(undefined);

  useEffect(() => {
    const preferred = String(preferredMascotId || '').trim();
    const preferredChanged = lastSeenPreferredRef.current !== preferred;
    lastSeenPreferredRef.current = preferred;
    if (preferred && preferredChanged) {
      const normalizedPreferred = normalizeVisitMascotId(
        preferred,
        extraCatalogEntries,
        mascotSelectionOptions,
      );
      if (!usesProfileStorage) {
        saveVisitMascotId(normalizedPreferred, extraCatalogEntries, mascotSelectionOptions);
      }
      setVisitMascotId((prev) => (prev === normalizedPreferred ? prev : normalizedPreferred));
      return;
    }
    // Renormalise le choix courant : les packs et la liste autorisée arrivent après le montage.
    setVisitMascotId((prev) => {
      const fallback = usesProfileStorage
        ? ''
        : loadVisitMascotId(extraCatalogEntries, mascotSelectionOptions);
      const normalized = normalizeVisitMascotId(
        prev || fallback,
        extraCatalogEntries,
        mascotSelectionOptions,
      );
      return prev === normalized ? prev : normalized;
    });
  }, [extraCatalogEntries, preferredMascotId, mascotSelectionOptions, usesProfileStorage]);

  const visitMascotPreviewStateOptions = useMemo(() => {
    const knownOrder = [
      VISIT_MASCOT_STATE.IDLE,
      VISIT_MASCOT_STATE.WALKING,
      VISIT_MASCOT_STATE.RUNNING,
      VISIT_MASCOT_STATE.HAPPY,
      VISIT_MASCOT_STATE.HAPPY_JUMP,
      VISIT_MASCOT_STATE.SPIN,
      VISIT_MASCOT_STATE.INSPECT,
      VISIT_MASCOT_STATE.MAP_READ,
      VISIT_MASCOT_STATE.CELEBRATE,
      VISIT_MASCOT_STATE.TALK,
      VISIT_MASCOT_STATE.ALERT,
      VISIT_MASCOT_STATE.ANGRY,
      VISIT_MASCOT_STATE.SURPRISE,
      VISIT_MASCOT_STATE.SLEEP,
      VISIT_MASCOT_STATE.WAVE,
      VISIT_MASCOT_STATE.DANCE,
      VISIT_MASCOT_STATE.EAT,
      VISIT_MASCOT_STATE.SEARCH,
      VISIT_MASCOT_STATE.SAD,
      VISIT_MASCOT_STATE.LOVE,
      VISIT_MASCOT_STATE.POINT,
    ];
    const supported = getVisitMascotSupportedStates(visitMascotId, extraCatalogEntries);
    const fromCatalog = resolveVisitMascotEntry(visitMascotId, extraCatalogEntries);
    let stateAnimations = fromCatalog?.rive?.stateAnimations || {};
    if (fromCatalog?.renderer === 'spritesheet') {
      stateAnimations = fromCatalog?.spritesheet?.stateFrames || {};
    } else if (fromCatalog?.renderer === 'sprite_cut') {
      const frames = fromCatalog?.spriteCut?.stateFrames || {};
      stateAnimations = Object.fromEntries(
        Object.entries(frames).map(([stateKey, spec]) => {
          const srcs = Array.isArray(spec?.srcs) ? spec.srcs : [];
          const aliases = srcs.map(
            (u) =>
              String(u || '')
                .split('/')
                .pop() || u,
          );
          return [stateKey, aliases];
        }),
      );
    }
    return knownOrder
      .filter((state) => supported.includes(state))
      .map((state) => ({
        state,
        icon: VISIT_MASCOT_PREVIEW_STATE_META[state]?.icon || '✨',
        label: VISIT_MASCOT_PREVIEW_STATE_META[state]?.label || state,
        aliases: stateAnimations[state] || [],
      }));
  }, [visitMascotId, extraCatalogEntries]);

  useEffect(() => {
    if (visitMascotPreviewStateOptions.some((entry) => entry.state === visitMascotPreviewState))
      return;
    setVisitMascotPreviewState(VISIT_MASCOT_STATE.IDLE);
  }, [visitMascotPreviewStateOptions, visitMascotPreviewState]);

  // Mécanique transitoire (état + timeout + garde anti-idle) factorisée avec le runtime GL
  // (étape 7). Arité 1 : une clé fixe. La résolution capture les états personnalisés du pack actif.
  const { trigger: triggerTransientByKey, reset: resetTransientByKey } = useMascotTransientState({
    resolveState: (state) => resolveVisitMascotState({ state, extraStates: activeCustomStateKeys }),
    idleState: VISIT_MASCOT_STATE.IDLE,
    defaultDurationMs: transientDurationMs,
    fallbackDurationMs: VISIT_MASCOT_TRANSIENT_STATE_MS,
    setTransient: (_key, wanted) => setVisitMapMascotTransientState(wanted),
    clearTransient: () => setVisitMapMascotTransientState(''),
  });

  const resetMascotTransientState = useCallback(
    () => resetTransientByKey(VISIT_MASCOT_TRANSIENT_KEY),
    [resetTransientByKey],
  );

  const triggerMascotTransientState = useCallback(
    (state, durationMs) => triggerTransientByKey(VISIT_MASCOT_TRANSIENT_KEY, state, durationMs),
    [triggerTransientByKey],
  );

  const visitMascotAnimationState = useMemo(
    () =>
      resolveVisitMascotState({
        state: visitMapMascotTransientState,
        happy,
        walking,
        extraStates: activeCustomStateKeys,
      }),
    [visitMapMascotTransientState, happy, walking, activeCustomStateKeys],
  );

  const onChangeVisitMascotId = useCallback(
    (nextId) => {
      const normalized = normalizeVisitMascotId(
        nextId,
        extraCatalogEntries,
        mascotSelectionOptions,
      );
      setVisitMascotId(normalized);
      if (usesProfileStorage) {
        // Optimiste : l'affichage suit immédiatement, la persistance rattrape.
        onPersistPreferredMascotId(normalized);
      } else {
        saveVisitMascotId(normalized, extraCatalogEntries, mascotSelectionOptions);
      }
    },
    [extraCatalogEntries, mascotSelectionOptions, usesProfileStorage, onPersistPreferredMascotId],
  );

  return {
    visitMascotId,
    visitMascotOptions,
    visitMascotPreviewState,
    visitMascotPreviewStateOptions,
    visitMascotAnimationState,
    activeMascotEntry,
    activeCustomStateKeys,
    onChangeVisitMascotId,
    setVisitMascotPreviewState,
    triggerMascotTransientState,
    resetMascotTransientState,
  };
}

export default useVisitMascotStateMachine;
