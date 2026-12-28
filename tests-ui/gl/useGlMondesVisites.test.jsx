import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGlMondesVisites } from '../../src/gl/hooks/useGlMondesVisites.js';

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));

import { apiGL } from '../../src/gl/services/apiGL.js';

const monde = (chapterId, plateauNumber, title) => ({
  chapterId,
  plateauNumber,
  title,
  biomes: [{ slug: `b${chapterId}`, nom: `Biome ${chapterId}` }],
});

describe('useGlMondesVisites', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('retire le monde en cours et nomme les autres comme « Mes pages »', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      worlds: [monde(3, 1, 'Chapitre 1'), monde(4, 2, 'Chapitre 2'), monde(7, null, 'Épilogue')],
    });
    const { result } = renderHook(() => useGlMondesVisites({ chapterId: 4 }));
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(result.current.map((m) => m.titre)).toEqual([
      'Premier monde · Tropiques africains',
      'Épilogue',
    ]);
  });

  test('en cas d’erreur, ou pour le prof : aucun monde', async () => {
    vi.mocked(apiGL).mockRejectedValue(new Error('panne'));
    const { result } = renderHook(() => useGlMondesVisites({ chapterId: 4 }));
    await waitFor(() => expect(apiGL).toHaveBeenCalledTimes(1));
    expect(result.current).toEqual([]);
    renderHook(() => useGlMondesVisites({ actif: false }));
    expect(apiGL).toHaveBeenCalledTimes(1);
  });
});
