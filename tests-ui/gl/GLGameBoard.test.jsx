import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GLGameBoard } from '../../src/gl/components/GLGameBoard.jsx';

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

vi.mock('../../src/gl/hooks/useGlPctMapGestures.js', () => ({
  useGlPctMapGestures: () => ({}),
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

describe('GLGameBoard', () => {
  beforeEach(() => {
    markerArrivalEnabledRef.value = null;
    reducedMotionRef.value = false;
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
});
