import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useGlTenirTour } from '../../src/gl/hooks/useGlTenirTour.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

/** Une promesse que le test résout quand il veut. */
function differe() {
  let resoudre;
  let rejeter;
  const promesse = new Promise((ok, ko) => {
    resoudre = ok;
    rejeter = ko;
  });
  return { promesse, resoudre, rejeter };
}

const lecturesDuTour = () =>
  apiGlMock.mock.calls.filter(([p, m]) => String(p).endsWith('/tenir/tour') && !m).length;

/**
 * Audit du 30/11/2026, lot 3 — J14 (course des relectures, relecture après un refus), J9
 * (dernière erreur lue après le geste), J18 (« Clore le chapitre » passe par `run`).
 */
describe('useGlTenirTour', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('J14 : deux relectures croisées — la dernière demandée gagne, même si l’autre répond après', async () => {
    const premiere = differe();
    const seconde = differe();
    let n = 0;
    apiGlMock.mockImplementation(async (path) => {
      if (String(path).endsWith('/tenir/tour')) {
        n += 1;
        if (n === 1) return { round: { number: 1, phase: 'ouverture' } };
        return n === 2 ? premiere.promesse : seconde.promesse;
      }
      return { ok: true };
    });
    const { result } = renderHook(() => useGlTenirTour({ gameId: 7 }));
    await waitFor(() => expect(result.current.tour?.round?.phase).toBe('ouverture'));

    let a;
    let b;
    act(() => {
      a = result.current.refresh();
      b = result.current.refresh();
    });
    // La seconde relecture (la plus récente) répond la première…
    await act(async () => {
      seconde.resoudre({ round: { number: 1, phase: 'jeu' } });
      await b;
    });
    expect(result.current.tour.round.phase).toBe('jeu');
    // … puis l'ancienne arrive en retard : elle ne remplace pas l'instantané plus récent.
    await act(async () => {
      premiere.resoudre({ round: { number: 1, phase: 'ouverture' } });
      await a;
    });
    expect(result.current.tour.round.phase).toBe('jeu');
  });

  test('J14 : un geste refusé relit le tour, et garde son message', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 1, phase: 'jeu' } };
      if (method === 'POST') {
        const err = new Error('L’équipe active a déjà changé.');
        err.code = 'EQUIPE_CHANGEE';
        throw err;
      }
      return {};
    });
    const onChanged = vi.fn();
    const { result } = renderHook(() => useGlTenirTour({ gameId: 7, onChanged }));
    await waitFor(() => expect(lecturesDuTour()).toBe(1));
    let retour;
    await act(async () => {
      retour = await result.current.equipeSuivante({ equipeAttendue: 2 });
    });
    expect(retour).toBeNull();
    // Le refus relit l'instantané du tour…
    expect(lecturesDuTour()).toBe(2);
    // … sans effacer le message du refus.
    expect(result.current.error).toBe('L’équipe active a déjà changé.');
    expect(result.current.busy).toBe(false);
  });

  test('J9 : la dernière erreur se lit juste après le geste, et s’efface au geste suivant', async () => {
    let refuser = true;
    apiGlMock.mockImplementation(async (path, method) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 1, phase: 'jeu' } };
      if (method === 'POST' && refuser) throw new Error('Phase incorrecte');
      return { ok: true };
    });
    const { result } = renderHook(() => useGlTenirTour({ gameId: 7 }));
    await waitFor(() => expect(lecturesDuTour()).toBe(1));
    await act(async () => {
      await result.current.ouvrir();
    });
    // Lue depuis la même fermeture, sans attendre un nouveau rendu.
    expect(result.current.derniereErreur()).toBe('Phase incorrecte');
    refuser = false;
    const derniereErreur = result.current.derniereErreur;
    await act(async () => {
      await result.current.ouvrir();
    });
    expect(derniereErreur()).toBe('');
  });

  test('J18 : « Clore le chapitre » passe par le geste commun (occupé, erreur gardée)', async () => {
    const fin = differe();
    apiGlMock.mockImplementation(async (path) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 3, phase: 'clos' } };
      if (String(path).endsWith('/end')) return fin.promesse;
      return {};
    });
    const { result } = renderHook(() => useGlTenirTour({ gameId: 7 }));
    await waitFor(() => expect(lecturesDuTour()).toBe(1));
    let appel;
    act(() => {
      appel = result.current.clore();
    });
    expect(result.current.busy).toBe(true);
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/end', 'POST');
    await act(async () => {
      fin.rejeter(new Error('Partie déjà close'));
      await appel;
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.derniereErreur()).toBe('Partie déjà close');
    expect(result.current.error).toBe('Partie déjà close');
  });
});
