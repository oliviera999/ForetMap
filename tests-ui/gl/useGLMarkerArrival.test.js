import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGLMarkerArrival } from '../../src/gl/hooks/useGLMarkerArrival.js';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

const QUESTION_MARKER = {
  id: 10,
  label: 'Quiz repère',
  x_pct: 40,
  y_pct: 55,
  event_type: 'question',
  event_config: { version: 1, question: { mode: 'fixed', fixedQuestionCode: 'QCM0001', pool: {} } },
};

/**
 * Audit du 02/12/2026, J26 : fermer la fenêtre de la case porte le code de la question qu'elle
 * montre. Après « Autre question », c'est le nouveau code qui part : le serveur ne referme que
 * cette présentation-là (et seulement si ce plateau en est l'auteur).
 */
describe('useGLMarkerArrival — fermer porte le code de la question montrée (J26)', () => {
  const FERMER = '/api/gl/games/42/tenir/question-case/fermer';
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('« Autre question » puis « Fermer » : la route reçoit le code de la seconde question', async () => {
    let tirage = 0;
    vi.mocked(apiGL).mockImplementation(async (path) => {
      if (path === FERMER) return { ok: true, fermee: true };
      tirage += 1;
      return {
        questionCode: tirage === 1 ? 'QCM0001' : 'QCM0002',
        presentation: { question: 'Test ?', choices: [], presentationToken: `tok${tirage}` },
      };
    });
    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );
    await act(async () => {
      await result.current.presentAtMarker(QUESTION_MARKER, {
        teamId: 1,
        force: true,
        skipFocus: true,
      });
    });
    await act(async () => {
      await result.current.reshuffle();
    });
    expect(result.current.popover?.questionCode).toBe('QCM0002');
    act(() => {
      result.current.closeQuestionPopover();
    });
    const appels = vi.mocked(apiGL).mock.calls.filter(([path]) => path === FERMER);
    expect(appels).toEqual([
      [FERMER, 'POST', { markerId: 10, teamId: 1, questionCode: 'QCM0002' }],
    ]);
  });
});

describe('useGLMarkerArrival', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('schedulePresentOnArrival déclenche present-question après le délai d’animation', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      questionCode: 'QCM0001',
      presentation: { question: 'Test ?', choices: [], presentationToken: 'tok' },
    });

    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );

    act(() => {
      result.current.schedulePresentOnArrival(QUESTION_MARKER, 1, { force: true });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });

    expect(apiGL).toHaveBeenCalledWith(
      '/api/gl/games/42/markers/10/present-question',
      'POST',
      expect.objectContaining({ teamId: 1 }),
    );
    expect(result.current.popover?.questionCode).toBe('QCM0001');
  });

  test('ignore le second appel synchronisé serveur si déjà déclenché localement', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      questionCode: 'QCM0001',
      presentation: { question: 'Test ?', choices: [], presentationToken: 'tok' },
    });

    const { result, rerender } = renderHook((props) => useGLMarkerArrival(props), {
      initialProps: {
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      },
    });

    act(() => {
      result.current.schedulePresentOnArrival(QUESTION_MARKER, 1, { force: true });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });

    rerender({
      teams: [{ id: 1, position_marker_id: 10 }],
      markers: [QUESTION_MARKER],
      gameId: 42,
      watchTeamId: 1,
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });

    expect(apiGL).toHaveBeenCalledTimes(1);
  });

  test('ferme le popover sans erreur si present-question renvoie 404', async () => {
    const err = new Error('Repère question introuvable');
    err.status = 404;
    vi.mocked(apiGL).mockRejectedValue(err);

    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );

    await act(async () => {
      await result.current.presentAtMarker(QUESTION_MARKER, { teamId: 1, force: true });
    });

    expect(result.current.popover).toBeNull();
  });

  test('ferme le popover sans erreur si present-question renvoie 409', async () => {
    const err = new Error('Question déjà présentée pour ce repère selon les réglages');
    err.status = 409;
    vi.mocked(apiGL).mockRejectedValue(err);

    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );

    await act(async () => {
      await result.current.presentAtMarker(QUESTION_MARKER, { teamId: 1, force: true });
    });

    expect(result.current.popover).toBeNull();
  });

  // Audit du 01/12, M12 (A′) : le plateau dit au serveur qu'il présente une ARRIVÉE ; en
  // « Tenir », une question qui n'est pas due est refusée (409) et aucune fenêtre ne s'ouvre.
  test('le corps porte toujours `arrivee: true`', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      questionCode: 'QCM0001',
      presentation: { question: 'Test ?', choices: [], presentationToken: 'tok' },
    });
    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );
    await act(async () => {
      await result.current.presentAtMarker(QUESTION_MARKER, { teamId: 1, force: true });
    });
    expect(apiGL).toHaveBeenCalledWith(
      '/api/gl/games/42/markers/10/present-question',
      'POST',
      expect.objectContaining({ teamId: 1, arrivee: true }),
    );
  });

  test('question non due (409 `QUESTION_NON_DUE`) : aucune fenêtre ne s’ouvre', async () => {
    const err = new Error('Cette case ne pose pas de question ce tour-ci.');
    err.status = 409;
    err.code = 'QUESTION_NON_DUE';
    vi.mocked(apiGL).mockRejectedValue(err);
    const { result } = renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [QUESTION_MARKER],
        gameId: 42,
        watchTeamId: 1,
      }),
    );
    act(() => {
      result.current.schedulePresentOnArrival(QUESTION_MARKER, 1, { force: true });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(560);
    });
    expect(apiGL).toHaveBeenCalledWith(
      '/api/gl/games/42/markers/10/present-question',
      'POST',
      expect.objectContaining({ arrivee: true }),
    );
    expect(result.current.popover).toBeNull();
  });
});

// Lot ecrans-3 : sur un chemin numéroté, la fenêtre de case attend le dernier saut de la mascotte.
describe('useGLMarkerArrival — fenêtre de case après les sauts', () => {
  const PATH = [
    { id: 1, order_index: 0, x_pct: 10, y_pct: 50 },
    { id: 2, order_index: 1, x_pct: 20, y_pct: 50 },
    { id: 3, order_index: 2, x_pct: 30, y_pct: 50 },
    { id: 4, order_index: 3, x_pct: 40, y_pct: 50 },
    { ...QUESTION_MARKER, order_index: 4 },
  ];
  const NUMBERED = { isNumberedPath: true, mode: 'numbered_path', startIndex: 0 };
  const FREE = { isNumberedPath: false, mode: 'free', startIndex: 0 };

  function renderArrival({ boardMovement = NUMBERED, moveDelayMs = 550 } = {}) {
    const base = { markers: PATH, gameId: 42, watchTeamId: 1, boardMovement, moveDelayMs };
    const hook = renderHook((props) => useGLMarkerArrival(props), {
      initialProps: { ...base, teams: [{ id: 1, position_marker_id: 1 }] },
    });
    const serve = (markerId) =>
      hook.rerender({ ...base, teams: [{ id: 1, position_marker_id: markerId }] });
    return { ...hook, serve };
  }

  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockResolvedValue({
      questionCode: 'QCM0001',
      presentation: { question: 'Test ?', choices: [], presentationToken: 'tok' },
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('case à question atteinte en 4 cases : ouverture à 4 × 550 ms, pas avant', async () => {
    const { result, serve } = renderArrival();
    serve(10);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 550 - 1);
    });
    expect(apiGL).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(apiGL).toHaveBeenCalledWith(
      '/api/gl/games/42/markers/10/present-question',
      'POST',
      expect.objectContaining({ teamId: 1 }),
    );
    expect(result.current.popover?.questionCode).toBe('QCM0001');
  });

  test('une relecture des données pendant les sauts n’annule pas l’ouverture', async () => {
    const { serve } = renderArrival();
    serve(10);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    serve(10); // nouvelle liste d'équipes, même case
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(apiGL).toHaveBeenCalledTimes(1);
  });

  test('l’équipe repart avant l’arrivée : la fenêtre de l’ancienne case ne s’ouvre pas', async () => {
    const { serve } = renderArrival();
    serve(10);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    serve(4);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(apiGL).not.toHaveBeenCalled();
  });

  test('mouvement réduit (délai 0) : ouverture tout de suite', async () => {
    const { serve } = renderArrival({ moveDelayMs: 0 });
    serve(10);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(apiGL).toHaveBeenCalledTimes(1);
  });

  test('plateau libre : délai d’une seule glissade', async () => {
    const { serve } = renderArrival({ boardMovement: FREE });
    serve(10);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(550);
    });
    expect(apiGL).toHaveBeenCalledTimes(1);
  });
});

/**
 * Lot ecrans-4.5 (décision I1) : en « Tenir à deux », le plateau n'ouvre plus ses propres
 * fenêtres de question et d'effet — les appelants désactivent le hook (`enabled: false`), et la
 * carte du moment pose la question. En partie classique, rien ne change.
 */
describe('useGLMarkerArrival — désactivé en « Tenir à deux »', () => {
  const EFFECT_MARKER = {
    id: 11,
    label: 'Trame',
    x_pct: 60,
    y_pct: 55,
    event_type: 'behavior',
    event_config: { version: 1, effects: { power: 1 } },
  };
  const MARKERS = [QUESTION_MARKER, EFFECT_MARKER];

  function renderArrival(enabled) {
    const base = { markers: MARKERS, gameId: 42, watchTeamId: 1, enabled, moveDelayMs: 100 };
    const hook = renderHook((props) => useGLMarkerArrival(props), {
      initialProps: { ...base, teams: [{ id: 1, position_marker_id: null }] },
    });
    const serve = (markerId) =>
      hook.rerender({ ...base, teams: [{ id: 1, position_marker_id: markerId }] });
    return { ...hook, serve };
  }

  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockResolvedValue({
      questionCode: 'QCM0001',
      presentation: { question: 'Test ?', choices: [], presentationToken: 'tok' },
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('désactivé : ni l’arrivée sur une case question ou à effet, ni un appel forcé n’ouvrent de fenêtre', async () => {
    const { result, serve } = renderArrival(false);
    serve(QUESTION_MARKER.id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    serve(EFFECT_MARKER.id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    // Clic sur une case par qui peut déplacer, dé du plateau : même porte, fermée.
    act(() => {
      result.current.schedulePresentOnArrival(QUESTION_MARKER, 1, { force: true });
      result.current.schedulePresentOnArrival(EFFECT_MARKER, 1, { force: true });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(apiGL).not.toHaveBeenCalled();
    expect(result.current.popover).toBeNull();
    expect(result.current.effectPopover).toBeNull();
  });

  test('activé (partie classique) : la même arrivée ouvre la fenêtre de question, comme avant', async () => {
    const { result, serve } = renderArrival(true);
    serve(QUESTION_MARKER.id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(apiGL).toHaveBeenCalledWith(
      '/api/gl/games/42/markers/10/present-question',
      'POST',
      expect.objectContaining({ teamId: 1 }),
    );
    expect(result.current.popover?.questionCode).toBe('QCM0001');
  });
});
