import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlSession: () => null,
}));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { GLNatureView } from '../../src/gl/components/GLNatureView.jsx';

const gameState = {
  game: {
    id: 1,
    chapter_biomes: [{ slug: 'sahara', nom: 'Sahara' }],
    chapter_ecosystem_sections: [],
  },
};

describe('GLNatureView', () => {
  test('affiche les sous-onglets et bascule vers la biodiversité', async () => {
    const user = userEvent.setup();
    const onSubTabChange = vi.fn();

    render(
      <GLNatureView
        activeSubTab="ecosystemes"
        onSubTabChange={onSubTabChange}
        gameState={gameState}
        onOpenGlossaryTerm={() => {}}
      />,
    );

    expect(screen.getByRole('tablist', { name: 'La nature' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Les biomes/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Les biomes' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Les espèces/ }));
    expect(onSubTabChange).toHaveBeenCalledWith('biodiversite');
  });

  // Lot regles-1 (chantier « pages ») : sans la partie, une fiche validée depuis « La nature » ne
  // donnait sa page qu'aux jetons qui portent déjà cette partie.
  test('une fiche validée nomme la partie affichée', async () => {
    const user = userEvent.setup();
    const fennec = { species_code: 'SP0001', type: 'faune', groupe: 'm', nom_commun: 'Fennec' };
    vi.mocked(apiGL).mockImplementation(async (url, method) => {
      if (method === 'POST') return { success: true };
      return url.includes('gating') ? { items: [] } : { ...fennec, items: [fennec] };
    });
    render(
      <GLNatureView
        activeSubTab="biodiversite"
        onSubTabChange={() => {}}
        gameState={gameState}
        onOpenGlossaryTerm={() => {}}
        loreCarnetEnabled
        learningProgress={{ isSpeciesLearned: () => false, markLocal: () => {} }}
      />,
    );
    await user.click(await screen.findByRole('button', { name: /Ouvrir la fiche de Fennec/ }));
    await user.click(await screen.findByRole('button', { name: "J'ai lu" }));
    await user.click(await screen.findByRole('checkbox', { name: /Je confirme avoir lu/ }));
    await user.click(screen.getByRole('button', { name: 'Confirmer' }));
    await vi.waitFor(() =>
      expect(apiGL).toHaveBeenCalledWith(
        '/api/gl/learning/species/SP0001',
        'POST',
        expect.objectContaining({ gameId: 1 }),
      ),
    );
  });
});
