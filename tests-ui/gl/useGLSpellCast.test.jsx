// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * G2 (audit stabilité/perf 2026-09) — le refetch de brouillon déclenché par
 * `gl:spell_cast:draft` (émis à toute la partie) est étalé via `jitteredRefreshDelay`,
 * comme les autres refetchs temps réel.
 */

function createFakeSocket() {
  const handlers = new Map();
  return {
    connected: false,
    disconnect: vi.fn(),
    close: vi.fn(),
    emit: vi.fn(),
    on: vi.fn((event, fn) => handlers.set(event, fn)),
    off: vi.fn(),
    fire(event, payload) {
      const fn = handlers.get(event);
      if (fn) fn(payload);
    },
  };
}

let fakeSocket;

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => fakeSocket),
}));

const apiGLMock = vi.fn(async () => ({ draft: { id: 5, status: 'draft' } }));
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

const JITTERED_DELAY_MS = 250;
const jitteredRefreshDelayMock = vi.fn(() => JITTERED_DELAY_MS);
vi.mock('../../src/shared/realtime/realtimeRefreshDelay', () => ({
  jitteredRefreshDelay: (...args) => jitteredRefreshDelayMock(...args),
  RT_REFRESH_JITTER_MS: 600,
}));

import { io } from 'socket.io-client';
import { useGLSpellCast } from '../../src/gl/hooks/useGLSpellCast.js';
import { resetGlSocketClientForTests } from '../../src/gl/realtime/glSocketClient.js';
import { GL_TEMPS_REEL_REFUSE } from '../../src/gl/constants/tempsReel.js';

function mountHook() {
  return renderHook(() =>
    useGLSpellCast({ token: 'jeton-test', gameId: 3, enabled: true, onCastComplete: vi.fn() }),
  );
}

beforeEach(() => {
  fakeSocket = createFakeSocket();
  apiGLMock.mockClear();
  jitteredRefreshDelayMock.mockClear();
  io.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  resetGlSocketClientForTests();
});

/** Ouvre le pot n° 5 depuis cet écran (`startDraft`), puis oublie l'appel API de l'ouverture. */
async function ouvrirLePot(result) {
  apiGLMock.mockResolvedValueOnce({ draft: { id: 5, status: 'draft' } });
  await act(async () => {
    await result.current.startDraft({ spellCode: 'SL043', teamId: 1 });
  });
  expect(result.current.draft?.id).toBe(5);
  apiGLMock.mockClear();
}

describe('useGLSpellCast — étalement du refetch de brouillon', () => {
  it('programme refreshDraft avec le délai jitteré quand l’événement ne porte pas le brouillon', async () => {
    const { result, unmount } = mountHook();
    // Le socket est branché via un import dynamique : attendre l'abonnement.
    await waitFor(() =>
      expect(fakeSocket.on).toHaveBeenCalledWith('gl:spell_cast:draft', expect.any(Function)),
    );

    // Le pot d'une AUTRE équipe (jeu en parallèle) ne s'affiche jamais ici.
    act(() => {
      fakeSocket.fire('gl:spell_cast:draft', { gameId: 3, draft: { id: 8, status: 'draft' } });
    });
    expect(result.current.draft).toBeNull();
    // Le pot ouvert par cet écran…
    await ouvrirLePot(result);
    // … se met à jour sans appel API quand l'événement porte le brouillon complet.
    act(() => {
      fakeSocket.fire('gl:spell_cast:draft', { gameId: 3, draft: { id: 5, status: 'collecting' } });
    });
    expect(result.current.draft?.status).toBe('collecting');
    expect(apiGLMock).not.toHaveBeenCalled();

    vi.useFakeTimers();
    act(() => {
      fakeSocket.fire('gl:spell_cast:draft', { gameId: 3, draftId: 5 });
    });
    expect(jitteredRefreshDelayMock).toHaveBeenCalledWith(0);
    expect(apiGLMock).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(JITTERED_DELAY_MS - 1);
    });
    expect(apiGLMock).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(apiGLMock).toHaveBeenCalledWith('/api/gl/games/3/spell-casts/drafts/5');
    unmount();
  });

  it('démontage : le refetch programmé est annulé', async () => {
    const { result, unmount } = mountHook();
    await waitFor(() =>
      expect(fakeSocket.on).toHaveBeenCalledWith('gl:spell_cast:draft', expect.any(Function)),
    );
    await ouvrirLePot(result);

    vi.useFakeTimers();
    act(() => {
      fakeSocket.fire('gl:spell_cast:draft', { gameId: 3, draftId: 5 });
    });
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(apiGLMock).not.toHaveBeenCalled();
  });
});

/**
 * Audit G&L du 02/12, A26 : sorti de la salle de la partie, l'assistant de sort le dit ; rendu
 * (`gl:game:subscribed`), il relit le pot ouvert ici et le message s'efface.
 */
describe('useGLSpellCast — retour en salle (A26)', () => {
  it('refus → message ; accusé → relecture du pot ouvert, message effacé', async () => {
    const { result, unmount } = mountHook();
    await waitFor(() =>
      expect(fakeSocket.on).toHaveBeenCalledWith('gl:game:subscribed', expect.any(Function)),
    );
    await ouvrirLePot(result);

    act(() => {
      fakeSocket.fire('gl:game:subscription-refused', { gameId: 3, error: 'refus' });
    });
    expect(result.current.error).toBe(GL_TEMPS_REEL_REFUSE);

    vi.useFakeTimers();
    act(() => {
      fakeSocket.fire('gl:game:subscribed', { gameId: 3 });
    });
    expect(result.current.error).toBe('');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(JITTERED_DELAY_MS);
    });
    expect(apiGLMock).toHaveBeenCalledWith('/api/gl/games/3/spell-casts/drafts/5');
    unmount();
  });

  it('une autre erreur affichée n’est pas effacée par le retour', async () => {
    const { result, unmount } = mountHook();
    await waitFor(() =>
      expect(fakeSocket.on).toHaveBeenCalledWith('gl:game:subscribed', expect.any(Function)),
    );
    act(() => {
      fakeSocket.fire('gl:game:subscription-refused', { gameId: 3 });
    });
    act(() => {
      result.current.setError('Pot introuvable');
    });
    act(() => {
      fakeSocket.fire('gl:game:subscribed', { gameId: 3 });
    });
    expect(result.current.error).toBe('Pot introuvable');
    unmount();
  });
});
