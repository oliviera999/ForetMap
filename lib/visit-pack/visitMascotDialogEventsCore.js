/* Fichier généré par scripts/sync-visit-pack-server-lib.js — ne pas éditer. */
/* Source : src/shared/mascot/visitMascotDialogEventsCore.js — régénérer avec `npm run sync:visit-pack-lib`. */
/**
 * Clés stables des bulles de dialogue mascotte visite (pack v2 / réglages site) : la partie
 * **sans Zod** (constantes, normalisation, nettoyage). Les schémas et la lecture du JSON restent
 * dans `visitMascotDialogEvents.js`, qui réexporte tout ce fichier.
 *
 * Séparés le 17/12/2026 (chantier G&L « projection », lot allege-2) : le plateau de Gnomes &
 * Licornes et la carte de la Visite n'ont besoin que de ces constantes, et Zod pesait près de
 * 85 Ko dans ce que la tablette d'équipe charge avant d'afficher le plateau.
 * Valeurs alignées sur visitMascotInteractionEvents.js (sans import pour éviter cycle ESM).
 */

export const VISIT_MASCOT_DIALOG_EVENT = Object.freeze({
  MOVE: 'move',
  MASCOT_DRAG_LARGE: 'mascotDragLarge',
  MASCOT_DRAG_VERY_LARGE: 'mascotDragVeryLarge',
  MARKER_MARKED_SEEN: 'markerMarkedSeen',
  MAP_READ_OPEN: 'mapReadOpen',
  MARKER_INSPECT_OPEN: 'markerInspectOpen',
  IDLE: 'idle',
  TALK: 'talk',
  ALERT: 'alert',
  ANGRY: 'angry',
  CELEBRATE: 'celebrate',
});

/** @type {string[]} */
export const VISIT_MASCOT_DIALOG_EVENT_KEYS = Object.freeze(
  Object.values(VISIT_MASCOT_DIALOG_EVENT),
);

/** Situations réellement déclenchées au runtime visite / carte forêt. */
export const VISIT_MASCOT_DIALOG_RUNTIME_ACTIVE_KEYS = Object.freeze([
  VISIT_MASCOT_DIALOG_EVENT.MOVE,
  VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_LARGE,
  VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_VERY_LARGE,
  VISIT_MASCOT_DIALOG_EVENT.MARKER_MARKED_SEEN,
  VISIT_MASCOT_DIALOG_EVENT.MAP_READ_OPEN,
  VISIT_MASCOT_DIALOG_EVENT.MARKER_INSPECT_OPEN,
]);

/** Mapping clés historiques pickMascotDialog → clés stables. */
export const LEGACY_DIALOG_KEY_TO_EVENT = Object.freeze({
  move: VISIT_MASCOT_DIALOG_EVENT.MOVE,
  surprise: VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_LARGE,
  running: VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_VERY_LARGE,
  mark_seen: VISIT_MASCOT_DIALOG_EVENT.MARKER_MARKED_SEEN,
  map_read: VISIT_MASCOT_DIALOG_EVENT.MAP_READ_OPEN,
  inspect: VISIT_MASCOT_DIALOG_EVENT.MARKER_INSPECT_OPEN,
  idle: VISIT_MASCOT_DIALOG_EVENT.IDLE,
  talk: VISIT_MASCOT_DIALOG_EVENT.TALK,
  alert: VISIT_MASCOT_DIALOG_EVENT.ALERT,
  angry: VISIT_MASCOT_DIALOG_EVENT.ANGRY,
  celebrate: VISIT_MASCOT_DIALOG_EVENT.CELEBRATE,
});

/** @type {Record<string, string>} */
export const DIALOG_EVENT_TO_LEGACY_KEY = Object.freeze(
  Object.fromEntries(
    Object.entries(LEGACY_DIALOG_KEY_TO_EVENT).map(([legacy, stable]) => [stable, legacy]),
  ),
);

export const VISIT_MASCOT_DIALOG_LABELS = Object.freeze({
  [VISIT_MASCOT_DIALOG_EVENT.MOVE]: 'Déplacement court sur le plan',
  [VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_LARGE]: 'Déplacement long sur le plan',
  [VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_VERY_LARGE]: 'Déplacement très long sur le plan',
  [VISIT_MASCOT_DIALOG_EVENT.MARKER_MARKED_SEEN]: 'Marquage « vu » (repère ou zone)',
  [VISIT_MASCOT_DIALOG_EVENT.MAP_READ_OPEN]: 'Ouverture d’une zone (lecture carte)',
  [VISIT_MASCOT_DIALOG_EVENT.MARKER_INSPECT_OPEN]: 'Ouverture d’un repère (inspection)',
  [VISIT_MASCOT_DIALOG_EVENT.IDLE]: 'Repos (réservé)',
  [VISIT_MASCOT_DIALOG_EVENT.TALK]: 'Dialogue (réservé)',
  [VISIT_MASCOT_DIALOG_EVENT.ALERT]: 'Alerte (réservé)',
  [VISIT_MASCOT_DIALOG_EVENT.ANGRY]: 'Fâchée (réservé)',
  [VISIT_MASCOT_DIALOG_EVENT.CELEBRATE]: 'Célébration (réservé)',
});

export const DIALOG_LINE_MAX = 160;
export const DIALOG_LINES_MAX = 12;

/** Format des clés de dialogue personnalisées (kebab/snake-case minuscule). */
export const DIALOG_CUSTOM_KEY_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

/**
 * Une clé de dialogue est acceptable si c'est un événement connu (après
 * normalisation legacy) **ou** une clé personnalisée bien formée (ex. clé d'un
 * déclencheur personnalisé `customTriggers`).
 * @param {string} key
 * @returns {boolean}
 */
export function isAcceptableDialogKey(key) {
  const stable = normalizeDialogEventKey(key);
  if (VISIT_MASCOT_DIALOG_EVENT_KEYS.includes(stable)) return true;
  return DIALOG_CUSTOM_KEY_RE.test(stable);
}

export const DEFAULT_VISIT_MASCOT_DIALOG_PROFILE = Object.freeze({
  [VISIT_MASCOT_DIALOG_EVENT.MOVE]: [
    'Je trottine derriere toi.',
    'Le sentier du gnome est ouvert.',
    'On explore la foret ensemble.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_VERY_LARGE]: [
    'J accelere, suis-moi.',
    'Sprint vers le prochain indice.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.MASCOT_DRAG_LARGE]: [
    'Oh ! Tu as vu ca ?',
    'Surprise, cette zone cache un detail.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.MARKER_MARKED_SEEN]: [
    'Bravo, zone benie du gnome.',
    'Excellent, repere valide.',
    'Parfait, la foret te remercie.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.IDLE]: ['Ton gnome gardien est pret.'],
  [VISIT_MASCOT_DIALOG_EVENT.TALK]: [
    'Je te raconte ce que je vois ici.',
    'Regarde ce detail, il est important.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.ALERT]: [
    'Attention, il y a quelque chose a verifier.',
    'Je detecte une zone qui merite ton regard.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.ANGRY]: [
    'Oups… ce coin de la foret ne va pas bien.',
    'Je rale un peu, aidons la nature ici.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.MAP_READ_OPEN]: [
    'Je lis la carte pour toi.',
    'Orientation recalculée sur le plan.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.MARKER_INSPECT_OPEN]: [
    'Je scrute ce point de pres.',
    'Analyse en cours de ce repere.',
  ],
  [VISIT_MASCOT_DIALOG_EVENT.CELEBRATE]: [
    'On celebre cette etape franchie.',
    'Excellent travail, continuons.',
  ],
});

/** Profil legacy (clés historiques) dérivé des défauts stables. */
export const VISIT_MASCOT_DIALOG_LEGACY = Object.freeze(
  Object.fromEntries(
    VISIT_MASCOT_DIALOG_EVENT_KEYS.map((key) => {
      const legacy = DIALOG_EVENT_TO_LEGACY_KEY[key] || key;
      return [legacy, DEFAULT_VISIT_MASCOT_DIALOG_PROFILE[key] || []];
    }).filter(([, lines]) => Array.isArray(lines) && lines.length > 0),
  ),
);

/**
 * @param {unknown} key
 * @returns {string}
 */
export function normalizeDialogEventKey(key) {
  const raw = String(key || '').trim();
  if (!raw) return VISIT_MASCOT_DIALOG_EVENT.IDLE;
  if (VISIT_MASCOT_DIALOG_EVENT_KEYS.includes(raw)) return raw;
  if (LEGACY_DIALOG_KEY_TO_EVENT[raw]) return LEGACY_DIALOG_KEY_TO_EVENT[raw];
  return raw;
}

/**
 * @param {unknown} lines
 * @returns {string[]}
 */
export function sanitizeDialogLines(lines) {
  if (!Array.isArray(lines)) return [];
  const out = [];
  for (const line of lines) {
    const s = String(line ?? '').trim();
    if (!s) continue;
    out.push(s.slice(0, DIALOG_LINE_MAX));
    if (out.length >= DIALOG_LINES_MAX) break;
  }
  return out;
}

/**
 * @param {unknown} profile
 * @returns {Record<string, string[]>}
 */
export function sanitizeDialogProfile(profile) {
  const out = {};
  if (!profile || typeof profile !== 'object') return out;
  for (const [key, lines] of Object.entries(profile)) {
    const eventKey = normalizeDialogEventKey(key);
    // Accepte les événements connus (clé normalisée) ET les clés personnalisées valides
    // (ex. déclencheurs personnalisés). Rejette le reste.
    if (!isAcceptableDialogKey(eventKey)) continue;
    const cleaned = sanitizeDialogLines(lines);
    if (cleaned.length > 0) out[eventKey] = cleaned;
  }
  return out;
}

/**
 * @param {Record<string, string[]>} profile
 * @returns {string}
 */
export function stringifyDialogProfile(profile) {
  return JSON.stringify(sanitizeDialogProfile(profile));
}

/**
 * @param {Record<string, Record<string, string[]>>} overrides
 * @returns {string}
 */
export function stringifyCatalogDialogOverrides(overrides) {
  const out = {};
  if (overrides && typeof overrides === 'object') {
    for (const [catalogId, profile] of Object.entries(overrides)) {
      const id = String(catalogId || '').trim();
      if (!id) continue;
      const cleaned = sanitizeDialogProfile(profile);
      if (Object.keys(cleaned).length > 0) out[id] = cleaned;
    }
  }
  return JSON.stringify(out);
}
