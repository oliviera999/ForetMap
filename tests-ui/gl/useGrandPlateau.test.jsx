import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGrandPlateau } from '../../src/gl/components/tenir/projection/useGrandPlateau.js';

const DEPART = {
  base: 10,
  events: [],
  equipeActiveId: 3,
  cleMain: '1:3',
  auTableau: true,
  pilotee: true,
};
const jet = { id: 11, teamId: 3, eventType: 'dice_roll', payload: { total: 3 } };

function monter(options = {}) {
  const cellule = { current: document.createElement('div') };
  return renderHook((p) => useGrandPlateau({ cellule, ...DEPART, ...options, ...p }), {
    initialProps: {},
  });
}

describe('useGrandPlateau : une action, un seul passage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('le jet animé : des dés jusqu’à l’arrivée du pion, sans retour entre les deux', () => {
    const { result, rerender } = monter();
    expect(result.current.grand).toBe(false);
    rerender({ events: [jet], jetEnCours: true });
    expect(result.current).toMatchObject({ grand: true, page: 'pleine', raison: 'deplacement' });
    act(() => vi.advanceTimersByTime(9000));
    expect(result.current.grand).toBe(true);
    rerender({ events: [jet], jetEnCours: false, jetsFinis: 11 });
    expect(result.current.grand).toBe(true);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.grand).toBe(false);
  });

  test('mouvement réduit : le plateau ne regrandit pas quand les dés, posés d’un coup, finissent', () => {
    const { result, rerender } = monter({ reduit: true, jetsAnimes: false });
    rerender({ events: [jet], jetEnCours: true });
    expect(result.current.grand).toBe(true);
    act(() => vi.advanceTimersByTime(3500));
    expect(result.current.grand).toBe(false);
    rerender({ events: [jet], jetEnCours: false, jetsFinis: 11 });
    expect(result.current.grand).toBe(false);
  });

  test('une question par-dessus : retour aussitôt, et l’action ne revient pas derrière elle', () => {
    const { result, rerender } = monter();
    rerender({ jetEnCours: true });
    expect(result.current.grand).toBe(true);
    rerender({ jetsFinis: 11, question: true });
    expect(result.current.grand).toBe(false);
    act(() => vi.advanceTimersByTime(10));
    rerender({ jetsFinis: 11 });
    expect(result.current.grand).toBe(false);
  });

  test('les mises en page : armée, pleine, et la bande pour un plateau fixé qui a de quoi lire', () => {
    const { result, rerender } = monter();
    rerender({ arme: true });
    expect(result.current.page).toBe('armee');
    rerender({ arme: false, verdict: { verdict: 'froid', at: 5 } });
    expect(result.current).toMatchObject({ page: 'pleine', raison: 'fouille' });
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.page).toBeNull();
    act(() => result.current.basculer());
    expect(result.current).toMatchObject({ page: 'pleine', raison: 'fixe' });
    rerender({ aLire: true });
    expect(result.current.page).toBe('bande');
  });

  test('rendu pendant une action : plus rien d’office pour cette main, la suivante repart', () => {
    const { result, rerender } = monter();
    rerender({ jetEnCours: true });
    act(() => result.current.basculer());
    expect(result.current.grand).toBe(false);
    rerender({ arme: true });
    expect(result.current.grand).toBe(false);
    rerender({ arme: true, cleMain: '1:5' });
    expect(result.current.grand).toBe(true);
  });
});
