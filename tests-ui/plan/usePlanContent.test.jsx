import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

/**
 * Lecture du plan : seule la dernière lecture partie fait foi. `reload()` (« Réessayer »,
 * re-choix d'un plan qui n'a pas pu être chargé) part sans le signal d'annulation de l'effet ;
 * sa réponse, si elle arrive après celle d'un plan choisi depuis, ne doit pas l'écraser
 * (audit du 20/12/2026, B10).
 */

const planApiMock = vi.hoisted(() => ({
  fetchPlanContent: vi.fn(),
  submitPlanAccessCode: vi.fn(),
}));
vi.mock('../../src/plan/planApi.js', () => planApiMock);

const { usePlanContent } = await import('../../src/plan/hooks/usePlanContent.js');

function contentFor(id) {
  return { map: { id }, settings: {}, categories: [], zones: [], markers: [], routes: [] };
}

/** Promesse résolue à la main : l'ordre d'arrivée des réponses est celui du test. */
function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  planApiMock.fetchPlanContent.mockReset();
});

describe('usePlanContent — réponses dans le désordre', () => {
  test('une relecture lente du plan A n’écrase pas le plan B choisi depuis', async () => {
    planApiMock.fetchPlanContent.mockResolvedValueOnce(contentFor('A'));
    const { result, rerender } = renderHook(({ mapId }) => usePlanContent(mapId), {
      initialProps: { mapId: 'A' },
    });
    await waitFor(() => expect(result.current.map?.id).toBe('A'));

    // « Réessayer » sur A : la réponse traîne…
    const slowA = deferred();
    planApiMock.fetchPlanContent.mockReturnValueOnce(slowA.promise);
    act(() => {
      result.current.reload();
    });
    // … et le visiteur choisit B, qui répond aussitôt.
    planApiMock.fetchPlanContent.mockResolvedValueOnce(contentFor('B'));
    rerender({ mapId: 'B' });
    await waitFor(() => expect(result.current.map?.id).toBe('B'));

    await act(async () => {
      slowA.resolve(contentFor('A'));
      await slowA.promise;
    });
    expect(result.current.map?.id).toBe('B');
    expect(result.current.loading).toBe(false);
  });
});
