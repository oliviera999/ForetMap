/**
 * Un socket Engine.IO par jeton GL.
 *
 * Les hooks partie / journal / marché / sorts ouvraient chacun leur connexion
 * (jusqu’à 4 long-polls par onglet). Sur o2switch (Passenger, Entry Processes)
 * ça multiplie les sockets HTTP sans bénéfice : le serveur n’a qu’une room
 * `gl:game:{id}` et une room `gl:class:{id}` par socket.
 *
 * Ce module mutualise : compteur de refs par jeton, rooms avec refcount.
 *
 * Refus d'abonnement (audit G&L du 01/12, A18) : la revérification serveur (60 s, ou aussitôt
 * après un retrait d'accès) sort une socket de sa salle et émet `gl:game:subscription-refused` /
 * `gl:class:subscription-refused`. La salle est alors marquée « refusée » sans perdre son compteur,
 * ses abonnés sont prévenus (`onRefused`), et l'abonnement est réémis après 15 s, 30 s, puis 60 s
 * au plus, tant que la salle a des abonnés. Le serveur rejoue le droit de lecture à chaque
 * abonnement : un élève remis dans son équipe revient sans rechargement.
 *
 * Retour en salle (audit G&L du 02/12, A26) : le serveur accuse chaque abonnement accepté
 * (`gl:game:subscribed`, `gl:class:subscribed`). Un accusé — ou un évènement reçu de la salle —
 * après un refus efface le refus et prévient les abonnés (`onRetour`), qui relisent l'état : sans
 * lui, l'écran restait figé jusqu'au prochain évènement. Le rappel `onRefused` reçoit aussi
 * `reessayer()`, qui réabonne tout de suite (une seule fois par série de refus : jamais de boucle).
 */
import { io } from 'socket.io-client';
import { withAppBase } from '../../shared/appBase.js';
import { isSocketAuthRejection } from '../../utils/realtimeAuthRejection.js';
import { getSocketIoClientOptions } from '../../utils/socketIoClientOptions.js';

/**
 * Salle refusée par le serveur : nombre de refus d'affilée, minuteur du prochain réabonnement,
 * réabonnement immédiat déjà demandé (`reessayer()`) pour cette série.
 * @typedef {{ attempts: number, timer: ReturnType<typeof setTimeout> | null, retried?: boolean }} GlRoomRefusal
 */
/**
 * Abonné d'une salle : rappels de refus et de retour (facultatifs).
 * @typedef {{ onRefused: Function | null, onRetour: Function | null }} GlRoomListener
 */
/**
 * @typedef {{
 *   socket: import('socket.io-client').Socket,
 *   refs: number,
 *   games: Map<string, number>,
 *   classes: Map<string, number>,
 *   refused: { game: Map<string, GlRoomRefusal>, class: Map<string, GlRoomRefusal> },
 *   listeners: { game: Map<string, Set<GlRoomListener>>, class: Map<string, Set<GlRoomListener>> },
 * }} GlSocketEntry
 */

/** @type {Map<string, GlSocketEntry>} */
const byToken = new Map();

/** Aligné sur `realtime.allow_websocket` de GET /api/gl/auth/config. */
let allowWebsocket = false;

/**
 * @param {boolean} value
 */
export function setGlSocketIoAllowWebsocket(value) {
  allowWebsocket = value === true;
}

function bump(map, key, delta) {
  const next = (map.get(key) || 0) + delta;
  if (next <= 0) map.delete(key);
  else map.set(key, next);
  return next;
}

/** Délais de réabonnement après un refus : 15 s, 30 s, puis 60 s au plus (A18). */
export const GL_RESUBSCRIBE_DELAYS_MS = Object.freeze([15_000, 30_000, 60_000]);

const ROOM_KINDS = {
  game: { event: 'subscribe:gl-game', idKey: 'gameId', rooms: (entry) => entry.games },
  class: { event: 'subscribe:gl-class', idKey: 'classId', rooms: (entry) => entry.classes },
};

function emitRoom(entry, kind, roomKey) {
  const { event, idKey } = ROOM_KINDS[kind];
  entry.socket.emit(event, { [idKey]: roomKey });
}

/**
 * Réémet les abonnements actifs. Une salle refusée en attente de son délai est sautée, sauf
 * `includeRefused` (nouvelle connexion) : un autre abonnement ne contourne pas le délai.
 */
function emitCurrentRooms(entry, { includeRefused = false } = {}) {
  if (!entry?.socket?.connected) return;
  for (const kind of Object.keys(ROOM_KINDS)) {
    for (const roomKey of ROOM_KINDS[kind].rooms(entry).keys()) {
      if (!includeRefused && entry.refused[kind].get(roomKey)?.timer) continue;
      emitRoom(entry, kind, roomKey);
    }
  }
}

function clearRefusal(entry, kind, roomKey) {
  const refusal = entry.refused[kind].get(roomKey);
  if (refusal?.timer) clearTimeout(refusal.timer);
  entry.refused[kind].delete(roomKey);
}

/**
 * Nouvelle connexion : les minuteurs n'ont plus d'objet (toutes les salles sont réémises) et le
 * délai repart de 15 s ; la salle reste marquée refusée jusqu'à l'accusé du serveur, qui
 * préviendra ses abonnés (`onRetour`).
 */
function resetRefusalTimers(entry) {
  for (const kind of Object.keys(ROOM_KINDS)) {
    for (const refusal of entry.refused[kind].values()) {
      if (refusal.timer) clearTimeout(refusal.timer);
      refusal.timer = null;
      refusal.attempts = 0;
      refusal.retried = false;
    }
  }
}

/** Prévient les abonnés d'une salle ; un abonné défaillant ne bloque pas les autres. */
function notifyListeners(entry, kind, roomKey, key, detail) {
  for (const listener of [...(entry.listeners[kind].get(roomKey) || [])]) {
    const fn = listener?.[key];
    if (typeof fn !== 'function') continue;
    try {
      fn(detail);
    } catch {
      /* un abonné défaillant ne bloque ni les autres ni le réabonnement */
    }
  }
}

function clearAllRefusals(entry) {
  for (const kind of Object.keys(ROOM_KINDS)) {
    for (const roomKey of [...entry.refused[kind].keys()]) clearRefusal(entry, kind, roomKey);
  }
}

/** Réabonnement d'une salle refusée (minuteur échu ou demande explicite). */
function retryRoom(entry, kind, roomKey) {
  const refusal = entry.refused[kind].get(roomKey);
  if (refusal) {
    if (refusal.timer) clearTimeout(refusal.timer);
    refusal.timer = null;
  }
  if (!ROOM_KINDS[kind].rooms(entry).has(roomKey)) {
    clearRefusal(entry, kind, roomKey);
    return;
  }
  // Hors connexion : `connect` réémettra toutes les salles.
  if (entry.socket.connected) emitRoom(entry, kind, roomKey);
}

function onRoomRefused(entry, kind, payload) {
  const raw = payload?.[ROOM_KINDS[kind].idKey];
  if (raw == null || raw === '') return;
  const roomKey = String(raw);
  // Salle quittée entre-temps : refus tardif ignoré.
  if (!ROOM_KINDS[kind].rooms(entry).has(roomKey)) {
    clearRefusal(entry, kind, roomKey);
    return;
  }
  let refusal = entry.refused[kind].get(roomKey);
  if (!refusal) {
    refusal = { attempts: 0, timer: null };
    entry.refused[kind].set(roomKey, refusal);
  }
  if (refusal.timer) clearTimeout(refusal.timer);
  const delays = GL_RESUBSCRIBE_DELAYS_MS;
  const retryInMs = delays[Math.min(refusal.attempts, delays.length - 1)];
  refusal.attempts += 1;
  refusal.timer = setTimeout(() => retryRoom(entry, kind, roomKey), retryInMs);
  const serie = refusal;
  const detail = {
    [ROOM_KINDS[kind].idKey]: roomKey,
    error: payload?.error ? String(payload.error) : null,
    attempts: refusal.attempts,
    retryInMs,
    /**
     * Réabonne tout de suite (A26), par exemple quand une relecture HTTP vient de réussir.
     * Seulement au premier refus d'une série, et une fois : un refus qui se répète attend son
     * délai (sinon relecture → réabonnement → refus tournerait en boucle).
     * @returns {boolean} `true` si le réabonnement est parti
     */
    reessayer() {
      if (entry.refused[kind].get(roomKey) !== serie) return false;
      if (serie.attempts > 1 || serie.retried) return false;
      serie.retried = true;
      retryRoom(entry, kind, roomKey);
      return true;
    },
  };
  notifyListeners(entry, kind, roomKey, 'onRefused', detail);
}

/**
 * Retour en salle (A26) : accusé d'abonnement du serveur, ou évènement reçu de la salle. Après un
 * refus, le refus s'efface (le délai repart de 15 s) et les abonnés sont prévenus (`onRetour`)
 * pour relire l'état ; sans refus en cours, rien.
 */
function onRoomBack(entry, kind, payload) {
  const raw = payload?.[ROOM_KINDS[kind].idKey];
  if (raw == null || raw === '') return;
  const roomKey = String(raw);
  if (!entry.refused[kind].has(roomKey)) return;
  clearRefusal(entry, kind, roomKey);
  if (!ROOM_KINDS[kind].rooms(entry).has(roomKey)) return;
  notifyListeners(entry, kind, roomKey, 'onRetour', { [ROOM_KINDS[kind].idKey]: roomKey });
}

/**
 * @param {string} token
 * @returns {{ socket: import('socket.io-client').Socket | null, release: () => void }}
 */
export function acquireGlSocket(token) {
  const key = String(token || '').trim();
  if (!key) {
    return { socket: null, release() {} };
  }
  let entry = byToken.get(key);
  if (entry) {
    entry.refs += 1;
    return {
      socket: entry.socket,
      release() {
        releaseEntry(key);
      },
    };
  }
  const socket = io(withAppBase(''), {
    path: '/socket.io',
    ...getSocketIoClientOptions({ allowWebsocket }),
    auth: { token: key },
  });
  entry = {
    socket,
    refs: 1,
    games: new Map(),
    classes: new Map(),
    refused: { game: new Map(), class: new Map() },
    listeners: { game: new Map(), class: new Map() },
  };
  byToken.set(key, entry);
  const current = entry;
  // Nouvelle connexion : le serveur rejoue chaque droit, les délais en cours n'ont plus d'objet.
  socket.on('connect', () => {
    resetRefusalTimers(current);
    emitCurrentRooms(current, { includeRefused: true });
  });
  socket.on('gl:game:subscription-refused', (payload) => onRoomRefused(current, 'game', payload));
  socket.on('gl:class:subscription-refused', (payload) => onRoomRefused(current, 'class', payload));
  // A26 : accusé d'un abonnement accepté, ou évènement de la salle → retour après un refus.
  socket.on('gl:game:subscribed', (payload) => onRoomBack(current, 'game', payload));
  socket.on('gl:class:subscribed', (payload) => onRoomBack(current, 'class', payload));
  socket.on('gl:game:event', (payload) => onRoomBack(current, 'game', payload));
  socket.on('gl:market:trade-changed', (payload) => onRoomBack(current, 'class', payload));
  socket.on('presence:update', (payload) => {
    try {
      window.dispatchEvent(new CustomEvent('foretmap_presence', { detail: payload }));
    } catch {
      /* ignore */
    }
  });
  socket.on('connect_error', (err) => {
    if (!isSocketAuthRejection(err)) return;
    socket.disconnect();
  });
  return {
    socket,
    release() {
      releaseEntry(key);
    },
  };
}

function releaseEntry(token) {
  const entry = byToken.get(token);
  if (!entry) return;
  entry.refs -= 1;
  if (entry.refs > 0) return;
  clearAllRefusals(entry);
  entry.socket.disconnect();
  byToken.delete(token);
}

/**
 * Abonne une salle (partie ou classe) avec compteur de références et rappel de refus facultatif.
 * @returns {() => void}
 */
function subscribeRoom(token, kind, id, options) {
  const key = String(token || '').trim();
  const entry = byToken.get(key);
  if (!entry || id == null || id === '') return () => {};
  const roomKey = String(id);
  const rooms = ROOM_KINDS[kind].rooms(entry);
  bump(rooms, roomKey, 1);
  const onRefused = typeof options?.onRefused === 'function' ? options.onRefused : null;
  const onRetour = typeof options?.onRetour === 'function' ? options.onRetour : null;
  /** @type {GlRoomListener | null} */
  const listener = onRefused || onRetour ? { onRefused, onRetour } : null;
  if (listener) {
    let set = entry.listeners[kind].get(roomKey);
    if (!set) {
      set = new Set();
      entry.listeners[kind].set(roomKey, set);
    }
    set.add(listener);
  }
  emitCurrentRooms(entry);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (listener) {
      const set = entry.listeners[kind].get(roomKey);
      if (set) {
        set.delete(listener);
        if (!set.size) entry.listeners[kind].delete(roomKey);
      }
    }
    // Salle libérée : plus aucun réabonnement.
    if (bump(rooms, roomKey, -1) <= 0) clearRefusal(entry, kind, roomKey);
    emitCurrentRooms(entry);
  };
}

/**
 * @param {string} token
 * @param {string|number} gameId
 * @param {{
 *   onRefused?: (detail: { gameId: string, error: string|null, attempts: number, retryInMs: number, reessayer: () => boolean }) => void,
 *   onRetour?: (detail: { gameId: string }) => void,
 * }} [options]
 *   `onRefused` : appelé à chaque refus du serveur (le réabonnement différé est automatique ;
 *   `reessayer()` le hâte une fois par série). `onRetour` : la salle est rendue après un refus
 *   (accusé du serveur, ou évènement reçu) — relire l'état.
 * @returns {() => void} désabonnement
 */
export function subscribeGlGame(token, gameId, options) {
  return subscribeRoom(token, 'game', gameId, options);
}

/**
 * @param {string} token
 * @param {string|number} classId
 * @param {{
 *   onRefused?: (detail: { classId: string, error: string|null, attempts: number, retryInMs: number, reessayer: () => boolean }) => void,
 *   onRetour?: (detail: { classId: string }) => void,
 * }} [options] mêmes rappels que `subscribeGlGame`
 * @returns {() => void}
 */
export function subscribeGlClass(token, classId, options) {
  return subscribeRoom(token, 'class', classId, options);
}

/**
 * Réabonne tout de suite une partie suivie (par exemple après que le MJ a remis l'élève dans son
 * équipe), en annulant le délai en cours. Un nouveau refus reprend le délai croissant.
 * @param {string} token
 * @param {string|number} gameId
 * @returns {boolean} `false` si la partie n'est pas suivie avec ce jeton
 */
export function resubscribeGlGame(token, gameId) {
  const entry = byToken.get(String(token || '').trim());
  if (!entry || gameId == null || gameId === '') return false;
  const roomKey = String(gameId);
  if (!entry.games.has(roomKey)) return false;
  retryRoom(entry, 'game', roomKey);
  return true;
}

/**
 * La partie est-elle refusée par le serveur (refus reçu, ni accusé ni évènement depuis) ?
 * @param {string} token
 * @param {string|number} gameId
 */
export function isGlGameSubscriptionRefused(token, gameId) {
  const entry = byToken.get(String(token || '').trim());
  if (!entry || gameId == null || gameId === '') return false;
  return entry.refused.game.has(String(gameId));
}

/** Remet le singleton à zéro entre tests Vitest. */
export function resetGlSocketClientForTests() {
  for (const entry of byToken.values()) {
    clearAllRefusals(entry);
    try {
      entry.socket.disconnect();
    } catch (_) {
      /* ignore */
    }
  }
  byToken.clear();
  allowWebsocket = false;
}

/** Nombre de connexions ouvertes (tests). */
export function glSocketClientOpenCount() {
  return byToken.size;
}
