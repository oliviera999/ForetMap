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
