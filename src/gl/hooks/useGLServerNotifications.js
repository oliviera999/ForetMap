import { useCallback, useEffect, useState } from 'react';
import { jitteredRefreshDelay } from '../../shared/realtime/realtimeRefreshDelay.js';
import { acquireGlSocket } from '../realtime/glSocketClient.js';
import { apiGL } from '../services/apiGL.js';

const PAGE_SIZE = 50;
const AUCUNE = [];
/** Les avis du serveur se distinguent ainsi des avis locaux du centre. */
const PREFIXE = 'srv-';

/** Groupe du centre pour chaque genre d'avis du serveur (`lib/glNotifications.js`). */
const CATEGORIE_PAR_GENRE = Object.freeze({
  badge: 'badge',
  don: 'cadeau',
  page_offerte: 'cadeau',
  lettre: 'prof',
  mentorat: 'prof',
  chimere: 'prof',
  forum: 'prof',
});

function depuisLeServeur(row) {
  return {
    id: `${PREFIXE}${row.id}`,
    key: row.key || null,
    category: CATEGORIE_PAR_GENRE[row.kind] || 'system',
    title: String(row.title || ''),
    body: String(row.body || ''),
    cible: row.cible || null,
    ts: Date.parse(row.created_at || '') || Date.now(),
    read: !!row.read,
  };
}

/**
 * Notifications gardées par le serveur pour le joueur connecté (`/api/gl/notifications`). Relues à
 * l'arrivée d'un signal personnel (`gl:notifications:new`), au retour du réseau et au retour sur
 * l'onglet. Une lecture qui n'aboutit pas laisse la liste en place.
 * @param {string|null} accountKey compte joueur (`gl_player:<id>`), sinon rien
 * @param {string|null} token
 * @returns {{ items: object[], markRead: (id: string) => void, markAllRead: () => void,
 *   clear: () => void }}
 */
export function useGLServerNotifications(accountKey, token) {
  const compte = accountKey && token ? accountKey : null;
  const [state, setState] = useState({ compte: null, items: AUCUNE });
  const [relecture, setRelecture] = useState(0);

  useEffect(() => {
    if (!compte) return undefined;
    let abandon = false;
    apiGL(`/api/gl/notifications?limit=${PAGE_SIZE}`)
      .then((data) => {
        if (abandon) return;
        const rows = Array.isArray(data?.items) ? data.items : [];
        setState({ compte, items: rows.map(depuisLeServeur) });
      })
      .catch(() => {
        /* hors ligne, module éteint ou session expirée */
      });
    return () => {
      abandon = true;
    };
  }, [compte, relecture]);

  useEffect(() => {
    if (!compte) return undefined;
    const relire = () => setRelecture((n) => n + 1);
    // Une page offerte prévient toute la classe à la fois : chaque écran attend un peu, au hasard.
    let timer = null;
    const surSignal = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(relire, jitteredRefreshDelay(0));
    };
    const surRetour = () => {
      if (document.visibilityState === 'visible') relire();
    };
    let coupee = false;
    const surCoupure = () => {
      coupee = true;
    };
    const surConnexion = () => {
      if (coupee) surSignal();
      coupee = false;
    };
    const { socket, release } = acquireGlSocket(token);
    socket?.on('gl:notifications:new', surSignal);
    socket?.on('disconnect', surCoupure);
    socket?.on('connect', surConnexion);
    document.addEventListener('visibilitychange', surRetour);
    return () => {
      socket?.off('gl:notifications:new', surSignal);
      socket?.off('disconnect', surCoupure);
      socket?.off('connect', surConnexion);
      document.removeEventListener('visibilitychange', surRetour);
      if (timer) clearTimeout(timer);
      release();
    };
  }, [compte, token]);

  // La liste d'un autre compte n'est jamais rendue, même le temps d'un rendu.
  const items = compte && state.compte === compte ? state.items : AUCUNE;
  const nonLues = items.some((item) => !item.read);
  const nonVide = items.length > 0;

  // Effet immédiat à l'écran ; si le serveur ne répond pas, la relecture remet la vérité.
  const markAllRead = useCallback(() => {
    if (!nonLues) return;
    setState((prev) => ({ ...prev, items: prev.items.map((item) => ({ ...item, read: true })) }));
    apiGL('/api/gl/notifications/read-all', 'POST').catch(() => setRelecture((n) => n + 1));
  }, [nonLues]);

  const markRead = useCallback((id) => {
    if (!String(id).startsWith(PREFIXE)) return;
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
    }));
    apiGL(`/api/gl/notifications/${String(id).slice(PREFIXE.length)}/read`, 'POST').catch(() =>
      setRelecture((n) => n + 1),
    );
  }, []);

  const clear = useCallback(() => {
    if (!nonVide) return;
    setState((prev) => ({ ...prev, items: AUCUNE }));
    apiGL('/api/gl/notifications', 'DELETE').catch(() => setRelecture((n) => n + 1));
  }, [nonVide]);

  return { items, markRead, markAllRead, clear };
}
