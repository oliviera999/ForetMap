import { describe, test, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGlFeuilletZones } from '../../src/gl/hooks/useGlFeuilletZones.js';
import { getRuntimeFeuilletZonesForPlateau } from '../../src/gl/data/glFeuilletZonesBundle.js';

// Lot allege-2 (`DEC-155`) : les zones « feuillet » et leur validateur (Zod) se chargent à la
// demande ; une fois là, ce sont les mêmes zones qu'avant.
describe('useGlFeuilletZones', () => {
  test('aucun plateau connu : aucune zone', () => {
    const { result } = renderHook(() => useGlFeuilletZones(null));
    expect(result.current).toEqual([]);
  });

  test('un plateau connu : les zones du fichier, comme avant', async () => {
    const attendues = getRuntimeFeuilletZonesForPlateau(1);
    expect(attendues.length).toBeGreaterThan(0);
    const { result, rerender } = renderHook(({ n }) => useGlFeuilletZones(n), {
      initialProps: { n: 1 },
    });
    await waitFor(() => expect(result.current).toEqual(attendues));
    rerender({ n: 2 });
    expect(result.current).toEqual(getRuntimeFeuilletZonesForPlateau(2));
  });
});
