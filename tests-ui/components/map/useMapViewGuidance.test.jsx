import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useMapViewGuidance } from '../../../src/components/map/useMapViewGuidance.js';

const MARE = { id: 'mare', label: 'Mare', x_pct: 40, y_pct: 60 };

function monter(props = {}) {
  const focusOnPct = vi.fn();
  const options = {
    activeMapId: 'foret',
    enabled: true,
    zonesOnMap: [],
    markersOnMap: [MARE],
    mapPosition: { available: true, active: true, toggle: vi.fn() },
    activeRoute: null,
    currentRouteEntry: null,
    onStart: vi.fn(),
    focusOnPct,
    ...props,
  };
  return { ...renderHook((p) => useMapViewGuidance(p), { initialProps: options }), options };
}

describe('useMapViewGuidance — cadrage au départ', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('le lieu visé est recentré au-dessus de la barre, une fois la fiche repliée', () => {
    const { result, options } = monter();
    act(() => result.current.goToFor('marker', MARE).onGoTo());
    expect(options.onStart).toHaveBeenCalledTimes(1);
    expect(options.focusOnPct).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(300));
    expect(options.focusOnPct).toHaveBeenCalledTimes(1);
    const [pct, { insets }] = options.focusOnPct.mock.calls[0];
    expect(pct).toEqual({ xp: 40, yp: 60 });
    expect(insets.bottom).toBeGreaterThan(0);
  });

  test('changer de carte avant le recentrage l’annule, et arrête le guidage', () => {
    const { result, options, rerender } = monter();
    act(() => result.current.goToFor('marker', MARE).onGoTo());
    rerender({ ...options, activeMapId: 'n3', markersOnMap: [] });
    act(() => vi.advanceTimersByTime(300));
    expect(options.focusOnPct).not.toHaveBeenCalled();
    expect(result.current.guidedPlace).toBeNull();
  });

  test('pendant un parcours ou hors consultation, rien n’est proposé', () => {
    expect(monter({ activeRoute: { id: 1 } }).result.current.goToFor('marker', MARE)).toBeNull();
    expect(monter({ enabled: false }).result.current.goToFor('marker', MARE)).toBeNull();
  });
});
