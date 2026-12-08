import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

/**
 * Audit du 01/12/2026, lot M (aperçu des honneurs, M9) — le panneau des honneurs du prof affiche
 * l'aperçu servi par `GET /tenir/honneurs` tant qu'aucun honneur n'est attribué : « Si le
 * chapitre se fermait maintenant », l'honneur, l'équipe en tête et sa valeur (choix du prof),
 * Avant-garde et sceaux compris. Sans aperçu (élève, projection, tablette), rien.
 */

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlToken: () => 'jeton',
}));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { GLTenirHonneursPanel } from '../../src/gl/components/mj/GLTenirHonneursPanel.jsx';

const APERCU = {
  honneurs: [
    {
      honneur: 'eclaireurs',
      teamId: 3,
      valeur: 1,
      tour: 3,
      honneurLibelle: 'Avant-garde',
      teamName: 'Licornes A',
      valeurLibelle: 'arrivée au tour 3',
    },
    {
      honneur: 'gardiens',
      teamId: 2,
      valeur: 7,
      honneurLibelle: 'Gardiens du carnet',
      teamName: 'Gnomes B',
      valeurLibelle: '7 pages tenues',
    },
  ],
  sceaux: [
    {
      honneur: 'mains',
      teamId: 2,
      valeur: 2,
      honneurLibelle: 'Mains',
      teamName: 'Gnomes B',
      valeurLibelle: '2 pages réparées',
    },
  ],
};

function brancher(honneurs) {
  vi.mocked(apiGL).mockImplementation((path) => {
    if (path.endsWith('/tenir/honneurs')) return Promise.resolve(honneurs);
    if (path.endsWith('/tenir/missions')) return Promise.resolve({ missions: [], reussies: [] });
    if (path.endsWith('/tenir/plumes')) return Promise.resolve({ plumes: [] });
    if (path.endsWith('/tenir/chimeres')) return Promise.resolve({ chimeres: [] });
    return Promise.resolve({});
  });
}

const game = { id: 9, class_id: 4 };

beforeEach(() => {
  vi.mocked(apiGL).mockReset();
});

describe('GLTenirHonneursPanel — aperçu des honneurs (prof)', () => {
  test('aucun honneur attribué : l’aperçu dit l’honneur, l’équipe et la valeur, Avant-garde et sceaux compris', async () => {
    brancher({ honneurs: [], apercu: APERCU });
    render(<GLTenirHonneursPanel game={game} teams={[]} />);
    const bloc = await screen.findByTestId('gl-tenir-honneurs-apercu');
    expect(bloc.textContent).toContain('Si le chapitre se fermait maintenant');
    const lignes = [...bloc.querySelectorAll('li')].map((li) => li.textContent);
    expect(lignes).toEqual([
      'Avant-garde : Licornes A (arrivée au tour 3)',
      'Gardiens du carnet : Gnomes B (7 pages tenues)',
      'Mains : Gnomes B (2 pages réparées)',
    ]);
  });

  test('sans aperçu (élève, projection, tablette) : rien', async () => {
    brancher({ honneurs: [] });
    render(<GLTenirHonneursPanel game={game} teams={[]} />);
    await waitFor(() => expect(apiGL).toHaveBeenCalledWith('/api/gl/games/9/tenir/honneurs'));
    await screen.findByText(/s’attribuent à la clôture du chapitre/);
    expect(screen.queryByTestId('gl-tenir-honneurs-apercu')).toBeNull();
  });

  test('honneurs attribués : la liste attribuée seule, plus d’aperçu', async () => {
    brancher({
      honneurs: [
        {
          id: 1,
          teamId: 3,
          teamName: 'Licornes A',
          honneur: 'eclaireurs',
          honneurLibelle: 'Avant-garde',
          libelle: 'Compagnie du Calao Pressé',
        },
      ],
      apercu: APERCU,
    });
    render(<GLTenirHonneursPanel game={game} teams={[]} />);
    await screen.findByText('Compagnie du Calao Pressé');
    expect(screen.queryByTestId('gl-tenir-honneurs-apercu')).toBeNull();
  });

  test('nom d’équipe absent de l’aperçu : repli sur les équipes de la partie', async () => {
    const sansNom = { honneurs: [{ ...APERCU.honneurs[0], teamName: null }], sceaux: [] };
    brancher({ honneurs: [], apercu: sansNom });
    render(<GLTenirHonneursPanel game={game} teams={[{ id: 3, name: 'Licornes A' }]} />);
    const bloc = await screen.findByTestId('gl-tenir-honneurs-apercu');
    expect(bloc.querySelector('li').textContent).toBe(
      'Avant-garde : Licornes A (arrivée au tour 3)',
    );
  });
});
