import { describe, test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GLProjectionCasesAVenir } from '../../src/gl/components/tenir/projection/GLProjectionCasesAVenir.jsx';
import { tenirCaseEffetSummary } from '../../src/shared/glTenirCaseEffetCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot L4b (D4) — la légende des cases dans les cases à venir de l'équipe active, avant son jet :
 * pictogramme ou symbole gravé, libellé, effet du noyau en une ligne.
 */
const MARKERS = [
  { id: 1, label: 'Départ', event_type: 'start', order_index: 0 },
  { id: 2, label: 'Brume du col', event_type: 'souffle', order_index: 1 },
  { id: 3, label: 'Fils de la forêt', event_type: 'trame', order_index: 2 },
  { id: 4, label: 'Clairière', event_type: 'step', order_index: 3 },
  { id: 5, label: 'La question du gué', event_type: 'question', order_index: 4 },
];
const LICORNES = {
  id: 3,
  name: 'Licornes A',
  type: 'unicorn',
  hasRolledDiceThisRound: false,
  casesAVenir: [
    { index: 1, label: 'Brume du col', eventType: 'souffle', tonalite: 'souffle' },
    { index: 2, label: 'Fils de la forêt', eventType: 'trame', tonalite: 'trame' },
    { index: 3, label: 'Clairière', eventType: 'step', tonalite: null },
    { index: 4, label: 'La question du gué', eventType: 'question', tonalite: null },
  ],
};
const ROUND = { number: 2, phase: 'jeu', equipeActiveId: 3 };

describe('GLProjectionCasesAVenir', () => {
  test('avant le jet : les cases à effet ou à symbole, leur effet du noyau ; jamais une simple étape (projection-4)', () => {
    render(<GLProjectionCasesAVenir round={ROUND} teams={[LICORNES]} markers={MARKERS} />);
    const bloc = screen.getByTestId('gl-projection-cases-a-venir');
    expect(within(bloc).getByRole('heading').textContent).toBe('Les cases à venir · Licornes A');
    const lignes = within(bloc).getAllByRole('listitem');
    // « Clairière », simple étape sans effet : pas de ligne.
    expect(lignes).toHaveLength(3);
    expect(bloc.textContent).not.toContain('Clairière');
    expect(lignes[0].textContent).toContain('Brume du col');
    expect(lignes[0].textContent).toContain(tenirCaseEffetSummary(MARKERS[1], 'unicorn'));
    expect(lignes[1].textContent).toContain(tenirCaseEffetSummary(MARKERS[2], 'unicorn'));
    // Une case à symbole sans effet : une seule ligne.
    expect(lignes[2].textContent).toContain('La question du gué');
    expect(within(lignes[2]).queryByTestId('gl-projection-case-effet')).toBeNull();
    // Numéro humain (rang + 1), pictogramme sans table de jeu.
    expect(lignes[0].textContent).toMatch(/^2/);
    expect(bloc.querySelector('.gl-symbole-grave')).toBeNull();
    expect(findForbiddenString(bloc.textContent)).toBe(null);
  });

  test('table de jeu : le symbole gravé du plateau', () => {
    render(<GLProjectionCasesAVenir round={ROUND} teams={[LICORNES]} markers={MARKERS} table />);
    const symboles = [
      ...screen.getByTestId('gl-projection-cases-a-venir').querySelectorAll('.gl-symbole-grave'),
    ].map((s) => s.getAttribute('data-symbole'));
    expect(symboles).toEqual(['GL_symbole_souffle', 'GL_symbole_trame', 'GL_symbole_question']);
  });

  test('cinq cases au plus', () => {
    const casesAVenir = Array.from({ length: 8 }, (_, i) => ({
      index: 1,
      label: `Brume ${i + 1}`,
      eventType: 'souffle',
      tonalite: 'souffle',
    }));
    render(
      <GLProjectionCasesAVenir
        round={ROUND}
        teams={[{ ...LICORNES, casesAVenir }]}
        markers={MARKERS}
      />,
    );
    expect(
      within(screen.getByTestId('gl-projection-cases-a-venir')).getAllByRole('listitem'),
    ).toHaveLength(5);
  });

  test('après le jet, hors jeu ou sans équipe active : rien', () => {
    const { container, rerender } = render(
      <GLProjectionCasesAVenir
        round={ROUND}
        teams={[{ ...LICORNES, hasRolledDiceThisRound: true }]}
        markers={MARKERS}
      />,
    );
    expect(container.innerHTML).toBe('');
    rerender(
      <GLProjectionCasesAVenir
        round={{ ...ROUND, phase: 'souffle' }}
        teams={[LICORNES]}
        markers={MARKERS}
      />,
    );
    expect(container.innerHTML).toBe('');
    rerender(
      <GLProjectionCasesAVenir
        round={{ ...ROUND, equipeActiveId: null }}
        teams={[LICORNES]}
        markers={MARKERS}
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});
