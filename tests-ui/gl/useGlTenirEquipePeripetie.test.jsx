import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/gl/hooks/useGlNarrator.js', () => ({
  useGlNarrator: () => ({ speakerName: 'OLU', frozen: false }),
}));

import { useGlTenirEquipe } from '../../src/gl/hooks/useGlTenirEquipe.js';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';

// Audit 30/11/2026, J19 : à la fin du compte à rebours d'une péripétie, chaque tablette de
// l'équipe envoie « passer ». Le serveur n'en garde qu'un (les suivants reçoivent `ETAT_PERIME`,
// voulu) : l'écran ferme localement, n'affiche aucun refus, et un spectateur n'envoie rien.
const PASSER = '/api/gl/games/7/tenir/peripetie/passer';

function etat({ spectateur = false, surface = undefined } = {}) {
  const round = { number: 1, phase: 'jeu', arriveesEnSuspens: [] };
  return {
    game: { id: 7, status: 'live' },
    teams: [{ id: 12, name: 'Licornes A', type: 'unicorn' }],
    roster: [],
    events: [
      {
        id: 40,
        eventType: 'peripetie',
        teamId: 12,
        payload: { id: 'per-1', texte: 'Un orage passe.' },
        createdAt: new Date().toISOString(),
      },
    ],
    tenir: {
      enabled: true,
      spectateur,
      surface,
      settings: { des_count: 2 },
      round,
      permissions: {},
    },
  };
}

function monter(state, extra = {}) {
  return renderHook(() =>
    useGlTenirEquipe({
      gameState: state,
      tenir: state.tenir,
      teamId: 12,
      onReloadGame: vi.fn(),
      ...extra,
    }),
  );
}

const appelsPasser = () => apiGlMock.mock.calls.filter((c) => c[0] === PASSER);

describe('useGlTenirEquipe — péripétie passée (J19)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
  });

  test('un spectateur ferme la péripétie sans rien envoyer', async () => {
    apiGlMock.mockResolvedValue({});
    const state = etat({ spectateur: true });
    const { result } = monter(state);
    await waitFor(() => expect(result.current.peripetie?.id).toBe('per-1'));
    await act(async () => {
      await result.current.passerPeripetie(result.current.peripetie);
    });
    expect(result.current.peripetie).toBeNull();
    expect(appelsPasser()).toHaveLength(0);
  });

  test('refus ETAT_PERIME (un autre appareil a déjà passé) : fermée, aucune bannière', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path === PASSER) {
        throw Object.assign(new Error('L’équipe vient de jouer.'), {
          status: 409,
          code: 'ETAT_PERIME',
        });
      }
      return {};
    });
    const state = etat();
    const { result } = monter(state);
    await waitFor(() => expect(result.current.peripetie?.id).toBe('per-1'));
    await act(async () => {
      await result.current.passerPeripetie(result.current.peripetie);
    });
    expect(result.current.peripetie).toBeNull();
    expect(result.current.tourApi.error).toBe('');
    expect(result.current.etatPerime).toBe('');
    const appels = appelsPasser();
    expect(appels).toHaveLength(1);
    // Le refus « état périmé » reste silencieux : pas d'avis « L'équipe vient de jouer ».
    expect(appels[0].slice(1)).toEqual([
      'POST',
      { id: 'per-1', teamId: 12 },
      { perimeSilencieux: true },
    ]);
  });

  // Lot L5 (constat T10) : au tableau, « On passe » sur une tablette ne ferme la péripétie que
  // chez elle — le prof (ou la projection) la passe pour tous, après l'avoir lue à la classe.
  test('au tableau, sur une tablette : fermée localement, aucun appel « passer »', async () => {
    apiGlMock.mockResolvedValue({});
    const state = etat({ surface: 'tableau' });
    const { result } = monter(state);
    await waitFor(() => expect(result.current.peripetie?.id).toBe('per-1'));
    await act(async () => {
      await result.current.passerPeripetie(result.current.peripetie);
    });
    expect(result.current.peripetie).toBeNull();
    expect(appelsPasser()).toHaveLength(0);
  });

  test('en surface tablette : l’appel « passer » est inchangé', async () => {
    apiGlMock.mockResolvedValue({});
    const state = etat({ surface: 'tablette' });
    const { result } = monter(state);
    await waitFor(() => expect(result.current.peripetie?.id).toBe('per-1'));
    await act(async () => {
      await result.current.passerPeripetie(result.current.peripetie);
    });
    expect(result.current.peripetie).toBeNull();
    expect(appelsPasser()).toHaveLength(1);
    expect(appelsPasser()[0][2]).toEqual({ id: 'per-1', teamId: 12 });
  });

  test('au tableau, au poste du prof (`pourEquipe`) : il passe la péripétie pour tous', async () => {
    apiGlMock.mockResolvedValue({});
    const state = etat({ surface: 'tableau' });
    const { result } = monter(state, { pourEquipe: 12 });
    await waitFor(() => expect(result.current.peripetie?.id).toBe('per-1'));
    await act(async () => {
      await result.current.passerPeripetie(result.current.peripetie);
    });
    expect(result.current.peripetie).toBeNull();
    expect(appelsPasser()).toHaveLength(1);
  });
});
