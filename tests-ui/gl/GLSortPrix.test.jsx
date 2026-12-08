import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLSortPrix, prixDuSort } from '../../src/gl/components/GLSortPrix.jsx';

/**
 * `DEC-115` (lot compte-2) : en « Tenir à deux », l'écran dit le prix d'un sort par `cout` et la
 * gemme unique (`GLGemme`), jamais par l'ancien texte `cout_total_eq` ; un sort à pas libre se
 * paie à la case.
 */

// Progression telle que `game.chapter_spells` la sert (et telle que la prod la portait le
// 08/12/2026 : `cout_total_eq` resté à « 1 gemme »).
const PROGRESSION = {
  spell_code: 'SL002',
  nom: 'Progression',
  tenir_v2: true,
  cout: 2,
  cout_total_eq: '1 gemme',
  effet_public: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
};

const aplati = (el) => el.textContent.replace(/\s+/g, ' ').trim();

describe('prixDuSort', () => {
  test('Progression : 2 gemmes par case, jamais « 1 gemme »', () => {
    expect(prixDuSort(PROGRESSION)).toEqual({ parCase: 2 });
  });

  test('un sort « Tenir » à prix fixe : `cout`, pas `cout_total_eq`', () => {
    expect(
      prixDuSort({ tenir_v2: true, cout: 3, cout_total_eq: '1 gemme', cout_gemmes: 1 }),
    ).toEqual({ gemmes: 3 });
    // `tenir_v2` tel que la base le sert (0 ou 1).
    expect(prixDuSort({ tenir_v2: 1, cout: 4 })).toEqual({ gemmes: 4 });
  });

  test('un déplacement à valeurs fixes n’est pas « par case »', () => {
    expect(
      prixDuSort({ tenir_v2: true, cout: 2, effet_public: { type: 'move_delta', choix: [-1, 1] } }),
    ).toEqual({ gemmes: 2 });
  });

  test('un sort servi par `…/tenir/sorts` : `coutParCase`, sort offert, prix nul', () => {
    expect(prixDuSort({ cout: 2, coutParCase: 2 }, { tenir: true })).toEqual({ parCase: 2 });
    expect(prixDuSort({ cout: 0, offerte: true }, { tenir: true })).toBeNull();
    expect(prixDuSort({ cout: 0 }, { tenir: true })).toBeNull();
    expect(prixDuSort({ cout: 8 }, { tenir: true })).toEqual({ gemmes: 8 });
  });

  test('ancien grimoire (hors « Tenir ») : le texte libre, sinon gemmes et cœurs', () => {
    expect(prixDuSort({ cout_total_eq: ' 2 gemmes ou 1 cœur ' })).toEqual({
      texte: '2 gemmes ou 1 cœur',
    });
    expect(prixDuSort({ cout_gemmes: 2, cout_coeurs: 1 })).toEqual({ gemmes: 2, coeurs: 1 });
    expect(prixDuSort({ cout_gemmes: 0, cout_coeurs: 0 })).toBeNull();
    expect(prixDuSort(null)).toBeNull();
  });
});

describe('GLSortPrix', () => {
  test('Progression : « 2 » + la gemme + « par case »', () => {
    render(<GLSortPrix sort={PROGRESSION} />);
    const prix = screen.getByTestId('gl-sort-prix');
    expect(prix.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(aplati(prix)).toMatch(/^2 .*par case$/);
    expect(prix.textContent).toContain('gemmes');
    expect(prix.textContent).not.toMatch(/1 gemme/);
  });

  test('prix fixe : « 3 » + la gemme, nommée pour les lecteurs d’écran', () => {
    render(<GLSortPrix sort={{ tenir_v2: true, cout: 3 }} />);
    const prix = screen.getByTestId('gl-sort-prix');
    expect(prix.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(prix.querySelector('.gl-visually-hidden')).toHaveTextContent('gemmes');
    expect(prix.textContent).not.toMatch(/par case/);
  });

  test('une gemme : singulier', () => {
    render(<GLSortPrix sort={{ tenir_v2: true, cout: 1 }} />);
    const dit = screen.getByTestId('gl-sort-prix').querySelector('.gl-visually-hidden');
    expect(dit.textContent).toBe(' gemme');
  });

  test('sans prix : rien', () => {
    const { container } = render(<GLSortPrix sort={{ tenir_v2: true, cout: 0 }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
