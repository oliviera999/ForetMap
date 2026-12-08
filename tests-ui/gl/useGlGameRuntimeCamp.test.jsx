import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

/**
 * Lot J (audit du 03/12/2026) — `moveMascotToMarker` transmet `compterArrivee: true` quand le
 * prof a choisi de compter la pose sur le camp comme une arrivée, et rend la réponse du serveur
 * (son `summary`) ; sans l'option, le corps est celui d'avant. Échec : `null`, message posé.
 */

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: vi.fn() }));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { io } from 'socket.io-client';
import { useGlGameRuntime } from '../../src/gl/hooks/useGlGameRuntime.js';
import { resetGlSocketClientForTests } from '../../src/gl/realtime/glSocketClient.js';

const fakeSocket = () => ({
  connected: false,
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
  close: vi.fn(),
  disconnect: vi.fn(),
});

const CAMP = { id: 103, label: 'Camp', order_index: 2, x_pct: 30, y_pct: 10 };

describe('useGlGameRuntime — moveMascotToMarker et l’arrivée au camp (lot J)', () => {
  let moves;
  let echec;
  beforeEach(() => {
    resetGlSocketClientForTests();
    moves = [];
    echec = false;
    vi.mocked(io).mockReset();
    vi.mocked(io).mockImplementation(() => fakeSocket());
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockImplementation(async (url, method, body) => {
      if (url === '/api/gl/games/42/events' && method === 'POST') {
        if (echec) throw new Error('Repère introuvable');
        moves.push(body);
        return body.compterArrivee
          ? { id: 9, summary: { camp: true, premiereArrivee: true } }
          : { id: 9 };
      }
      if (url === '/api/gl/auth/me') return { auth: { userType: 'gl_admin', userId: 1 } };
      if (url === '/api/gl/games/42') {
        return {
          game: { id: 42, status: 'live', board_movement_mode: 'numbered_path' },
          teams: [{ id: 5, name: 'A', position_marker_id: 101 }],
          markers: [
            { id: 101, label: 'Départ', order_index: 0, x_pct: 10, y_pct: 10 },
            { id: 102, label: 'Un', order_index: 1, x_pct: 20, y_pct: 10 },
            CAMP,
          ],
        };
      }
      if (url === '/api/gl/chapters') return [];
      return {};
    });
  });
  afterEach(() => resetGlSocketClientForTests());

  async function monter(setError = vi.fn()) {
    const props = {
      token: 'tok',
      auth: { userType: 'gl_admin', userId: 1 },
      isGuest: false,
      isAdmin: true,
      updateSession: vi.fn(),
      setError,
      isMjMapControls: true,
      showStaffAdminUi: true,
      showsPlayerChrome: false,
      setNarrationToast: vi.fn(),
      setTurnToast: vi.fn(),
      setRoundToast: vi.fn(),
      setSpellRejectedToast: vi.fn(),
    };
    const rendu = renderHook((p) => useGlGameRuntime(p), { initialProps: props });
    act(() => rendu.result.current.setActiveGameId(42));
    await waitFor(() => expect(rendu.result.current.gameState?.game?.id).toBe(42));
    return rendu;
  }

  it('`compterArrivee: true` part dans le corps, la réponse (summary) est rendue', async () => {
    const { result } = await monter();
    let reponse;
    await act(async () => {
      reponse = await result.current.moveMascotToMarker(CAMP, { teamId: 5, compterArrivee: true });
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      teamId: 5,
      eventType: 'move',
      payload: { markerId: 103 },
      compterArrivee: true,
    });
    expect(reponse?.summary).toEqual({ camp: true, premiereArrivee: true });
  });

  it('sans l’option : le corps d’avant, sans `compterArrivee`', async () => {
    const { result } = await monter();
    await act(async () => {
      await result.current.moveMascotToMarker(CAMP, { teamId: 5 });
    });
    expect(moves).toHaveLength(1);
    expect('compterArrivee' in moves[0]).toBe(false);
  });

  it('échec : `null`, et le message est posé', async () => {
    const setError = vi.fn();
    const { result } = await monter(setError);
    echec = true;
    let reponse;
    await act(async () => {
      reponse = await result.current.moveMascotToMarker(CAMP, { teamId: 5, compterArrivee: true });
    });
    expect(reponse).toBeNull();
    expect(setError).toHaveBeenCalledWith('Repère introuvable');
  });
});
