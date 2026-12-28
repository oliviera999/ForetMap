import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useJournalFeed } from '../../../src/shared/journal/useJournalFeed.js';
import { subscribeAppStatus } from '../../../src/shared/appStatusEvents.js';

const DATA = {
  articles: [{ id: 1, title: 'Mare', bodyMarkdown: '' }],
  imports: [{ id: 2, title: 'Humus', resourceType: 'glossary', resourceRef: 'humus' }],
};

/** Les quatre actions du fil : nom, arguments. */
const ACTIONS = [
  ['deleteArticle', [1]],
  ['deleteImport', [2]],
  ['pinArticle', [1, true]],
  ['pinImport', [2, true]],
];

describe('useJournalFeed — action refusée par le serveur', () => {
  let adapter;
  let statuses;
  let unsubscribe;
  beforeEach(() => {
    adapter = { fetchJournal: vi.fn().mockResolvedValue(DATA) };
    for (const [name] of ACTIONS) adapter[name] = vi.fn().mockResolvedValue({ ok: true });
    statuses = [];
    unsubscribe = subscribeAppStatus((detail) => statuses.push(detail));
  });
  afterEach(() => unsubscribe());

  test.each(ACTIONS)('%s : pas de rejet, un message, le fil reste entier', async (name, args) => {
    const err = new Error('');
    adapter[name].mockRejectedValueOnce(err);
    const onError = vi.fn();
    const { result } = renderHook(() => useJournalFeed(adapter, { onError }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current[name](...args));
    expect(onError).toHaveBeenCalledWith(err);
    // Erreur sans texte : message de repli en clair.
    expect(result.current.error).toMatch(/n’a pas (été|pu)/);
    expect(result.current.articles).toEqual(DATA.articles);
    expect(result.current.imports).toEqual(DATA.imports);
    // Répété sur la pastille d'état, visible aussi quand la carte est loin sous le message du haut.
    expect(statuses.at(-1)).toMatchObject({ kind: 'error', message: result.current.error });

    await act(() => result.current[name](...args));
    expect(result.current.error).toBe('');
    expect(statuses.at(-1)).toMatchObject({ kind: 'clear' });
  });

  test('le message du serveur prime, et la pastille s’efface en quittant le carnet', async () => {
    adapter.deleteArticle.mockRejectedValueOnce(new Error('Article introuvable'));
    const { result, unmount } = renderHook(() => useJournalFeed(adapter));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.deleteArticle(1));
    expect(result.current.error).toBe('Article introuvable');
    // Un refus qui arrive une fois la vue quittée ne rallume pas la pastille.
    let refuse;
    adapter.pinArticle.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        refuse = () => reject(new Error('Trop tard'));
      }),
    );
    const late = result.current.pinArticle(1, true);
    unmount();
    expect(statuses.at(-1)).toMatchObject({ kind: 'clear' });
    refuse();
    await late;
    expect(statuses.at(-1)).toMatchObject({ kind: 'clear' });
  });
});

describe('useJournalFeed — article en cours d’écriture', () => {
  const NEUF = { id: 'local-a', title: '', bodyMarkdown: '', assets: [], unsaved: true };
  const lieux = (a) => (a.lieu ? { key: a.lieu, label: a.lieu } : null);
  const titres = (feed) => feed.timeline.map((e) => e.data.title);
  const open = async (articles, options) => {
    const adapter = {
      fetchJournal: vi.fn(async () => ({ articles, imports: [] })),
      createArticle: vi.fn(async () => ({ article: NEUF })),
    };
    const { result } = renderHook(() => useJournalFeed(adapter, options));
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result;
  };

  test('rien d’écrit : visible pendant l’édition, jamais compté, disparu ensuite', async () => {
    const result = await open([]);
    await act(() => result.current.createArticle());
    expect(result.current.timeline).toHaveLength(1);
    expect(result.current.totalCount).toBe(0);
    act(() => result.current.setEditingId(null));
    expect(result.current.timeline).toHaveLength(0);
    // Une image arrivée après la fermeture le rend à nouveau visible.
    act(() => result.current.applyArticle('local-a', { assets: [{ id: 9 }], unsaved: false }));
    expect(result.current.timeline).toHaveLength(1);
  });

  test('fil rechargé pendant l’édition : éditeur gardé, sans « Chargement… »', async () => {
    const result = await open([{ id: 1, title: 'Mare' }]);
    await act(() => result.current.createArticle());
    let reloading;
    act(() => {
      reloading = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(() => reloading);
    expect(result.current.timeline.map((e) => e.data.id).sort()).toEqual([1, 'local-a']);
  });

  test('filtre par lieu : revient à « tous » quand le lieu choisi disparaît', async () => {
    const articles = [
      { id: 1, title: 'A', lieu: 'Mare' },
      { id: 2, title: 'B', lieu: 'Verger' },
      { id: 3, title: 'C', lieu: 'Compost' },
    ];
    const result = await open(articles, { placeOf: lieux });
    act(() => result.current.setPlaceFilter('Mare'));
    expect(titres(result.current)).toEqual(['A']);
    act(() => result.current.applyArticle(1, { lieu: 'Verger' }));
    expect(result.current.placeFilter).toBe('all');
    expect(titres(result.current)).toHaveLength(3);
  });
});
