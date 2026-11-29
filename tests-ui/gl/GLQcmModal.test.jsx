import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLQcmModal } from '../../src/gl/components/GLQcmModal.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

describe('GLQcmModal', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('affiche la question et soumet une réponse', async () => {
    const user = userEvent.setup();
    vi.mocked(apiGL).mockImplementation((url, method) => {
      if (String(url).includes('/present')) {
        return Promise.resolve({
          presentationToken: 'token-test',
          question: 'Le fennec vit où ?',
          choices: [
            { id: 0, text: 'Désert' },
            { id: 1, text: 'Banquise' },
          ],
          glossaryTerms: [],
        });
      }
      if (method === 'POST') {
        return Promise.resolve({ correct: true, feedback: 'Bonne réponse !', scoreDelta: 1 });
      }
      return Promise.resolve({ question_code: 'QCM0001' });
    });

    render(
      <GLQcmModal
        open
        marker={{ id: 5, label: 'Quiz test', event_type: 'quiz', qcm_question_code: 'QCM0001' }}
        biomeSlugs={['sahara']}
        gameId={42}
        onClose={vi.fn()}
        onAnswered={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Le fennec vit où/i)).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('Désert'));
    await user.click(screen.getByRole('button', { name: /C'est cette réponse !/i }));

    await waitFor(() => {
      expect(screen.getByText(/Bonne réponse/i)).toBeInTheDocument();
    });
  });

  // Décision I3 (lot ecrans-2) : pendant une question, rien n'est consultable. Les rangées de
  // puces (lore, science) ne sont pas rendues avant la réponse ; elles apparaissent avec le
  // retour, nourries par la présentation si le retour n'en porte pas.
  test('puces du glossaire : aucune avant la réponse, présentes avec le retour', async () => {
    const user = userEvent.setup();
    const onOpenGlossaryTerm = vi.fn();
    vi.mocked(apiGL).mockImplementation((url, method) => {
      if (String(url).includes('/present')) {
        return Promise.resolve({
          presentationToken: 'token-test',
          question: 'Le fennec vit où ?',
          choices: [
            { id: 0, text: 'Désert' },
            { id: 1, text: 'Banquise' },
          ],
          glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }],
          loreGlossaryTerms: [{ lore_code: 'LG001', terme: 'Le voile' }],
        });
      }
      if (method === 'POST') {
        return Promise.resolve({ correct: false, feedback: 'Pas encore : regarde le sable.' });
      }
      return Promise.resolve({ question_code: 'QCM0001' });
    });

    render(
      <GLQcmModal
        open
        marker={{ id: 5, label: 'Quiz test', event_type: 'quiz', qcm_question_code: 'QCM0001' }}
        biomeSlugs={['sahara']}
        gameId={42}
        onClose={vi.fn()}
        onAnswered={vi.fn()}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Le fennec vit où/i)).toBeInTheDocument());
    expect(document.querySelectorAll('.gl-glossary-chip')).toHaveLength(0);
    expect(screen.queryByText(/Glossaire (lore|scientifique)/)).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Banquise'));
    await user.click(screen.getByRole('button', { name: /C'est cette réponse !/i }));
    await waitFor(() => expect(screen.getByText('Termes liés :')).toBeInTheDocument());
    expect(screen.getByText('Termes lore liés :')).toBeInTheDocument();
    const puces = [...document.querySelectorAll('.gl-glossary-chip')].map((p) => p.textContent);
    expect(puces).toEqual(['Le voile', 'Biome']);
    await user.click(screen.getByRole('button', { name: 'Biome' }));
    expect(onOpenGlossaryTerm).toHaveBeenCalledWith('GL0001');
  });
});
