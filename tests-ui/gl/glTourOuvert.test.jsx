import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useDeclarerTourOuvert, useTourOuvert } from '../../src/gl/utils/glTourOuvert.js';

function Declare({ round }) {
  useDeclarerTourOuvert(round);
  return null;
}
function Sortie() {
  return <p>{useTourOuvert() ? 'Revenir au jeu' : 'Fermer'}</p>;
}
const ecran = (round) => (
  <>
    <Declare round={round} />
    <Sortie />
  </>
);

describe('glTourOuvert — un tour est-il ouvert ? (DEC-163)', () => {
  test('ouvert pendant les phases du tour, fermé au clos et sans tour', () => {
    const { rerender } = render(ecran(null));
    expect(screen.getByText('Fermer')).toBeInTheDocument();
    for (const phase of ['ouverture', 'jeu', 'souffle']) {
      rerender(ecran({ phase }));
      expect(screen.getByText('Revenir au jeu')).toBeInTheDocument();
    }
    rerender(ecran({ phase: 'clos' }));
    expect(screen.getByText('Fermer')).toBeInTheDocument();
  });

  test('un écran démonté retire sa déclaration', () => {
    const { rerender } = render(
      <>
        <Declare round={{ phase: 'jeu' }} />
        <Sortie />
      </>,
    );
    expect(screen.getByText('Revenir au jeu')).toBeInTheDocument();
    rerender(
      <>
        {null}
        <Sortie />
      </>,
    );
    expect(screen.getByText('Fermer')).toBeInTheDocument();
  });
});
