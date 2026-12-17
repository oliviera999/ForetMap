import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GLPageTexte, texteDePagePourMarkdown } from '../../src/gl/components/GLPageTexte.jsx';
import { GLCarnetClasseView } from '../../src/gl/components/tenir/GLCarnetClasseView.jsx';
import { GLSeuilLettre } from '../../src/gl/components/GLSeuilPagesVoyageur.jsx';
import { GLPeripetieOverlay } from '../../src/gl/components/tenir/GLPeripetieOverlay.jsx';

/**
 * `DEC-116` (chantier G&L « interface joueurs », lot textes-1) : le texte d'une page se rend en
 * Markdown — italique, gras, paragraphes —, sans astérisque visible, sans lien, sans image,
 * sans HTML brut. La projection est couverte dans `GLProjectionView.test.jsx`.
 */

const PAGE_MD = 'Un *mot* et **deux**.';

function attendMarkdown(racine) {
  expect(racine.textContent).toContain('Un mot et deux.');
  expect(racine.textContent).not.toContain('*');
  expect(racine.querySelector('em')?.textContent).toBe('mot');
  expect(racine.querySelector('strong')?.textContent).toBe('deux');
}

describe('GLPageTexte', () => {
  test('italique, gras et paragraphes ; rien sans texte', () => {
    const { container, rerender } = render(
      <GLPageTexte texte={'Un *mot* et **deux**.\n\nSuite.'} />,
    );
    attendMarkdown(container);
    expect(container.querySelectorAll('p')).toHaveLength(2);
    rerender(<GLPageTexte texte="   " />);
    expect(container.innerHTML).toBe('');
  });

  test('aucun lien, aucune image, aucun HTML brut', () => {
    const { container } = render(
      <GLPageTexte
        texte={
          'Voir [la mare](https://exemple.org) et ![un héron](/img/heron.png). <a href="/x">ici</a> <img src="/y.png"> fin'
        }
      />,
    );
    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('Voir la mare et un héron. ici  fin');
  });

  test('texteDePagePourMarkdown garde le texte ordinaire intact', () => {
    expect(texteDePagePourMarkdown('3 < 5 et *vrai*')).toBe('3 < 5 et *vrai*');
    expect(texteDePagePourMarkdown(null)).toBe('');
  });
});

describe('le texte des pages en Markdown, partout où un élève le lit', () => {
  // Le carnet et la péripétie chargent le rendu à la demande (lot allege-2) : le texte se lit
  // tout de suite, la mise en forme arrive avec le morceau.
  test('carnet de la caravane : la page ouverte', async () => {
    const chasse = {
      carnet: { total: 1, tenues: 0, trouvees: 1, pages: [] },
      busy: false,
      error: '',
      page: {
        zoneKey: 'z2',
        etat: 'trouvee',
        peutTenir: false,
        palissementPct: 0,
        feuillet: { titre: 'La page du ruisseau', texte: PAGE_MD },
      },
      ouvrir: vi.fn(),
      tenir: vi.fn(),
      closePage: vi.fn(),
    };
    render(<GLCarnetClasseView chasse={chasse} />);
    expect(screen.getByTestId('gl-carnet-page-ouverte').textContent).toContain('Un mot et deux.');
    await waitFor(() => attendMarkdown(screen.getByTestId('gl-carnet-page-ouverte')));
  });

  test('« Ma Lettre » : le texte de l’amorce choisie', () => {
    const { container } = render(
      <GLSeuilLettre
        lettre={{
          id: 4,
          statut: 'a_ecrire',
          amorces: [{ code: 'vu', titre: 'Ce que j’ai vu', texte: PAGE_MD }],
        }}
        onEcrire={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText('Ce que j’ai vu'));
    attendMarkdown(container.querySelector('.gl-seuil-spell__desc'));
  });

  test('péripétie', async () => {
    render(<GLPeripetieOverlay peripetie={{ id: 'per-1', texte: PAGE_MD }} onPasser={vi.fn()} />);
    await waitFor(() => attendMarkdown(screen.getByRole('dialog')));
  });
});
