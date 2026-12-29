// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * E18 (audit G&L 2026-11-30, lot 12) — « Tous les biomes » doit pouvoir se choisir : l'effet
 * d'initialisation remettait aussitôt le premier biome dès que la valeur devenait vide.
 */

const apiGLMock = vi.fn(async () => ({ items: [] }));
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));
vi.mock('../../src/shared/food-web/FoodWebGraph.jsx', () => ({
  // E28 — le graphe factice expose « Voir la fiche » sur l'espèce 12 (biome « mare »).
  FoodWebGraph: ({ onOpenPlant, items }) => (
    <div data-testid="food-web-graph">
      <span data-testid="emojis">
        {items.map((i) => `${i.from_emoji}${i.to_emoji}${i.from_photo || ''}`).join('|')}
      </span>
      <button type="button" onClick={() => onOpenPlant?.(12)}>
        Voir la fiche
      </button>
    </div>
  ),
}));

const { GLFoodWebPanel } = await import('../../src/gl/components/GLFoodWebPanel.jsx');

const BIOMES = [
  { slug: 'foret', nom: 'Forêt' },
  { slug: 'mare', nom: 'Mare' },
];

test('un nœud sans photo porte l’emoji de son groupe (étape 17)', async () => {
  apiGLMock.mockImplementation(async (chemin) =>
    chemin.startsWith('/api/gl/food-web')
      ? {
          items: [
            {
              id: 1,
              interaction_type: 'predation',
              from_groupe: 'Oiseaux',
              to_groupe: 'Annélides',
            },
            {
              id: 2,
              interaction_type: 'decomposition',
              from_groupe: 'Champignons',
              from_photo: '/uploads/x.webp',
              to_groupe: null,
            },
          ],
        }
      : { items: [] },
  );
  render(<GLFoodWebPanel biomes={BIOMES} />);
  await waitFor(() =>
    expect(screen.getByTestId('emojis')).toHaveTextContent('🐦🪱|🍄/uploads/x.webp'),
  );
  apiGLMock.mockImplementation(async () => ({ items: [] }));
});

describe('GLFoodWebPanel — choix du biome (E18)', () => {
  beforeEach(() => {
    apiGLMock.mockClear();
  });

  test('le premier biome est choisi par défaut', async () => {
    render(<GLFoodWebPanel biomes={BIOMES} />);
    expect(screen.getByLabelText('Biome')).toHaveValue('foret');
    await waitFor(() => expect(apiGLMock).toHaveBeenCalledWith('/api/gl/food-web?biomeSlug=foret'));
  });

  test('« Tous les biomes » reste choisi et charge le réseau sans filtre', async () => {
    render(<GLFoodWebPanel biomes={BIOMES} />);
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: '' } });
    await waitFor(() => expect(apiGLMock).toHaveBeenCalledWith('/api/gl/food-web'));
    expect(screen.getByLabelText('Biome')).toHaveValue('');
  });

  test('biomes arrivés après le premier rendu : le premier est choisi une fois', async () => {
    const { rerender } = render(<GLFoodWebPanel biomes={[]} />);
    rerender(<GLFoodWebPanel biomes={BIOMES} />);
    await waitFor(() => expect(screen.getByLabelText('Biome')).toHaveValue('foret'));
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByLabelText('Biome')).toHaveValue(''));
  });
});

/**
 * E28 (audit G&L 2026-12-01, lot I) — « Tous les biomes » vidait la liste d'espèces (la route
 * exige `biomeSlug`) : « Voir la fiche » ne faisait rien et le menu source restait vide. Les
 * espèces de tous les biomes sont chargées une fois, quel que soit le filtre.
 */
const SPECIES_BY_BIOME = {
  foret: [{ id: 11, nom_commun: 'Chêne', nom_scientifique: 'Quercus robur' }],
  mare: [{ id: 12, nom_commun: 'Grenouille', nom_scientifique: 'Rana temporaria' }],
};

function mockSpeciesApi() {
  apiGLMock.mockImplementation(async (path) => {
    const match = /^\/api\/gl\/species\?biomeSlug=(.+)$/.exec(path);
    if (match) return { items: SPECIES_BY_BIOME[decodeURIComponent(match[1])] || [] };
    return { items: [] };
  });
}

describe('GLFoodWebPanel — espèces de tous les biomes (E28)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    mockSpeciesApi();
  });

  test('« Tous les biomes » : « Voir la fiche » ouvre l’espèce', async () => {
    const onOpenSpecies = vi.fn();
    render(<GLFoodWebPanel biomes={BIOMES} onOpenSpecies={onOpenSpecies} />);
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: '' } });
    await waitFor(() => expect(apiGLMock).toHaveBeenCalledWith('/api/gl/species?biomeSlug=mare'));
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Voir la fiche' }));
      expect(onOpenSpecies).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
    });
  });

  test('biome choisi : une espèce liée d’un autre biome s’ouvre aussi', async () => {
    const onOpenSpecies = vi.fn();
    render(<GLFoodWebPanel biomes={BIOMES} onOpenSpecies={onOpenSpecies} />);
    expect(screen.getByLabelText('Biome')).toHaveValue('foret');
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Voir la fiche' }));
      expect(onOpenSpecies).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
    });
  });

  test('le menu « Espèce source » liste les espèces des deux biomes', async () => {
    render(<GLFoodWebPanel biomes={BIOMES} canManage />);
    const source = screen.getByLabelText('Espèce source');
    await waitFor(() => {
      expect(source).toHaveTextContent('Chêne (Quercus robur)');
      expect(source).toHaveTextContent('Grenouille (Rana temporaria)');
    });
  });
});
