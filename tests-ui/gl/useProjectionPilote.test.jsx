import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const apiGLCompteMock = vi.fn();
const compte = { session: null };
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGLCompte: (...args) => apiGLCompteMock(...args),
  getGlCompteSession: () => compte.session,
}));

const { useProjectionPilote, clePilote, REESSAI_PILOTE_MS } =
  await import('../../src/gl/hooks/useProjectionPilote.js');
const { GL_SESSION_CHANGED_EVENT } = await import('../../src/gl/services/glSessionEvents.js');

/**
 * Projection pilotée (lot L6 du tableau) : la projection n'agit qu'avec le compte d'un prof ouvert
 * dans le même navigateur, et qui lit bien la partie. Un élève connecté, ou aucun compte : elle
 * reste en lecture seule.
 */
describe('useProjectionPilote', () => {
  beforeEach(() => {
    apiGLCompteMock.mockReset();
    apiGLCompteMock.mockResolvedValue({ gameId: 12, round: null, teams: [] });
    compte.session = null;
    sessionStorage.clear();
  });
  afterEach(() => {
    sessionStorage.clear();
  });

  test('sans compte : pas pilote, aucun appel, aucune api', async () => {
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await act(async () => {});
    expect(result.current.pilote).toBe(false);
    expect(result.current.api).toBeNull();
    expect(apiGLCompteMock).not.toHaveBeenCalled();
  });

  test('compte d’élève : pas pilote, aucun appel', async () => {
    compte.session = { token: 'eleve', auth: { userType: 'gl_player', userId: '4' } };
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await act(async () => {});
    expect(result.current.pilote).toBe(false);
    expect(result.current.api).toBeNull();
    expect(apiGLCompteMock).not.toHaveBeenCalled();
  });

  test('prof en prise de contrôle d’un élève : pas pilote', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin', impersonating: true } };
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await act(async () => {});
    expect(result.current.pilote).toBe(false);
  });

  test('compte du prof qui lit le tour : pilote, api fournie', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin', roleSlug: 'gl_mj' } };
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await waitFor(() => expect(result.current.pilote).toBe(true));
    expect(apiGLCompteMock).toHaveBeenCalledWith('/api/gl/games/12/tenir/tour');
    expect(typeof result.current.api).toBe('function');
    // Interrupteur allumé : la projection porte des gestes (projection-3) ; éteint, aucun.
    expect(result.current.gestes).toBe(true);
    act(() => result.current.setActif(false));
    expect(result.current.gestes).toBe(false);
    expect(result.current.pilote).toBe(true);
  });

  test('compte du prof refusé par le serveur (autre classe) : pas pilote', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin' } };
    apiGLCompteMock.mockRejectedValue(
      Object.assign(new Error('Accès partie refusé'), { status: 403 }),
    );
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await act(async () => {});
    await waitFor(() => expect(apiGLCompteMock).toHaveBeenCalled());
    expect(result.current.pilote).toBe(false);
    expect(result.current.api).toBeNull();
    expect(result.current.gestes).toBe(false);
  });

  // Une seule coupure réseau à l'ouverture privait la projection de tous ses boutons (31/12/2026).
  test('vérification manquée (réseau, serveur occupé) : elle réessaie seule', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin' } };
    apiGLCompteMock.mockRejectedValueOnce(new Error('Réseau indisponible'));
    apiGLCompteMock.mockRejectedValueOnce(Object.assign(new Error('Occupé'), { status: 429 }));
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
      await act(async () => {});
      expect(result.current.pilote).toBe(false);
      await act(async () => vi.advanceTimersByTimeAsync(REESSAI_PILOTE_MS));
      expect(result.current.pilote).toBe(false);
      await act(async () => vi.advanceTimersByTimeAsync(REESSAI_PILOTE_MS));
      expect(result.current.pilote).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  test('refus du serveur (403) : aucun nouvel essai', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin' } };
    apiGLCompteMock.mockRejectedValue(Object.assign(new Error('Refusé'), { status: 403 }));
    vi.useFakeTimers();
    try {
      renderHook(() => useProjectionPilote({ gameId: 12 }));
      await act(async () => {});
      await act(async () => vi.advanceTimersByTimeAsync(REESSAI_PILOTE_MS * 3));
      expect(apiGLCompteMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('le compte se déconnecte : la projection repasse en lecture seule', async () => {
    compte.session = { token: 'prof', auth: { userType: 'gl_admin' } };
    const { result } = renderHook(() => useProjectionPilote({ gameId: 12 }));
    await waitFor(() => expect(result.current.pilote).toBe(true));
    compte.session = null;
    act(() => {
      window.dispatchEvent(new CustomEvent(GL_SESSION_CHANGED_EVENT));
    });
    expect(result.current.pilote).toBe(false);
  });

  test('l’interrupteur : allumé par défaut, mémorisé par onglet et par partie', async () => {
    const { result, rerender } = renderHook(({ id }) => useProjectionPilote({ gameId: id }), {
      initialProps: { id: 12 },
    });
    expect(result.current.actif).toBe(true);
    act(() => result.current.setActif(false));
    expect(result.current.actif).toBe(false);
    expect(sessionStorage.getItem(clePilote(12))).toBe('0');
    expect(clePilote(12)).toBe('gl_projection_pilote_12');
    // Une autre partie garde son propre réglage (allumé par défaut).
    rerender({ id: 13 });
    expect(result.current.actif).toBe(true);
    rerender({ id: 12 });
    expect(result.current.actif).toBe(false);
    // Relu à l'ouverture de l'onglet.
    const relu = renderHook(() => useProjectionPilote({ gameId: 12 }));
    expect(relu.result.current.actif).toBe(false);
    act(() => relu.result.current.setActif(true));
    expect(sessionStorage.getItem(clePilote(12))).toBe('1');
  });
});
