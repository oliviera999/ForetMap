// @vitest-environment jsdom
//
// « Messages reçus sur les lieux » sur un poste partagé (audit du 20/12/2026, constat 11) :
// le repère « déjà lu » était commun à tous les comptes de l'appareil, et une réponse arrivée
// après un changement de compte reposait les messages du compte précédent.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

let accountKey = 'teacher:1';

vi.mock('../../src/services/api', () => ({
  api: vi.fn(),
  AccountDeletedError: class AccountDeletedError extends Error {},
  SESSION_STORAGE_KEY: 'foretmap_session',
  getStoredSessionAccountKey: () => accountKey,
}));

const { api } = await import('../../src/services/api');
const { usePlaceMessagesInbox } = await import('../../src/hooks/usePlaceMessagesInbox.js');
const { placeMessagesSeenKey, LEGACY_PLACE_MESSAGES_SEEN_KEY } =
  await import('../../src/utils/placeMessagesInbox.js');

const OLD = { id: 'c-old', body: 'Ancien', created_at: '2026-09-01T08:00:00.000Z' };
const FRESH = { id: 'c-new', body: 'Récent', created_at: '2026-09-17T08:00:00.000Z' };
const OTHER = { id: 'c-b', body: 'Pour B', created_at: '2026-09-18T08:00:00.000Z' };

function switchAccount(next) {
  accountKey = next;
  window.dispatchEvent(new CustomEvent('foretmap_session_changed'));
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('usePlaceMessagesInbox — par compte', () => {
  beforeEach(() => {
    window.localStorage.clear();
    accountKey = 'teacher:1';
    api.mockReset();
    api.mockResolvedValue({ items: [FRESH, OLD], total: 2, open_total: 2 });
  });

  it('le repère « déjà lu » de A ne vaut pas pour B sur le même appareil', async () => {
    // A a lu jusqu'au message ancien : le récent est nouveau pour lui.
    window.localStorage.setItem(
      placeMessagesSeenKey('teacher:1'),
      JSON.stringify('2026-09-10T00:00:00.000Z'),
    );
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    act(() => result.current.markAllRead());
    expect(result.current.unreadCount).toBe(0);
    expect(JSON.parse(window.localStorage.getItem(placeMessagesSeenKey('teacher:1')))).toBe(
      FRESH.created_at,
    );

    // B a lu, sur ce même poste, jusqu'au 10/09 : la lecture de A ne le concerne pas.
    window.localStorage.setItem(
      placeMessagesSeenKey('teacher:2'),
      JSON.stringify('2026-09-10T00:00:00.000Z'),
    );
    act(() => switchAccount('teacher:2'));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.lastSeenAt).toBe('2026-09-10T00:00:00.000Z');
    expect(result.current.unreadCount).toBe(1);
  });

  it('première ouverture de B : son repère part de maintenant, sans toucher celui de A', async () => {
    window.localStorage.setItem(
      placeMessagesSeenKey('teacher:1'),
      JSON.stringify('2026-08-01T00:00:00.000Z'),
    );
    accountKey = 'teacher:2';
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.lastSeenAt).toBe(FRESH.created_at));
    expect(result.current.unreadCount).toBe(0);
    expect(JSON.parse(window.localStorage.getItem(placeMessagesSeenKey('teacher:1')))).toBe(
      '2026-08-01T00:00:00.000Z',
    );
  });

  it('une réponse arrivée après un changement de compte est ignorée', async () => {
    const pendingA = deferred();
    api.mockImplementationOnce(() => pendingA.promise);
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1));

    // A se déconnecte pendant le chargement, B se connecte : sa propre liste arrive.
    api.mockResolvedValue({ items: [OTHER], total: 1, open_total: 1 });
    act(() => switchAccount('teacher:2'));
    await waitFor(() => expect(result.current.items).toEqual([OTHER]));

    // La réponse de A arrive enfin : elle ne doit rien reposer.
    await act(async () => {
      pendingA.resolve({ items: [FRESH, OLD], total: 2, open_total: 2 });
      await pendingA.promise;
    });
    expect(result.current.items).toEqual([OTHER]);
    expect(result.current.total).toBe(1);
  });

  it('une réponse arrivée après la désactivation (déconnexion) est ignorée', async () => {
    const pending = deferred();
    api.mockImplementationOnce(() => pending.promise);
    const { result, rerender } = renderHook(({ enabled }) => usePlaceMessagesInbox({ enabled }), {
      initialProps: { enabled: true },
    });
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    rerender({ enabled: false });
    await act(async () => {
      pending.resolve({ items: [FRESH, OLD], total: 2, open_total: 2 });
      await pending.promise;
    });
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(0);
  });

  it("l'ancien repère commun est supprimé sans être attribué au compte connecté", async () => {
    window.localStorage.setItem(
      LEGACY_PLACE_MESSAGES_SEEN_KEY,
      JSON.stringify('2026-09-10T00:00:00.000Z'),
    );
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(window.localStorage.getItem(LEGACY_PLACE_MESSAGES_SEEN_KEY)).toBeNull();
    // Première ouverture pour ce compte : rien n'est annoncé comme nouveau.
    expect(result.current.unreadCount).toBe(0);
  });

  it('sans compte, rien n’est écrit sur l’appareil', async () => {
    accountKey = '';
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.lastSeenAt).toBe(FRESH.created_at));
    const keys = Object.keys(window.localStorage).filter((k) =>
      k.startsWith(LEGACY_PLACE_MESSAGES_SEEN_KEY),
    );
    expect(keys).toEqual([]);
  });

  it('jeton illisible : il ne sert jamais de clé de stockage', async () => {
    accountKey = 'token:secret';
    const { result } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.lastSeenAt).toBe(FRESH.created_at));
    act(() => result.current.markAllRead());
    const { localStorage } = window;
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    expect(keys).toEqual([]);
  });

  it('session changée dans un autre onglet : la liste suit le nouveau compte', async () => {
    const { result, unmount } = renderHook(() => usePlaceMessagesInbox({ enabled: true }));
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    api.mockResolvedValue({ items: [OTHER], total: 1, open_total: 1 });
    accountKey = 'teacher:2';
    const storage = (key) => window.dispatchEvent(new StorageEvent('storage', { key }));
    // Une autre clé du stockage n'est pas un changement de session.
    act(() => storage('autre_cle'));
    expect(api).toHaveBeenCalledTimes(1);
    act(() => storage('foretmap_session'));
    await waitFor(() => expect(result.current.items).toEqual([OTHER]));

    unmount();
    accountKey = 'teacher:3';
    act(() => storage('foretmap_session'));
    expect(api).toHaveBeenCalledTimes(2);
  });
});
