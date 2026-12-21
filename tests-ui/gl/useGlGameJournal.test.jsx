// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * Audit G&L du 02/12/2026 — journal de partie (`useGlGameJournal`).
 *
 * - J29 (a) : le prof filtre sur une équipe pendant que la requête « toutes équipes » est en vol ;
 *   la réponse tardive ne doit pas écraser la vue filtrée (« dernière requête gagne ») ;
 * - J29 (b) : un rechargement différé, armé par un évènement temps réel avant le changement de
 *   filtre, ne doit pas partir après avec l'ancien filtre ;
 * - A26 : la partie refusée par le serveur puis acceptée de nouveau (`gl:game:subscribed`) relit
 *   le journal.
 */

function createFakeSocket() {
  const handlers = new Map();
  return {
    connected: true,
    disconnect: vi.fn(),
    emit: vi.fn(),
    on: vi.fn((event, fn) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(fn);
    }),
    off: vi.fn((event, fn) => handlers.get(event)?.delete(fn)),
    fire(event, payload) {
      for (const fn of [...(handlers.get(event) || [])]) fn(payload);
    },
  };
}

let fakeSocket;

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => fakeSocket),
}));

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

const DELAI_MS = 200;
vi.mock('../../src/shared/realtime/realtimeRefreshDelay', () => ({
  jitteredRefreshDelay: () => DELAI_MS,
  RT_REFRESH_JITTER_MS: 600,
}));

import { useGlGameJournal } from '../../src/gl/hooks/useGlGameJournal.js';
import { resetGlSocketClientForTests } from '../../src/gl/realtime/glSocketClient.js';

/** Promesse résolue à la main : une réponse du serveur qui arrive quand on le décide. */
function differee() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const journal = (label) => ({ teams: [], events: [{ id: label, title: label }] });
const urls = () => apiGLMock.mock.calls.map(([url]) => url);

beforeEach(() => {
  fakeSocket = createFakeSocket();
  apiGLMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  resetGlSocketClientForTests();
});

describe('useGlGameJournal — dernière requête gagne (J29)', () => {
  it('(a) une réponse « toutes équipes » tardive n’écrase pas la vue filtrée sur l’équipe 5', async () => {
    const toutes = differee();
    const equipe5 = differee();
    apiGLMock.mockImplementation((url) =>
      url.includes('teamId=5') ? equipe5.promise : toutes.promise,
    );
    const { result, rerender } = renderHook((props) => useGlGameJournal(props), {
      initialProps: { gameId: 7, token: null, teamFilterId: null },
    });
    rerender({ gameId: 7, token: null, teamFilterId: 5 });
    await act(async () => {
      equipe5.resolve(journal('equipe-5'));
    });
    expect(result.current.events.map((e) => e.id)).toEqual(['equipe-5']);
    await act(async () => {
      toutes.resolve(journal('toutes'));
    });
    expect(result.current.events.map((e) => e.id)).toEqual(['equipe-5']);
    expect(result.current.loading).toBe(false);
  });

  it('(a) une erreur tardive de l’ancienne requête ne s’affiche pas, ni ne coupe le chargement', async () => {
    const toutes = differee();
    const equipe5 = differee();
    apiGLMock.mockImplementation((url) =>
      url.includes('teamId=5') ? equipe5.promise : toutes.promise,
    );
    const { result, rerender } = renderHook((props) => useGlGameJournal(props), {
      initialProps: { gameId: 7, token: null, teamFilterId: null },
    });
    rerender({ gameId: 7, token: null, teamFilterId: 5 });
    await act(async () => {
      toutes.reject(new Error('panne ancienne'));
    });
    expect(result.current.error).toBe('');
    expect(result.current.loading).toBe(true);
    await act(async () => {
      equipe5.resolve(journal('equipe-5'));
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.events.map((e) => e.id)).toEqual(['equipe-5']);
  });

  it('(b) un rechargement différé armé avant le changement de filtre ne part pas avec l’ancien filtre', async () => {
    vi.useFakeTimers();
    apiGLMock.mockImplementation(async (url) =>
      journal(url.includes('teamId=5') ? 'equipe-5' : 'toutes'),
    );
    const { result, rerender } = renderHook((props) => useGlGameJournal(props), {
      initialProps: { gameId: 7, token: 'jeton', teamFilterId: null },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Un évènement de la partie arme le rechargement différé (filtre « toutes équipes »)…
    act(() => {
      fakeSocket.fire('gl:game:event', { gameId: 7, eventType: 'move' });
    });
    // … puis le prof filtre sur l'équipe 5 avant qu'il parte.
    rerender({ gameId: 7, token: 'jeton', teamFilterId: 5 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DELAI_MS * 3);
    });
    const apresFiltre = urls().slice(urls().findIndex((u) => u.includes('teamId=5')));
    expect(apresFiltre.length).toBeGreaterThan(0);
    expect(apresFiltre.every((u) => u.includes('teamId=5'))).toBe(true);
    expect(result.current.events.map((e) => e.id)).toEqual(['equipe-5']);
  });
});

describe('useGlGameJournal — retour en salle (A26)', () => {
  it('refus puis accusé `gl:game:subscribed` : le journal se relit', async () => {
    apiGLMock.mockImplementation(async () => journal('j'));
    renderHook(() => useGlGameJournal({ gameId: 7, token: 'jeton', teamFilterId: null }));
    await act(async () => {});
    const avant = apiGLMock.mock.calls.length;
    act(() => {
      fakeSocket.fire('gl:game:subscription-refused', { gameId: 7, error: 'refus' });
    });
    expect(apiGLMock.mock.calls.length).toBe(avant);
    await act(async () => {
      fakeSocket.fire('gl:game:subscribed', { gameId: 7 });
    });
    expect(apiGLMock.mock.calls.length).toBe(avant + 1);
  });
});
