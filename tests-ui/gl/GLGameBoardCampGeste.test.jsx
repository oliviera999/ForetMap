import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLGameBoard } from '../../src/gl/components/GLGameBoard.jsx';

/**
 * Lot J (audit du 03/12/2026, choix du prof du 02/12) — le prof qui pose une équipe sur le camp
 * d'une partie « Tenir » répond à « Compter comme arrivée au camp ? ». Oui : le déplacement part
 * avec `compterArrivee: true` et l'arrivée s'affiche. Non : le geste d'avant, à l'identique. La
 * question n'apparaît que pour le camp, en « Tenir », et pas pour une équipe déjà au camp. Le
 * déplacement passe par `onMarkerClick` (`moveMascotToMarker` de `useGlGameRuntime`).
 */

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    plateauBoardImg: () => '/uploads/media-library/image/2026/06/plateau-2.jpg',
    loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
  };
});

vi.mock('../../src/gl/hooks/useGLMarkerArrival.js', () => ({
  useGLMarkerArrival: () => ({
    popover: null,
    effectPopover: null,
    closePopover: vi.fn(),
    closeEffectPopover: vi.fn(),
    reshuffle: vi.fn(),
    setResult: vi.fn(),
    schedulePresentOnArrival: vi.fn(),
  }),
}));

const moveTeamTo = vi.fn();
vi.mock('../../src/gl/hooks/useGLBoardMascotMotion.js', () => ({
  useGLBoardMascotMotion: () => ({
    getPositionForTeam: () => ({ xp: 50, yp: 50 }),
    getMotionForTeam: () => ({}),
    moveTeamTo,
  }),
}));

// Les repères deviennent des boutons : un clic = le prof touche la case.
vi.mock('../../src/gl/components/GLBoardMarkers.jsx', () => ({
  GLBoardMarkers: ({ markers, onMarkerClick }) => (
    <div>
      {markers.map((m) => (
        <button key={m.id} type="button" onClick={() => onMarkerClick?.(m)}>
          {`case ${m.label}`}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('../../src/gl/components/GLBoardChrome.jsx', () => ({
  GLBoardChrome: () => null,
}));

const apiGL = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiGL: (...args) => apiGL(...args),
}));

const markers = [
  { id: 101, label: 'Départ', order_index: 0, x_pct: 10, y_pct: 10, event_type: 'start' },
  { id: 102, label: 'Étape', order_index: 1, x_pct: 40, y_pct: 40, event_type: 'point' },
  { id: 103, label: 'Camp', order_index: 2, x_pct: 80, y_pct: 80, event_type: 'point' },
];

const props = (extra = {}) => ({
  chapter: { map_image_url: '/maps/map-foret.svg', status: 'live' },
  markers,
  teams: [{ id: 1, name: 'Gnomes A', type: 'gnome', color: '#65a30d', position_marker_id: 101 }],
  gameId: 10,
  watchTeamId: 1,
  canMoveMascot: true,
  canRequestAction: false,
  markerArrivalEnabled: false,
  selectedTeamId: 1,
  currentTeamId: null,
  onMarkerClick: vi.fn(),
  tenirLayers: { carnet: null, voilePosition: -1 },
  ...extra,
});

const QUESTION = 'Compter comme arrivée au camp ?';
const URL_EVENTS = '/api/gl/games/10/events';
/** Les appels du déplacement seuls (le plateau charge aussi ses zones, etc.). */
const appelsDeplacement = () => apiGL.mock.calls.filter(([url]) => url === URL_EVENTS);

describe('GLGameBoard — camp atteint par un geste du prof (lot J)', () => {
  beforeEach(() => {
    apiGL.mockReset();
    apiGL.mockResolvedValue([]);
    moveTeamTo.mockReset();
  });

  test('« Tenir », clic sur le camp : la question et son aide apparaissent, rien ne part', () => {
    const p = props();
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    expect(screen.getByText(QUESTION)).toBeTruthy();
    const aide = screen.getByTestId('gl-camp-geste-aide').textContent;
    expect(aide).toMatch(/Avant-garde/);
    expect(aide).toMatch(/un seul dé/);
    expect(p.onMarkerClick).not.toHaveBeenCalled();
    expect(appelsDeplacement()).toHaveLength(0);
  });

  test('« Oui » : le déplacement passe par onMarkerClick avec `compterArrivee`, puis l’arrivée s’affiche', async () => {
    const onMarkerClick = vi.fn(() =>
      Promise.resolve({ id: 1, summary: { camp: true, premiereArrivee: true } }),
    );
    const p = props({ onMarkerClick });
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, compter l’arrivée' }));
    await waitFor(() => expect(screen.getByTestId('gl-camp-geste-resultat')).toBeTruthy());
    expect(onMarkerClick).toHaveBeenCalledTimes(1);
    expect(onMarkerClick).toHaveBeenCalledWith(markers[2], { teamId: 1, compterArrivee: true });
    // Le plateau n'envoie plus de déplacement lui-même.
    expect(appelsDeplacement()).toHaveLength(0);
    expect(screen.getByTestId('gl-camp-geste-resultat').textContent).toMatch(
      /Gnomes A arrive au camp la première/,
    );
  });

  test('« Oui » qui échoue : la question reste, avec un message', async () => {
    const onMarkerClick = vi.fn(() => Promise.resolve(null));
    render(<GLGameBoard {...props({ onMarkerClick })} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, compter l’arrivée' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/n’a pas abouti/));
    expect(screen.getByText(QUESTION)).toBeTruthy();
  });

  test('« Non » : le geste d’avant (onMarkerClick), sans `compterArrivee`', () => {
    const p = props();
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Non, seulement déplacer' }));
    expect(p.onMarkerClick).toHaveBeenCalledWith(markers[2]);
    expect(appelsDeplacement()).toHaveLength(0);
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  test('une autre case que le camp : pas de question', () => {
    const p = props();
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Étape' }));
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(p.onMarkerClick).toHaveBeenCalledWith(markers[1]);
  });

  test('jeu classique (pas de calques « Tenir ») : pas de question', () => {
    const p = props({ tenirLayers: null });
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(p.onMarkerClick).toHaveBeenCalledWith(markers[2]);
  });

  test('équipe déjà au camp : pas de question', () => {
    const p = props({
      teams: [
        { id: 1, name: 'Gnomes A', type: 'gnome', color: '#65a30d', position_marker_id: 103 },
      ],
    });
    render(<GLGameBoard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'case Camp' }));
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(p.onMarkerClick).toHaveBeenCalledWith(markers[2]);
  });
});
