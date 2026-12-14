import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  GLProjectionPagesEnAttente,
  TITRE_PAGES_EN_ATTENTE,
} from '../../src/gl/components/tenir/projection/GLProjectionPagesEnAttente.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Relecture de la vague 1 (plan « le tour au tableau », 14/12/2026) — sous les pages de la
 * caravane, les pages trouvées par un peuple que l'autre peut faire tenir : le mot du jeu
 * (« tenir »), jamais « lecteur ».
 */
describe('GLProjectionPagesEnAttente', () => {
  test('titre « Pages à faire tenir » ; une ligne par page, le peuple qui la fait tenir', () => {
    render(
      <GLProjectionPagesEnAttente
        carnet={{
          pages: [
            { titre: 'La source', etat: 'trouvee', trouveePar: { type: 'gnome' } },
            { titre: 'Le gué', etat: 'trouvee', trouveePar: { type: 'unicorn' } },
          ],
        }}
      />,
    );
    expect(TITRE_PAGES_EN_ATTENTE).toBe('Pages à faire tenir');
    expect(screen.getByRole('heading')).toHaveTextContent('Pages à faire tenir');
    const lignes = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(lignes).toEqual([
      'La source : une équipe des Licornes peut la faire tenir.',
      'Le gué : une équipe des Gnomes peut la faire tenir.',
    ]);
    const bloc = screen.getByTestId('gl-projection-pages-en-attente').textContent;
    expect(bloc).not.toMatch(/lecteur|lire/i);
    expect(findForbiddenString(bloc)).toBeNull();
  });

  test('aucune page en attente : rien', () => {
    const { container } = render(
      <GLProjectionPagesEnAttente
        carnet={{ pages: [{ titre: 'La source', etat: 'tenue', trouveePar: { type: 'gnome' } }] }}
      />,
    );
    expect(container.textContent).toBe('');
  });
});
