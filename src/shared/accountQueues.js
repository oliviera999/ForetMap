/**
 * Files d'écritures hors ligne d'un compte, vues de la déconnexion : combien attendent, et les
 * retirer de l'appareil. Commun à ForêtMap (`localDataCleanup.js`) et à G&L (`useGlLogout.js`).
 * Lit le stockage brut : une entrée d'une version précédente compte et s'efface aussi.
 *
 * Module minimal : l'écran de connexion le charge (budget `check:bundle`).
 */

import {
  safeLocalStorageReadJson,
  safeLocalStorageRemoveItem,
  safeLocalStorageWriteJson,
} from './platform/browserStorage.js';

const clean = (userId) => String(userId ?? '').trim();
const belongsTo = (item, uid) => clean(item?.user_id) === uid;

function readQueue(key) {
  const raw = safeLocalStorageReadJson(key, []);
  return Array.isArray(raw) ? raw : [];
}

/** Effacements faits dans cette page, par compte. */
const clearings = new Map();

/**
 * Nombre d'effacements du compte depuis l'ouverture de la page. Un écran encore ouvert compare :
 * ce qu'il enregistre en se fermant, après la déconnexion, ne doit pas revenir sur l'appareil.
 */
export const accountClearings = (userId) => clearings.get(clean(userId)) || 0;

/** Écritures du compte en attente dans ces files (refusées par le serveur comprises). */
export function countAccountQueues(keys, userId) {
  const uid = clean(userId);
  if (!uid) return 0;
  return keys.reduce((n, key) => n + readQueue(key).filter((q) => belongsTo(q, uid)).length, 0);
}

/** Retire de ces files les écritures du compte ; celles des autres attendent leur auteur. */
export function clearAccountQueues(keys, userId) {
  const uid = clean(userId);
  if (uid) clearings.set(uid, accountClearings(uid) + 1);
  for (const key of keys) {
    const queue = readQueue(key);
    const kept = uid ? queue.filter((item) => !belongsTo(item, uid)) : queue;
    if (kept.length === 0) safeLocalStorageRemoveItem(key);
    else if (kept.length !== queue.length) safeLocalStorageWriteJson(key, kept);
  }
}
