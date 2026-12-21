import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { SESSION_STORAGE_KEY, api, getStoredSessionAccountKey } from '../services/api';
import {
  PLACE_MESSAGES_SEEN_EVENT,
  newestPlaceMessageDate,
  purgeLegacyPlaceMessagesSeen,
  readPlaceMessagesLastSeen,
  unreadPlaceMessages,
  writePlaceMessagesLastSeen,
} from '../utils/placeMessagesInbox.js';

/** Fenêtre de regroupement des rafraîchissements déclenchés par le temps réel. */
const REALTIME_DEBOUNCE_MS = 1500;

const EMPTY_LOAD = Object.freeze({ items: [], total: 0, openTotal: 0, canSetStatus: false });

/**
 * Identité du compte connecté (`userType:userId`), chaîne vide sans compte. Le repli
 * `token:…` de `sessionAccountKeyFromRaw` n'est pas une identité : il ne sert jamais de clé.
 */
function currentAccountKey() {
  const key = String(getStoredSessionAccountKey() || '');
  return key.startsWith('token:') ? '' : key;
}

/**
 * Messages reçus sur les lieux (zones et repères), pour la console.
 *
 * Une seule requête au montage, puis un rafraîchissement **poussé par le temps réel** :
 * `context-comments:changed` est déjà émis à chaque commentaire créé, il n'y a donc rien à
 * interroger en boucle. Un onglet sans socket vivant voit la liste au prochain montage — ce
 * qui est le comportement attendu d'un journal, pas d'une messagerie.
 *
 * @param {{ enabled?: boolean, limit?: number }} [options]
 */
export function usePlaceMessagesInbox({ enabled = false, limit = 30 } = {}) {
  // Compte de la session stockée : le repère « déjà lu » et la liste lui appartiennent (poste
  // partagé de la vie scolaire, tablette de classe).
  const [accountKey, setAccountKey] = useState(() => currentAccountKey());
  // Liste chargée, étiquetée par le compte pour lequel elle a été demandée : celle d'un compte
  // précédent n'est jamais rendue, ni comptée « lue » sous la clé du suivant.
  const [loaded, setLoaded] = useState(() => ({ account: accountKey, ...EMPTY_LOAD }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastSeen, setLastSeen] = useState(() => ({
    account: accountKey,
    at: readPlaceMessagesLastSeen(accountKey),
  }));
  const debounceRef = useRef(null);
  const mountedRef = useRef(true);
  /**
   * Génération des chargements : une réponse n'est appliquée que si aucun changement de compte
   * (ni désactivation, ni chargement plus récent) n'est survenu pendant le vol — sinon les
   * messages du compte précédent revenaient s'afficher après la déconnexion.
   */
  const generationRef = useRef(0);

  // Changement de compte : le repère du compte précédent n'est jamais lu, ni recopié sous la
  // clé du suivant (état dérivé pendant le rendu, sans rendu intermédiaire faux).
  let lastSeenAt = lastSeen.at;
  if (lastSeen.account !== accountKey) {
    lastSeenAt = readPlaceMessagesLastSeen(accountKey);
    setLastSeen({ account: accountKey, at: lastSeenAt });
  }
  const setLastSeenAt = useCallback(
    (at) => setLastSeen({ account: accountKey, at: String(at || '') }),
    [accountKey],
  );
  const current = loaded.account === accountKey ? loaded : EMPTY_LOAD;
  const { items, total, openTotal, canSetStatus } = current;

  useEffect(() => {
    purgeLegacyPlaceMessagesSeen();
    const sync = () => setAccountKey(currentAccountKey());
    // Autre onglet : la session change sans évènement local.
    const onStorage = (event) => {
      if (event?.key == null || event.key === SESSION_STORAGE_KEY) sync();
    };
    window.addEventListener('foretmap_session_changed', sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('foretmap_session_changed', sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const reload = useCallback(async () => {
    if (!enabled) return;
    generationRef.current += 1;
    const generation = generationRef.current;
    const isCurrent = () => mountedRef.current && generationRef.current === generation;
    setLoading(true);
    try {
      const data = await api(`/api/context-comments/recent?limit=${encodeURIComponent(limit)}`);
      if (!isCurrent()) return;
      setLoaded({
        account: accountKey,
        items: Array.isArray(data?.items) ? data.items : [],
        total: Number(data?.total || 0),
        openTotal: Number(data?.open_total || 0),
        canSetStatus: !!data?.can_set_status,
      });
      setError('');
    } catch (err) {
      if (!isCurrent()) return;
      setError(err?.message || 'Chargement des messages impossible.');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [enabled, limit, accountKey]);

  // Activation, désactivation ou changement de compte (`reload` change avec le compte) : toute
  // réponse encore en vol devient périmée, et la liste repart de zéro.
  useEffect(() => {
    generationRef.current += 1;
    setLoaded({ account: accountKey, ...EMPTY_LOAD });
    setError('');
    setLoading(false);
    if (enabled) reload();
    return undefined;
  }, [enabled, accountKey, reload]);

  // Temps réel : un commentaire créé n'importe où dans l'application redemande la liste, une
  // fois la rafale passée (une classe entière peut commenter la même zone en même temps).
  useEffect(() => {
    if (!enabled) return undefined;
    const onRealtime = (event) => {
      if (event?.detail?.domain !== 'context_comments') return;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        reload();
      }, REALTIME_DEBOUNCE_MS);
    };
    window.addEventListener('foretmap_realtime', onRealtime);
    return () => window.removeEventListener('foretmap_realtime', onRealtime);
  }, [enabled, reload]);

  // L'autre lecteur du même repère (panneau ↔ centre de notifications) l'a déplacé.
  useEffect(() => {
    const onSeen = (event) => {
      const account = event?.detail?.account;
      if (account != null && account !== accountKey) return;
      const next = event?.detail?.at;
      setLastSeenAt(typeof next === 'string' ? next : readPlaceMessagesLastSeen(accountKey));
    };
    window.addEventListener(PLACE_MESSAGES_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(PLACE_MESSAGES_SEEN_EVENT, onSeen);
  }, [accountKey, setLastSeenAt]);

  const unreadItems = useMemo(() => unreadPlaceMessages(items, lastSeenAt), [items, lastSeenAt]);

  /**
   * Pose le repère sur le message le plus récent **connu** : marquer « lu » ce qu'on n'a pas
   * reçu masquerait un message arrivé entre deux chargements.
   */
  const markAllRead = useCallback(() => {
    const newest = newestPlaceMessageDate(items);
    if (!newest) return;
    setLastSeenAt(writePlaceMessagesLastSeen(newest, accountKey));
  }, [items, accountKey, setLastSeenAt]);

  /** Premier usage : on part de maintenant, sans déclarer tout l'historique non lu. */
  useEffect(() => {
    if (!enabled || lastSeenAt || items.length === 0) return;
    setLastSeenAt(writePlaceMessagesLastSeen(newestPlaceMessageDate(items), accountKey));
  }, [enabled, items, lastSeenAt, accountKey, setLastSeenAt]);

  /**
   * Pose le statut de traitement d'un message et met la liste à jour sur place.
   *
   * Pas de rechargement complet : le journal est trié par date d'arrivée, un statut ne
   * déplace rien, et recharger ferait sauter la lecture en cours de qui traite sa pile.
   */
  const setStatus = useCallback(
    async (commentId, status) => {
      const id = String(commentId || '');
      if (!id) return;
      // Relevé AVANT l'appel : le compteur « à traiter » ne baisse que si ce message y était
      // encore. Re-classer « traité » en « sans suite » ne doit rien retirer deux fois.
      const wasOpen = !items.find((item) => item.id === id)?.place_status;
      await api(`/api/context-comments/${encodeURIComponent(id)}/place-status`, 'PATCH', {
        status,
      });
      if (!mountedRef.current) return;
      setLoaded((prev) => {
        // Compte changé pendant l'appel : la liste affichée n'est plus celle de ce message.
        if (prev.account !== accountKey) return prev;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === id
              ? { ...item, place_status: status, place_status_at: new Date().toISOString() }
              : item,
          ),
          openTotal: wasOpen ? Math.max(0, prev.openTotal - 1) : prev.openTotal,
        };
      });
    },
    [items, accountKey],
  );

  return {
    items,
    total,
    openTotal,
    canSetStatus,
    loading,
    error,
    lastSeenAt,
    unreadItems,
    unreadCount: unreadItems.length,
    reload,
    markAllRead,
    setStatus,
  };
}
