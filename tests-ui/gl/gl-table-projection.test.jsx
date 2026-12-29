import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  // Projection pilotée (lot L6) : aucun compte du prof dans ce navigateur — lecture seule.
  apiGLCompte: () => Promise.reject(new Error('aucun compte')),
  getGlCompteSession: () => null,
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
}));
vi.mock('../../src/gl/components/GLGameBoard.jsx', () => ({
  GLGameBoard: () => <div data-testid="stub-board" />,
}));
vi.mock('../../src/gl/components/mj/GLTourJournal.jsx', () => ({
  GLTourJournal: () => <div data-testid="stub-journal" />,
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
}));
vi.mock('../../src/gl/assets/pistes.js', () => ({
  plateauPistes: () => [],
  introAudio: () => ({ url: null, loop: true, gain: 0.7 }),
}));
vi.mock('../../src/services/api.js', () => ({
  withAppBase: (path) => path,
}));

import { GLProjectionView } from '../../src/gl/components/tenir/GLProjectionView.jsx';
import { GLAuthView } from '../../src/gl/components/GLAuthView.jsx';
import { GLParentsDemoView } from '../../src/gl/components/parents/GLParentsDemoView.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * La table de jeu II (lot ecrans-8, étape 4) — la projection, la vitrine des parents et la
 * connexion passent à la table de jeu, sans aucune image (les replis) : jamais une bourse en
 * projection, équipes en fanions à leur couleur, pas de matière de peuple avant le miroir ;
 * interrupteur coupé, le rendu d'avant.
 */

const TABLE_COUPEE = { tableDeJeuEnabled: false };

function servirLaPartie({ phase = 'jeu' } = {}) {
  apiGlMock.mockImplementation((path) => {
    if (path === '/api/gl/games/9') {
      return Promise.resolve({
        game: { id: 9, name: 'Classe 6e — plateau 1', plateau_number: 1 },
        markers: [
          { id: 1, x_pct: 5, y_pct: 20, order_index: 0 },
          { id: 2, x_pct: 15, y_pct: 20, order_index: 1 },
        ],
        teams: [
          { id: 7, name: 'Les Racines', type: 'gnome', color: '#3c7a4b', position_marker_id: 2 },
          { id: 8, name: 'Les Lucioles', type: 'unicorn', color: '#5b6fd6', position_marker_id: 1 },
        ],
        // Ce que le serveur ne sert pas à une projection, et que l'écran ne doit jamais montrer.
        vitality: { enabled: true, byPlayerId: { 1: { health: 3, power: 41 } } },
        tenir: { state: { voilePosition: 8 } },
      });
    }
    if (path === '/api/gl/games/9/tenir/tour') {
      return Promise.resolve({
        round: { number: 2, phase, equipeActiveId: 7 },
        teams: [
          { id: 7, name: 'Les Racines', type: 'gnome', pathIndex: 1, auCamp: false },
          { id: 8, name: 'Les Lucioles', type: 'unicorn', pathIndex: 12, auCamp: false },
        ],
        lumiere: { active: true, total: 3, palier: 8 },
      });
    }
    if (path === '/api/gl/games/9/chasse') {
      return Promise.resolve({ tenues: 0, total: 1, pages: [] });
    }
    return Promise.resolve(null);
  });
}

describe('projection — table de jeu', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    servirLaPartie();
  });

  test('`.gl-table` sans peuple ; équipes en fanions à leur couleur, mascotte en médaillon', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const racine = screen.getByTestId('gl-projection');
    expect(racine).toHaveClass('gl-table');
    expect(racine).not.toHaveAttribute('data-peuple');
    expect(document.querySelector('[data-peuple]')).toBeNull();

    const equipes = within(screen.getByRole('list', { name: 'Les équipes' })).getAllByRole(
      'listitem',
    );
    expect(equipes).toHaveLength(2);
    for (const [equipe, couleur] of [
      [equipes[0], '#3c7a4b'],
      [equipes[1], '#5b6fd6'],
    ]) {
      expect(equipe).toHaveClass('gl-projection__team--fanion');
      expect(equipe.style.getPropertyValue('--gl-team-color')).toBe(couleur);
      const fanion = within(equipe).getByTestId('gl-projection-fanion');
      expect(fanion.querySelector('.gl-projection__medaillon')).not.toBeNull();
      // Le nom reste sur du parchemin, hors du fanion de couleur.
      expect(fanion.textContent).toBe('');
    }
    expect(equipes[0]).toHaveAttribute('aria-current', 'true');
    expect(equipes[0]).toHaveTextContent('Les Racines');
    expect(equipes[0]).toHaveTextContent('case 2');
  });

  test('jamais une bourse en projection', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const racine = screen.getByTestId('gl-projection');
    expect(racine.querySelector('.gl-jeton-gemme')).toBeNull();
    expect(racine.querySelector('.gl-vitality-counts, .gl-vitality-badge')).toBeNull();
    expect(racine.textContent).not.toMatch(/💎|❤️|gemme|bourse/i);
    expect(racine.textContent).not.toContain('41');
  });

  test('le voile est nommé en mots ; sans image, le texte seul — aucun mot interdit', async () => {
    servirLaPartie({ phase: 'souffle' });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const tour = screen.getByTestId('gl-projection-tour');
    expect(tour).toHaveTextContent('Le voile avance');
    // Lot projection-4 : la case du voile a sa place à elle dans le bandeau, en toutes phases.
    expect(screen.getByTestId('gl-projection-voile')).toHaveTextContent('voile : case 9');
    expect(screen.getByText('sous le voile')).toBeInTheDocument();
    // Aucune image dans la médiathèque : pas de pictogramme, et rien à sa place.
    expect(document.querySelector('.gl-icone-voile')).toBeNull();
    expect(findForbiddenString(screen.getByTestId('gl-projection').textContent)).toBeNull();
  });

  test('interrupteur coupé : le rendu d’avant (ni table, ni fanion)', async () => {
    render(<GLProjectionView gameId={9} token="t" modules={TABLE_COUPEE} />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    expect(screen.getByTestId('gl-projection')).not.toHaveClass('gl-table');
    expect(document.querySelector('.gl-table')).toBeNull();
    expect(screen.queryByTestId('gl-projection-fanion')).not.toBeInTheDocument();
    const equipes = document.querySelectorAll('.gl-projection__team');
    expect(equipes).toHaveLength(2);
    for (const equipe of equipes) {
      expect(equipe).not.toHaveClass('gl-projection__team--fanion');
      expect(equipe.querySelector(':scope > .gl-mascot-avatar, :scope > *')).not.toBeNull();
    }
  });
});

describe('connexion et vitrine des parents — table de jeu, sans matière de peuple', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ title: 'G&L', subtitle: '', allowGoogleStaff: false });
  });

  test('connexion : fond de table, formulaire sur sa carte, pas de `data-peuple`', async () => {
    const { container } = render(<GLAuthView onLogin={() => {}} />);
    const principal = container.querySelector('main.gl-auth');
    expect(principal).toHaveClass('gl-table');
    expect(container.querySelector('[data-peuple]')).toBeNull();
    const carte = container.querySelector('.gl-auth-card');
    expect(carte).not.toBeNull();
    // Le formulaire reste utilisable au clavier, dans la carte.
    const identifiant = await screen.findByLabelText(/identifiant|pseudo|e-?mail/i);
    expect(carte.contains(identifiant)).toBe(true);
    identifiant.focus();
    expect(identifiant).toHaveFocus();
    expect(carte.contains(screen.getByLabelText('Mot de passe'))).toBe(true);
  });

  test('connexion : interrupteur coupé, l’écran d’avant', () => {
    const { container } = render(
      <GLAuthView onLogin={() => {}} config={{ modules: TABLE_COUPEE }} />,
    );
    expect(container.querySelector('main.gl-auth')).not.toHaveClass('gl-table');
    expect(container.querySelector('.gl-table')).toBeNull();
  });

  test('vitrine des parents : table sans peuple ; coupée, l’écran d’avant', () => {
    const { unmount } = render(<GLParentsDemoView onNavigate={() => {}} />);
    const vitrine = screen.getByTestId('gl-parents-demo');
    expect(vitrine).toHaveClass('gl-table');
    expect(document.querySelector('[data-peuple]')).toBeNull();
    unmount();

    render(<GLParentsDemoView onNavigate={() => {}} modules={TABLE_COUPEE} />);
    expect(screen.getByTestId('gl-parents-demo')).not.toHaveClass('gl-table');
    expect(document.querySelector('.gl-table')).toBeNull();
  });
});
