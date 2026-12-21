/**
 * Nettoyage des données locales propres à un compte, à la déconnexion (audit RGPD du
 * 28/09/2026, S-8 — réglage `privacy.clear_local_data_on_logout`).
 *
 * Sur une tablette partagée, les files hors ligne gardent des textes écrits par l'élève
 * (rapport de tâche, brouillon de carnet, observation) et le service worker garde ses photos :
 * l'élève suivant pouvait les lire. Les préférences d'affichage (onglet, taille du texte,
 * mascotte…) ne disent rien de la personne et restent en place.
 */

import {
  safeLocalStorageReadJson,
  safeLocalStorageRemoveItem,
  safeLocalStorageWriteJson,
} from '../shared/platform/browserStorage.js';
import { TASK_DONE_QUEUE_STORAGE_KEY } from './taskDoneQueue.js';
import { SPECIES_OBSERVATION_QUEUE_STORAGE_KEY } from './speciesObservationQueue.js';
import { PLANT_OBSERVATION_QUEUE_STORAGE_KEY } from './plantObservationQueue.js';
import { JOURNAL_DRAFT_QUEUE_STORAGE_KEY } from './journalDraftQueue.js';
import { TUTORIAL_READ_QUEUE_STORAGE_KEY } from './tutorialReadQueue.js';
import { clearOfflinePhotosForUser } from './offlinePhotoStore.js';
// Module minimal (clé + prédicat) : l'écran de connexion charge ce fichier, il ne doit pas
// embarquer la file « vu » elle-même (`visitProgressClient.js`) — budget `check:bundle`.
import {
  VISIT_SEEN_QUEUE_STORAGE_KEY,
  visitSeenItemBelongsToUserId,
} from './visitSeenQueueOwner.js';
import { PEDAGO_SESSION_STORAGE_KEY } from './pedagoSessionScope.js';

/** Files dont chaque entrée porte `user_id` : on ne retire que celles du compte qui sort. */
export const PER_ACCOUNT_QUEUE_KEYS = Object.freeze([
  TASK_DONE_QUEUE_STORAGE_KEY,
  SPECIES_OBSERVATION_QUEUE_STORAGE_KEY,
  PLANT_OBSERVATION_QUEUE_STORAGE_KEY,
  JOURNAL_DRAFT_QUEUE_STORAGE_KEY,
  TUTORIAL_READ_QUEUE_STORAGE_KEY,
]);

/**
 * Photos prises sans réseau par ce compte (IndexedDB). Meilleur effort : ne rejette jamais.
 * @returns {Promise<number>} nombre de photos retirées
 */
export async function clearOfflinePhotosForAccount(userId) {
  try {
    return await clearOfflinePhotosForUser(userId);
  } catch {
    return 0;
  }
}

/**
 * Files sans auteur par entrée, vidées entières à la déconnexion. Aucune à ce jour : la file
 * « vu » de la visite (`VISIT_SEEN_QUEUE_STORAGE_KEY`) porte désormais un propriétaire par
 * entrée (`owner`, tablettes partagées) et se traite comme les autres files par compte.
 */
export const SHARED_QUEUE_KEYS = Object.freeze([]);

function readQueue(key) {
  const raw = safeLocalStorageReadJson(key, []);
  return Array.isArray(raw) ? raw : [];
}

/** « Vu » de visite en attente pour ce compte (propriétaire `userType:<userId>`), lus bruts. */
function visitSeenEntriesOf(uid) {
  return readQueue(VISIT_SEEN_QUEUE_STORAGE_KEY).filter((item) =>
    visitSeenItemBelongsToUserId(item, uid),
  );
}

function belongsTo(item, uid) {
  return String(item?.user_id ?? '').trim() === uid;
}

/**
 * Nombre d'actions encore en attente d'envoi pour ce compte (confirmation avant de les perdre).
 * Une entrée refusée par le serveur et gardée pour l'élève (`refused`) compte aussi : c'est
 * un texte qu'il a écrit.
 * @param {string|null|undefined} userId
 * @returns {number}
 */
export function countPendingLocalActions(userId) {
  const uid = String(userId ?? '').trim();
  let count = 0;
  if (uid) {
    for (const key of PER_ACCOUNT_QUEUE_KEYS) {
      count += readQueue(key).filter((item) => belongsTo(item, uid)).length;
    }
    count += visitSeenEntriesOf(uid).length;
  }
  for (const key of SHARED_QUEUE_KEYS) count += readQueue(key).length;
  return count;
}

/**
 * Retire de l'appareil les données locales du compte. Les entrées d'un autre compte restent :
 * elles attendent que leur auteur se reconnecte.
 * @param {string|null|undefined} userId
 */
export function clearLocalDataForAccount(userId) {
  const uid = String(userId ?? '').trim();
  for (const key of PER_ACCOUNT_QUEUE_KEYS) {
    const queue = readQueue(key);
    const kept = uid ? queue.filter((item) => !belongsTo(item, uid)) : queue;
    if (kept.length === 0) safeLocalStorageRemoveItem(key);
    else if (kept.length !== queue.length) safeLocalStorageWriteJson(key, kept);
  }
  for (const key of SHARED_QUEUE_KEYS) safeLocalStorageRemoveItem(key);
  // File « vu » de la visite : seules les entrées du compte qui sort partent ; celles d'un autre
  // compte (ou du visiteur anonyme de ce navigateur) attendent leur auteur.
  if (uid) {
    const visitQueue = readQueue(VISIT_SEEN_QUEUE_STORAGE_KEY);
    const keptVisit = visitQueue.filter((item) => !visitSeenItemBelongsToUserId(item, uid));
    if (keptVisit.length === 0) safeLocalStorageRemoveItem(VISIT_SEEN_QUEUE_STORAGE_KEY);
    else if (keptVisit.length !== visitQueue.length) {
      safeLocalStorageWriteJson(VISIT_SEEN_QUEUE_STORAGE_KEY, keptVisit);
    }
  }
  try {
    if (typeof sessionStorage !== 'undefined')
      sessionStorage.removeItem(PEDAGO_SESSION_STORAGE_KEY);
  } catch {
    /* stockage de session indisponible */
  }
}

/** Photos et fichiers déposés par les utilisateurs (`/uploads/…`) gardés par le service worker. */
const USER_MEDIA_PATH_RE = /\/uploads\//;

/**
 * Paramètre que le service worker ajoute à la clé d'une réponse lue avec un jeton
 * (`cacheKeyFor`, src/shared/pwa/swTemplate.js) : la copie appartient à un compte.
 */
export const SW_ACCOUNT_PARTITION_PARAM = '__fm_sw_user';

/** Chemins d'API des plans publics/e-nov mis en cache (stale-while-revalidate). */
export const PLAN_CACHED_API_PATHS = Object.freeze([
  '/api/plan/content',
  '/api/plan/settings',
  '/api/enov/content',
  '/api/enov/settings',
]);

/**
 * Retire du cache du service worker les photos déposées par les utilisateurs. Les bundles,
 * icônes et polices restent (rien de personnel). Meilleur effort : ne rejette jamais.
 * @returns {Promise<number>} nombre d'entrées retirées
 */
export async function purgeCachedUserMedia() {
  try {
    if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return 0;
    let removed = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        let url;
        try {
          url = new URL(request.url);
        } catch {
          continue;
        }
        if (!USER_MEDIA_PATH_RE.test(url.pathname)) continue;
        if (await cache.delete(request)) removed += 1;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Retire du cache du service worker les réponses d'API propres à un compte (`__fm_sw_user`).
 * À appeler à **chaque** déconnexion (même si `privacy.clear_local_data_on_logout` est faux) :
 * ces copies portent des données de compte, pas des préférences. Meilleur effort.
 * @returns {Promise<number>} nombre d'entrées retirées
 */
export async function purgeCachedAuthenticatedApi() {
  try {
    if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return 0;
    let removed = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        let url;
        try {
          url = new URL(request.url);
        } catch {
          continue;
        }
        if (!url.searchParams.has(SW_ACCOUNT_PARTITION_PARAM)) continue;
        if (await cache.delete(request)) removed += 1;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Retire du cache les charges des plans publics / e-nov (laissez-passer par code).
 * Le plan des personnels ne met aucune API en cache (`PWA_PROFILES.staff`).
 * @returns {Promise<number>}
 */
export async function purgeCachedPlanApi() {
  try {
    if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return 0;
    const pathSet = new Set(PLAN_CACHED_API_PATHS);
    let removed = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        let url;
        try {
          url = new URL(request.url);
        } catch {
          continue;
        }
        if (!pathSet.has(url.pathname)) continue;
        if (await cache.delete(request)) removed += 1;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Informe le serveur de la déconnexion pour qu'il pose `Clear-Site-Data`. Hors ligne, la
 * déconnexion locale aboutit quand même (`keepalive`, erreurs ignorées).
 * @returns {Promise<Response|null>}
 */
export async function notifyServerLogout(logoutUrl = '/api/auth/logout') {
  try {
    if (typeof fetch !== 'function') return null;
    return await fetch(logoutUrl, {
      method: 'POST',
      keepalive: true,
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return null;
  }
}

/**
 * Message de confirmation quand des actions non envoyées seraient perdues, sinon `null`.
 * @param {number} pending
 * @param {{ clearSiteStorage?: boolean }} [opts] — mode borne (`cache_storage`)
 * @returns {string|null}
 */
export function pendingLossConfirmationMessage(pending, opts = {}) {
  const n = Number(pending) || 0;
  const clearSiteStorage = opts.clearSiteStorage === true;
  if (n <= 0 && !clearSiteStorage) return null;
  if (clearSiteStorage) {
    const pendingPart =
      n <= 0
        ? ''
        : n === 1
          ? ' 1 action non envoyée serait perdue,'
          : ` ${n} actions non envoyées seraient perdues,`;
    return `Mode borne : la déconnexion efface aussi tout le stockage de ce site sur l’appareil (préférences, actions hors ligne de tous les comptes, mode hors ligne jusqu’au prochain chargement).${pendingPart} Se déconnecter quand même ?`;
  }
  const lost =
    n === 1
      ? '1 action n’a pas encore été envoyée (pas de réseau). Si vous vous déconnectez maintenant, elle sera effacée'
      : `${n} actions n’ont pas encore été envoyées (pas de réseau). Si vous vous déconnectez maintenant, elles seront effacées`;
  return `${lost} de cet appareil. Se déconnecter quand même ?`;
}
