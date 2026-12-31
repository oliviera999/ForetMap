import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * Audit du 01/12/2026, lot M, J17 — « Fermer » une question de case sans y répondre écrit
 * `question_case_fermee` (route `POST …/tenir/question-case/fermer`) : la projection lève son
 * flou. Au poste du prof (`teamId`), sur la tablette ou le compte d'un élève (sans `teamId`), et
 * sur le plateau du prof (`useGLMarkerArrival`, fenêtre de la case). Sans question ouverte, rien
 * n'est envoyé.
 *
 * Audit du 02/12/2026, J26 : la fermeture porte le code de la question qu'elle ferme
 * (`questionCode`) ; le serveur ne referme que la présentation de cet écran.
 */

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));
vi.mock('../../src/gl/utils/glReponseSansPerte.js', () => ({ repondreSansPerte: vi.fn() }));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { repondreSansPerte } from '../../src/gl/utils/glReponseSansPerte.js';
import { useGlQuestionDeCase } from '../../src/gl/hooks/useGlQuestionDeCase.js';
import { PARCHEMIN_FERME_MS } from '../../src/gl/hooks/useGlParchemin.js';
import { brancherLesAnimations } from './animationsDeTest.js';
import { useGLMarkerArrival } from '../../src/gl/hooks/useGLMarkerArrival.js';

const FERMER = '/api/gl/games/9/tenir/question-case/fermer';
const PRESENTATION = {
  questionCode: 'QCM0001',
  presentation: { presentationToken: 'tok', question: 'Qui ?', choices: [{ id: 0, text: 'A' }] },
};

const appelsFermer = () => vi.mocked(apiGL).mock.calls.filter(([path]) => path === FERMER);

beforeEach(() => {
  vi.mocked(apiGL).mockReset();
  vi.mocked(apiGL).mockImplementation((path) =>
    Promise.resolve(path === FERMER ? { ok: true, fermee: true } : PRESENTATION),
  );
  vi.mocked(repondreSansPerte).mockReset();
});

describe('useGlQuestionDeCase — « Fermer »', () => {
  test('au poste du prof : la route de fermeture reçoit le repère et l’équipe', async () => {
    const { result } = renderHook(() => useGlQuestionDeCase({ gameId: 9, teamId: 5 }));
    await act(async () => {
      await result.current.presenter(3);
    });
    expect(result.current.question?.markerId).toBe(3);
    act(() => {
      result.current.fermer();
    });
    expect(result.current.question).toBeNull();
    expect(appelsFermer()).toEqual([
      [FERMER, 'POST', { markerId: 3, teamId: 5, questionCode: 'QCM0001' }],
    ]);
    expect(apiGL).not.toHaveBeenCalledWith(
      '/api/gl/games/9/tenir/main/rendre',
      expect.anything(),
      expect.anything(),
    );
  });

  test('sur la tablette : la route de fermeture reçoit le repère (elle rend aussi la main)', async () => {
    const { result } = renderHook(() => useGlQuestionDeCase({ gameId: 9 }));
    await act(async () => {
      await result.current.presenter(4);
    });
    act(() => {
      result.current.fermer();
    });
    expect(result.current.question).toBeNull();
    expect(appelsFermer()).toEqual([[FERMER, 'POST', { markerId: 4, questionCode: 'QCM0001' }]]);
  });

  test('sans question ouverte : aucun appel', () => {
    const { result } = renderHook(() => useGlQuestionDeCase({ gameId: 9 }));
    act(() => {
      result.current.fermer();
    });
    expect(apiGL).not.toHaveBeenCalled();
  });

  test('un refus du serveur ne casse pas l’écran', async () => {
    vi.mocked(apiGL).mockImplementation((path) =>
      path === FERMER ? Promise.reject(new Error('hors ligne')) : Promise.resolve(PRESENTATION),
    );
    const { result } = renderHook(() => useGlQuestionDeCase({ gameId: 9 }));
    await act(async () => {
      await result.current.presenter(4);
    });
    await act(async () => {
      result.current.fermer();
    });
    expect(result.current.question).toBeNull();
    expect(result.current.error).toBe('');
  });
});

describe('useGLMarkerArrival — fermer la fenêtre de la case (plateau du prof)', () => {
  const MARKER = { id: 10, label: 'Quiz', event_type: 'question', event_config: { version: 1 } };
  const monter = () =>
    renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, position_marker_id: null }],
        markers: [MARKER],
        gameId: 9,
        watchTeamId: 1,
      }),
    );

  test('question présentée, sans réponse : la route de fermeture reçoit le repère et l’équipe', async () => {
    const { result } = monter();
    await act(async () => {
      await result.current.presentAtMarker(MARKER, { teamId: 1, force: true, skipFocus: true });
    });
    expect(result.current.popover?.questionCode).toBe('QCM0001');
    act(() => {
      result.current.closePopover();
    });
    expect(result.current.popover).toBeNull();
    expect(appelsFermer()).toEqual([
      [FERMER, 'POST', { markerId: 10, teamId: 1, questionCode: 'QCM0001' }],
    ]);
  });

  test('question déjà répondue, ou aucune fenêtre : aucun appel', async () => {
    const { result } = monter();
    act(() => {
      result.current.closePopover();
    });
    expect(appelsFermer()).toEqual([]);
    await act(async () => {
      await result.current.presentAtMarker(MARKER, { teamId: 1, force: true, skipFocus: true });
    });
    act(() => {
      result.current.setResult({ correct: true });
    });
    act(() => {
      result.current.closeQuestionPopover();
    });
    expect(appelsFermer()).toEqual([]);
  });
});

describe('useGlQuestionDeCase — la carte se déroule et se renroule (`enScene`)', () => {
  test('datée quand on la demande, jamais quand on la reprend ; le retour vient une fois roulée', async () => {
    const anims = brancherLesAnimations();
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useGlQuestionDeCase({ gameId: 9, enScene: true }));
      await act(async () => {
        await result.current.presenter(3, { reprendre: true });
      });
      expect(result.current.question.ouverteAt).toBeUndefined();
      await act(async () => {
        await result.current.presenter(3);
      });
      expect(result.current.question.ouverteAt).toBe(Date.now());
      vi.mocked(repondreSansPerte).mockResolvedValue({ feedback: 'Pas encore.' });
      await act(async () => {
        await result.current.repondre(0);
      });
      expect(result.current.question).toMatchObject({ ferme: true });
      expect(result.current.feedback).toBe('');
      act(() => vi.advanceTimersByTime(PARCHEMIN_FERME_MS));
      expect(result.current.question).toBeNull();
      expect(result.current.feedback).toBe('Pas encore.');
      // Le tour change pendant qu'elle se renroule : son retour n'a plus cours.
      await act(async () => {
        await result.current.presenter(3);
      });
      await act(async () => {
        await result.current.repondre(0);
      });
      act(() => result.current.oublier());
      act(() => vi.advanceTimersByTime(PARCHEMIN_FERME_MS * 2));
      expect(result.current.question).toBeNull();
      expect(result.current.feedback).toBe('');
    } finally {
      vi.useRealTimers();
      anims.debrancher();
    }
  });
});
