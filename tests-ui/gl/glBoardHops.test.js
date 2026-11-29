import { describe, it, expect } from 'vitest';
import { GL_BOARD_HOP_MAX_CASES, planBoardHops } from '../../src/gl/utils/glBoardHops.js';
import { sortMarkersByPath } from '../../src/shared/glBoardPathCore.js';

// Chemin de 20 cases, ids 100…119, fournis dans le désordre pour vérifier qu'on s'appuie sur le tri.
const SORTED = sortMarkersByPath(
  Array.from({ length: 20 }, (_, i) => ({ id: 100 + i, order_index: i })).reverse(),
);
const ids = (plan) => plan.map((m) => m.id);
const plan = (fromMarkerId, toMarkerId, extra = {}) =>
  planBoardHops({ sortedMarkers: SORTED, fromMarkerId, toMarkerId, ...extra });

describe('planBoardHops', () => {
  it('expose un plafond de 12 cases', () => {
    expect(GL_BOARD_HOP_MAX_CASES).toBe(12);
  });

  it('avance d’une case : la seule case d’arrivée', () => {
    expect(ids(plan(103, 104))).toEqual([104]);
  });

  it('avance de 6 cases : départ exclu, arrivée incluse', () => {
    expect(ids(plan(102, 108))).toEqual([103, 104, 105, 106, 107, 108]);
  });

  it('recule de 3 cases dans l’ordre du recul', () => {
    expect(ids(plan(106, 103))).toEqual([105, 104, 103]);
  });

  it('départ = arrivée : aucun saut', () => {
    expect(plan(105, 105)).toEqual([]);
  });

  it('repère inconnu du chemin : null', () => {
    expect(plan(105, 999)).toBeNull();
    expect(plan(999, 105)).toBeNull();
  });

  it('null en entrée : null', () => {
    expect(plan(null, 105)).toBeNull();
    expect(plan(105, null)).toBeNull();
    expect(planBoardHops({ sortedMarkers: null, fromMarkerId: 100, toMarkerId: 105 })).toBeNull();
    expect(planBoardHops()).toBeNull();
  });

  it('13 cases : null (placement direct)', () => {
    expect(plan(100, 113)).toBeNull();
    expect(plan(113, 100)).toBeNull();
  });

  it('12 cases : 12 repères', () => {
    const hops = plan(101, 113);
    expect(hops).toHaveLength(12);
    expect(hops[0].id).toBe(102);
    expect(hops[11].id).toBe(113);
  });

  it('depuis et vers la case de départ (rang 0)', () => {
    expect(ids(plan(100, 103))).toEqual([101, 102, 103]);
    expect(ids(plan(102, 100))).toEqual([101, 100]);
  });

  it('accepte des identifiants en chaîne et un plafond personnalisé', () => {
    expect(ids(plan('100', '102'))).toEqual([101, 102]);
    expect(plan(100, 104, { maxCases: 3 })).toBeNull();
  });
});
