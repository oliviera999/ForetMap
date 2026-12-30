// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGLBoardMascotMotion } from '../../src/gl/hooks/useGLBoardMascotMotion.js';
import { VISIT_MASCOT_STATE } from '../../src/shared/mascot/visitMascotState.js';

describe('useGLBoardMascotMotion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('initialise les positions depuis les équipes', () => {
    const teams = [{ id: 1, position_x_pct: 30, position_y_pct: 40, mascot_id: 'gl-gnome-mousse' }];
    const { result } = renderHook(() => useGLBoardMascotMotion({ teams, boardHeightPx: 400 }));
    expect(result.current.getPositionForTeam(1)).toEqual({ xp: 30, yp: 40 });
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('active walking puis le coupe après MAP_VIEW_MASCOT_MOVE_MS', () => {
    const teams = [{ id: 2, position_x_pct: 10, position_y_pct: 10 }];
    const { result } = renderHook(() => useGLBoardMascotMotion({ teams, boardHeightPx: 500 }));
    act(() => {
      result.current.moveTeamTo(2, 80, 70);
    });
    expect(result.current.getMotionForTeam(2).walking).toBe(true);
    expect(result.current.getPositionForTeam(2).xp).toBe(80);
    act(() => {
      vi.advanceTimersByTime(560);
    });
    expect(result.current.getMotionForTeam(2).walking).toBe(false);
  });

  it('déclenche running sur un long déplacement', () => {
    const teams = [{ id: 3, position_x_pct: 5, position_y_pct: 5 }];
    const { result } = renderHook(() => useGLBoardMascotMotion({ teams, boardHeightPx: 500 }));
    act(() => {
      result.current.moveTeamTo(3, 90, 85);
    });
    expect(result.current.getMotionForTeam(3).transientState).toBe(VISIT_MASCOT_STATE.RUNNING);
  });

  it('déclenche inspect à l’arrivée sur un repère', () => {
    const teams = [{ id: 4, position_x_pct: 50, position_y_pct: 50 }];
    const { result } = renderHook(() => useGLBoardMascotMotion({ teams, boardHeightPx: 500 }));
    act(() => {
      result.current.moveTeamTo(4, 52, 51, { arrival: 'marker' });
    });
    // Tant qu'elle avance, la mascotte marche : le regard ne vient qu'une fois arrivée.
    expect(result.current.getMotionForTeam(4).walking).toBe(true);
    expect(result.current.getMotionForTeam(4).transientState).toBe('');
    act(() => {
      vi.advanceTimersByTime(560);
    });
    expect(result.current.getMotionForTeam(4).transientState).toBe(VISIT_MASCOT_STATE.INSPECT);
    expect(result.current.getMotionForTeam(4).snapCenter).toBe(true);
  });

  it('aligne la mascotte sur chaque repère lors d’un déplacement séquentiel', async () => {
    const teams = [{ id: 5, position_x_pct: 10, position_y_pct: 10 }];
    const { result } = renderHook(() => useGLBoardMascotMotion({ teams, boardHeightPx: 500 }));
    let pending;
    act(() => {
      pending = result.current.moveTeamAlongPath(5, [
        { x_pct: 20, y_pct: 20 },
        { x_pct: 30, y_pct: 30 },
      ]);
    });
    expect(result.current.getPositionForTeam(5).xp).toBe(20);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });
    expect(result.current.getPositionForTeam(5).xp).toBe(30);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });
    await expect(pending).resolves.toBe(true);
    expect(result.current.getMotionForTeam(5).snapCenter).toBe(true);
  });
});

// Lot ecrans-3 : la mascotte saute de case en case quand le serveur la déplace.
describe('useGLBoardMascotMotion — sauts case par case sur un chemin numéroté', () => {
  // Chemin de 20 cases, ids 1…20, abscisse 4 × id (toutes distinctes).
  const PATH = Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    order_index: i,
    x_pct: 4 * (i + 1),
    y_pct: 50,
  }));
  const NUMBERED = { isNumberedPath: true, mode: 'numbered_path', startIndex: 0 };
  const FREE = { isNumberedPath: false, mode: 'free', startIndex: 0 };
  const xOf = (markerId) => 4 * markerId;
  const teamAt = (markerId, extra = {}) => [
    {
      id: 1,
      position_marker_id: markerId,
      position_x_pct: xOf(markerId),
      position_y_pct: 50,
      ...extra,
    },
  ];

  function renderBoard(initialMarkerId, options = {}) {
    const { boardMovement = NUMBERED, prefersReducedMotion = false } = options;
    return renderHook((props) => useGLBoardMascotMotion(props), {
      initialProps: {
        teams: teamAt(initialMarkerId),
        boardHeightPx: 500,
        markers: PATH,
        boardMovement,
        prefersReducedMotion,
      },
    });
  }

  function serve(rerender, markerId, options = {}) {
    const { boardMovement = NUMBERED, prefersReducedMotion = false } = options;
    rerender({
      teams: teamAt(markerId),
      boardHeightPx: 500,
      markers: PATH,
      boardMovement,
      prefersReducedMotion,
    });
  }

  const advance = (ms) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('premier rendu : placement direct sur la case servie', () => {
    const { result } = renderBoard(5);
    expect(result.current.getPositionForTeam(1)).toEqual({ xp: xOf(5), yp: 50 });
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('case 2 → 5 : repères 3, 4, 5 à 0, 550 et 1 100 ms, arrêt à 1 650 ms, avec joie', () => {
    const { result, rerender } = renderBoard(2);
    serve(rerender, 5);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(3));
    expect(result.current.getMotionForTeam(1).walking).toBe(true);
    advance(549);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(3));
    advance(1);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    advance(550);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(true);
    advance(549);
    // La marche, sans pause ni pose d'arrivée, jusqu'à la dernière case.
    expect(result.current.getMotionForTeam(1).walking).toBe(true);
    expect(result.current.getMotionForTeam(1).happy).toBe(false);
    expect(result.current.getMotionForTeam(1).transientState).not.toBe(VISIT_MASCOT_STATE.INSPECT);
    advance(1);
    expect(result.current.getMotionForTeam(1).happy).toBe(true);
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
    expect(result.current.getMotionForTeam(1).snapCenter).toBe(true);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
  });

  it('recul 6 → 3 : case par case, sans joie', () => {
    const { result, rerender } = renderBoard(6);
    serve(rerender, 3);
    const seen = [result.current.getPositionForTeam(1).xp];
    expect(result.current.getMotionForTeam(1).happy).toBe(false);
    advance(550);
    seen.push(result.current.getPositionForTeam(1).xp);
    expect(result.current.getMotionForTeam(1).happy).toBe(false);
    advance(550);
    seen.push(result.current.getPositionForTeam(1).xp);
    expect(result.current.getMotionForTeam(1).happy).toBe(false);
    expect(seen).toEqual([xOf(5), xOf(4), xOf(3)]);
    advance(550);
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
    expect(result.current.getMotionForTeam(1).happy).toBe(false);
  });

  it('13 cases : placement direct', () => {
    const { result, rerender } = renderBoard(1);
    serve(rerender, 14);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(14));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('12 cases : douze sauts', () => {
    const { result, rerender } = renderBoard(1);
    serve(rerender, 13);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(2));
    advance(11 * 550);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(13));
    advance(550);
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('mouvement réduit : placement direct', () => {
    const { result, rerender } = renderBoard(2, { prefersReducedMotion: true });
    serve(rerender, 5, { prefersReducedMotion: true });
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('plateau hors numbered_path : placement direct', () => {
    const { result, rerender } = renderBoard(2, { boardMovement: FREE });
    serve(rerender, 5, { boardMovement: FREE });
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('sans réglage de plateau (plateau découverte) : placement direct', () => {
    const { result, rerender } = renderHook((props) => useGLBoardMascotMotion(props), {
      initialProps: { teams: teamAt(2), boardHeightPx: 500 },
    });
    rerender({ teams: teamAt(5), boardHeightPx: 500 });
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('case absente du chemin : placement direct', () => {
    const { result, rerender } = renderBoard(2);
    rerender({
      teams: [{ id: 1, position_marker_id: 99, position_x_pct: 70, position_y_pct: 30 }],
      boardHeightPx: 500,
      markers: PATH,
      boardMovement: NUMBERED,
    });
    expect(result.current.getPositionForTeam(1)).toEqual({ xp: 70, yp: 30 });
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('position reçue pendant un trajet : rattrapée à la fin du trajet', () => {
    const { result, rerender } = renderBoard(2);
    serve(rerender, 5);
    advance(600);
    serve(rerender, 7);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    advance(500); // 1 100 ms : dernier saut du premier trajet
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    advance(550); // 1 650 ms : fin du premier trajet, rattrapage 5 → 6 → 7
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(6));
    advance(550);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(7));
    advance(550);
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('relecture identique pendant un trajet : aucun rattrapage', () => {
    const { result, rerender } = renderBoard(2);
    serve(rerender, 5);
    advance(300);
    serve(rerender, 5);
    advance(1350);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
    advance(2000);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(5));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('trajet lancé par moveTeamAlongPath puis rechargement avec la même case : aucune étape de plus', async () => {
    const { result, rerender } = renderBoard(2);
    let pending;
    act(() => {
      pending = result.current.moveTeamAlongPath(1, [PATH[2], PATH[3]], { triggerHappy: true });
    });
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(3));
    advance(300);
    serve(rerender, 4); // le serveur confirme pendant le trajet
    advance(250);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(550);
    });
    await expect(pending).resolves.toBe(true);
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
    advance(2000);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
  });

  it('trajet lancé par moveTeamAlongPath puis rechargement après la fin : aucune étape de plus', async () => {
    const { result, rerender } = renderBoard(2);
    let pending;
    act(() => {
      pending = result.current.moveTeamAlongPath(1, [PATH[2], PATH[3]], { triggerHappy: true });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await expect(pending).resolves.toBe(true);
    serve(rerender, 4);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    expect(result.current.getMotionForTeam(1).walking).toBe(false);
    advance(2000);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
  });

  it('plusieurs équipes déplacées en même temps : une chaîne chacune, en parallèle', () => {
    const both = (a, b) => [
      { id: 1, position_marker_id: a, position_x_pct: xOf(a), position_y_pct: 50 },
      { id: 2, position_marker_id: b, position_x_pct: xOf(b), position_y_pct: 50 },
    ];
    const { result, rerender } = renderHook((props) => useGLBoardMascotMotion(props), {
      initialProps: {
        teams: both(2, 8),
        boardHeightPx: 500,
        markers: PATH,
        boardMovement: NUMBERED,
      },
    });
    rerender({ teams: both(4, 6), boardHeightPx: 500, markers: PATH, boardMovement: NUMBERED });
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(3));
    expect(result.current.getPositionForTeam(2).xp).toBe(xOf(7));
    advance(550);
    expect(result.current.getPositionForTeam(1).xp).toBe(xOf(4));
    expect(result.current.getPositionForTeam(2).xp).toBe(xOf(6));
  });

  it('démontage pendant un trajet : aucune minuterie ne survit', () => {
    const { rerender, unmount } = renderBoard(2);
    serve(rerender, 8);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
