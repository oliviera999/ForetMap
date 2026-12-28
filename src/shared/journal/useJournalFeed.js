import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emitAppStatus } from '../appStatusEvents.js';
import { useLatestRequest } from '../hooks/useLatestRequest.js';
import {
  DEFAULT_JOURNAL_LIMITS,
  buildJournalTimeline,
  isUnwrittenArticle,
  journalPlaces,
} from './journalFeed.js';

/** Entrée du fil sur la pastille d'état (`AppStatusSticky`). */
const FEED_STATUS_ID = 'journal-feed';

/** Épingler ou désépingler, article ou élément. */
const PIN_FALLBACK = 'L’épingle n’a pas pu être changée. Réessaie dans un moment.';

/** Produit sans lieu d'article. */
const NO_PLACE = () => null;

/**
 * État et actions du fil du carnet, communs aux deux produits : chargement, création,
 * suppression et épinglage d'articles et d'imports, filtre / recherche / tri côté client.
 * La vue produit ne garde que le rendu (textes, aide, boutons de son thème).
 *
 * @param {import('./journalAdapter.js').JournalAdapter} adapter instance stable (module)
 * @param {object} [options]
 * @param {(err: Error) => void} [options.onError] hook d'erreur produit (ex. compte supprimé → déconnexion)
 * @param {(article: object) => { key: string, label: string, order?: number }|null} [options.placeOf]
 *   lieu d'un article (fonction stable de l'habillage : zone ForêtMap, monde G&L)
 */
export function useJournalFeed(adapter, { onError, placeOf = NO_PLACE } = {}) {
  const [limits, setLimits] = useState(DEFAULT_JOURNAL_LIMITS);
  const [articles, setArticles] = useState([]);
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  const [placeFilter, setPlaceFilter] = useState('all');
  /** Article ouvert en édition (null = tout le fil en lecture). */
  const [editingId, setEditingId] = useState(null);
  const editingIdRef = useRef(editingId);
  editingIdRef.current = editingId;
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

  /** Échec d'un geste sur le fil, dit en haut de la vue et sur la pastille d'état. */
  const reportError = useCallback(
    (err, fallback) => {
      fail(err, fallback);
      if (mountedRef.current) {
        emitAppStatus({ id: FEED_STATUS_ID, kind: 'error', message: err?.message || fallback });
      }
    },
    [fail],
  );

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
        reportError(err, fallback);
        return;
      }
      clearError();
      apply();
    },
    [reportError, clearError],
  );

  const reload = useCallback(async () => {
    const isCurrent = latest();
    // Un éditeur ouvert reste à l'écran : « Chargement… » le démonterait en pleine saisie.
    if (editingIdRef.current == null) setLoading(true);
    clearError();
    try {
      const data = await adapter.fetchJournal();
      if (!isCurrent()) return;
      setLimits(data?.limits || DEFAULT_JOURNAL_LIMITS);
      const rows = Array.isArray(data?.articles) ? data.articles : [];
      const known = new Set(rows.map((a) => String(a.id)));
      // L'article qu'on écrit peut n'être encore nulle part ailleurs que dans cette vue.
      setArticles((prev) => [
        ...prev.filter(
          (a) =>
            !known.has(String(a.id)) &&
            (a.unsaved || String(a.id) === String(editingIdRef.current)),
        ),
        ...rows,
      ]);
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

  /** Ouvre un article à écrire ; rien n'est enregistré tant que l'élève n'a rien écrit. */
  const createArticle = useCallback(async () => {
    clearError();
    const { article } = await adapter.createArticle();
    // Un filtre ou une recherche en cours cacherait le nouvel article une fois écrit.
    setKindFilter('all');
    setPlaceFilter('all');
    setSearch('');
    setArticles((prev) => [article, ...prev]);
    setEditingId(article.id);
  }, [adapter, clearError]);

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

  const written = useMemo(() => articles.filter((a) => !isUnwrittenArticle(a)), [articles]);
  const places = useMemo(() => journalPlaces(written, placeOf), [written, placeOf]);
  // Lieu choisi puis disparu du fil (article supprimé, zone changée) : retour à « tous ».
  const placeKey =
    places.length > 1 && places.some((p) => p.key === placeFilter) ? placeFilter : 'all';

  const timeline = useMemo(
    () =>
      buildJournalTimeline({
        articles: articles.filter(
          (a) => !isUnwrittenArticle(a) || String(a.id) === String(editingId),
        ),
        imports,
        kindFilter,
        search,
        sortOrder,
        placeKey,
        placeOf,
        editingId,
      }),
    [articles, imports, kindFilter, search, sortOrder, placeKey, placeOf, editingId],
  );

  return {
    limits,
    articles: written,
    imports,
    loading,
    error,
    kindFilter,
    setKindFilter,
    search,
    setSearch,
    sortOrder,
    setSortOrder,
    /** Lieux du fil : le filtre ne se montre qu'à partir de deux. */
    places,
    placeFilter: placeKey,
    setPlaceFilter,
    timeline,
    totalCount: written.length + imports.length,
    reload,
    editingId,
    setEditingId,
    createArticle,
    applyArticle,
    reportError,
    deleteArticle,
    deleteImport,
    pinArticle,
    pinImport,
  };
}
