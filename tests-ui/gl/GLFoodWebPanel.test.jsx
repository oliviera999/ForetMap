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
vi.mock('../../src/components/pedago/FoodWebGraph.jsx', () => ({
  FoodWebGraph: () => <div data-testid="food-web-graph" />,
}));

const { GLFoodWebPanel } = await import('../../src/gl/components/GLFoodWebPanel.jsx');

const BIOMES = [
  { slug: 'foret', nom: 'Forêt' },
  { slug: 'mare', nom: 'Mare' },
];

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
