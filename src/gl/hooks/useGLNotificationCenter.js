import { useCallback, useEffect, useMemo, useState } from 'react';
import { readJsonStorage, writeJsonStorage } from '../../shared/notifications/storage.js';
import { safeLocalStorageRemoveItem } from '../../shared/platform/browserStorage.js';
import { useGLServerNotifications } from './useGLServerNotifications.js';

/**
 * Ancienne clé, commune à tous les comptes de l'appareil : sur une tablette de classe, l'élève
 * suivant voyait les narrations du précédent. Elle n'est attribuée à aucun compte (rien ne dit à
 * qui elle appartenait) : elle est supprimée.
 */
const LEGACY_STORAGE_KEY = 'gl_notifications';
const STORAGE_PREFIX = 'gl_notifications:';
const MAX_NOTIFICATIONS = 50;

let legacyPurged = false;
function purgeLegacyStorage() {
  if (legacyPurged) return;
  legacyPurged = true;
  safeLocalStorageRemoveItem(LEGACY_STORAGE_KEY);
}

/** Tests : rejoue la purge de l'ancienne clé commune. */
export function __resetGlNotificationLegacyPurgeForTests() {
  legacyPurged = false;
}

/**
 * Identité du compte G&L qui possède le centre de notifications (joueur, MJ / personnel) :
 * `userType:userId`. `null` sans compte, ou pour une session invitée (identifiant tiré au hasard
 * à chaque session : rien n'est gardé sur l'appareil, le centre vit en mémoire seulement).
 * @param {{ userType?: string, userId?: string|number }|null|undefined} auth
 * @returns {string|null}
 */
export function glNotificationAccountKey(auth) {
  const userType = String(auth?.userType || '').trim();
  const userId = auth?.userId != null ? String(auth.userId).trim() : '';
  if (!userType || !userId || userType === 'gl_guest') return null;
  return `${userType}:${userId}`;
}

function storageKeyFor(accountKey) {
  return accountKey ? `${STORAGE_PREFIX}${accountKey}` : null;
}

function safeRead(storageKey) {
  if (!storageKey) return [];
  const parsed = readJsonStorage(storageKey, []);
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * Centre de notifications G&L. Deux sources, triées par date :
 * - **serveur** (`gl_notifications`, joueur seulement) : ce qui lui est adressé et reste utile hors
 *   séance (badge, cadeau, page offerte, réponse du prof), retrouvé sur tout appareil ;
 * - **locale**, mémorisée **par compte** (`gl_notifications:<userType>:<userId>`) : les moments du
 *   direct (narration du prof).
 * Un avis local dont l'`id` est la clé d'un avis du serveur s'efface devant lui : jamais deux fois.
 * @param {string|null} [accountKey] identité du compte connecté (`glNotificationAccountKey(auth)`) ;
 *   sans identité, le centre vit en mémoire et repart vide.
 * @param {string|null} [token] jeton du compte ; sans lui (module éteint), rien n'est lu au serveur.
 */
export function useGLNotificationCenter(accountKey = null, token = null) {
  const storageKey = storageKeyFor(accountKey);
  const [state, setState] = useState(() => ({ storageKey, items: safeRead(storageKey) }));

  // Changement de compte sans démonter le shell (déconnexion puis connexion d'un autre élève) :
  // la liste du compte précédent n'est jamais affichée ni recopiée sous la clé du suivant.
  let current = state;
  if (state.storageKey !== storageKey) {
    current = { storageKey, items: safeRead(storageKey) };
    setState(current);
  }

  useEffect(() => {
    purgeLegacyStorage();
  }, []);

  // La liste est toujours écrite sous la clé du compte auquel elle appartient.
  useEffect(() => {
    if (state.storageKey) writeJsonStorage(state.storageKey, state.items);
  }, [state]);

  const push = useCallback((notif) => {
    if (!notif || typeof notif !== 'object') return;
    const next = {
      id: notif.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      category: String(notif.category || 'game_event'),
      title: String(notif.title || ''),
      body: String(notif.body || ''),
      ts: Number(notif.ts) || Date.now(),
      read: false,
    };
    setState((prev) => {
      // Même entrée déjà en tête (même id, même contenu) : aucun changement d'état, donc aucun
      // rendu de plus — un effet qui repousse la même notification ne peut pas boucler.
      const head = prev.items[0];
      if (
        head &&
        head.id === next.id &&
        head.category === next.category &&
        head.title === next.title &&
        head.body === next.body &&
        head.ts === next.ts
      ) {
        return prev;
      }
      const merged = [next, ...prev.items.filter((item) => item.id !== next.id)];
      return { ...prev, items: merged.slice(0, MAX_NOTIFICATIONS) };
    });
  }, []);

  const serveur = useGLServerNotifications(
    String(accountKey || '').startsWith('gl_player:') ? accountKey : null,
    token,
  );
  const { items: serverItems, markRead, markAllRead: markServerRead, clear: clearServer } = serveur;

  const markAllRead = useCallback(() => {
    setState((prev) => ({ ...prev, items: prev.items.map((item) => ({ ...item, read: true })) }));
    markServerRead();
  }, [markServerRead]);

  const clear = useCallback(() => {
    setState((prev) => ({ ...prev, items: [] }));
    clearServer();
  }, [clearServer]);

  const localItems = current.items;
  const items = useMemo(() => {
    if (!serverItems.length) return localItems;
    const connues = new Set(serverItems.map((item) => item.key).filter(Boolean));
    return [...serverItems, ...localItems.filter((item) => !connues.has(item.id))].sort(
      (a, b) => b.ts - a.ts,
    );
  }, [localItems, serverItems]);
  const unreadCount = items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);

  // Objet de retour mémoïsé : un appelant peut le mettre dans les dépendances d'un effet sans
  // relancer l'effet à chaque rendu (boucle de rendu B4 avec `push` dans un effet).
  return useMemo(
    () => ({ items, push, markRead, markAllRead, clear, unreadCount }),
    [items, push, markRead, markAllRead, clear, unreadCount],
  );
}
