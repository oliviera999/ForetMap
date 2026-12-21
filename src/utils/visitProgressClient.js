/**
 * Progression visite côté client : normalisation API, file d’attente hors-ligne pour POST /api/visit/seen.
 *
 * **La file est propre à chaque compte** (tablettes partagées, décision du mainteneur : l'état
 * mémorisé suit le compte, pas l'appareil). Chaque entrée porte `owner`, l'identité de la
 * session qui l'a produite : `userType:userId` d'un compte connecté, ou
 * `VISIT_SEEN_ANONYMOUS_OWNER` pour un visiteur sans compte (sa progression vit côté serveur
 * sous le cookie `anon_visit_token`, propre au navigateur). Un « vu » enregistré hors ligne
 * n'est rejoué, ni appliqué à l'écran, que pour la session qui l'a produit : celui de l'élève A
 * attend sa reconnexion et n'est jamais envoyé sous le compte de l'élève B. Les entrées
 * héritées sans `owner` (format d'avant ce cloisonnement) sont abandonnées : rien ne dit quel
 * compte les a produites.
 */

import {
  safeLocalStorageReadJson,
  safeLocalStorageWriteJson,
} from '../shared/platform/browserStorage.js';

export const VISIT_SEEN_QUEUE_STORAGE_KEY = 'foretmap_visit_seen_queue';

/** Propriétaire des entrées produites sans compte connecté (cookie de visite anonyme). */
export const VISIT_SEEN_ANONYMOUS_OWNER = 'anonymous';

/** Borne d'une identité de propriétaire (`userType:userId`) : au-delà, l'entrée est rejetée. */
const VISIT_SEEN_OWNER_MAX_LENGTH = 128;

/**
 * @typedef {{ owner: string, target_type: string, target_id: string, seen: boolean, updated_at: number }} VisitSeenQueueItem
 */

/**
 * Propriétaire de file pour une identité de session (`getStoredSessionAccountKey()`).
 *
 * - chaîne vide (aucune session) → `VISIT_SEEN_ANONYMOUS_OWNER` ;
 * - `userType:userId` → tel quel ;
 * - `null` ou repli opaque `token:…` (jeton illisible) → `null` : identité inconnue, on ne met
 *   rien en file et on ne rejoue rien (le jeton n'est jamais recopié dans la file).
 *
 * @param {string|null|undefined} accountKey
 * @returns {string|null}
 */
export function visitSeenOwnerFromAccountKey(accountKey) {
  if (accountKey === null) return null;
  const key = String(accountKey ?? '').trim();
  if (!key) return VISIT_SEEN_ANONYMOUS_OWNER;
  if (key.startsWith('token:')) return null;
  return normalizeOwner(key);
}

/** @returns {string|null} */
function normalizeOwner(owner) {
  const value = String(owner ?? '').trim();
  if (!value || value.length > VISIT_SEEN_OWNER_MAX_LENGTH || value.startsWith('token:')) {
    return null;
  }
  return value;
}

/**
 * Identifiant élève d'un propriétaire `student:<id>` (pour `student_id` du POST : le serveur
 * refuse alors en 403 un rejeu arrivé sous un autre compte), sinon `null`.
 * @param {string|null|undefined} owner
 * @returns {string|null}
 */
export function visitSeenOwnerStudentId(owner) {
  const value = normalizeOwner(owner);
  if (!value || !value.startsWith('student:')) return null;
  const id = value.slice('student:'.length).trim();
  return id || null;
}

/**
 * Le compte (identifiant brut, sans type) possède-t-il cette entrée ? Utilisé par le nettoyage
 * à la déconnexion, qui ne connaît que l'identifiant du compte qui sort.
 * @param {{ owner?: unknown }|null|undefined} item
 * @param {string|number|null|undefined} userId
 */
export function visitSeenItemBelongsToUserId(item, userId) {
  const uid = String(userId ?? '').trim();
  const owner = normalizeOwner(item?.owner);
  if (!uid || !owner || owner === VISIT_SEEN_ANONYMOUS_OWNER) return false;
  const sep = owner.indexOf(':');
  return sep >= 0 && owner.slice(sep + 1) === uid;
}

/**
 * @param {unknown} body — corps JSON de la progression, ou null / absent en cas d’échec d’appel
 * @returns {{ seen: Array<{ target_type: string, target_id: string }> }}
 */
export function safeVisitProgressPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { seen: [] };
  }
  const raw = body.seen;
  if (!Array.isArray(raw)) return { seen: [] };
  const seen = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const target_type = String(r.target_type || '').trim();
    const target_id = String(r.target_id ?? '').trim();
    if (!target_type || !target_id) continue;
    seen.push({ target_type, target_id });
  }
  return { seen };
}

/** @param {string} target_type @param {string} target_id */
export function visitSeenQueueItemKey(target_type, target_id) {
  return `${String(target_type || '').trim()}:${String(target_id ?? '').trim()}`;
}

/** Clé de compactage : une même cible peut attendre pour deux comptes différents. */
function ownedItemKey(owner, target_type, target_id) {
  return `${owner}|${visitSeenQueueItemKey(target_type, target_id)}`;
}

/**
 * Dernier état par compte et par cible (ordre chronologique conservé pour le flush). Une entrée
 * sans propriétaire valide (format hérité, données corrompues) est écartée.
 * @param {VisitSeenQueueItem[]} queue
 * @returns {VisitSeenQueueItem[]}
 */
export function compactVisitSeenQueue(queue) {
  if (!Array.isArray(queue) || queue.length === 0) return [];
  const byKey = new Map();
  for (const raw of queue) {
    if (!raw || typeof raw !== 'object') continue;
    const owner = normalizeOwner(raw.owner);
    if (!owner) continue;
    const target_type = String(raw.target_type || '').trim();
    const target_id = String(raw.target_id ?? '').trim();
    if (!target_type || !target_id) continue;
    const key = ownedItemKey(owner, target_type, target_id);
    const seen = raw.seen !== false;
    // Repli **stable** (et non `Date.now()`) pour une entrée sans horodatage valide.
    //
    // `loadVisitSeenQueue()` normalise à chaque lecture, et `flushVisitSeenQueue()`
    // lit la file **deux fois** (avant les POST, puis après, pour détecter une
    // modification concurrente). Avec un repli sur l'horloge, une entrée non
    // horodatée recevait deux valeurs différentes dès que le flush franchissait
    // une milliseconde : elle était alors jugée « modifiée pendant le flush » et
    // **remise en file indéfiniment** — action re-POSTée à chaque flush et
    // `pendingSyncCount` bloqué à une valeur non nulle.
    //
    // `0` trie ces entrées en tête (une entrée sans horodatage est d'origine
    // inconnue, donc traitée comme la plus ancienne) et se persiste tel quel,
    // les lectures suivantes étant dès lors identiques. Les entrées produites par
    // `enqueueVisitSeenAction` / `replaceQueuedVisitSeenAction` portent toujours
    // leur propre `updated_at` : ce repli ne concerne que les données héritées
    // ou corrompues.
    const updated_at = Number.isFinite(Number(raw.updated_at)) ? Number(raw.updated_at) : 0;
    byKey.set(key, { owner, target_type, target_id, seen, updated_at });
  }
  return [...byKey.values()].sort((a, b) => a.updated_at - b.updated_at);
}

/**
 * File complète de l'appareil, tous comptes confondus (entrées héritées sans propriétaire
 * écartées).
 * @returns {VisitSeenQueueItem[]}
 */
export function loadVisitSeenQueue() {
  const raw = safeLocalStorageReadJson(VISIT_SEEN_QUEUE_STORAGE_KEY, []);
  return compactVisitSeenQueue(Array.isArray(raw) ? raw : []);
}

/**
 * Entrées d'un seul compte (aucune pour un propriétaire inconnu).
 * @param {string|null|undefined} owner
 * @param {VisitSeenQueueItem[]} [queue]
 * @returns {VisitSeenQueueItem[]}
 */
export function visitSeenQueueFor(owner, queue = loadVisitSeenQueue()) {
  const value = normalizeOwner(owner);
  if (!value) return [];
  return compactVisitSeenQueue(queue).filter((item) => item.owner === value);
}

/**
 * @param {VisitSeenQueueItem[]} queue
 */
export function saveVisitSeenQueue(queue) {
  const compact = compactVisitSeenQueue(queue);
  safeLocalStorageWriteJson(VISIT_SEEN_QUEUE_STORAGE_KEY, compact);
  return compact;
}

/**
 * Met en file une action du compte `owner`. Propriétaire inconnu : rien n'est écrit (l'état
 * reste optimiste à l'écran, sans rejeu possible sous un autre compte).
 * @param {{ target_type: string, target_id: string, seen: boolean }} action
 * @param {string|null|undefined} owner
 * @returns {VisitSeenQueueItem[]} la file du compte après ajout
 */
export function enqueueVisitSeenAction(action, owner) {
  const value = normalizeOwner(owner);
  const target_type = String(action?.target_type || '').trim();
  const target_id = String(action?.target_id ?? '').trim();
  if (!value || !target_type || !target_id) return visitSeenQueueFor(value);
  const saved = saveVisitSeenQueue([
    ...loadVisitSeenQueue(),
    {
      owner: value,
      target_type,
      target_id,
      seen: action.seen !== false,
      updated_at: Date.now(),
    },
  ]);
  return visitSeenQueueFor(value, saved);
}

/**
 * Après un POST réussi en ligne, remplace l'action encore en file pour la même cible **du même
 * compte** (les entrées d'un autre compte ne sont jamais touchées).
 * @param {{ target_type: string, target_id: string, seen: boolean }} action
 * @param {string|null|undefined} owner
 * @returns {VisitSeenQueueItem[]} la file du compte
 */
export function replaceQueuedVisitSeenAction(action, owner) {
  const value = normalizeOwner(owner);
  const target_type = String(action?.target_type || '').trim();
  const target_id = String(action?.target_id ?? '').trim();
  if (!value || !target_type || !target_id) return visitSeenQueueFor(value);
  const key = ownedItemKey(value, target_type, target_id);
  const queue = loadVisitSeenQueue();
  let found = false;
  const next = queue.map((item) => {
    if (ownedItemKey(item.owner, item.target_type, item.target_id) !== key) return item;
    found = true;
    return {
      owner: value,
      target_type,
      target_id,
      seen: action.seen !== false,
      updated_at: Date.now(),
    };
  });
  return visitSeenQueueFor(value, found ? saveVisitSeenQueue(next) : queue);
}

/**
 * Applique sur un Set de clés `type:id` (état optimiste) la file **du compte `owner`** : les
 * « vu » hors ligne d'un autre compte ne s'affichent jamais.
 * @param {Set<string>} seenSet
 * @param {string|null|undefined} owner
 * @param {VisitSeenQueueItem[]} [queue]
 */
export function applyVisitSeenQueueToSet(seenSet, owner, queue = loadVisitSeenQueue()) {
  if (!seenSet || typeof seenSet.add !== 'function') return seenSet;
  for (const item of visitSeenQueueFor(owner, queue)) {
    const key = visitSeenQueueItemKey(item.target_type, item.target_id);
    if (item.seen) seenSet.add(key);
    else seenSet.delete(key);
  }
  return seenSet;
}

/**
 * Rejoue les actions en file **du compte `owner`** seulement ; celles des autres comptes restent
 * en file, intactes, pour leur auteur.
 *
 * `isCurrentOwner` (facultatif) est relu avant chaque POST : si la session a changé pendant le
 * rejeu (déconnexion, autre compte dans un autre onglet), on s'arrête et le reste attend.
 *
 * @param {(action: { target_type: string, target_id: string, seen: boolean }) => Promise<void>} postSeen
 * @param {string|null|undefined} owner
 * @param {{ isCurrentOwner?: () => boolean }} [options]
 * @returns {Promise<{ synced: number, failed: number, remaining: number }>}
 */
export async function flushVisitSeenQueue(postSeen, owner, { isCurrentOwner } = {}) {
  const value = normalizeOwner(owner);
  const queue = visitSeenQueueFor(value);
  if (!value || queue.length === 0) {
    return { synced: 0, failed: 0, remaining: queue.length };
  }
  let synced = 0;
  let failed = 0;
  const remaining = [];
  const flushedByKey = new Map(
    queue.map((item) => [ownedItemKey(item.owner, item.target_type, item.target_id), item]),
  );
  const unsent = new Set();
  for (const item of queue) {
    const key = ownedItemKey(item.owner, item.target_type, item.target_id);
    if (unsent.size > 0 || (typeof isCurrentOwner === 'function' && !isCurrentOwner())) {
      unsent.add(key);
      continue;
    }
    try {
      await postSeen({
        target_type: item.target_type,
        target_id: item.target_id,
        seen: item.seen,
      });
      synced += 1;
    } catch (_) {
      failed += 1;
      remaining.push(item);
    }
  }
  const failedKeys = new Set(
    remaining.map((item) => ownedItemKey(item.owner, item.target_type, item.target_id)),
  );
  const nextQueue = [];
  for (const item of loadVisitSeenQueue()) {
    const key = ownedItemKey(item.owner, item.target_type, item.target_id);
    const flushed = flushedByKey.get(key);
    if (!flushed) {
      nextQueue.push(item);
      continue;
    }
    if (failedKeys.has(key) || unsent.has(key)) {
      nextQueue.push(item);
      continue;
    }
    const unchangedSinceFlushStarted =
      item.seen === flushed.seen && Number(item.updated_at) === Number(flushed.updated_at);
    if (!unchangedSinceFlushStarted) nextQueue.push(item);
  }
  const saved = saveVisitSeenQueue(nextQueue);
  return { synced, failed, remaining: visitSeenQueueFor(value, saved).length };
}

export function isBrowserOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Retire du stockage les entrées héritées sans propriétaire (format d'avant le cloisonnement
 * par compte). Elles sont déjà ignorées à la lecture ; ce ménage évite qu'elles traînent
 * jusqu'à la prochaine écriture. Rien ne dit quel compte les a produites : les attribuer au
 * premier compte venu pourrait inscrire la progression d'un élève sur le compte d'un autre.
 * Idempotent ; n'écrit que s'il y a quelque chose à retirer.
 * @returns {number} nombre d'entrées retirées
 */
export function dropOwnerlessVisitSeenEntries() {
  const raw = safeLocalStorageReadJson(VISIT_SEEN_QUEUE_STORAGE_KEY, []);
  if (!Array.isArray(raw) || raw.length === 0) return 0;
  const ownerless = raw.filter((item) => !normalizeOwner(item?.owner)).length;
  if (ownerless > 0) saveVisitSeenQueue(raw);
  return ownerless;
}
