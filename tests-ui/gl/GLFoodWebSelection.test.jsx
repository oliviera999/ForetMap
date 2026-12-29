// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

/**
 * Transfert T8 (audit du 29/12/2026) — choix d'espèces dans le réseau trophique de G&L, et
 * relations montrées selon le niveau : la règle de ForetMap pour la 6e.
 */

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGLMock(...args) }));

const { GLFoodWebPanel } = await import('../../src/gl/components/GLFoodWebPanel.jsx');

const BIOMES = [
  { slug: 'foret', nom: 'Forêt' },
  { slug: 'mare', nom: 'Mare' },
];
const NOMS = { 1: 'Renard', 2: 'Mulot', 3: 'Chêne', 4: 'Cèpe', 5: 'Geai', 6: 'Fougère' };
const lien = (id, type, de, vers) => ({
  id,
  interaction_type: type,
  from_id: de,
  from_name: NOMS[de],
  from_groupe: 'Mammifères',
  from_biome: 'foret',
  to_id: vers,
  to_name: NOMS[vers],
  to_groupe: 'Mammifères',
  to_biome: 'foret',
});
const LIENS = [
  lien(10, 'predation', 1, 2),
  lien(11, 'granivorie', 2, 3),
  lien(12, 'granivorie', 5, 3),
  lien(13, 'symbiose', 4, 3),
];
const ESPECES = Object.entries(NOMS).map(([id, nom]) => ({
  id: Number(id),
  nom_commun: nom,
  biome_slug: 'foret',
  groupe: 'Mammifères',
}));

beforeEach(() => {
  window.sessionStorage.clear();
  apiGLMock.mockReset();
  apiGLMock.mockImplementation(async (chemin) => {
    if (chemin === '/api/gl/food-web?biomeSlug=foret') return { items: LIENS };
    if (chemin === '/api/gl/species?biomeSlug=foret') return { items: ESPECES };
    return { items: [] };
  });
});

/** Monte le panneau, en liste par défaut ; attend le réseau. */
async function monter({ vue = 'Liste', ...props } = {}) {
  const rendu = render(<GLFoodWebPanel biomes={BIOMES} {...props} />);
  if (vue !== 'Graphe') fireEvent.click(screen.getByRole('button', { name: vue }));
  await waitFor(() => expect(screen.queryByText('Chargement du réseau…')).toBeNull());
  return rendu;
}
const choisir = (nom) => {
  const details = screen.getByText('Choisir des espèces').closest('details');
  fireEvent.click(within(details).getByRole('button', { name: new RegExp(nom) }));
};
const relations = (container) =>
  [...container.querySelectorAll('.gl-food-web-liste h3')].map((h) => h.textContent);
const noeuds = (container) =>
  [...container.querySelectorAll('[data-fw-node]')].map((n) => n.getAttribute('data-fw-node'));

describe('relations selon le niveau', () => {
  test('un joueur (6e) ne voit pas la symbiose, dans la liste comme dans le graphe', async () => {
    const { container } = await monter();
    expect(relations(container)).toHaveLength(2);
    expect(container.textContent).not.toMatch(/symbiose/i);
    fireEvent.click(screen.getByRole('button', { name: 'Graphe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(noeuds(container).sort()).toEqual(['1', '2', '3', '5']);
  });

  test('le prof (MJ, admin) voit tout', async () => {
    const { container } = await monter({ canManage: true });
    expect(relations(container)).toHaveLength(3);
    expect(container.querySelector('.gl-food-web-liste').textContent).toMatch(/symbiose/i);
  });
});

describe('choix d’espèces', () => {
  test('sans choix : tout le biome ; avec un choix : l’espèce et ses voisins, puis la chaîne', async () => {
    const { container } = await monter({ vue: 'Graphe' });
    expect(noeuds(container)).toHaveLength(4);
    choisir('Renard');
    expect(noeuds(container).sort()).toEqual(['1', '2']);
    fireEvent.click(screen.getByRole('button', { name: 'La chaîne autour' }));
    expect(noeuds(container).sort()).toEqual(['1', '2', '3']);

    // La liste montre la même chose.
    fireEvent.click(screen.getByRole('button', { name: 'Liste' }));
    expect(container.querySelectorAll('.gl-food-web-liste li')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Tout retirer' }));
    expect(container.querySelectorAll('.gl-food-web-liste li')).toHaveLength(3);
  });

  test('toucher une espèce du graphe propose de l’ajouter', async () => {
    const { container } = await monter({ vue: 'Graphe' });
    fireEvent.keyDown(container.querySelector('[data-fw-node="5"]'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter à la sélection' }));
    expect(screen.getByRole('button', { name: 'Retirer Geai de la sélection' })).toBeVisible();
    expect(noeuds(container).sort()).toEqual(['3', '5']);
  });

  test('une espèce sans relation à montrer est dite, sans parler de lien caché', async () => {
    const { container } = await monter({ vue: 'Graphe' });
    fireEvent.change(screen.getByLabelText('Chercher une espèce'), { target: { value: 'cepe' } });
    choisir('Cèpe');
    const avis = screen.getByRole('status');
    expect(avis).toHaveTextContent('« Cèpe » : aucune relation à montrer ici.');
    expect(avis.textContent).not.toMatch(/niveau/);
    expect(container.querySelector('svg.pedago-foodweb-graph')).toBeNull();
  });

  test('chaque biome garde son choix, sous une clé propre à G&L', async () => {
    await monter();
    choisir('Mulot');
    expect(window.sessionStorage.getItem('gl.foodweb.selection.foret')).toBe('[2]');
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: 'mare' } });
    expect(screen.getByText('Choisir des espèces')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('gl.foodweb.selection.mare')).toBeNull();
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: 'foret' } });
    expect(screen.getByRole('button', { name: /^Retirer .* de la sélection$/ })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Retirer Mulot de la sélection' })).toBeVisible(),
    );
  });

  test('habit de G&L : aucune classe ni phrase de ForetMap', async () => {
    const { container } = await monter();
    const verifier = () => {
      const bloc = container.querySelector('.gl-food-web-choix');
      expect(bloc.querySelector('[class*="pedago-"], .btn, .card')).toBeNull();
      expect(bloc.textContent).not.toMatch(/carte/);
    };
    verifier();
    choisir('Mulot');
    verifier();
  });
});

test('un lien sorti de l’écran ne se modifie plus : le formulaire revient à l’ajout', async () => {
  const { container } = await monter({ canManage: true });
  fireEvent.click(container.querySelector('.gl-food-web-liste__relation'));
  expect(screen.getByRole('heading', { name: 'Modifier la relation' })).toBeInTheDocument();
  choisir('Renard');
  expect(screen.getByRole('heading', { name: 'Ajouter une relation' })).toBeInTheDocument();
});
