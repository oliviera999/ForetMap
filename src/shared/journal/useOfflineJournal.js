import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { REACHABILITY_PROBE_INTERVAL_MS, probeReachability } from '../networkStatus.js';
import { isLocalArticleId } from './journalDraftQueue.js';
import { useJournalFeed } from './useJournalFeed.js';

/**
 * Fil du carnet avec écriture sans réseau, commun aux deux produits : les brouillons du compte
 * partent à l'ouverture du carnet, au retour du réseau et à la fin d'une édition.
 *
 * @param {(options: { onOfflineChange: (offline: boolean) => void }) => object} createAdapter
 *   fabrique stable de l'adaptateur du produit (`offlineJournalAdapter.js`)
 * @param {object} options
 * @param {object} options.ui habillage du produit ; `ui.words` porte les avis à l'élève
 * @param {(err: Error) => void} [options.onError]
 */
export function useOfflineJournal(createAdapter, { ui, onError }) {
  const { words } = ui;
  const [offline, setOffline] = useState(false);
  const [draftNotice, setDraftNotice] = useState('');
  const adapter = useMemo(() => createAdapter({ onOfflineChange: setOffline }), [createAdapter]);
  const feed = useJournalFeed(adapter, { onError, placeOf: ui.placeOf });
  const feedRef = useRef(feed);
  feedRef.current = feed;

  /**
   * Envoie les brouillons écrits sans réseau, sauf celui qu'on édite encore, puis recharge le fil.
   * @param {{ skipArticleIds?: Array<string|number> }} [options]
   */
  const sendDrafts = useCallback(
    async ({ skipArticleIds } = {}) => {
      const { editingId } = feedRef.current;
      const skip = skipArticleIds ?? (editingId != null ? [editingId] : []);
      const out = await adapter.flushDrafts({ skipArticleIds: skip }).catch(() => null);
      if (!out) return null;
      const refused = out.refused[0];
      if (out.synced > 0 || refused) await feedRef.current.reload();
      if (refused) setDraftNotice(words.draftRefused(refused.message));
      else if (out.synced > 0) setDraftNotice(words.draftsSent(out.synced));
      return out;
    },
    [adapter, words],
  );

  /** Retour du réseau, ou « Réessayer » : les brouillons partent et le fil complet revient. */
  const resume = useCallback(async () => {
    const out = await sendDrafts();
    if (!out || (out.synced === 0 && out.refused.length === 0)) await feedRef.current.reload();
  }, [sendDrafts]);

  useEffect(() => {
    if (navigator.onLine !== false) void sendDrafts();
    window.addEventListener('online', resume);
    return () => window.removeEventListener('online', resume);
  }, [resume, sendDrafts]);

  // Wi-Fi saturé ou serveur injoignable : l'appareil se croit en ligne et `online` n'arrive
  // jamais. On sonde le serveur tant que l'avis « Pas de réseau » est affiché.
  useEffect(() => {
    if (!offline) return undefined;
    const timer = setInterval(async () => {
      if (navigator.onLine !== false && (await probeReachability())) await resume();
    }, REACHABILITY_PROBE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [offline, resume]);

  /** « Terminer » : l'article qu'on écrivait n'est plus retenu, son brouillon peut partir. */
  const stopEdit = useCallback(() => {
    const { editingId, setEditingId } = feedRef.current;
    setEditingId(null);
    if (isLocalArticleId(editingId)) void sendDrafts({ skipArticleIds: [] });
  }, [sendDrafts]);

  return { adapter, feed, offline, draftNotice, stopEdit, resume };
}
