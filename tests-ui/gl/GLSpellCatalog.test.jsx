import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLSpellCatalog } from '../../src/gl/components/GLSpellCatalog.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

describe('GLSpellCatalog', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('affiche un hint si aucun sort lié au chapitre', () => {
    render(<GLSpellCatalog chapterSpells={[]} />);
    expect(screen.getByText(/Aucun sort n’est lié/i)).toBeInTheDocument();
  });

  test('affiche les sorts et appelle onOpenSpell au clic', async () => {
    const onOpenSpell = vi.fn();
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          spell_code: 'SL002',
          category_slug: 'mouvement',
          nom: 'Progression',
          emoji: '👣',
          cout_total_eq: '1 gemme',
          effet_court: 'Avance ou recule',
        },
      ],
    });
    render(
      <GLSpellCatalog
        chapterSpells={[{ spell_code: 'SL002', category_slug: 'mouvement', nom: 'Progression' }]}
        onOpenSpell={onOpenSpell}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText('Progression')).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir le sort Progression/i }));
    expect(onOpenSpell).toHaveBeenCalledWith('SL002');
  });

  // `DEC-115` (lot compte-2) : en « Tenir », le prix vient de `cout` (ligne du chapitre), et
  // Progression se paie à la case. La prod portait encore `cout_total_eq` = « 1 gemme ».
  test('Progression en « Tenir » : « 2 » + la gemme + « par case », jamais « 1 gemme »', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          spell_code: 'SL002',
          category_slug: 'mouvement',
          nom: 'Progression',
          emoji: '👣',
          cout_total_eq: '1 gemme',
          effet_court: 'Avancez ou reculez.',
        },
        {
          spell_code: 'SL039',
          category_slug: 'mouvement',
          nom: 'Bourrasque',
          cout_total_eq: null,
          cout_gemmes: 1,
        },
      ],
    });
    render(
      <GLSpellCatalog
        chapterSpells={[
          {
            spell_code: 'SL002',
            category_slug: 'mouvement',
            nom: 'Progression',
            tenir_v2: true,
            cout: 2,
            effet_public: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
          },
          {
            spell_code: 'SL039',
            category_slug: 'mouvement',
            nom: 'Bourrasque',
            tenir_v2: true,
            cout: 2,
            effet_public: { type: 'move_delta_cible' },
          },
        ]}
      />,
    );
    const aplati = (el) => el.textContent.replace(/\s+/g, ' ').trim();
    const progression = await screen.findByRole('button', { name: /Ouvrir le sort Progression/ });
    const prix = progression.querySelector('.gl-spell-tile__cost');
    expect(aplati(prix)).toMatch(/^2 .*par case$/);
    expect(prix.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(progression.textContent).not.toMatch(/1 gemme/);
    // Un sort à prix fixe : `cout` (2), pas l'ancien `cout_gemmes` (1).
    const bourrasque = screen.getByRole('button', { name: /Ouvrir le sort Bourrasque/ });
    const fixe = bourrasque.querySelector('.gl-spell-tile__cost');
    expect(aplati(fixe)).toMatch(/^2 /);
    expect(fixe.textContent).not.toMatch(/par case/);
  });

  test('hors « Tenir » : l’ancien texte de prix reste affiché', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          spell_code: 'SL900',
          category_slug: 'vie',
          nom: 'Soin',
          cout_total_eq: '2 gemmes ou 1 cœur',
        },
      ],
    });
    render(
      <GLSpellCatalog
        chapterSpells={[{ spell_code: 'SL900', category_slug: 'vie', nom: 'Soin' }]}
      />,
    );
    const soin = await screen.findByRole('button', { name: /Ouvrir le sort Soin/ });
    expect(soin.querySelector('.gl-spell-tile__cost')).toHaveTextContent('2 gemmes ou 1 cœur');
  });
});
