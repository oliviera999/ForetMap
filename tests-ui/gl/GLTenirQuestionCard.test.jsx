import { describe, test, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GLTenirQuestionCard } from '../../src/gl/components/tenir/GLTenirQuestionCard.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import { typographieInsecable } from '../../src/gl/utils/glGuillemets.js';

/**
 * Choix de réponse en boutons (DEC-110, audit A6) : une ligne pleine largeur par choix, qui se
 * touche partout, état choisi contrasté, groupe radio nommé par l'énoncé ; après le délai de
 * débat, « Choisissez une réponse. » tant que rien n'est choisi.
 */
const QUESTION = {
  questionCode: 'QCM0001',
  presentationToken: 'p1',
  question: 'Qui mange les graines du baobab ?',
  choices: [
    { id: 'a', text: 'Le calao' },
    {
      id: 'b',
      text: 'Un très long choix de réponse qui doit se lire en entier, sur plusieurs lignes, sans jamais être coupé',
    },
    { id: 'c', text: 'Le vent seul' },
  ],
};

describe('GLTenirQuestionCard — les choix de réponse en boutons', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  test('un groupe radio nommé par l’énoncé ; un choix par ligne, texte entier', () => {
    render(<GLTenirQuestionCard question={QUESTION} onAnswer={vi.fn()} />);
    const groupe = screen.getByRole('radiogroup', {
      name: typographieInsecable(QUESTION.question),
    });
    const choix = within(groupe).getAllByRole('radio');
    expect(choix).toHaveLength(3);
    expect(within(groupe).getByRole('radio', { name: QUESTION.choices[1].text })).toBeTruthy();
    // Chaque ligne est la cible tactile entière (le libellé porte le bouton radio).
    for (const ligne of screen.getAllByTestId('gl-tenir-choix')) {
      expect(ligne.tagName).toBe('LABEL');
      expect(ligne).toHaveClass('gl-tenir-question__ligne');
      expect(ligne.querySelector('input[type="radio"]')).not.toBeNull();
    }
    expect(screen.getAllByTestId('gl-tenir-choix')[1]).toHaveTextContent(QUESTION.choices[1].text);
  });

  test('toucher le texte choisit ; l’état choisi se voit ; la réponse part avec « Valider »', () => {
    const onAnswer = vi.fn();
    render(<GLTenirQuestionCard question={QUESTION} submitLabel="Valider" onAnswer={onAnswer} />);
    const valider = screen.getByRole('button', { name: 'Valider' });
    expect(valider).toBeDisabled();
    fireEvent.click(screen.getByText('Le vent seul'));
    const radio = screen.getByRole('radio', { name: 'Le vent seul' });
    expect(radio).toBeChecked();
    const lignes = screen.getAllByTestId('gl-tenir-choix');
    expect(lignes[2]).toHaveClass('is-choisi');
    expect(lignes[2]).toHaveAttribute('data-choisi', 'true');
    expect(lignes[0]).not.toHaveClass('is-choisi');
    // Un autre choix remplace le premier.
    fireEvent.click(screen.getByText('Le calao'));
    expect(screen.getByRole('radio', { name: 'Le calao' })).toBeChecked();
    expect(lignes[2]).not.toHaveClass('is-choisi');
    expect(valider).not.toBeDisabled();
    fireEvent.click(valider);
    expect(onAnswer).toHaveBeenCalledWith('a');
  });

  test('décompte inchangé ; ensuite, sous « Valider » grisé : « Choisissez une réponse. »', () => {
    vi.useFakeTimers();
    render(
      <GLTenirQuestionCard
        question={QUESTION}
        submitLabel="Valider"
        delaiSecondes={8}
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByTestId('gl-tenir-debat')).toHaveTextContent(
      'Mettez-vous d’accord : le bouton s’allume dans 8 s.',
    );
    expect(screen.queryByTestId('gl-tenir-choisir')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(screen.queryByTestId('gl-tenir-debat')).toBeNull();
    const valider = screen.getByRole('button', { name: 'Valider' });
    expect(valider).toBeDisabled();
    const consigne = screen.getByTestId('gl-tenir-choisir');
    expect(consigne).toHaveTextContent('Choisissez une réponse.');
    expect(findForbiddenString(consigne.textContent)).toBeNull();
    // Sous le bouton.
    expect(
      valider.compareDocumentPosition(consigne) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Un choix fait : la consigne s'efface, le bouton s'allume.
    fireEvent.click(screen.getByText('Le calao'));
    expect(screen.queryByTestId('gl-tenir-choisir')).toBeNull();
    expect(valider).not.toBeDisabled();
  });

  test('lecture : après un « pas encore », la réponse donnée se relit au-dessus du retour', () => {
    const { rerender } = render(<GLTenirQuestionCard question={QUESTION} onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByText('Le vent seul'));
    fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
    expect(screen.queryByTestId('gl-tenir-reponse-donnee')).toBeNull();
    rerender(
      <GLTenirQuestionCard
        question={QUESTION}
        feedback="Pas encore… Relisez."
        onAnswer={vi.fn()}
      />,
    );
    const donnee = screen.getByTestId('gl-tenir-reponse-donnee');
    // La question est encore là : seule la réponse est rappelée.
    expect(donnee).toHaveTextContent(/^Votre réponse\s: Le vent seul$/);
    expect(findForbiddenString(donnee.textContent)).toBeNull();
    // Une autre question a pris sa place : l'énoncé d'avant revient avec la réponse.
    rerender(
      <GLTenirQuestionCard
        question={{ ...QUESTION, questionCode: 'QCM0002', question: 'Et la nuit ?' }}
        feedback="Pas encore… Relisez."
        onAnswer={vi.fn()}
      />,
    );
    expect(donnee).toHaveTextContent(QUESTION.question);
  });

  test('pendant le décompte, rien de plus que lui ; carte occupée : ni consigne, ni choix possible', () => {
    render(<GLTenirQuestionCard question={QUESTION} disabled onAnswer={vi.fn()} />);
    expect(screen.queryByTestId('gl-tenir-choisir')).toBeNull();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
  });
});

describe('GLTenirQuestionCard — la sortie (DEC-163)', () => {
  afterEach(() => cleanup());

  test('sans onClose : aucune sortie, la question reste due', () => {
    render(<GLTenirQuestionCard question={QUESTION} onAnswer={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Fermer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plus tard' })).toBeNull();
  });

  test('au poste du prof : « Plus tard »', () => {
    const onClose = vi.fn();
    render(
      <GLTenirQuestionCard
        question={QUESTION}
        onAnswer={() => {}}
        onClose={onClose}
        closeLabel="Plus tard"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
    expect(onClose).toHaveBeenCalled();
  });
});
