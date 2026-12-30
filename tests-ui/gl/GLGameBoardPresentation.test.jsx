// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * Les trois présentations du plateau (chantier « écrans de séance », étape 2) :
 * `standard` (rien ne change), `tenir` (la scène de l'écran d'équipe) et `projection` (la scène
 * du tableau). Montage réel : moteur de carte, en-tête, outils et panneau « Équipes » ne sont
 * pas simulés — c'est leur présence ou leur absence que l'on vérifie.
 */

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    plateauBoardImg: () => '/uploads/media-library/image/2026/06/plateau-2.jpg',
    loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
  };
});

const stubs = vi.hoisted(() => {
  const noop = () => {};
  return {
    arrival: {
      popover: null,
      effectPopover: null,
      closePopover: noop,
      closeEffectPopover: noop,
      reshuffle: noop,
      setResult: noop,
      schedulePresentOnArrival: noop,
    },
    motion: {
      getPositionForTeam: () => ({ xp: 50, yp: 50 }),
      getMotionForTeam: () => ({}),
      moveTeamTo: noop,
    },
  };
});

vi.mock('../../src/gl/hooks/useGLMarkerArrival.js', () => ({
  useGLMarkerArrival: () => stubs.arrival,
}));
vi.mock('../../src/gl/hooks/useGLBoardMascotMotion.js', () => ({
  useGLBoardMascotMotion: () => stubs.motion,
}));
vi.mock('../../src/gl/components/GLBoardMarkers.jsx', () => ({
  GLBoardMarkers: ({ graves }) => (
    <div data-testid="board-markers" data-graves={graves ? 'oui' : 'non'} />
  ),
}));
vi.mock('../../src/gl/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => false,
}));

const apiGL = vi.hoisted(() => vi.fn(() => Promise.resolve({ zoneIds: [] })));
vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiGL,
}));

const { GLGameBoard, GL_BOARD_PRESENTATIONS, resolveBoardPresentation } =
  await import('../../src/gl/components/GLGameBoard.jsx');
const { GLMapView } = await import('../../src/gl/components/GLMapView.jsx');

const TEAMS = [
  { id: 1, name: 'Les Racines', type: 'gnome', color: '#65a30d' },
  { id: 2, name: 'Les Crinières', type: 'unicorn', color: '#7c3aed' },
];
const ROSTER = [
  { playerId: 11, teamId: 1, pseudo: 'joueur-a' },
  { playerId: 12, teamId: 2, pseudo: 'joueur-b' },
];

const baseProps = {
  chapter: { title: 'Plateau 1', map_image_url: '/maps/map-foret.svg' },
  markers: [],
  teams: TEAMS,
  roster: ROSTER,
  gameId: 10,
  watchTeamId: 1,
  onSelectTeam: () => {},
  canMoveMascot: false,
  canRequestAction: false,
  markerArrivalEnabled: true,
  selectedTeamId: null,
  currentTeamId: null,
  // Outils du plateau classique : ils doivent disparaître des scènes épurées.
  canSpellCast: true,
  onLaunchSpell: () => {},
};

const scene = (container) => container.querySelector('[data-presentation]');
const boutons = (container) => [...container.querySelectorAll('button')];
const nomsDesBoutons = (container) =>
  boutons(container).map((b) => b.getAttribute('aria-label') || b.textContent.trim());

beforeEach(() => {
  document.body.className = '';
});

describe('GLGameBoard — prop `presentation`', () => {
  test('les trois présentations sont déclarées ; une valeur inconnue vaut « standard »', () => {
    expect(GL_BOARD_PRESENTATIONS).toEqual(['standard', 'tenir', 'projection']);
    expect(resolveBoardPresentation('tenir')).toBe('tenir');
    expect(resolveBoardPresentation('projection')).toBe('projection');
    expect(resolveBoardPresentation(undefined)).toBe('standard');
    expect(resolveBoardPresentation('plein-ecran')).toBe('standard');
  });

  test('standard (défaut) : en-tête, outils, trois boutons de zoom et panneau « Équipes »', () => {
    const { container } = render(<GLGameBoard {...baseProps} />);
    const racine = scene(container);
    expect(racine.dataset.presentation).toBe('standard');
    expect(racine.classList.contains('gl-panel')).toBe(true);
    expect(racine.classList.contains('gl-board-scene')).toBe(false);
    // En-tête : titre et plein écran.
    expect(screen.getByRole('heading', { level: 2, name: 'Plateau 1' })).toBeTruthy();
    expect(screen.getByTestId('gl-map-fullscreen-open')).toBeTruthy();
    expect(screen.getByTestId('gl-board-header-spell')).toBeTruthy();
    // Outils superposés et zoom complet.
    expect(screen.getByTestId('gl-board-hud-fullscreen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zoomer le plateau' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dézoomer le plateau' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recentrer le plateau' })).toBeTruthy();
    // Panneau « Équipes ».
    expect(container.querySelector('.gl-map-roster')).not.toBeNull();
    // Les pions d'équipe restent des boutons, et le plateau garde ses gestes.
    expect(container.querySelector('button.gl-board-team-pin')).not.toBeNull();
    expect(container.querySelector('.gl-board').style.touchAction).toBe('none');
  });

  test('tenir : ni en-tête, ni panneau, ni outils ; un seul bouton « Recentrer », gestes gardés', () => {
    const { container } = render(<GLGameBoard {...baseProps} presentation="tenir" />);
    const racine = scene(container);
    expect(racine.dataset.presentation).toBe('tenir');
    expect(racine.className).toBe('gl-board-scene gl-board-scene--tenir');
    // Ni en-tête (titre, plein écran, sortilège), ni panneau « Équipes », ni outils superposés.
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.queryByText('Carte de jeu')).toBeNull();
    expect(screen.queryByTestId('gl-map-fullscreen-open')).toBeNull();
    expect(screen.queryByTestId('gl-board-header-spell')).toBeNull();
    expect(screen.queryByTestId('gl-board-hud-fullscreen')).toBeNull();
    expect(screen.queryByTestId('gl-board-hud-spell')).toBeNull();
    expect(container.querySelector('.gl-map-roster')).toBeNull();
    expect(container.querySelector('.gl-board-chrome-bar')).toBeNull();
    // Un seul bouton de plateau : « Recentrer », nommé.
    const zoom = [...container.querySelectorAll('.gl-board-zoom-controls button')];
    expect(zoom).toHaveLength(1);
    expect(zoom[0].getAttribute('aria-label')).toBe('Recentrer le plateau');
    expect(zoom[0].textContent).toContain('Recentrer');
    expect(screen.queryByRole('button', { name: 'Zoomer le plateau' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dézoomer le plateau' })).toBeNull();
    // Pincement et molette conservés : le moteur garde la main sur les gestes.
    expect(container.querySelector('.gl-board').style.touchAction).toBe('none');
    // Le plateau lui-même est là, avec ses pions.
    expect(container.querySelector('.gl-board-world .gl-board-fit-layer img')).not.toBeNull();
    expect(container.querySelectorAll('.gl-board-team-pin')).toHaveLength(2);
  });

  test('projection : aucun bouton, ni pan ni zoom ; les noms des équipes se lisent', () => {
    const { container } = render(<GLGameBoard {...baseProps} presentation="projection" />);
    const racine = scene(container);
    expect(racine.dataset.presentation).toBe('projection');
    expect(racine.className).toBe('gl-board-scene gl-board-scene--projection');
    expect(nomsDesBoutons(container)).toEqual([]);
    expect(container.querySelector('.gl-board-zoom-controls')).toBeNull();
    expect(container.querySelector('.gl-map-roster')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    // Gestes coupés : le moteur rend la page à son défilement naturel.
    expect(container.querySelector('.gl-board').style.touchAction).toBe('auto');
    // Les pions ne sont plus des boutons, mais leur nom reste à l'écran.
    const pions = [...container.querySelectorAll('.gl-board-team-pin')];
    expect(pions.map((p) => p.tagName)).toEqual(['SPAN', 'SPAN']);
    expect(pions.map((p) => p.textContent)).toEqual(['Les Racines', 'Les Crinières']);
    expect(container.querySelector('.gl-board-world .gl-board-fit-layer img')).not.toBeNull();
  });

  test('interrupteur coupé, le voile : cerné d’un contour au tableau seulement', () => {
    const avecVoile = {
      ...baseProps,
      markers: [
        { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
        { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
      ],
      tenirLayers: { carnet: null, voilePosition: 1 },
    };
    const tableau = render(<GLGameBoard {...avecVoile} presentation="projection" />);
    expect(tableau.container.querySelector('.gl-voile-layer--projection')).not.toBeNull();
    expect(tableau.container.querySelector('.gl-voile-contour')).not.toBeNull();
    tableau.unmount();
    const equipe = render(<GLGameBoard {...avecVoile} presentation="tenir" />);
    expect(equipe.container.querySelector('.gl-voile-layer')).not.toBeNull();
    expect(equipe.container.querySelector('.gl-voile-layer--projection')).toBeNull();
    expect(equipe.container.querySelector('.gl-voile-contour')).toBeNull();
  });

  test('une présentation inconnue ne change rien au plateau', () => {
    const { container } = render(<GLGameBoard {...baseProps} presentation="mystere" />);
    expect(scene(container).dataset.presentation).toBe('standard');
    expect(screen.getByTestId('gl-map-fullscreen-open')).toBeTruthy();
    expect(container.querySelector('.gl-map-roster')).not.toBeNull();
  });
});

// Audit d'interface du 30/12 (B15) : la tablette d'équipe recevait un 403 à chaque ouverture.
describe('GLGameBoard — zones déjà traversées', () => {
  const demandes = () => apiGL.mock.calls.filter(([url]) => /feuillet-zones/.test(url)).length;

  test('demandées au jeu classique, jamais en partie « Tenir »', () => {
    apiGL.mockClear();
    const tenir = render(
      <GLGameBoard
        {...baseProps}
        tenirLayers={{ carnet: null, voilePosition: -1 }}
        presentation="tenir"
      />,
    );
    expect(demandes()).toBe(0);
    tenir.unmount();
    render(<GLGameBoard {...baseProps} />);
    expect(demandes()).toBe(1);
  });
});

describe('GLGameBoard — épingles du poste du prof', () => {
  test('un seul nom, en entier ; les autres équipes en un point de couleur, nom lisible au clavier', () => {
    const { container } = render(
      <GLGameBoard
        {...baseProps}
        tenirLayers={{ carnet: null, voilePosition: -1 }}
        presentation="tenir"
        currentTeamId={2}
      />,
    );
    const [racines, crinieres] = container.querySelectorAll('.gl-board-team-pin');
    expect(crinieres).toHaveClass('gl-board-team-pin--nommee');
    expect(racines).toHaveClass('gl-board-team-pin--muette');
    expect(racines.getAttribute('aria-label')).toBe('Les Racines');
    fireEvent.click(racines);
    expect(racines).toHaveClass('gl-board-team-pin--nommee');
    expect(crinieres).toHaveClass('gl-board-team-pin--muette');
  });
});

describe('GLMapView — transmet la présentation au plateau', () => {
  const gameState = {
    game: { id: 10, title: 'Plateau 1', map_image_url: '/maps/map-foret.svg' },
    markers: [],
    teams: TEAMS,
  };

  test('sans prop : plateau standard', () => {
    const { container } = render(<GLMapView gameState={gameState} roster={ROSTER} />);
    expect(scene(container).dataset.presentation).toBe('standard');
    expect(screen.getByTestId('gl-map-fullscreen-open')).toBeTruthy();
  });

  test('presentation="tenir" : la scène épurée de l’écran d’équipe', () => {
    const { container } = render(
      <GLMapView gameState={gameState} roster={ROSTER} playerTeamId={1} presentation="tenir" />,
    );
    expect(scene(container).dataset.presentation).toBe('tenir');
    expect(screen.queryByTestId('gl-map-fullscreen-open')).toBeNull();
    expect(nomsDesBoutons(container).filter((n) => /plateau/i.test(n))).toEqual([
      'Recentrer le plateau',
    ]);
  });
});

// Lot ecrans-9 : la table de jeu ne vaut qu'en « Tenir » (`tenirLayers`), interrupteur allumé.
describe('GLGameBoard — table de jeu (`tableDeJeu`)', () => {
  const REPERES = [
    { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
    { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
  ];
  const enTenir = {
    ...baseProps,
    markers: REPERES,
    tenirLayers: { carnet: null, voilePosition: -1 },
  };
  const graves = () => screen.getByTestId('board-markers').getAttribute('data-graves');

  test('en « Tenir », table allumée : les cases sont gravées, dans les trois présentations', () => {
    for (const presentation of ['standard', 'tenir', 'projection']) {
      const { unmount } = render(
        <GLGameBoard {...enTenir} tableDeJeu presentation={presentation} />,
      );
      expect(graves()).toBe('oui');
      unmount();
    }
  });

  test('interrupteur coupé, ou hors « Tenir » : les cases d’aujourd’hui', () => {
    const coupe = render(<GLGameBoard {...enTenir} presentation="tenir" />);
    expect(graves()).toBe('non');
    coupe.unmount();
    render(<GLGameBoard {...baseProps} markers={REPERES} tableDeJeu presentation="tenir" />);
    expect(graves()).toBe('non');
  });

  test('GLMapView transmet l’interrupteur au plateau', () => {
    const gameState = {
      game: { id: 10, title: 'Plateau 1', map_image_url: '/maps/map-foret.svg' },
      markers: REPERES,
      teams: TEAMS,
    };
    render(
      <GLMapView
        gameState={gameState}
        roster={ROSTER}
        tenirLayers={enTenir.tenirLayers}
        tableDeJeu
        presentation="tenir"
      />,
    );
    expect(graves()).toBe('oui');
  });
});

describe('GLGameBoard — figurines (lot ecrans-9)', () => {
  const REPERES = [
    { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
    { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
    { id: 3, x_pct: 50, y_pct: 50, order_index: 2 },
    { id: 4, x_pct: 70, y_pct: 50, order_index: 3 },
  ];
  const equipes = [
    { ...TEAMS[0], titre: 'Gardiennes du gué', position_marker_id: 1 },
    { ...TEAMS[1], position_marker_id: 4 },
  ];
  const props = {
    ...baseProps,
    teams: equipes,
    markers: REPERES,
    currentTeamId: 2,
    tenirLayers: { carnet: null, voilePosition: 1 },
  };

  test('table allumée : fanions, fanion pâli sous le voile, étiquette lue sur l’épingle', () => {
    const { container } = render(<GLGameBoard {...props} tableDeJeu presentation="tenir" />);
    const fanions = screen.getAllByTestId('gl-board-mascot-fanion');
    // Un seul nom à la fois (`DEC-195`) : l'équipe dont c'est le tour.
    expect(fanions.map((f) => f.textContent)).toEqual(['', 'Les Crinières']);
    expect(fanions.map((f) => f.dataset.sousVoile ?? null)).toEqual(['true', null]);
    // Aucun mot du voile ni du titre à l'écran, hors du texte réservé aux lecteurs d'écran.
    expect(screen.queryByTestId('gl-board-mascot-titre')).toBeNull();
    expect(screen.queryByTestId('gl-board-mascot-voile')).toBeNull();
    const epingles = [...container.querySelectorAll('.gl-board-team-pin')];
    expect(epingles.every((e) => e.classList.contains('gl-board-team-pin--figurine'))).toBe(true);
    expect(epingles[0].textContent).toBe('Les Racines, Gardiennes du gué, sous le voile');
    expect(epingles[0].querySelector('.gl-visually-hidden').textContent).toBe(
      ', Gardiennes du gué, sous le voile',
    );
    expect(epingles[1].textContent).toBe('Les Crinières, voile à 2 cases');
    expect(epingles[0].dataset.teamId).toBe('1');
    // Une autre équipe se lit au toucher, à la place de la première.
    fireEvent.click(epingles[0]);
    expect(fanions.map((f) => f.textContent)).toEqual(['Les Racines', '']);
    expect(container.querySelector('.gl-board.gl-board--table')).not.toBeNull();
  });

  test('projection : figurines aussi, épingles en `span`', () => {
    const { container } = render(<GLGameBoard {...props} tableDeJeu presentation="projection" />);
    expect(screen.getAllByTestId('gl-board-mascot-fanion')).toHaveLength(2);
    const epingles = [...container.querySelectorAll('.gl-board-team-pin')];
    expect(epingles.map((e) => e.tagName)).toEqual(['SPAN', 'SPAN']);
    expect(epingles[0].textContent).toContain('sous le voile');
  });

  test('DEC-128 : fanions sans « Équipe » en tête, nom entier lu ; la tablette met son équipe devant', () => {
    const memePeuple = [
      { ...equipes[0], name: 'Equipe Gnomes 189' },
      { ...equipes[1], name: 'Équipe Gnomes 45', type: 'gnome' },
    ];
    const { container } = render(
      <GLGameBoard
        {...props}
        teams={memePeuple}
        tableDeJeu
        presentation="tenir"
        equipeMiseEnAvant={2}
      />,
    );
    const fanions = screen.getAllByTestId('gl-board-mascot-fanion');
    expect(fanions.map((f) => f.textContent)).toEqual(['', 'Gnomes 45']);
    // Le nom entier reste pour un lecteur d'écran et au survol.
    const epingles = [...container.querySelectorAll('.gl-board-team-pin')];
    expect(epingles[0].getAttribute('aria-label')).toBe(
      'Equipe Gnomes 189, Gardiennes du gué, sous le voile',
    );
    expect(epingles[1].getAttribute('aria-label')).toBe('Équipe Gnomes 45, voile à 2 cases');
    expect(epingles[1].getAttribute('title')).toBe('Équipe Gnomes 45');
    // Son pion passe au-dessus des autres.
    expect(epingles.map((e) => e.classList.contains('is-mien'))).toEqual([false, true]);
    const pions = [...container.querySelectorAll('[data-gl-board-mascot]')];
    expect(Number(pions[1].style.zIndex)).toBeGreaterThan(Number(pions[0].style.zIndex));
  });

  test('DEC-128 : en projection, les noms courts aussi, sans mise en avant', () => {
    const memePeuple = [
      { ...equipes[0], name: 'Equipe Gnomes 189' },
      { ...equipes[1], name: 'Equipe Licornes 787' },
    ];
    const { container } = render(
      <GLGameBoard
        {...props}
        teams={memePeuple}
        tableDeJeu
        presentation="projection"
        equipeMiseEnAvant={2}
      />,
    );
    const fanions = screen.getAllByTestId('gl-board-mascot-fanion');
    expect(fanions.map((f) => f.textContent)).toEqual(['', 'Licornes 787']);
    expect(container.querySelector('.gl-board-team-pin.is-mien')).toBeNull();
  });

  test('interrupteur coupé : les pilules et les épingles d’aujourd’hui', () => {
    const { container } = render(<GLGameBoard {...props} presentation="tenir" />);
    expect(screen.queryByTestId('gl-board-mascot-fanion')).toBeNull();
    expect(screen.getAllByTestId('gl-board-mascot-voile').map((v) => v.textContent)).toEqual([
      'sous le voile',
      'voile à 2 cases',
    ]);
    expect(container.querySelector('.gl-board-team-pin--figurine')).toBeNull();
    expect(container.querySelector('.gl-board--table')).toBeNull();
  });
});

describe('GLGameBoard — le tour sort du dessin (lot ecrans-9)', () => {
  const REPERES = [
    { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
    { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
  ];
  const avecTours = {
    ...baseProps,
    markers: REPERES,
    turnsEnabled: true,
    roundNumber: 3,
  };
  const enTenir = { ...avecTours, tenirLayers: { carnet: null, voilePosition: -1 } };

  test('« Tenir », table allumée, vu par un élève : aucun compteur dans le plateau', () => {
    for (const presentation of ['standard', 'tenir', 'projection']) {
      const { container, unmount } = render(
        <GLGameBoard {...enTenir} tableDeJeu presentation={presentation} />,
      );
      const plateau = container.querySelector('.gl-board-shell');
      expect(plateau).not.toBeNull();
      expect(plateau.querySelector('[data-testid="gl-board-turn-hud"]')).toBeNull();
      expect(plateau.querySelector('[data-testid="gl-board-turn-counter"]')).toBeNull();
      expect(plateau.textContent).not.toMatch(/Tour n°/);
      unmount();
    }
  });

  test('le jeu classique garde son compteur', () => {
    render(<GLGameBoard {...avecTours} tableDeJeu />);
    expect(screen.getByTestId('gl-board-turn-counter').textContent).toBe('Tour n°3');
  });

  test('interrupteur coupé : le compteur d’aujourd’hui en présentation standard', () => {
    render(<GLGameBoard {...enTenir} />);
    expect(screen.getByTestId('gl-board-turn-counter').textContent).toBe('Tour n°3');
  });

  test('le prof garde son outil de console (« Nouveau tour »)', () => {
    render(<GLGameBoard {...enTenir} tableDeJeu canManageTurn onNextTurn={() => {}} />);
    expect(screen.getByTestId('gl-board-turn-hud')).toBeTruthy();
    expect(screen.getByTestId('gl-board-turn-next').textContent).toBe('Nouveau tour');
  });
});

describe('GLGameBoard — le voile pâlit la peinture (lot ecrans-9)', () => {
  const avecVoile = {
    ...baseProps,
    markers: [
      { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
      { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
    ],
    tenirLayers: {
      carnet: { pages: [{ zoneKey: 'z1', etat: 'palie', contour: { x: 0.5, y: 0.5 } }] },
      voilePosition: 1,
    },
  };

  test('table allumée : la peinture du plateau pâlie, ni bande ni contour, au tableau aussi', () => {
    for (const presentation of ['tenir', 'projection']) {
      const { container, unmount } = render(
        <GLGameBoard {...avecVoile} tableDeJeu presentation={presentation} />,
      );
      const layer = container.querySelector('[data-testid="gl-voile-layer"]');
      expect(layer.getAttribute('data-mode')).toBe('palir');
      expect(layer.getAttribute('aria-label')).toBe('le voile');
      // La même image que le plateau, peinte une seconde fois.
      const plateau = container.querySelector('.gl-board-fit-layer img');
      expect(layer.querySelector('image').getAttribute('href')).toBe(plateau.getAttribute('src'));
      expect(layer.querySelectorAll('.gl-voile-page-palie')).toHaveLength(1);
      expect(container.querySelector('.gl-voile-bande')).toBeNull();
      expect(container.querySelector('.gl-voile-contour')).toBeNull();
      unmount();
    }
  });
});

describe('GLGameBoard — le fil doré de la Trame (lot ecrans-9)', () => {
  const avecPages = {
    ...baseProps,
    markers: [
      { id: 1, x_pct: 10, y_pct: 50, order_index: 0 },
      { id: 2, x_pct: 30, y_pct: 50, order_index: 1 },
    ],
    tenirLayers: {
      carnet: {
        pages: [
          { zoneKey: 'z1', etat: 'tenue', contour: { x: 0.3, y: 0.3 } },
          { zoneKey: 'z2', etat: 'tenue', contour: { x: 0.1, y: 0.7 } },
        ],
      },
      voilePosition: -1,
    },
  };

  test('table allumée : un fil par page tenue, sur la tablette comme au tableau', () => {
    for (const presentation of ['tenir', 'projection']) {
      const { unmount } = render(
        <GLGameBoard {...avecPages} tableDeJeu presentation={presentation} />,
      );
      const calque = screen.getByTestId('gl-trame-fils');
      expect(calque.querySelectorAll('.gl-trame-fil__trait')).toHaveLength(2);
      unmount();
    }
  });

  test('au camp, les fils scintillent ; interrupteur coupé : aucun fil', () => {
    const camp = render(
      <GLGameBoard
        {...avecPages}
        chapter={{ ...baseProps.chapter, status: 'ended' }}
        tableDeJeu
        presentation="projection"
      />,
    );
    expect(screen.getByTestId('gl-trame-fils').classList.contains('gl-trame-fils--camp')).toBe(
      true,
    );
    camp.unmount();
    render(<GLGameBoard {...avecPages} presentation="tenir" />);
    expect(screen.queryByTestId('gl-trame-fils')).toBeNull();
  });
});
