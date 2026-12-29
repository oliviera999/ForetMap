import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const reloadKiosk = vi.hoisted(() => vi.fn());
vi.mock('../../src/shared/kiosk/reloadKiosk.js', () => ({ reloadKiosk }));

import { PlanKiosk } from '../../src/plan/components/PlanKiosk.jsx';
import { ENOV_PLAN_VARIANT } from '../../src/plan/utils/planVariants.js';

function montrer(props) {
  return render(
    <PlanKiosk {...props}>
      <div data-testid="plan" />
    </PlanKiosk>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  reloadKiosk.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('PlanKiosk', () => {
  test('sans ?kiosque=1 : le plan tel quel, rien n’est effacé ni rechargé', () => {
    window.localStorage.setItem('plan:map-id', '"annexe"');
    montrer();
    expect(screen.getByTestId('plan')).toBeTruthy();
    expect(window.localStorage.getItem('plan:map-id')).toBe('"annexe"');
    act(() => vi.advanceTimersByTime(3_600_000));
    expect(reloadKiosk).not.toHaveBeenCalled();
  });

  test('borne : attente, départ d’un geste, retour à l’accueil après deux minutes', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    window.localStorage.setItem('plan:map-id', '"annexe"');
    window.localStorage.setItem('staff-plan:map-id', '"b"');
    montrer();
    expect(screen.queryByTestId('plan')).toBeNull();
    expect(window.localStorage.getItem('plan:map-id')).toBeNull();
    expect(window.localStorage.getItem('staff-plan:map-id')).toBe('"b"');
    // L'écran d'attente ne se recharge pas en boucle.
    act(() => vi.advanceTimersByTime(600_000));
    expect(reloadKiosk).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Touchez l’écran pour commencer/ }));
    expect(screen.getByTestId('plan')).toBeTruthy();
    act(() => vi.advanceTimersByTime(119_000));
    expect(reloadKiosk).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(reloadKiosk).toHaveBeenCalledTimes(1);
  });

  test('plan e-nov : ses propres clés', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    window.localStorage.setItem('plan:map-id', '"a"');
    window.localStorage.setItem('enov-plan:map-id', '"b"');
    montrer({ variant: ENOV_PLAN_VARIANT });
    expect(Object.keys(window.localStorage)).toEqual(['plan:map-id']);
  });
});
