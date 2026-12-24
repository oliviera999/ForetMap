import { useState } from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLQcmPopover } from '../../src/gl/components/GLQcmPopover.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

function PopoverWithParentResult(props) {
  const [result, setResult] = useState(null);
  return (
    <GLQcmPopover
      {...props}
      result={result}
      onSubmitResult={(data) => {
        setResult(data);
        props.onSubmitResult?.(data);
      }}
    />
  );
}

describe('GLQcmPopover', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('affiche la question ancrée et valide une réponse', async () => {
    const user = userEvent.setup();
    const onSubmitResult = vi.fn();
    const feedbackText = 'Exact ! Les grandes oreilles du fennec dissipent la chaleur.';
    vi.mocked(apiGL).mockResolvedValue({ correct: true, feedback: feedbackText, scoreDelta: 1 });

    render(
      <PopoverWithParentResult
        open
        marker={{ id: 5, label: 'Repère quiz', x_pct: 40, y_pct: 55 }}
        gameId={42}
        teamId={7}
        questionCode="QCM0001"
        presentation={{
          presentationToken: 'token-test',
          question: 'Le fennec vit où ?',
          choices: [
            { id: 0, text: 'Désert' },
            { id: 1, text: 'Banquise' },
          ],
          glossaryTerms: [],
        }}
        onClose={vi.fn()}
        onSubmitResult={onSubmitResult}
      />,
    );

    expect(document.querySelector('.gl-qcm-popover-overlay')).toBeTruthy();
    expect(document.querySelector('.gl-qcm-popover')).toBeTruthy();
    expect(screen.getByText(/Le fennec vit où/i)).toBeInTheDocument();

    await user.click(screen.getByLabelText('Désert'));
    await user.click(screen.getByRole('button', { name: /C'est cette réponse !/i }));

    await waitFor(() => {
      expect(apiGL).toHaveBeenCalledWith(
        '/api/gl/games/42/qcm/answer',
        'POST',
        expect.objectContaining({ questionCode: 'QCM0001', teamId: 7 }),
      );
      expect(onSubmitResult).toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent(feedbackText);
    });

    expect(screen.queryByLabelText('Désert')).not.toBeInTheDocument();
  });

  test('le glossaire n’est pas consultable tant que le joueur n’a pas répondu', async () => {
    // Ce test vérifiait l'inverse : les termes de l'énoncé étaient cliquables. Sur
    // « Quel biome abrite le fennec ? », ouvrir « Biome » mène droit à la réponse — ce qui
    // devait aider à comprendre servait à deviner (cf. `quizGlossaryReveal`).
    const onOpenGlossaryTerm = vi.fn();

    render(
      <GLQcmPopover
        open
        marker={{ id: 1, label: 'Quiz' }}
        questionCode="QCM0001"
        presentation={{
          presentationToken: 'token-test',
          question: 'Quel biome abrite le fennec ?',
          choices: [
            { id: 0, text: 'Désert' },
            { id: 1, text: 'Banquise' },
          ],
          glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }],
        }}
        glossaryLinkItems={[{ glossary_code: 'GL0001', terme: 'Biome', variantes: '' }]}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        onClose={vi.fn()}
      />,
    );

    // L'énoncé reste affiché tel quel : on ne masque aucun mot, on retire seulement la
    // possibilité de l'ouvrir.
    expect(screen.getByText(/Quel biome abrite le fennec/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /biome/i })).not.toBeInTheDocument();
    expect(onOpenGlossaryTerm).not.toHaveBeenCalled();
  });

  // Décision I3 (lot ecrans-2) : pendant une question, rien n'est consultable. La rangée de
  // puces sous les choix n'est pas rendue ; elle apparaît avec le retour.
  test.each([
    ['biome', 'QCM0001', { glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }] }, {}],
    ['lore', 'LQCM0001', { loreGlossaryTerms: [{ lore_code: 'LG001', terme: 'Le voile' }] }, {}],
    [
      'biome, retour avec ses termes',
      'QCM0001',
      { glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }] },
      { glossaryTerms: [{ glossary_code: 'GL0002', terme: 'Désert' }] },
    ],
  ])(
    'puces du glossaire (%s) : aucune avant la réponse, présentes avec le retour',
    async (_cas, questionCode, termes, termesDuRetour) => {
      const user = userEvent.setup();
      const onOpenGlossaryTerm = vi.fn();
      const onOpenLoreTerm = vi.fn();
      vi.mocked(apiGL).mockResolvedValue({
        correct: false,
        feedback: 'Pas encore : regarde où il fait chaud.',
        ...termesDuRetour,
      });
      render(
        <PopoverWithParentResult
          open
          marker={{ id: 5, label: 'Repère quiz' }}
          gameId={42}
          questionCode={questionCode}
          presentation={{
            presentationToken: 'token-test',
            question: 'Le fennec vit où ?',
            choices: [
              { id: 0, text: 'Désert' },
              { id: 1, text: 'Banquise' },
            ],
            ...termes,
          }}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          onOpenLoreTerm={onOpenLoreTerm}
          onClose={vi.fn()}
        />,
      );
      expect(document.querySelectorAll('.gl-glossary-chip')).toHaveLength(0);
      expect(
        screen.queryByText(/Glossaire scientifique|Les mots de la nature|Lexique lore/),
      ).not.toBeInTheDocument();

      await user.click(screen.getByLabelText('Banquise'));
      await user.click(screen.getByRole('button', { name: /C'est cette réponse !/i }));
      await waitFor(() => expect(screen.getByText('Termes liés :')).toBeInTheDocument());
      const puces = [...document.querySelectorAll('.gl-glossary-chip')];
      const attendu =
        termesDuRetour.glossaryTerms || termes.glossaryTerms || termes.loreGlossaryTerms;
      expect(puces.map((p) => p.textContent)).toEqual(attendu.map((t) => t.terme));
      await user.click(puces[0]);
      expect(onOpenGlossaryTerm.mock.calls.length + onOpenLoreTerm.mock.calls.length).toBe(1);
    },
  );

  test('applique themeStyle sur le portail (hors .gl-app)', () => {
    render(
      <GLQcmPopover
        open
        marker={{ id: 1, label: 'Thème' }}
        themeStyle={{ '--gl-color-primary': '#b91c1c' }}
        presentation={{
          presentationToken: 't',
          question: 'Couleur thème ?',
          choices: [
            { id: 0, text: 'A' },
            { id: 1, text: 'B' },
          ],
        }}
        onClose={vi.fn()}
      />,
    );
    const overlay = document.querySelector('.gl-qcm-popover-overlay');
    expect(overlay?.style.getPropertyValue('--gl-color-primary')).toBe('#b91c1c');
  });
});
