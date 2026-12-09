import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

// Motion réduit : la fermeture appelle onClose immédiatement (pas de timer d'animation).
vi.mock('../../src/shared/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => true,
}));

vi.mock('../../src/gl/utils/glSpellDetailCache.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchSpellDetail: vi.fn(),
  };
});

import { GLSpellPopover } from '../../src/gl/components/GLSpellPopover.jsx';
import { fetchSpellDetail, clearSpellDetailCache } from '../../src/gl/utils/glSpellDetailCache.js';

const SPELL_DETAIL = {
  spell: {
    spell_code: 'SCT01',
    nom: 'Bouclier magique',
    emoji: '🛡️',
    category_slug: 'vie',
    statut: 'actif',
    effet_court: 'Protège une équipe.',
    effet_detaille: 'Durée : un tour complet.',
  },
};

describe('GLSpellPopover', () => {
  beforeEach(() => {
    clearSpellDetailCache();
    vi.mocked(fetchSpellDetail).mockReset();
    vi.mocked(fetchSpellDetail).mockResolvedValue(SPELL_DETAIL);
  });

  test('expose un rôle dialog avec libellé accessible', async () => {
    render(<GLSpellPopover open spellCode="SCT01" onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Bouclier magique/i })).toBeInTheDocument();
    });
    const dialog = screen.getByRole('dialog', { name: /Bouclier magique/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  test('Échap ferme le popover (onClose appelé)', async () => {
    const onClose = vi.fn();
    render(<GLSpellPopover open spellCode="SCT01" onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Bouclier magique/i })).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("n'est pas rendu quand fermé", () => {
    render(<GLSpellPopover open={false} spellCode="SCT01" onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // `DEC-115` (lot compte-2) : la fiche ne sert que l'ancien `cout_total_eq` ; en « Tenir », le
  // prix vient de la ligne du chapitre.
  test('Progression en « Tenir » : « 2 » + la gemme + « par case », jamais « 1 gemme »', async () => {
    vi.mocked(fetchSpellDetail).mockResolvedValue({
      spell: {
        spell_code: 'SL002',
        nom: 'Progression',
        category_slug: 'mouvement',
        cout_total_eq: '1 gemme',
        effet_court: 'Avancez ou reculez.',
      },
    });
    render(
      <GLSpellPopover
        open
        spellCode="SL002"
        onClose={vi.fn()}
        chapterSpells={[
          {
            spell_code: 'SL002',
            tenir_v2: true,
            cout: 2,
            effet_public: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
          },
        ]}
      />,
    );
    const dialog = await screen.findByRole('dialog', { name: /Progression/ });
    const prix = dialog.querySelector('[data-testid="gl-sort-prix"]');
    expect(prix.textContent.replace(/\s+/g, ' ').trim()).toMatch(/^2 .*par case$/);
    expect(prix.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(dialog.textContent).not.toMatch(/1 gemme/);
  });

  test('hors « Tenir » : l’ancien texte de prix reste affiché', async () => {
    vi.mocked(fetchSpellDetail).mockResolvedValue({
      spell: { ...SPELL_DETAIL.spell, cout_total_eq: '2 gemmes ou 1 cœur' },
    });
    render(<GLSpellPopover open spellCode="SCT01" onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog', { name: /Bouclier magique/ });
    expect(dialog.querySelector('[data-testid="gl-sort-prix"]')).toHaveTextContent(
      '2 gemmes ou 1 cœur',
    );
  });
});
