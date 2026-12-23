// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

/**
 * Remédiation du quiz (espèces liées, après la réponse) : un confort. Si sa lecture échoue, la
 * réponse et son retour restent à l'écran, sans promesse rejetée (audit du 20/12/2026, B21).
 */

const apiMock = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/api', () => ({ api: apiMock }));

const quizApiMock = vi.hoisted(() => ({
  fetchQuizProgress: vi.fn(async () => ({ attempts: 1, correct: 1 })),
  drawQuizQuestion: vi.fn(async () => ({ question_code: 'QF0042' })),
  presentQuizQuestion: vi.fn(async (code) => ({
    questionCode: code,
    presentationToken: `jeton-${code}`,
    choices: [{ id: 0, text: 'Le trèfle' }],
    glossaryTerms: [{ glossary_code: `G-${code}`, terme: 'Azote' }],
  })),
  answerQuizQuestion: vi.fn(async () => ({ correct: true, feedback: 'Oui.', correctChoiceId: 0 })),
}));
vi.mock('../../src/services/quizApi', () => quizApiMock);

import { useQuizSession } from '../../src/hooks/useQuizSession.js';

const rejections = [];
const onRejection = (reason) => rejections.push(reason);

beforeEach(() => {
  rejections.length = 0;
  process.on('unhandledRejection', onRejection);
  apiMock.mockReset();
});

afterEach(() => {
  process.off('unhandledRejection', onRejection);
});

async function answer(result) {
  await waitFor(() => expect(result.current.presentation).toBeTruthy());
  act(() => result.current.setSelectedChoiceId(0));
  await act(async () => {
    await result.current.submitAnswer();
  });
}

describe('useQuizSession — remédiation en échec', () => {
  it('le retour de la réponse reste affiché, aucune promesse rejetée', async () => {
    apiMock.mockRejectedValue(new Error('Réseau indisponible'));
    const { result } = renderHook(() => useQuizSession({ initialQuestionCode: 'QF1' }));
    await answer(result);
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    // `unhandledRejection` part après la file des micro-tâches.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(rejections).toEqual([]);
    expect(result.current.showAnswer).toBe(true);
    expect(result.current.answerResult.feedback).toBe('Oui.');
    expect(result.current.remediationPlants).toEqual([]);
    expect(result.current.error).toBe('');
  });
});
