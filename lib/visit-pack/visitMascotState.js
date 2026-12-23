/* Fichier généré par scripts/sync-visit-pack-server-lib.js — ne pas éditer. */
/* Source : src/shared/mascot/visitMascotState.js — régénérer avec `npm run sync:visit-pack-lib`. */
import { VISIT_MASCOT_DIALOG_LEGACY } from './visitMascotDialogEventsCore.js';
import { pickMascotDialogFromDefaults } from './visitMascotDialogApply.js';

const VISIT_MASCOT_DIALOG = VISIT_MASCOT_DIALOG_LEGACY;

const VISIT_MASCOT_STATE = {
  IDLE: 'idle',
  WALKING: 'walking',
  HAPPY: 'happy',
  RUNNING: 'running',
  HAPPY_JUMP: 'happy_jump',
  SPIN: 'spin',
  INSPECT: 'inspect',
  MAP_READ: 'map_read',
  CELEBRATE: 'celebrate',
  TALK: 'talk',
  ALERT: 'alert',
  ANGRY: 'angry',
  SURPRISE: 'surprise',
  // Palette élargie (lot « comportements ») : nouveaux états prédéfinis, communs visite + GL.
  SLEEP: 'sleep',
  WAVE: 'wave',
  DANCE: 'dance',
  EAT: 'eat',
  SEARCH: 'search',
  SAD: 'sad',
  LOVE: 'love',
  POINT: 'point',
};

function pickMascotDialog(eventKey = 'idle') {
  return pickMascotDialogFromDefaults(eventKey);
}

/**
 * Normalise un état d'animation visite.
 * @param {object} [params]
 * @param {Iterable<string>} [params.extraStates] États personnalisés (clés de pack `customStates`)
 *   acceptés en plus des états canoniques : permet de jouer un état défini par le prof.
 */
function resolveVisitMascotState({
  state = '',
  happy = false,
  walking = false,
  running = false,
  celebrating = false,
  inspecting = false,
  mapReading = false,
  spinning = false,
  talking = false,
  alert = false,
  angry = false,
  surprise = false,
  extraStates = null,
} = {}) {
  const explicitState = state;
  const normalizedState = String(explicitState || '')
    .trim()
    .toLowerCase();
  const knownStates = new Set(Object.values(VISIT_MASCOT_STATE));
  if (knownStates.has(normalizedState)) return normalizedState;
  if (normalizedState && extraStates) {
    const extras = extraStates instanceof Set ? extraStates : new Set(extraStates);
    if (extras.has(normalizedState)) return normalizedState;
  }
  if (celebrating) return VISIT_MASCOT_STATE.CELEBRATE;
  if (spinning) return VISIT_MASCOT_STATE.SPIN;
  if (angry) return VISIT_MASCOT_STATE.ANGRY;
  if (alert) return VISIT_MASCOT_STATE.ALERT;
  if (surprise) return VISIT_MASCOT_STATE.SURPRISE;
  if (inspecting) return VISIT_MASCOT_STATE.INSPECT;
  if (mapReading) return VISIT_MASCOT_STATE.MAP_READ;
  if (talking) return VISIT_MASCOT_STATE.TALK;
  if (running) return VISIT_MASCOT_STATE.RUNNING;
  if (happy) return VISIT_MASCOT_STATE.HAPPY;
  if (walking) return VISIT_MASCOT_STATE.WALKING;
  return VISIT_MASCOT_STATE.IDLE;
}

/**
 * Classe CSS de mouvement du corps d'aperçu mascotte (studio / rendu final) selon l'état affiché.
 * @param {string} state état visite (cf. `VISIT_MASCOT_STATE`)
 * @returns {'visit-mascot-preview-body--motion-walk'|'visit-mascot-preview-body--motion-happy'|'visit-mascot-preview-body--motion-idle'}
 */
function previewMotionClass(state) {
  if (state === VISIT_MASCOT_STATE.WALKING || state === VISIT_MASCOT_STATE.RUNNING) {
    return 'visit-mascot-preview-body--motion-walk';
  }
  if (
    state === VISIT_MASCOT_STATE.HAPPY ||
    state === VISIT_MASCOT_STATE.CELEBRATE ||
    state === VISIT_MASCOT_STATE.HAPPY_JUMP ||
    state === VISIT_MASCOT_STATE.SPIN
  ) {
    return 'visit-mascot-preview-body--motion-happy';
  }
  return 'visit-mascot-preview-body--motion-idle';
}

export {
  VISIT_MASCOT_STATE,
  VISIT_MASCOT_DIALOG,
  pickMascotDialog,
  previewMotionClass,
  resolveVisitMascotState,
};
