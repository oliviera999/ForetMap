import { useCallback, useEffect, useRef, useState } from 'react';
import { api, AccountDeletedError, isLikelyNetworkTransportFailure } from '../services/api';
import {
  applyVisitSeenQueueToSet,
  dropOwnerlessVisitSeenEntries,
  enqueueVisitSeenAction,
  flushVisitSeenQueue,
  isBrowserOnline,
  replaceQueuedVisitSeenAction,
  safeVisitProgressPayload,
  visitSeenOwnerFromAccountKey,
  visitSeenOwnerStudentId,
  visitSeenQueueFor,
} from '../utils/visitProgressClient.js';
import {
  currentSessionAccountKey,
  subscribeSessionAccountChanges,
} from '../utils/sessionAccountIdentity.js';
import { itemSeenKey } from '../utils/visitMediaGallery.js';
import { useAppDialogs } from '../shared/components/AppDialogsProvider.jsx';

/**
 * Propriétaire de la file « vu » pour la session stockée **à cet instant** (relu à chaque
 * opération : sur une tablette partagée, le compte peut changer pendant que la Visite reste
 * montée). `null` si l'identité est illisible : rien n'est mis en file ni rejoué.
 */
function readVisitSeenOwner() {
  return visitSeenOwnerFromAccountKey(currentSessionAccountKey());
}

/**
 * Progression « vu » de la visite avec support hors-ligne.
 *
 * Extraction iso-comportement de VisitViewImpl (visit-views.jsx) : la logique pure
 * (file d'attente localStorage, compactage, flush) vit dans utils/visitProgressClient.js ;
 * ce hook n'orchestre que les états React et les effets navigateur (online/offline,
 * visibilitychange, flush après chargement).
 *
 * La file hors ligne est **propre au compte** (tablette partagée) : seules les entrées de la
 * session courante sont comptées, affichées et rejouées ; celles d'un autre compte attendent
 * leur auteur. Un changement de session recalcule le compteur et rejoue la file du nouveau
 * compte.
 *
 * @param {object} params
 * @param {(() => void)|undefined} params.onForceLogout compte supprimé (401 deleted).
 * @param {boolean} params.loading chargement visite en cours (suspend le flush initial).
 * @param {object|null} params.selected élément sélectionné (zone/repère) pour onToggleSeen.
 * @param {('zone'|'marker')|null} params.selectedType type de l'élément sélectionné.
 * @param {() => void} [params.closeVisitSelection] conservé pour compatibilité : la fiche ne se
 *   ferme plus au marquage « vu » (« vu » automatique, audit UI/UX du 19/11/2026, U6).
 * @param {() => void} params.onMascotSeenCelebration réaction mascotte au marquage « vu ».
 * @returns {{
 *   seen: Set<string>,
 *   savingSeen: boolean,
 *   isOnline: boolean,
 *   pendingSyncCount: number,
 *   syncStatus: 'idle'|'pending'|'syncing'|'synced'|'error',
 *   onToggleSeen: () => Promise<void>,
 *   setItemSeen: (type: 'zone'|'marker', id: string, nextSeen: boolean) => Promise<void>,
 *   applyServerProgress: (progressBody: unknown) => void,
 *   flushVisitSeenQueueNow: () => Promise<void>,
 * }}
 */
export function useVisitSeenSync({
  onForceLogout,
  loading,
  selected,
  selectedType,
  onMascotSeenCelebration,
}) {
  const { notify } = useAppDialogs();
  const [seen, setSeen] = useState(new Set());
  /** Lecture à jour de `seen` dans les rappels asynchrones (minuterie du « vu » automatique). */
  const seenRef = useRef(seen);
  seenRef.current = seen;
  const [savingSeen, setSavingSeen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => isBrowserOnline());
  /** Compte propriétaire de la file affichée (suit `foretmap_session_changed`). */
  const [queueOwner, setQueueOwner] = useState(readVisitSeenOwner);
  const [pendingSyncCount, setPendingSyncCount] = useState(
    () => visitSeenQueueFor(queueOwner).length,
  );
  /** idle | pending | syncing | synced | error */
  const [syncStatus, setSyncStatus] = useState(() =>
    visitSeenQueueFor(queueOwner).length > 0 ? 'pending' : 'idle',
  );
  const visitSeenFlushInFlightRef = useRef(false);

  // Ménage de l'ancienne file sans propriétaire, puis suivi des changements de session.
  useEffect(() => {
    dropOwnerlessVisitSeenEntries();
    return subscribeSessionAccountChanges(() => setQueueOwner(readVisitSeenOwner()));
  }, []);

  // Changement de compte : le compteur et l'état reflètent la file du nouveau compte seulement.
  useEffect(() => {
    const count = visitSeenQueueFor(queueOwner).length;
    setPendingSyncCount(count);
    setSyncStatus((prev) => {
      if (prev === 'syncing') return prev;
      if (count > 0) return 'pending';
      return prev === 'pending' || prev === 'error' ? 'idle' : prev;
    });
  }, [queueOwner]);

  /** Applique la progression serveur (corps brut de `/api/visit/progress`) + rejoue la file locale. */
  const applyServerProgress = useCallback((progressBody) => {
    const { seen: progressSeen } = safeVisitProgressPayload(progressBody);
    const owner = readVisitSeenOwner();
    const nextSeen = applyVisitSeenQueueToSet(
      new Set(progressSeen.map((r) => itemSeenKey(r.target_type, r.target_id))),
      owner,
    );
    setSeen(nextSeen);
    const queueLen = visitSeenQueueFor(owner).length;
    setPendingSyncCount(queueLen);
    if (queueLen > 0) setSyncStatus((prev) => (prev === 'syncing' ? prev : 'pending'));
  }, []);

  const flushVisitSeenQueueNow = useCallback(async () => {
    if (!isBrowserOnline() || visitSeenFlushInFlightRef.current) return;
    const owner = readVisitSeenOwner();
    const queue = visitSeenQueueFor(owner);
    if (queue.length === 0) {
      setPendingSyncCount(0);
      setSyncStatus('idle');
      return;
    }
    visitSeenFlushInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      // `student_id` : garde serveur en plus du filtre local — si la session a changé entre
      // la relecture et l'envoi, le serveur refuse (403) au lieu d'inscrire le « vu » sur un
      // autre compte ; l'entrée reste alors en file pour son auteur.
      const studentId = visitSeenOwnerStudentId(owner);
      const result = await flushVisitSeenQueue(
        async (action) => {
          await api(
            '/api/visit/seen',
            'POST',
            studentId ? { ...action, student_id: studentId } : action,
          );
        },
        owner,
        { isCurrentOwner: () => readVisitSeenOwner() === owner },
      );
      setPendingSyncCount(result.remaining);
      if (result.remaining > 0) {
        setSyncStatus('error');
      } else if (result.synced > 0) {
        setSyncStatus('synced');
      } else {
        setSyncStatus('idle');
      }
    } catch (err) {
      if (err instanceof AccountDeletedError) onForceLogout?.();
      setSyncStatus('error');
    } finally {
      visitSeenFlushInFlightRef.current = false;
    }
  }, [onForceLogout]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => {
      setIsOnline(true);
      void flushVisitSeenQueueNow();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushVisitSeenQueueNow]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isBrowserOnline()) {
        void flushVisitSeenQueueNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [flushVisitSeenQueueNow]);

  // Fin de chargement, retour en ligne ou arrivée d'un autre compte : rejoue sa file.
  useEffect(() => {
    if (loading || !isOnline) return;
    if (visitSeenQueueFor(queueOwner).length > 0) void flushVisitSeenQueueNow();
  }, [loading, isOnline, queueOwner, flushVisitSeenQueueNow]);

  const queueSeenChangeLocally = useCallback((payloadType, payloadId, nextSeen) => {
    const compact = enqueueVisitSeenAction(
      {
        target_type: payloadType,
        target_id: payloadId,
        seen: nextSeen,
      },
      readVisitSeenOwner(),
    );
    setPendingSyncCount(compact.length);
    // Identité illisible : rien n'a été mis en file (cf. `visitSeenOwnerFromAccountKey`).
    setSyncStatus(compact.length > 0 ? 'pending' : 'idle');
  }, []);

  /**
   * Cœur du marquage : optimiste, file hors ligne, célébration de la mascotte au passage à
   * « vu ». La fiche reste ouverte (« vu » automatique, U6) : plus de fermeture forcée.
   * @param {'zone'|'marker'} payloadType
   * @param {string} payloadId
   * @param {boolean} nextSeen
   */
  const setItemSeen = useCallback(
    async (payloadType, payloadId, nextSeen) => {
      if (!payloadType || payloadId == null) return;
      const key = itemSeenKey(payloadType, payloadId);
      const wasSeen = seenRef.current.has(key);
      if (wasSeen === nextSeen) return;

      setSeen((prev) => {
        const optimistic = new Set(prev);
        if (nextSeen) optimistic.add(key);
        else optimistic.delete(key);
        return optimistic;
      });

      if (!isBrowserOnline()) {
        queueSeenChangeLocally(payloadType, payloadId, nextSeen);
        if (nextSeen) onMascotSeenCelebration();
        return;
      }

      setSavingSeen(true);
      try {
        await api('/api/visit/seen', 'POST', {
          target_type: payloadType,
          target_id: payloadId,
          seen: nextSeen,
        });
        const compact = replaceQueuedVisitSeenAction(
          {
            target_type: payloadType,
            target_id: payloadId,
            seen: nextSeen,
          },
          readVisitSeenOwner(),
        );
        setPendingSyncCount(compact.length);
        if (compact.length === 0) setSyncStatus((prev) => (prev === 'syncing' ? prev : 'idle'));
        else setSyncStatus((prev) => (prev === 'syncing' ? prev : 'pending'));
        if (nextSeen) onMascotSeenCelebration();
      } catch (err) {
        if (err instanceof AccountDeletedError) {
          onForceLogout?.();
          return;
        }
        if (isLikelyNetworkTransportFailure(err)) {
          queueSeenChangeLocally(payloadType, payloadId, nextSeen);
          if (nextSeen) onMascotSeenCelebration();
          return;
        }
        notify(err.message || 'Erreur mise à jour');
        setSeen((prev) => {
          const revert = new Set(prev);
          if (nextSeen) revert.delete(key);
          else revert.add(key);
          return revert;
        });
      } finally {
        setSavingSeen(false);
      }
    },
    [queueSeenChangeLocally, onMascotSeenCelebration, onForceLogout, notify],
  );

  /** Bascule « vu » du lieu ouvert (bouton de la fiche). */
  const onToggleSeen = async () => {
    if (!selected || !selectedType) return;
    const key = itemSeenKey(selectedType, selected.id);
    await setItemSeen(selectedType, selected.id, !seen.has(key));
  };

  return {
    seen,
    savingSeen,
    isOnline,
    pendingSyncCount,
    syncStatus,
    onToggleSeen,
    setItemSeen,
    applyServerProgress,
    flushVisitSeenQueueNow,
  };
}
