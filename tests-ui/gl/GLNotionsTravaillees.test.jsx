import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLNotionsTravaillees } from '../../src/gl/components/mj/GLNotionsTravaillees.jsx';
import { GLQcmQuestionEditorPanel } from '../../src/gl/components/admin/GLQcmQuestionEditorPanel.jsx';

/** T17 — notions du programme : bilan de la partie (prof) et administration des QCM. */

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const ENV = {
  id: 'C3-ENV',
  niveau: 'cycle3',
  niveau_label: 'Cycle 3 (CM1–6e)',
  notion: 'Peuplement des milieux',
};
const VIV = {
  id: 'C4-VIV',
  niveau: 'cycle4',
  niveau_label: 'Cycle 4 (5e–3e)',
  notion: 'Relations entre êtres vivants',
};

beforeEach(() => {
  apiGlMock.mockReset();
});

describe('GLNotionsTravaillees', () => {
  test('ouvert : notions et nombre de questions, avec ce que le compte recouvre', async () => {
    apiGlMock.mockResolvedValue({
      questions: 5,
      sans_notion: 1,
      notions: [
        { ...ENV, questions: 3 },
        { ...VIV, questions: 1 },
      ],
    });
    render(<GLNotionsTravaillees gameId={7} ouvert />);
    const lignes = await screen.findAllByRole('listitem');
    expect(lignes.map((li) => li.textContent)).toEqual([
      'Peuplement des milieux (Cycle 3 (CM1–6e)) : 3 questions',
      'Relations entre êtres vivants (Cycle 4 (5e–3e)) : 1 question',
    ]);
    expect(screen.getByText(/5 questions de science posées dans la partie/)).toHaveTextContent(
      '1 question sans notion du programme.',
    );
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/notions-travaillees');
  });

  test('fermé : rien n’est demandé avant l’ouverture', async () => {
    apiGlMock.mockResolvedValue({ questions: 0, sans_notion: 0, notions: [] });
    render(<GLNotionsTravaillees gameId={7} />);
    expect(apiGlMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Ce que la partie a fait travailler'));
    expect(
      await screen.findByText('Aucune question de science posée dans cette partie.'),
    ).toBeInTheDocument();
    expect(apiGlMock).toHaveBeenCalledTimes(1);
  });

  test('erreur : dite au prof', async () => {
    apiGlMock.mockRejectedValue(new Error('Accès partie refusé'));
    render(<GLNotionsTravaillees gameId={7} ouvert />);
    expect(await screen.findByText('Accès partie refusé')).toBeInTheDocument();
  });
});

describe('Administration des QCM', () => {
  function poser(notions) {
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/admin/qcm/notions') return [{ ...ENV, questions: 12 }];
      if (path.startsWith('/api/gl/admin/qcm/questions?')) return { items: [] };
      if (path === '/api/gl/admin/qcm/questions/QF777') {
        return { question: { question_code: 'QF777', question: 'Quel animal ?', notions } };
      }
      return [];
    });
  }

  test('le filtre par notion part au serveur', async () => {
    poser([]);
    render(<GLQcmQuestionEditorPanel />);
    await screen.findByRole('option', { name: /Peuplement des milieux \(12\)/ });
    fireEvent.change(screen.getByLabelText('Notion du programme'), { target: { value: 'C3-ENV' } });
    await waitFor(() =>
      expect(apiGlMock.mock.calls.some(([path]) => path.includes('notionId=C3-ENV'))).toBe(true),
    );
  });

  test('la fiche affiche les notions de la question, ou dit qu’il n’y en a pas', async () => {
    poser([VIV]);
    const { unmount } = render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    expect(
      await screen.findByText('Relations entre êtres vivants (Cycle 4 (5e–3e))'),
    ).toBeInTheDocument();
    unmount();
    poser([]);
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    expect(await screen.findByText('Notions du programme : aucune.')).toBeInTheDocument();
  });
});
