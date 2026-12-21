import { useCallback, useEffect, useMemo, useState } from 'react';
import { readJsonStorage, writeJsonStorage } from '../../shared/notifications/storage.js';

const STORAGE_KEY = 'gl_notifications';
const MAX_NOTIFICATIONS = 50;

function safeRead() {
  const parsed = readJsonStorage(STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

function safeWrite(items) {
  writeJsonStorage(STORAGE_KEY, items);
}

export function useGLNotificationCenter() {
  const [items, setItems] = useState(() => safeRead());

  useEffect(() => {
    safeWrite(items);
  }, [items]);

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
    setItems((prev) => {
      // Même entrée déjà en tête (même id, même contenu) : aucun changement d'état, donc aucun
      // rendu de plus — un effet qui repousse la même notification ne peut pas boucler.
      const head = prev[0];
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
      const merged = [next, ...prev.filter((item) => item.id !== next.id)];
      return merged.slice(0, MAX_NOTIFICATIONS);
    });
  }, []);

  const markAllRead = useCallback(() => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const unreadCount = items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);

  // Objet de retour mémoïsé : un appelant peut le mettre dans les dépendances d'un effet sans
  // relancer l'effet à chaque rendu (boucle de rendu B4 avec `push` dans un effet).
  return useMemo(
    () => ({ items, push, markAllRead, clear, unreadCount }),
    [items, push, markAllRead, clear, unreadCount],
  );
}
