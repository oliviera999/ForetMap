// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { useGlViseeAuPlateau } from '../../src/gl/hooks/useGlViseeAuPlateau.js';
import { GLGrandPlateauCommandes } from '../../src/gl/components/tenir/GLGrandPlateau.jsx';
import {
  useGlCadrageDuPlateau,
  useGlCameraDuPlateau,
} from '../../src/gl/hooks/useGlCadrageDuPlateau.js';

/**
 * La visée (fouille, sonde) sur le plateau de l'écran d'équipe : quand la carte se montre entière,
 * quand la barre reste à côté d'elle, et quand la caméra se recadre.
 */

const boardProps = vi.hoisted(() => ({ last: null }));
vi.mock('../../src/gl/components/GLGameBoard.jsx', () => ({
  GLGameBoard: (props) => {
    boardProps.last = props;
    return <div />;
  },
}));

import { CARTE_ENTIERE_MEDIA, GLMapView } from '../../src/gl/components/GLMapView.jsx';

const FERME = { visible: false, retour: false, vaOuvrir: false, motif: null };
const OUVERT = { visible: true, retour: false, vaOuvrir: false, motif: 'fouille' };
const monter = (initialProps) =>
  renderHook((p) => useGlViseeAuPlateau({ apresVerdictMs: 950, ...p }), { initialProps });

describe('useGlViseeAuPlateau', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('le grand plateau va s’ouvrir : la carte attend qu’il y soit pour se montrer entière', () => {
    const { result, rerender } = monter({
      visee: 'fouille',
      grand: { ...FERME, vaOuvrir: true },
    });
    expect(result.current.carteEntiere).toBe(false);
    rerender({ visee: 'fouille', compte: '2 fouilles', grand: OUVERT });
    expect(result.current.carteEntiere).toBe(true);
    expect(result.current.barre).toEqual({ visee: 'fouille', compte: '2 fouilles', jouee: false });
  });

  test('pendant une marche déjà en grand, la fouille armée cadre et montre la barre aussitôt', () => {
    const { result, rerender } = monter({ grand: { ...OUVERT, motif: 'marche' } });
    expect(result.current).toEqual({ carteEntiere: false, barre: null });
    rerender({ visee: 'fouille', grand: OUVERT });
    expect(result.current.carteEntiere).toBe(true);
    expect(result.current.barre?.visee).toBe('fouille');
  });

  test('sonde, à l’écran normal : la carte entière, sans barre', () => {
    const { result } = monter({ visee: 'sonde', grand: FERME });
    expect(result.current).toEqual({ carteEntiere: true, barre: null });
  });

  test('après le verdict, la vue et la barre restent le temps de le voir', () => {
    const { result, rerender } = monter({ visee: 'fouille', compte: '2 fouilles', grand: OUVERT });
    rerender({ verdictAt: 12, grand: OUVERT });
    expect(result.current.carteEntiere).toBe(true);
    expect(result.current.barre).toEqual({ visee: 'fouille', compte: '2 fouilles', jouee: true });
    // Le cadre se referme : l'image vise déjà la vue remplie, la barre garde sa place.
    rerender({ verdictAt: 12, grand: { ...OUVERT, retour: true } });
    expect(result.current.carteEntiere).toBe(false);
    expect(result.current.barre?.jouee).toBe(true);
    rerender({ verdictAt: 12, grand: FERME });
    expect(result.current.barre).toBeNull();
  });

  test('à l’écran normal, la carte entière revient à la vue remplie après le délai', () => {
    const { result, rerender } = monter({ visee: 'sonde', grand: FERME });
    rerender({ verdictAt: 12, grand: FERME });
    expect(result.current.carteEntiere).toBe(true);
    act(() => vi.advanceTimersByTime(949));
    expect(result.current.carteEntiere).toBe(true);
    act(() => vi.advanceTimersByTime(2));
    expect(result.current.carteEntiere).toBe(false);
  });

  test('désarmée sans verdict : rien n’est gardé, même quand un verdict tombe ensuite', () => {
    const { result, rerender } = monter({ visee: 'fouille', grand: FERME });
    rerender({ grand: FERME });
    expect(result.current.carteEntiere).toBe(false);
    // Le verdict d'une page tenue, plus tard : ce n'est pas celui d'une visée.
    rerender({ verdictAt: 40, grand: FERME });
    expect(result.current.carteEntiere).toBe(false);
  });

  test('« Arrêter de fouiller » : rien ne bouge avant que le cadre se referme', () => {
    const { result, rerender } = monter({ visee: 'fouille', grand: OUVERT });
    rerender({ grand: OUVERT });
    expect(result.current.carteEntiere).toBe(true);
    expect(result.current.barre?.jouee).toBe(true);
    rerender({ grand: { ...OUVERT, retour: true } });
    expect(result.current.carteEntiere).toBe(false);
  });

  test('ouverte à la main, la carte qui reste en grand perd sa barre', () => {
    const aLaMain = { ...OUVERT, motif: 'main' };
    const { result, rerender } = monter({ visee: 'fouille', grand: aLaMain });
    rerender({ grand: aLaMain });
    expect(result.current).toEqual({ carteEntiere: false, barre: null });
  });
});

describe('GLMapView — la carte entière pendant la visée, sur tablette seulement', () => {
  const ecranDe = (grand) => {
    window.matchMedia = (query) => ({
      matches: grand && query === CARTE_ENTIERE_MEDIA,
      addEventListener() {},
      removeEventListener() {},
    });
  };
  afterEach(() => {
    delete window.matchMedia;
  });

  test.each([
    ['tablette, visée', true, { carteEntiere: true }, 'entier'],
    ['tablette, sans visée', true, {}, 'rempli'],
    ['téléphone, visée', false, { carteEntiere: true }, 'rempli'],
    ['éditeur', true, { carteEntiere: true, feuilletZoneEditMode: true }, null],
  ])('%s', (_nom, grand, props, attendu) => {
    ecranDe(grand);
    render(<GLMapView {...props} />);
    expect(boardProps.last.cadrage).toBe(attendu);
  });
});

describe('useGlCameraDuPlateau — la visée recadre', () => {
  test('aussitôt, même carte déplacée ; le bouton de cadrage s’efface tant qu’elle n’a pas bougé', () => {
    const viewport = { fitMap: vi.fn(), fitMapAnimated: vi.fn(), followHome: vi.fn() };
    const { result, rerender } = renderHook(
      ({ mode, atHome }) => {
        const cadrage = useGlCadrageDuPlateau({
          cadrage: mode,
          plateau: 1,
          peint: true,
          markers: [],
        });
        return useGlCameraDuPlateau({
          cadrage,
          viewport: { ...viewport, atHome },
          team: null,
          position: null,
        });
      },
      { initialProps: { mode: 'rempli', atHome: false } },
    );
    expect(viewport.fitMap).not.toHaveBeenCalled();
    rerender({ mode: 'entier', atHome: false });
    expect(viewport.fitMap).toHaveBeenCalledTimes(1);
    expect(result.current.sansObjet).toBe(false);
    rerender({ mode: 'entier', atHome: true });
    expect(result.current).toMatchObject({ sansObjet: true, offreTout: false });
    rerender({ mode: 'rempli', atHome: true });
    expect(viewport.fitMapAnimated).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ sansObjet: false, offreTout: true });
  });
});

describe('GLGrandPlateauCommandes — le toucher parti', () => {
  const tete = (props) =>
    render(
      <GLGrandPlateauCommandes grand={{ visible: true }} visee="fouille" {...props} />,
    ).container.querySelector('.gl-grand-plateau__tete');

  test('la phrase et « Arrêter de fouiller » s’effacent, sans bouton grisé', () => {
    const jouee = tete({ jouee: true });
    expect(jouee).toHaveClass('is-jouee');
    expect(jouee.querySelector('button')).not.toBeDisabled();
  });

  test('tant que la carte attend, ils sont là', () => {
    expect(tete({})).not.toHaveClass('is-jouee');
  });
});
