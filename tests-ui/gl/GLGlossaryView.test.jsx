import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLGlossaryView } from '../../src/gl/components/GLGlossaryView.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

describe('GLGlossaryView', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('affiche la liste groupée par catégorie', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      items: [
        {
          glossary_code: 'GL0001',
          terme: 'Biome',
          categorie: 'biome',
          categorie_label: 'Biome',
          niveau: 'base',
          definition_courte: 'Grande région écologique',
        },
      ],
    });

    render(
      <GLGlossaryView
        gameState={{
          game: {
            chapter_biomes: [{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }],
          },
        }}
        focusCode={null}
        onOpenPopover={vi.fn()}
        onFocusHandled={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Biome')).toBeInTheDocument();
    });
    expect(screen.getByText(/Les biomes de ce monde/i)).toBeInTheDocument();
  });

  test('ouvre le popover glossaire au clic sur un terme', async () => {
    const user = userEvent.setup();
    const onOpenPopover = vi.fn();

    vi.mocked(apiGL).mockResolvedValue({
      biome: null,
      items: [
        {
          glossary_code: 'GL0002',
          terme: 'Désert',
          categorie: 'biome',
          categorie_label: 'Biome',
          niveau: 'base',
          definition_courte: 'Milieu aride',
        },
      ],
    });

    render(
      <GLGlossaryView
        gameState={{ game: {} }}
        focusCode={null}
        onOpenPopover={onOpenPopover}
        onFocusHandled={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Désert/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Désert/i }));

    expect(onOpenPopover).toHaveBeenCalledWith('GL0002');
  });

  test('définition courte sur la vignette ; « tu » au compte, « vous » à l’équipe', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          glossary_code: 'GL0002',
          terme: 'Désert',
          categorie: 'biome',
          definition_courte: 'Aride',
        },
      ],
    });
    const { unmount } = render(<GLGlossaryView gameState={null} />);
    expect(screen.getByRole('heading', { name: 'Les mots de la nature' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Désert/ })).toHaveTextContent('Aride');
    expect(screen.getByText(/Touche un mot pour lire sa définition/)).toBeInTheDocument();
    unmount();
    render(<GLGlossaryView gameState={null} enEquipe />);
    expect(screen.getByText(/Touchez un mot pour lire sa définition/)).toBeInTheDocument();
  });

  test('focusCode déclenche le popover', async () => {
    const onOpenPopover = vi.fn();
    const onFocusHandled = vi.fn();

    vi.mocked(apiGL).mockResolvedValue({ biome: null, items: [] });

    render(
      <GLGlossaryView
        gameState={{ game: {} }}
        focusCode="GL0099"
        onOpenPopover={onOpenPopover}
        onFocusHandled={onFocusHandled}
      />,
    );

    await waitFor(() => {
      expect(onOpenPopover).toHaveBeenCalledWith('GL0099');
      expect(onFocusHandled).toHaveBeenCalled();
    });
  });

  test('sans partie : un seul chargement (E22)', async () => {
    vi.mocked(apiGL).mockResolvedValue({ biome: null, items: [] });

    render(<GLGlossaryView gameState={null} focusCode={null} onOpenPopover={vi.fn()} />);

    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(apiGL).toHaveBeenCalledTimes(1);
  });

  test('filtre changé pendant un chargement : la réponse périmée est ignorée (E22)', async () => {
    const term = (code, terme) => ({
      glossary_code: code,
      terme,
      categorie: 'biome',
      categorie_label: 'Biome',
      niveau: 'base',
    });
    let releaseSlow;
    vi.mocked(apiGL).mockImplementation((url) => {
      if (String(url).includes('categorie=faune')) {
        return Promise.resolve({ items: [term('GL0002', 'Prédateur')] });
      }
      // Premier chargement (toutes catégories) : lent, il arrive après le filtré.
      return new Promise((resolve) => {
        releaseSlow = () => resolve({ items: [term('GL0001', 'Savane')] });
      });
    });

    // Partie avec biomes : la course est isolée de la boucle « sans partie » (test précédent).
    const gameState = { game: { chapter_biomes: [{ slug: 'sahara', nom: 'Sahara' }] } };
    render(<GLGlossaryView gameState={gameState} focusCode={null} onOpenPopover={vi.fn()} />);
    await waitFor(() => expect(apiGL).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: 'faune' } });
    expect(await screen.findByText('Prédateur')).toBeInTheDocument();

    await act(async () => {
      releaseSlow();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.queryByText('Savane')).not.toBeInTheDocument();
    expect(screen.getByText('Prédateur')).toBeInTheDocument();
  });

  const niveauxDemandes = () =>
    vi
      .mocked(apiGL)
      .mock.calls.map(([url]) => new URLSearchParams(String(url).split('?')[1]).get('niveau'));

  test('élève : la liste s’ouvre sur « Base », « Tous niveaux » reste au menu', async () => {
    vi.mocked(apiGL).mockResolvedValue({ items: [] });
    render(<GLGlossaryView gameState={null} />);
    const menu = screen.getByLabelText('Niveau');
    expect(menu).toHaveValue('base');
    expect(screen.getByText(/Choisis « Tous niveaux »/)).toBeInTheDocument();
    await waitFor(() => expect(niveauxDemandes()).toEqual(['base']));
    await userEvent.selectOptions(menu, 'Tous niveaux');
    expect(menu).toHaveValue('');
    await waitFor(() => expect(niveauxDemandes()).toEqual(['base', null]));
    expect(screen.queryByText(/Tous niveaux »/)).toBeNull();
  });

  test('élève : une recherche porte sur tous les niveaux, sauf choix au menu', async () => {
    vi.mocked(apiGL).mockResolvedValue({ items: [] });
    render(<GLGlossaryView gameState={null} />);
    const menu = screen.getByLabelText('Niveau');
    fireEvent.change(screen.getByLabelText('Recherche'), { target: { value: 'stomate' } });
    expect(menu).toHaveValue('');
    await waitFor(() => expect(niveauxDemandes().at(-1)).toBeNull());
    fireEvent.change(menu, { target: { value: 'base' } });
    await waitFor(() => expect(niveauxDemandes().at(-1)).toBe('base'));
  });

  test('élève venu d’un mot précis : toute la liste, le mot compris', async () => {
    vi.mocked(apiGL).mockResolvedValue({ items: [] });
    render(<GLGlossaryView gameState={null} focusCode="GL0099" onOpenPopover={vi.fn()} />);
    expect(screen.getByLabelText('Niveau')).toHaveValue('');
    await waitFor(() => expect(niveauxDemandes().at(-1)).toBeNull());
  });

  test('prof : la liste s’ouvre sur tous les niveaux', async () => {
    vi.mocked(apiGL).mockResolvedValue({ items: [] });
    render(<GLGlossaryView gameState={null} staff />);
    expect(screen.getByLabelText('Niveau')).toHaveValue('');
    await waitFor(() => expect(niveauxDemandes()).toEqual([null]));
  });
});
