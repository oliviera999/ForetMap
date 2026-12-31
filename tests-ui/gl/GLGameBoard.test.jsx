import { beforeAll, describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  GLKraaWitnessADemande,
  GLPageArracheeADemande,
} from '../../src/gl/components/glMorceauxADemande.js';
import { GLGameBoard } from '../../src/gl/components/GLGameBoard.jsx';
import { LOUPE_DELAI_MS } from '../../src/gl/hooks/useGlPctMapGestures.js';

const plateauBoardImgMock = vi.fn(() => '/uploads/media-library/image/2026/06/plateau-2.jpg');

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    plateauBoardImg: (...args) => plateauBoardImgMock(...args),
    loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
  };
});

const markerArrivalEnabledRef = { value: null };

vi.mock('../../src/gl/hooks/useGLMarkerArrival.js', () => ({
  useGLMarkerArrival: (options) => {
    markerArrivalEnabledRef.value = options.enabled;
    return {
      popover: null,
      effectPopover: null,
      closePopover: vi.fn(),
      closeEffectPopover: vi.fn(),
      reshuffle: vi.fn(),
      setResult: vi.fn(),
      schedulePresentOnArrival: vi.fn(),
    };
  },
}));

vi.mock('../../src/gl/hooks/useGLBoardMascotMotion.js', () => ({
  useGLBoardMascotMotion: () => ({
    getPositionForTeam: () => ({ xp: 50, yp: 50 }),
    getMotionForTeam: () => ({}),
    moveTeamTo: vi.fn(),
  }),
}));

vi.mock('../../src/gl/components/GLBoardMarkers.jsx', () => ({
  GLBoardMarkers: ({ markerPathNumbers }) => (
    <div
      data-testid="board-markers"
      data-has-path-numbers={markerPathNumbers != null ? '1' : '0'}
    />
  ),
}));

vi.mock('../../src/gl/components/GLBoardChrome.jsx', () => ({
  GLBoardChrome: () => null,
}));

// Les gestes du plateau : un objet vide par défaut ; la loupe (lot ecrans-10) reste la vraie.
const gesturesRef = { value: {} };
vi.mock('../../src/gl/hooks/useGlPctMapGestures.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useGlPctMapGestures: () => gesturesRef.value,
}));

const reducedMotionRef = { value: false };
vi.mock('../../src/gl/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => reducedMotionRef.value,
}));

const baseProps = {
  chapter: { map_image_url: '/maps/map-foret.svg' },
  markers: [],
  teams: [{ id: 1, name: 'Eq', type: 'gnome', color: '#65a30d' }],
  gameId: 10,
  watchTeamId: 1,
  canMoveMascot: false,
  canRequestAction: false,
  markerArrivalEnabled: true,
  selectedTeamId: null,
  currentTeamId: null,
};

// L'oiseau se charge juste après la carte : ces tests le veulent dès le premier rendu.
beforeAll(() =>
  Promise.all([GLKraaWitnessADemande.precharger(), GLPageArracheeADemande.precharger()]),
);

describe('GLGameBoard', () => {
  beforeEach(() => {
    markerArrivalEnabledRef.value = null;
    reducedMotionRef.value = false;
    gesturesRef.value = {};
    plateauBoardImgMock.mockClear();
  });

  test('useGLMarkerArrival enabled quand markerArrivalEnabled=true', () => {
    render(<GLGameBoard {...baseProps} markerArrivalEnabled />);
    expect(markerArrivalEnabledRef.value).toBe(true);
  });

  test('useGLMarkerArrival désactivé quand markerArrivalEnabled=false', () => {
    render(<GLGameBoard {...baseProps} markerArrivalEnabled={false} />);
    expect(markerArrivalEnabledRef.value).toBe(false);
  });

  test('affiche le fond plateau conventionnel après chargement des assets', async () => {
    render(<GLGameBoard {...baseProps} chapter={{ title: 'Savane', plateau_number: 2 }} />);
    await waitFor(() => {
      expect(plateauBoardImgMock).toHaveBeenCalledWith(2);
    });
    expect(screen.getByRole('img', { name: 'Savane' })).toHaveAttribute(
      'src',
      '/uploads/media-library/image/2026/06/plateau-2.jpg',
    );
  });

  test('masque les numéros de parcours par défaut', () => {
    const { container } = render(
      <GLGameBoard
        {...baseProps}
        markers={[{ id: 1, label: 'Départ', x_pct: 10, y_pct: 20, order_index: 0 }]}
        boardMovement={{ isNumberedPath: true, startIndex: 1 }}
      />,
    );
    expect(container.querySelector('[data-has-path-numbers="0"]')).toBeTruthy();
  });

  test('affiche les numéros de parcours si réglage actif en mode numéroté', () => {
    const { container } = render(
      <GLGameBoard
        {...baseProps}
        markers={[{ id: 1, label: 'Départ', x_pct: 10, y_pct: 20, order_index: 0 }]}
        boardMovement={{ isNumberedPath: true, startIndex: 1 }}
        showMarkerPathNumbers
      />,
    );
    expect(container.querySelector('[data-has-path-numbers="1"]')).toBeTruthy();
  });

  describe('table de jeu, la fouille armée (lot ecrans-10)', () => {
    const tenirLayers = { carnet: { pages: [], empreintes: [], kraa: null }, voilePosition: -1 };
    const plateau = (props = {}) => (
      <GLGameBoard
        {...baseProps}
        tenirLayers={tenirLayers}
        tableDeJeu
        presentation="tenir"
        fouilleMode={false}
        onFouille={vi.fn()}
        {...props}
      />
    );

    test('le reflet doré traverse la peinture une fois par fouille armée', () => {
      const { rerender } = render(plateau());
      expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
      rerender(plateau({ fouilleMode: true }));
      const reflet = screen.getByTestId('gl-reflet-dore');
      expect(reflet).toHaveAttribute('aria-hidden', 'true');
      expect(reflet).toHaveAttribute('data-passage', '1');
      // Un nouveau rendu, fouille toujours armée : le reflet ne rejoue pas.
      rerender(plateau({ fouilleMode: true, roundNumber: 3 }));
      expect(screen.getByTestId('gl-reflet-dore')).toHaveAttribute('data-passage', '1');
      // Désarmée puis réarmée : il repasse, une fois.
      rerender(plateau({ fouilleMode: false }));
      rerender(plateau({ fouilleMode: true }));
      expect(screen.getByTestId('gl-reflet-dore')).toHaveAttribute('data-passage', '2');
    });

    test('fouille armée : pierres, figurines et fanions laissent passer le toucher', () => {
      const cadre = () => document.querySelector('.gl-board');
      const { rerender } = render(plateau());
      expect(cadre()).not.toHaveClass('gl-board--vise');
      rerender(plateau({ fouilleMode: true }));
      expect(cadre()).toHaveClass('gl-board--vise');
      // jsdom n'applique pas les feuilles : la règle se lit (le vrai toucher : gl-tenir-sonde).
      const feuille = fs.readFileSync('src/gl/styles/gl-tenir.css', 'utf8');
      expect(feuille).toMatch(
        /\.gl-board--vise :is\(\.gl-board-marker, \.gl-board-mascot, \.gl-board-team-pin\) \{\s*pointer-events: none;/,
      );
    });

    test('la lanterne : montée en fouille sur la tablette, jamais au tableau ni interrupteur coupé', () => {
      const { rerender, unmount } = render(plateau());
      expect(screen.queryByTestId('gl-lanterne')).toBeNull();
      rerender(plateau({ fouilleMode: true }));
      expect(screen.getByTestId('gl-lanterne')).toHaveAttribute('aria-hidden', 'true');
      rerender(plateau({ fouilleMode: true, presentation: 'projection' }));
      expect(screen.queryByTestId('gl-lanterne')).toBeNull();
      rerender(plateau({ fouilleMode: true, tableDeJeu: false }));
      expect(screen.queryByTestId('gl-lanterne')).toBeNull();
      unmount();
    });

    test('pas de reflet en mouvement réduit, ni au tableau, ni interrupteur coupé', () => {
      reducedMotionRef.value = true;
      const { unmount } = render(plateau({ fouilleMode: true }));
      expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
      unmount();
      reducedMotionRef.value = false;
      const projection = render(plateau({ fouilleMode: true, presentation: 'projection' }));
      expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
      projection.unmount();
      render(plateau({ fouilleMode: true, tableDeJeu: false }));
      expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
    });
  });

  // Étape 6 : au tableau, la classe voit le résultat d'une fouille, jamais sa visée.
  test('projection : l’oiseau, les plumes et la page arrachée, jamais la lanterne', () => {
    const avant = {
      pages: [{ zoneKey: 'z1', etat: 'revelee', contour: { x: 0.4, y: 0.5 }, trouveePar: null }],
      empreintes: [{ id: 1, teamId: 1, x: 0.2, y: 0.3, verdict: 'tiede', sonde: false }],
      kraa: { x: 0.2, y: 0.3, etat: 'tiede', at: 't1' },
    };
    const apres = {
      ...avant,
      pages: [{ ...avant.pages[0], etat: 'trouvee', trouveePar: { id: 1, name: 'Eq' } }],
      kraa: { x: 0.4, y: 0.5, etat: 'page_trouvee', at: 't2' },
    };
    const tableau = (carnet) => (
      <GLGameBoard
        {...baseProps}
        watchTeamId={null}
        presentation="projection"
        tableDeJeu
        tenirLayers={{ carnet, voilePosition: -1 }}
        // Même si un appelant le passait, le tableau ne montre jamais la visée.
        fouilleMode
        onFouille={vi.fn()}
      />
    );
    const { rerender } = render(tableau(avant));
    expect(screen.queryByTestId('gl-lanterne')).toBeNull();
    expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
    expect(screen.getAllByTestId('gl-plume')).toHaveLength(1);
    expect(screen.getByTestId('gl-kraa')).toHaveAttribute('data-phase', 'perche');
    rerender(tableau(apres));
    expect(screen.getByTestId('gl-kraa')).toHaveAttribute('data-phase', 'vol');
    expect(screen.getByTestId('gl-page-arrachee')).toHaveAttribute('data-zone-key', 'z1');
    expect(screen.queryByTestId('gl-lanterne')).toBeNull();
  });

  describe('table de jeu, la loupe de précision (lot ecrans-10)', () => {
    const tenirLayers = { carnet: { pages: [], empreintes: [], kraa: null }, voilePosition: -1 };
    /** Le cadre fait 400 × 300 px ; l'image le remplit (le calque « fit » aussi). */
    function monter(props = {}) {
      const containerRef = { current: null };
      gesturesRef.value = {
        containerRef,
        // Le toucher bref passe par le clic du plateau, comme avant.
        toImagePct: (clientX, clientY) => ({ x: (clientX / 400) * 100, y: (clientY / 300) * 100 }),
      };
      const onFouille = vi.fn();
      const vue = render(
        <GLGameBoard
          {...baseProps}
          tenirLayers={tenirLayers}
          tableDeJeu
          presentation="tenir"
          fouilleMode
          onFouille={onFouille}
          {...props}
        />,
      );
      const cadre = containerRef.current;
      const rect = { left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 };
      cadre.getBoundingClientRect = () => rect;
      cadre.querySelector('.gl-board-fit-layer').getBoundingClientRect = () => rect;
      const cible = cadre.querySelector('img');
      const pointeur = (type, clientX, clientY, pointerId = 1) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(event, { clientX, clientY, pointerId, pointerType: 'touch' });
        act(() => {
          cible.dispatchEvent(event);
        });
      };
      const clic = (clientX, clientY) => {
        act(() => {
          fireEvent.click(cible, { clientX, clientY });
        });
      };
      return { ...vue, cadre, onFouille, pointeur, clic };
    }

    afterEach(() => vi.useRealTimers());

    test('appui long puis relâché : le paysage grossit, une seule fouille, au point sous le doigt', () => {
      vi.useFakeTimers();
      const { cadre, onFouille, pointeur, clic } = monter();
      pointeur('pointerdown', 100, 150);
      act(() => {
        vi.advanceTimersByTime(LOUPE_DELAI_MS);
      });
      expect(cadre).toHaveClass('is-loupe');
      expect(cadre.style.getPropertyValue('--gl-loupe-ox')).toBe('100px');
      // Le doigt glisse pour viser, puis se lève.
      pointeur('pointermove', 120, 150);
      pointeur('pointerup', 120, 150);
      // Le clic que le navigateur envoie ensuite est avalé : la fouille ne part qu'une fois.
      clic(120, 150);
      expect(onFouille).toHaveBeenCalledTimes(1);
      expect(onFouille).toHaveBeenCalledWith({ x: 0.3, y: 0.5 });
      expect(cadre).not.toHaveClass('is-loupe');
    });

    test('toucher bref : la fouille de toujours, une seule', () => {
      vi.useFakeTimers();
      const { cadre, onFouille, pointeur, clic } = monter();
      pointeur('pointerdown', 200, 150);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      pointeur('pointerup', 200, 150);
      clic(200, 150);
      expect(cadre).not.toHaveClass('is-loupe');
      expect(onFouille).toHaveBeenCalledTimes(1);
      expect(onFouille).toHaveBeenCalledWith({ x: 0.5, y: 0.5 });
    });

    test('glisser hors du plateau annule : aucune fouille', () => {
      vi.useFakeTimers();
      const { cadre, onFouille, pointeur, clic } = monter();
      pointeur('pointerdown', 100, 150);
      act(() => {
        vi.advanceTimersByTime(LOUPE_DELAI_MS);
      });
      pointeur('pointermove', 450, 150);
      pointeur('pointerup', 450, 150);
      clic(450, 150);
      expect(onFouille).not.toHaveBeenCalled();
      expect(cadre).not.toHaveClass('is-loupe');
    });

    test('un doigt qui bouge avant l’appui long fait un pan : pas de loupe', () => {
      vi.useFakeTimers();
      const { cadre, pointeur } = monter();
      pointeur('pointerdown', 100, 150);
      pointeur('pointermove', 140, 150);
      act(() => {
        vi.advanceTimersByTime(LOUPE_DELAI_MS);
      });
      expect(cadre).not.toHaveClass('is-loupe');
    });

    test('interrupteur coupé : pas de loupe', () => {
      vi.useFakeTimers();
      const { cadre, pointeur } = monter({ tableDeJeu: false });
      pointeur('pointerdown', 100, 150);
      act(() => {
        vi.advanceTimersByTime(LOUPE_DELAI_MS);
      });
      expect(cadre).not.toHaveClass('is-loupe');
    });
  });
});
