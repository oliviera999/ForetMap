import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useGLVirtualDice } from '../../src/gl/hooks/useGLVirtualDice.js';

// Audit sécurité 2026-09-30 (GL4) : en partie, le résultat affiché est celui tiré par le
// serveur (`resolveRoll`), jamais un tirage local envoyé ensuite au serveur.
describe('useGLVirtualDice — tirage serveur', () => {
  it('affiche le résultat renvoyé par resolveRoll', async () => {
    const resolveRoll = vi.fn(async (count) => ({
      values: Array(count).fill(4),
      total: 4 * count,
    }));
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    expect(resolveRoll).toHaveBeenCalledWith(result.current.diceCount);
    expect(result.current.lastRoll.values.every((v) => v === 4)).toBe(true);
    expect(result.current.lastRoll.total).toBe(4 * result.current.diceCount);
  });

  it('revient au repos si le serveur refuse le jet', async () => {
    const resolveRoll = vi.fn(async () => null);
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(resolveRoll).toHaveBeenCalled());
    await waitFor(() => expect(result.current.phase).toBe('idle'));
    expect(result.current.lastRoll).toBeNull();
  });

  it('sans resolveRoll, tire localement (démo)', async () => {
    const { result } = renderHook(() => useGLVirtualDice({ prefersReducedMotion: true }));
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    expect(result.current.lastRoll.values.length).toBe(result.current.diceCount);
  });
});

// J8 (audit G&L 2026-11-30, lot 12) — fermer le lanceur pendant l'animation appelait `reset()`,
// qui invalidait un jet DÉJÀ enregistré par le serveur : l'élève ne voyait jamais son résultat
// et le pion n'avançait pas.
describe('useGLVirtualDice — fermeture pendant un tirage serveur (J8)', () => {
  it('reset pendant le tirage serveur n’invalide pas le résultat', async () => {
    let release;
    const resolveRoll = vi.fn(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ values: [3], total: 3 });
        }),
    );
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(resolveRoll).toHaveBeenCalled());
    act(() => {
      result.current.reset();
    });
    await act(async () => {
      release();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    expect(result.current.lastRoll).toEqual({ values: [3], total: 3 });
  });

  it('reset après le résultat ramène bien au repos', async () => {
    const resolveRoll = vi.fn(async () => ({ values: [2], total: 2 }));
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    act(() => {
      result.current.reset();
    });
    expect(result.current.phase).toBe('idle');
    expect(result.current.lastRoll).toBeNull();
  });
});

// J24 (audit G&L 2026-12-01) — le lanceur ne gardait que `{ values, total }` : l'équipe pour
// laquelle le serveur a enregistré le jet était perdue, et l'avancée relisait la sélection.
describe('useGLVirtualDice — équipe du jet (J24)', () => {
  it('garde l’équipe renvoyée par resolveRoll avec le résultat', async () => {
    const resolveRoll = vi.fn(async () => ({ values: [5], total: 5, teamId: 4 }));
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    expect(result.current.lastRoll).toEqual({ values: [5], total: 5, teamId: 4 });
  });

  it('sans équipe renvoyée, le résultat reste { values, total }', async () => {
    const resolveRoll = vi.fn(async () => ({ values: [1], total: 1 }));
    const { result } = renderHook(() =>
      useGLVirtualDice({ prefersReducedMotion: true, resolveRoll }),
    );
    act(() => {
      result.current.startRoll();
    });
    await waitFor(() => expect(result.current.phase).toBe('result'));
    expect(result.current.lastRoll).toEqual({ values: [1], total: 1 });
  });
});
