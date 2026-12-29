import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const apiGLMock = vi.hoisted(() => vi.fn());
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: apiGLMock }));
vi.mock('../../src/shared/food-web/FoodWebGraph.jsx', () => ({
  FoodWebGraph: ({ items, onSelectEdge }) => (
    <button type="button" onClick={() => onSelectEdge(1)}>
      graphe de {items.length} liens
    </button>
  ),
}));

import { GLFoodWebPanel } from '../../src/gl/components/GLFoodWebPanel.jsx';

/**
 * Audit du réseau trophique G&L (28/12/2026) : la ligne sous le graphe disait « Prédation : Lion →
 * Zèbre », l'inverse de la flèche. Elle se lit maintenant dans le sens de la flèche, comme la liste.
 */
const BIOMES = [
  { slug: 'savane', nom: 'Savane' },
  { slug: 'taiga', nom: 'Taïga' },
];
const LIENS = [
  {
    id: 1,
    interaction_type: 'predation',
    from_id: 95,
    from_name: 'Lion',
    from_biome: 'savane',
    to_id: 98,
    to_name: 'Zèbre',
    to_biome: 'savane',
    to_in_scope: 0,
    to_elsewhere: [{ id: 'taiga', label: 'Taïga' }],
    description: 'Le lion chasse le zèbre.',
    source_ref: 'Guide',
  },
  {
    id: 2,
    interaction_type: 'necrophagie',
    from_id: 107,
    from_name: 'Vautour',
    from_biome: 'savane',
    to_id: null,
    to_name: null,
    to_biome: null,
  },
  {
    id: 3,
    interaction_type: 'predation',
    from_id: 212,
    from_name: 'Léopard des neiges',
    from_biome: 'desert_froid',
    to_id: 214,
    to_name: 'Bharal',
    to_biome: 'desert_froid',
  },
];

describe('GLFoodWebPanel — sens des liens et liste', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockImplementation(async (path) =>
      path.startsWith('/api/gl/food-web')
        ? { items: LIENS }
        : { items: path.endsWith('=savane') ? [{ id: 95, nom_commun: 'Lion' }] : [] },
    );
  });

  test('sous le graphe, la phrase suit la flèche : le mangé, puis le mangeur', async () => {
    render(<GLFoodWebPanel biomes={BIOMES} />);
    fireEvent.click(await screen.findByRole('button', { name: 'graphe de 3 liens' }));
    const phrase = await screen.findByRole('status');
    expect(phrase).toHaveTextContent('Zèbre nourrit Lion. Le lion chasse le zèbre.');
    expect(phrase).toHaveTextContent('Source : Guide');
    expect(phrase).not.toHaveTextContent('Lion → Zèbre');
  });

  test('la liste dit les mêmes liens, avec un verbe simple et le biome d’une espèce venue d’ailleurs', async () => {
    const { container } = render(<GLFoodWebPanel biomes={BIOMES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Liste' }));
    const titre = await screen.findByRole('heading', { name: /mange des animaux morts/ });
    expect(within(titre.closest('section')).getByRole('listitem')).toHaveTextContent(
      /Vautour.*mange des animaux morts/,
    );
    const liste = within(container.querySelector('.gl-food-web-liste'));
    expect(screen.getByText('vit ailleurs : Taïga')).toBeInTheDocument();
    // Une fiche qui s'ouvre est un bouton ; une espèce sans fiche ici reste du texte.
    expect(await liste.findByRole('button', { name: 'Lion' })).toBeInTheDocument();
    expect(liste.getByText('Zèbre')).toBeInTheDocument();
    expect(liste.queryByRole('button', { name: 'Zèbre' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Relation'), { target: { value: 'necrophagie' } });
    expect(liste.queryByText('Zèbre')).toBeNull();
  });

  test('« Tous les biomes » ne montre que les biomes du chapitre', async () => {
    render(<GLFoodWebPanel biomes={BIOMES} />);
    fireEvent.change(screen.getByLabelText('Biome'), { target: { value: '' } });
    expect(await screen.findByRole('button', { name: 'graphe de 2 liens' })).toBeInTheDocument();
  });

  test('supprimer un lien demande confirmation', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<GLFoodWebPanel biomes={BIOMES} canManage />);
    fireEvent.click(await screen.findByRole('button', { name: 'graphe de 3 liens' }));
    const bouton = await screen.findByRole('button', { name: /Supprimer/ });
    const efface = () => apiGLMock.mock.calls.filter(([, methode]) => methode === 'DELETE');
    fireEvent.click(bouton);
    await waitFor(() =>
      expect(confirm).toHaveBeenCalledWith('Supprimer le lien « Zèbre nourrit Lion » ?'),
    );
    expect(efface()).toHaveLength(0);
    confirm.mockReturnValue(true);
    fireEvent.click(bouton);
    await waitFor(() => expect(efface()).toHaveLength(1));
    confirm.mockRestore();
  });
});
