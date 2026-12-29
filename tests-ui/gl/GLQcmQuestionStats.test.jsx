import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGLMock(...args) }));

import { GLQcmQuestionStats } from '../../src/gl/components/admin/GLQcmQuestionStats.jsx';

const AUCUN = { reussite_faible: false, attracteur: false, discrimination_negative: false };
const SUSPECTE = {
  question_code: 'Q0001',
  question: 'Que mange le fennec ?',
  attempts: 12,
  assez_de_reponses: true,
  success_rate: 0.25,
  suspect: true,
  signaux: { ...AUCUN, reussite_faible: true, attracteur: true },
  choix_connus: 10,
  repartition: [
    { lettre: 'A', texte: 'Des insectes', effectif: 3, pourcentage: 30, correcte: true },
    { lettre: 'B', texte: 'Du sable', effectif: 7, pourcentage: 70, correcte: false },
  ],
  attracteurs: ['B'],
  distracteurs_morts: [],
};
const RARE = {
  question_code: 'Q0002',
  question: 'Où dort le suricate ?',
  attempts: 2,
  assez_de_reponses: false,
  success_rate: null,
  suspect: false,
  signaux: AUCUN,
  choix_connus: 0,
  repartition: [],
  attracteurs: [],
  distracteurs_morts: [],
};

function monter(payload) {
  apiGLMock.mockResolvedValue(payload);
  return render(<GLQcmQuestionStats adminBasePath="/api/gl/admin/qcm" sectionId="t" />);
}

beforeEach(() => {
  window.localStorage.clear();
  apiGLMock.mockReset();
});

describe('GLQcmQuestionStats', () => {
  test('question à relire : taux, répartition et raison en toutes lettres', async () => {
    monter({
      stats: [SUSPECTE, RARE],
      questions_repondues: 2,
      questions_a_relire: 1,
      min_attempts_for_flag: 5,
    });
    const ligne = (await screen.findByText('Q0001')).closest('tr');
    expect(apiGLMock).toHaveBeenCalledWith('/api/gl/admin/qcm/question-stats');
    expect(ligne).toHaveTextContent('25 %');
    expect(ligne).toHaveTextContent('A. Des insectes : 30 % (3) — bonne réponse');
    expect(ligne).toHaveTextContent('B. Du sable : 70 % (7) — attire plus que la bonne réponse');
    expect(ligne).toHaveTextContent(
      'À relire : Rarement réussie ; Un choix attire plus que la bonne réponse',
    );
    expect(ligne).toHaveTextContent('Sur 10 réponses');
    expect(screen.getByText(/Questions à relire : 1/)).toBeInTheDocument();
    const rare = screen.getByText('Q0002').closest('tr');
    expect(
      within(rare).getByText('Trop peu de réponses pour juger (il en faut 5).'),
    ).toBeInTheDocument();
  });

  test('aucune question au seuil : l’écran dit qu’il est trop tôt', async () => {
    monter({ stats: [RARE], questions_repondues: 1, min_attempts_for_flag: 5 });
    expect(await screen.findByText(/Trop tôt pour juger/)).toBeInTheDocument();
  });

  test('aucune réponse, puis « Actualiser »', async () => {
    monter({ stats: [] });
    expect(
      await screen.findByText('Aucune réponse enregistrée pour l’instant.'),
    ).toBeInTheDocument();
    apiGLMock.mockRejectedValueOnce(new Error('Réseau coupé'));
    fireEvent.click(screen.getByText('Actualiser'));
    expect(await screen.findByText('Réseau coupé')).toBeInTheDocument();
    expect(apiGLMock).toHaveBeenCalledTimes(2);
  });
});
