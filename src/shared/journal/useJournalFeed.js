import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emitAppStatus } from '../appStatusEvents.js';
import { useLatestRequest } from '../hooks/useLatestRequest.js';
import { DEFAULT_JOURNAL_LIMITS, buildJournalTimeline } from './journalFeed.js';

/** Entrée du fil sur la pastille d'état (`AppStatusSticky`). */
const FEED_STATUS_ID = 'journal-feed';

/** Épingler ou désépingler, article ou élément. */
const PIN_FALLBACK = 'L’épingle n’a pas pu être changée. Réessaie dans un moment.';

/**
 * État et actions du fil du carnet, communs aux deux produits : chargement, création,
 * suppression et épinglage d'articles et d'imports, filtre / recherche / tri côté client.
 * La vue produit ne garde que le rendu (textes, aide, boutons de son thème).
 *
 * @param {import('./journalAdapter.js').JournalAdapter} adapter instance stable (module)
 * @param {object} [options]
 * @param {(err: Error) => void} [options.onError] hook d'erreur produit (ex. compte supprimé → déconnexion)
 */
export function useJournalFeed(adapter, { onError } = {}) {
  const [limits, setLimits] = useState(DEFAULT_JOURNAL_LIMITS);
  const [articles, setArticles] = useState([]);
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [kindFilter, setKindFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  /** Article ouvert en édition (null = tout le fil en lecture). */
  const [editingId, setEditingId] = useState(null);
  const latest = useLatestRequest();

  const fail = useCallback(
    (err, fallback) => {
      onError?.(err);
      setError(err?.message || fallback);
    },
    [onError],
  );

  const clearError = useCallback(() => {
    setError('');
    emitAppStatus({ id: FEED_STATUS_ID, kind: 'clear' });
  }, []);
  // Vue quittée : la pastille s'efface, et un refus arrivé ensuite ne la rallume pas.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      emitAppStatus({ id: FEED_STATUS_ID, kind: 'clear' });
    };
  }, []);

  /**
   * Action sur une entrée du fil : `apply` ne touche au fil que si le serveur a accepté. Le refus
   * est aussi publié sur la pastille d'état : la carte touchée peut être loin sous le message
   * affiché en haut de la vue. Ne rejette jamais (les boutons se réactivent).
   */
  const runAction = useCallback(
    async (request, apply, fallback) => {
      try {
        await request();
      } catch (err) {
        fail(err, fallback);
        if (mountedRef.current) {
          emitAppStatus({ id: FEED_STATUS_ID, kind: 'error', message: err?.message || fallback });
        }
        return;
      }
      clearError();
      apply();
    },
    [fail, clearError],
  );

  const reload = useCallback(async () => {
    const isCurrent = latest();
    setLoading(true);
    clearError();
    try {
      const data = await adapter.fetchJournal();
      if (!isCurrent()) return;
      setLimits(data?.limits || DEFAULT_JOURNAL_LIMITS);
      setArticles(Array.isArray(data?.articles) ? data.articles : []);
      setImports(Array.isArray(data?.imports) ? data.imports : []);
    } catch (err) {
      if (isCurrent()) fail(err, 'Chargement impossible');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [adapter, fail, clearError, latest]);

  useEffect(() => {
    reload();
  }, [reload]);

  const createArticle = useCallback(async () => {
    if (creating) return;
    setCreating(true);
    clearError();
    try {
      const data = await adapter.createArticle();
      if (data?.article) {
        setArticles((prev) => [data.article, ...prev]);
        setEditingId(data.article.id);
      }
    } catch (err) {
      fail(err, 'Création impossible');
    } finally {
      setCreating(false);
    }
  }, [adapter, creating, fail, clearError]);

  const deleteArticle = useCallback(
    (articleId) =>
      runAction(
        () => adapter.deleteArticle(articleId),
        () => {
          setArticles((prev) => prev.filter((a) => a.id !== articleId));
          setEditingId((cur) => (String(cur) === String(articleId) ? null : cur));
        },
        'L’article n’a pas été supprimé. Réessaie dans un moment.',
      ),
    [adapter, runAction],
  );

  /**
   * Reporte dans le fil ce que l'éditeur a écrit (saisie locale au moment de « Terminer »,
   * puis article renvoyé par le serveur). Sans cela, la carte de lecture réaffichait l'article
   * tel qu'il était au chargement ou à la création — vide : « Article sans titre » et
   * « Article sans texte » juste après une publication.
   * @param {string|number} articleId
   * @param {object} patch champs à fusionner (l'identifiant n'est jamais remplacé)
   */
  const applyArticle = useCallback((articleId, patch) => {
    if (articleId == null || !patch || typeof patch !== 'object') return;
    const { id: _ignored, ...fields } = patch;
    setArticles((prev) =>
      prev.map((a) => (String(a.id) === String(articleId) ? { ...a, ...fields } : a)),
    );
  }, []);

  const deleteImport = useCallback(
    (importId) =>
      runAction(
        () => adapter.deleteImport(importId),
        () => setImports((prev) => prev.filter((i) => i.id !== importId)),
        'L’élément n’a pas été retiré. Réessaie dans un moment.',
      ),
    [adapter, runAction],
  );

  const pinArticle = useCallback(
    (articleId, pinned) =>
      runAction(
        () => adapter.pinArticle(articleId, pinned),
        () => setArticles((prev) => prev.map((a) => (a.id === articleId ? { ...a, pinned } : a))),
        PIN_FALLBACK,
      ),
    [adapter, runAction],
  );

  const pinImport = useCallback(
    (importId, pinned) =>
      runAction(
        () => adapter.pinImport(importId, pinned),
        () => setImports((prev) => prev.map((i) => (i.id === importId ? { ...i, pinned } : i))),
        PIN_FALLBACK,
      ),
    [adapter, runAction],
  );

  const timeline = useMemo(
    () => buildJournalTimeline({ articles, imports, kindFilter, search, sortOrder }),
    [articles, imports, kindFilter, search, sortOrder],
  );

  return {
    limits,
    articles,
    imports,
    loading,
    error,
    creating,
    kindFilter,
    setKindFilter,
    search,
    setSearch,
    sortOrder,
    setSortOrder,
    timeline,
    totalCount: articles.length + imports.length,
    reload,
    editingId,
    setEditingId,
    createArticle,
    applyArticle,
    deleteArticle,
    deleteImport,
    pinArticle,
    pinImport,
  };
}
