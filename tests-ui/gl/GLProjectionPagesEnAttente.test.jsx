import { describe, test, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
    expect(lignes).toEqual(['La source attend les Licornes', 'Le gué attend les Gnomes']);
    const bloc = screen.getByTestId('gl-projection-pages-en-attente').textContent;
    expect(bloc).not.toMatch(/lecteur|lire/i);
    expect(findForbiddenString(bloc)).toBeNull();
  });

  test('lecture seule, quatre pages et plus : les titres à la suite, par peuple qui les attend', () => {
    const page = (titre, type) => ({ titre, etat: 'trouvee', trouveePar: { type } });
    render(
      <GLProjectionPagesEnAttente
        carnet={{
          pages: [
            page('La source', 'unicorn'),
            page('Le gué', 'gnome'),
            page('La mare', 'unicorn'),
            page('Le vent', 'unicorn'),
          ],
        }}
      />,
    );
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Attendent les Gnomes : La source · La mare · Le vent',
      'Attend les Licornes : Le gué',
    ]);
  });

  test('aucune page en attente : rien', () => {
    const { container } = render(
      <GLProjectionPagesEnAttente
        carnet={{ pages: [{ titre: 'La source', etat: 'tenue', trouveePar: { type: 'gnome' } }] }}
      />,
    );
    expect(container.textContent).toBe('');
  });

  describe('au tableau, projection pilotée (projection-3)', () => {
    const carnet = {
      pages: [
        {
          zoneKey: 'cz-1',
          titre: 'La source',
          etat: 'trouvee',
          trouveePar: { id: 1, type: 'gnome' },
        },
      ],
    };
    const teams = [
      { id: 1, name: 'Gnomes A', type: 'gnome' },
      { id: 2, name: 'Licornes A', type: 'unicorn' },
      { id: 3, name: 'Gnomes B', type: 'gnome' },
      { id: 4, name: 'Licornes B', type: 'unicorn' },
    ];

    test('sans pilotage : rien ne se touche', () => {
      render(<GLProjectionPagesEnAttente carnet={carnet} />);
      expect(screen.queryByRole('button')).toBeNull();
    });

    test('la page se touche ; « Quelle équipe la lit ? » ne propose que l’autre peuple', () => {
      const onLire = vi.fn();
      render(<GLProjectionPagesEnAttente carnet={carnet} lecture={{ teams, onLire }} />);
      expect(screen.queryByText('Quelle équipe la lit ?')).toBeNull();
      fireEvent.click(screen.getByTestId('gl-projection-page-a-lire'));
      const choix = screen.getByTestId('gl-projection-lecteurs');
      expect(choix).toHaveTextContent('Quelle équipe la lit ?');
      const noms = within(choix)
        .getAllByRole('button')
        .map((b) => b.textContent);
      expect(noms).toEqual(['Licornes A', 'Licornes B']);
      fireEvent.click(within(choix).getByRole('button', { name: 'Licornes B' }));
      expect(onLire).toHaveBeenCalledWith('cz-1', { id: 4, name: 'Licornes B' });
      expect(screen.queryByTestId('gl-projection-lecteurs')).toBeNull();
      expect(
        findForbiddenString(screen.getByTestId('gl-projection-pages-en-attente').textContent),
      ).toBeNull();
    });

    test('une page touchée garde la bande pour elle : les autres reviennent au retour', () => {
      const deux = {
        pages: [
          ...carnet.pages,
          { zoneKey: 'cz-2', titre: 'Le gué', etat: 'trouvee', trouveePar: { type: 'unicorn' } },
        ],
      };
      render(<GLProjectionPagesEnAttente carnet={deux} lecture={{ teams, onLire: vi.fn() }} />);
      fireEvent.click(screen.getAllByTestId('gl-projection-page-a-lire')[0]);
      expect(screen.getAllByTestId('gl-projection-page-a-lire')).toHaveLength(1);
      fireEvent.click(screen.getByTestId('gl-projection-page-a-lire'));
      expect(screen.getAllByTestId('gl-projection-page-a-lire')).toHaveLength(2);
    });

    test('« Lire une page » : les titres que l’équipe active peut lire ; un toucher ouvre, sans choisir l’équipe', () => {
      const deux = {
        pages: [
          ...carnet.pages,
          { zoneKey: 'cz-2', titre: 'Le gué', etat: 'trouvee', trouveePar: { type: 'unicorn' } },
        ],
      };
      const onLire = vi.fn();
      const pour = { id: 4, name: 'Licornes B', type: 'unicorn' };
      render(<GLProjectionPagesEnAttente carnet={deux} lecture={{ teams, onLire, pour }} />);
      expect(screen.getByRole('heading').textContent).toBe('Quelle page lisez-vous ?');
      const pages = screen.getAllByTestId('gl-projection-page-a-lire');
      expect(pages).toHaveLength(1);
      fireEvent.click(pages[0]);
      expect(onLire).toHaveBeenCalledWith('cz-1', pour);
      expect(screen.queryByTestId('gl-projection-lecteurs')).toBeNull();
    });

    test('retoucher la page referme le choix', () => {
      render(<GLProjectionPagesEnAttente carnet={carnet} lecture={{ teams, onLire: vi.fn() }} />);
      const page = screen.getByTestId('gl-projection-page-a-lire');
      fireEvent.click(page);
      expect(page).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(page);
      expect(screen.queryByTestId('gl-projection-lecteurs')).toBeNull();
    });
  });
});
