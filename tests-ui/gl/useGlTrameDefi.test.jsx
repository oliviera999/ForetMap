// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * J11 (audit G&L 2026-11-30, lot 12) — un geste du défi de la Trame part après 350 ms. Quitter
 * l'écran (ou changer de défi) dans ce délai l'annulait : le dernier geste était perdu. Au
 * nettoyage, l'envoi en attente part tout de suite.
 */

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

const { useGlTrameDefi } = await import('../../src/gl/hooks/useGlTrameDefi.js');

const CIBLE = { type: 'reseau', unite: 'foret' };

describe('useGlTrameDefi — dernier geste avant de quitter (J11)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockImplementation(async (url, method) => {
      if (method === 'POST') return { defi: { id: 9, revision: 4 } };
      if (method === 'PUT') return { defi: { id: 9, revision: 5 } };
      return { defi: { id: 9, revision: 4 } };
    });
  });

  test('démontage dans les 350 ms : le geste en attente est envoyé', async () => {
    const { result, unmount } = renderHook(() => useGlTrameDefi({ gameId: 3, cible: CIBLE }));
    await waitFor(() => expect(result.current.defi?.id).toBe(9));

    act(() => {
      result.current.enregistrer({ fleches: [[1, 2]] });
    });
    unmount();

    await waitFor(() =>
      expect(apiGLMock).toHaveBeenCalledWith('/api/gl/games/3/defis/9', 'PUT', {
        revision: 4,
        etat: { fleches: [[1, 2]] },
      }),
    );
    expect(apiGLMock.mock.calls.filter(([, m]) => m === 'PUT')).toHaveLength(1);
  });

  test('sans geste en attente, le démontage n’envoie rien', async () => {
    const { result, unmount } = renderHook(() => useGlTrameDefi({ gameId: 3, cible: CIBLE }));
    await waitFor(() => expect(result.current.defi?.id).toBe(9));
    unmount();
    await Promise.resolve();
    expect(apiGLMock.mock.calls.some(([, m]) => m === 'PUT')).toBe(false);
  });
});
