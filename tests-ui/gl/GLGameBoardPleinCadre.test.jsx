// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

/**
 * Le plateau dans son cadre : le toucher seul qui le met en grand, le bouton qui alterne « Toute la
 * carte » et « Recentrer », et ce qui ne doit pas changer (éditeur, vitrine). Moteur de carte réel.
 */

const etat = vi.hoisted(() => ({ marche: false }));
vi.mock('../../src/gl/hooks/useGLBoardMascotMotion.js', () => ({
  useGLBoardMascotMotion: () => ({
    getPositionForTeam: () => ({ xp: 50, yp: 50 }),
    getMotionForTeam: () => ({ walking: etat.marche }),
    moveTeamTo: () => {},
  }),
}));
vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => ({
  ...(await importOriginal()),
  apiGL: vi.fn(() => Promise.resolve({ zoneIds: [] })),
}));

const { GLGameBoard } = await import('../../src/gl/components/GLGameBoard.jsx');

const PROPS = {
  chapter: { title: 'Plateau 1', map_image_url: '/maps/map-foret.svg' },
  markers: [{ id: 5, label: 'Le gué', x_pct: 20, y_pct: 20, order_index: 0 }],
  teams: [{ id: 1, name: 'Les Racines', type: 'gnome', color: '#65a30d', position_marker_id: 5 }],
  roster: [],
  gameId: 10,
  watchTeamId: 1,
  onSelectTeam: () => {},
  presentation: 'tenir',
  cadrage: 'rempli',
};
const paysage = () => document.querySelector('.gl-board-fit-layer');
const toucher = (el) => {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 5, clientY: 5 });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 5, clientY: 5 });
  fireEvent.click(el, { clientX: 5, clientY: 5 });
};
const montrerLImage = () => fireEvent.load(document.querySelector('.gl-board-image'));
const attendre = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('GLGameBoard — la carte dans son cadre', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    etat.marche = false;
    // jsdom ne mesure rien : un cadre de 400 × 400, une image de 2 pour 1.
    for (const cle of ['clientWidth', 'clientHeight']) {
      vi.spyOn(HTMLElement.prototype, cle, 'get').mockReturnValue(400);
    }
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 400,
      bottom: 400,
      width: 400,
      height: 400,
    });
    for (const [cle, valeur] of [
      ['naturalWidth', 1000],
      ['naturalHeight', 500],
    ]) {
      vi.spyOn(HTMLImageElement.prototype, cle, 'get').mockReturnValue(valeur);
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  test('un toucher seul sur le paysage le dit, une fois écarté le double toucher', () => {
    const onToucher = vi.fn();
    render(<GLGameBoard {...PROPS} onToucher={onToucher} />);
    toucher(paysage());
    expect(onToucher).not.toHaveBeenCalled();
    attendre(320);
    expect(onToucher).toHaveBeenCalledTimes(1);
    toucher(paysage());
    attendre(120);
    fireEvent.pointerDown(paysage(), { pointerId: 1, clientX: 5, clientY: 5 });
    attendre(1000);
    expect(onToucher).toHaveBeenCalledTimes(1);
  });

  test('ni une case, ni une fouille armée, ni la mascotte que le prof pose', () => {
    const onToucher = vi.fn();
    const { rerender } = render(<GLGameBoard {...PROPS} onToucher={onToucher} />);
    toucher(document.querySelector('.gl-board-marker'));
    attendre(1000);
    rerender(<GLGameBoard {...PROPS} onToucher={onToucher} fouilleMode onFouille={() => {}} />);
    toucher(paysage());
    attendre(1000);
    rerender(<GLGameBoard {...PROPS} onToucher={onToucher} canMoveMascot selectedTeamId={1} />);
    toucher(paysage());
    attendre(1000);
    expect(onToucher).not.toHaveBeenCalled();
  });

  test('le bouton alterne « Toute la carte » et « Recentrer »', () => {
    render(<GLGameBoard {...PROPS} />);
    montrerLImage();
    attendre(500);
    const bouton = () => screen.getByRole('button', { name: /toute la carte|recentrer/i });
    const premier = bouton().textContent;
    expect(premier).toMatch(/toute la carte/i);
    act(() => fireEvent.click(bouton()));
    attendre(1000);
    expect(bouton().textContent).toMatch(/recentrer/i);
    act(() => fireEvent.click(bouton()));
    attendre(1000);
    expect(bouton().textContent).toBe(premier);
  });

  test('sans cadrage demandé : ni prolongement, ni « Toute la carte »', () => {
    const { container, rerender } = render(<GLGameBoard {...PROPS} cadrage={null} />);
    expect(container.querySelector('.gl-board-prolongement')).toBeNull();
    expect(screen.queryByRole('button', { name: /toute la carte/i })).toBeNull();
    rerender(<GLGameBoard {...PROPS} />);
    expect(container.querySelector('.gl-board-prolongement')).not.toBeNull();
  });

  test('le départ et l’arrivée du pion suivi sont dits', () => {
    const onMarche = vi.fn();
    const { rerender } = render(<GLGameBoard {...PROPS} onMarche={onMarche} />);
    expect(onMarche).toHaveBeenLastCalledWith(false);
    etat.marche = true;
    rerender(<GLGameBoard {...PROPS} onMarche={onMarche} zoom={1} />);
    expect(onMarche).toHaveBeenLastCalledWith(true);
  });
});
