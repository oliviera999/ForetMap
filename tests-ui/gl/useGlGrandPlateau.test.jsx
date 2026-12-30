import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  GRAND_APRES_MARCHE_MS,
  GRAND_APRES_VERDICT_MS,
  GRAND_FERMETURE_MS,
  useGlGrandPlateau,
} from '../../src/gl/hooks/useGlGrandPlateau.js';

/** jsdom n'anime rien : la fermeture est immédiate, sauf quand un test simule `animate`. */
const BASE = { situation: '1:jeu:ici', tour: 1 };
let grand;
const vue = {
  containerRef: { current: null },
  getImageRect: () => ({ left: 0, top: 0, width: 10, height: 5 }),
  rectDeRepos: () => ({ left: 0, top: 0, width: 10, height: 5 }),
  reframeFrom: vi.fn(),
  glideToRect: vi.fn(),
  fitMap: vi.fn(),
};
const vueRef = { current: vue };

function Ecran(props) {
  grand = useGlGrandPlateau({ vueRef, ...BASE, ...props });
  return (
    <div>
      <button type="button">Ailleurs</button>
      {grand.visible ? <div ref={grand.placeRef} data-testid="place" /> : null}
      <div ref={grand.plateauRef} data-testid="plateau" data-grand={grand.visible ? 'oui' : 'non'}>
        <button type="button" onClick={grand.visible ? grand.fermer : grand.ouvrir}>
          bascule
        </button>
      </div>
    </div>
  );
}
const enGrand = () => screen.getByTestId('plateau').getAttribute('data-grand') === 'oui';
const attendre = (ms) => act(() => vi.advanceTimersByTime(ms));
const basculer = () => fireEvent.click(screen.getByRole('button', { name: 'bascule' }));

describe('useGlGrandPlateau — la carte passe en grand, et revient toujours', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  test('le pion part : en grand ; posé, la carte reprend sa place un instant après', () => {
    const { rerender } = render(<Ecran />);
    const noeud = screen.getByTestId('plateau');
    expect(enGrand()).toBe(false);
    rerender(<Ecran deplacement />);
    expect(enGrand()).toBe(true);
    expect(grand.modal).toBe(false);
    rerender(<Ecran />);
    attendre(GRAND_APRES_MARCHE_MS - 50);
    expect(enGrand()).toBe(true);
    // Un second trajet (la case fait avancer) prolonge le premier.
    rerender(<Ecran deplacement />);
    attendre(3000);
    expect(enGrand()).toBe(true);
    rerender(<Ecran />);
    attendre(GRAND_APRES_MARCHE_MS + 10);
    expect(enGrand()).toBe(false);
    expect(vue.fitMap).toHaveBeenCalled();
    // Jamais démonté : c'est le même élément.
    expect(screen.getByTestId('plateau')).toBe(noeud);
  });

  test('fouille : en grand tant qu’elle est armée ; le verdict se voit avant le retour', () => {
    const { rerender } = render(<Ecran />);
    rerender(<Ecran fouille />);
    expect(enGrand()).toBe(true);
    expect(grand.modal).toBe(true);
    attendre(60_000);
    expect(enGrand()).toBe(true);
    rerender(<Ecran verdictAt={Date.now()} />);
    // Le carnet relu fait un autre rendu entre-temps : l'attente continue.
    attendre(300);
    rerender(<Ecran verdictAt={Date.now() - 300} />);
    attendre(GRAND_APRES_VERDICT_MS - 350);
    expect(enGrand()).toBe(true);
    attendre(GRAND_APRES_VERDICT_MS);
    expect(enGrand()).toBe(false);
  });

  test('« Arrêter de fouiller » : aussitôt', () => {
    const { rerender } = render(<Ecran fouille verdictAt={1} />);
    rerender(<Ecran verdictAt={1} />);
    attendre(1);
    expect(enGrand()).toBe(false);
  });

  test('ouvert à la main, puis une sonde jouée : le verdict se voit, et la carte se referme', () => {
    const { rerender } = render(<Ecran />);
    basculer();
    rerender(<Ecran verdictAt={Date.now()} />);
    expect(enGrand()).toBe(true);
    attendre(GRAND_APRES_VERDICT_MS + 10);
    expect(enGrand()).toBe(false);
  });

  test('une question, une péripétie, une page : dans le même rendu, et rien ne revient devant', () => {
    const { rerender } = render(<Ecran fouille />);
    rerender(<Ecran fouille coupe />);
    expect(enGrand()).toBe(false);
    rerender(<Ecran deplacement coupe />);
    expect(enGrand()).toBe(false);
    rerender(<Ecran />);
    attendre(5000);
    expect(enGrand()).toBe(false);
  });

  test.each([
    ['la main part ailleurs', '1:jeu:ailleurs'],
    ['le tour change', '2:jeu:ici'],
  ])('%s : l’écran normal, aussitôt', (_, situation) => {
    const { rerender } = render(<Ecran />);
    basculer();
    expect(enGrand()).toBe(true);
    rerender(<Ecran situation={situation} />);
    expect(enGrand()).toBe(false);
  });

  test('la main est ailleurs : rien ne s’agrandit seul, le bouton marche toujours', () => {
    render(<Ecran deplacement fouille seul={false} />);
    expect(enGrand()).toBe(false);
    basculer();
    expect(enGrand()).toBe(true);
  });

  test('refermé à la main pendant un agrandissement : plus d’ouverture seule de ce tour', () => {
    const { rerender } = render(<Ecran fouille />);
    fireEvent.keyDown(document, { key: 'Escape' });
    attendre(1);
    expect(enGrand()).toBe(false);
    rerender(<Ecran />);
    rerender(<Ecran deplacement />);
    expect(enGrand()).toBe(false);
    rerender(<Ecran deplacement tour={2} situation="2:jeu:ici" />);
    expect(enGrand()).toBe(true);
  });

  test('ouvert au toucher : reste ouvert, Échap ferme, le focus revient au bouton', () => {
    render(<Ecran />);
    const bouton = screen.getByRole('button', { name: 'bascule' });
    bouton.focus();
    basculer();
    expect(grand.modal).toBe(true);
    attendre(60_000);
    expect(enGrand()).toBe(true);
    // Le clavier reste dans la carte.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(bouton).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    attendre(1);
    expect(enGrand()).toBe(false);
    expect(bouton).toHaveFocus();
    basculer();
    expect(enGrand()).toBe(true);
  });

  test('pendant une marche, le focus ne bouge pas', () => {
    const { rerender } = render(<Ecran />);
    const ailleurs = screen.getByRole('button', { name: 'Ailleurs' });
    ailleurs.focus();
    rerender(<Ecran deplacement />);
    expect(ailleurs).toHaveFocus();
  });

  test('mouvement réduit : un déplacement ne change pas l’écran ; la fouille et le toucher, si', () => {
    const { rerender } = render(<Ecran reduit deplacement />);
    expect(enGrand()).toBe(false);
    rerender(<Ecran reduit fouille />);
    expect(enGrand()).toBe(true);
  });

  test('l’animation ne finit jamais (onglet caché) : l’écran est rendu quand même', () => {
    const annuler = vi.fn();
    Element.prototype.animate = vi.fn(() => ({ cancel: annuler }));
    const rects = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, right: 100, bottom: 80, width: 100, height: 80 });
    try {
      const { rerender } = render(<Ecran fouille />);
      expect(Element.prototype.animate).toHaveBeenCalledTimes(1);
      rerender(<Ecran />);
      attendre(0);
      expect(enGrand()).toBe(true);
      attendre(GRAND_FERMETURE_MS + 30);
      expect(enGrand()).toBe(false);
      expect(annuler).toHaveBeenCalled();
    } finally {
      rects.mockRestore();
      delete Element.prototype.animate;
    }
  });
});
