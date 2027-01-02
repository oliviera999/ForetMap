import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { GLProjectionPageLue } from '../../src/gl/components/tenir/projection/GLProjectionPageLue.jsx';
import {
  CORPS_PLANCHER,
  corpsQuiTient,
} from '../../src/gl/components/tenir/projection/useTexteQuiTient.js';

const FEUILLET = { titre: 'La source', texte: 'Une source.\n\nUn rocher.', signature: '— S.' };

afterEach(() => vi.restoreAllMocks());

/** Une boîte de 100 px dont le texte prend `parPixel` px de haut par pixel de corps (20 au départ). */
function simulerLaBoite(parPixel) {
  const corps = (el) => parseFloat(el.style.fontSize) || 20;
  const vrai = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, ...reste) =>
    el.classList?.contains('gl-projection-commande__page')
      ? { fontSize: `${corps(el)}px` }
      : vrai(el, ...reste),
  );
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(100);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function hauteur() {
    return Math.max(100, corps(this) * parPixel.valeur);
  });
}

describe('corpsQuiTient', () => {
  test('le corps voulu s’il tient, sinon le premier qui tient, jamais sous le plancher', () => {
    expect(corpsQuiTient(20, () => true)).toBe(20);
    expect(corpsQuiTient(20, (px) => px <= 18)).toBe(18);
    expect(corpsQuiTient(20.5, () => false)).toBe(CORPS_PLANCHER);
    expect(corpsQuiTient(14, () => false)).toBe(14);
  });
});

describe('GLProjectionPageLue', () => {
  test('le titre, tout le texte et la signature, à la taille de la feuille de style', () => {
    render(<GLProjectionPageLue feuillet={FEUILLET} />);
    const page = screen.getByTestId('gl-projection-page-lue');
    expect(page).toHaveTextContent('La source');
    expect(page).toHaveTextContent('Un rocher.');
    expect(screen.getByTestId('gl-page-signature')).toHaveTextContent('— S.');
    expect(page.style.fontSize).toBe('');
    expect(page).not.toHaveAttribute('tabindex');
  });

  test('trop long : le corps baisse ; au plancher, la page défile au clavier ; la place revient, la taille aussi', () => {
    const parPixel = { valeur: 5.5 };
    simulerLaBoite(parPixel);
    render(<GLProjectionPageLue feuillet={FEUILLET} />);
    const page = screen.getByTestId('gl-projection-page-lue');
    expect(page.style.fontSize).toBe('18px');
    expect(page).not.toHaveAttribute('tabindex');

    parPixel.valeur = 30;
    act(() => window.dispatchEvent(new Event('resize')));
    expect(page.style.fontSize).toBe(`${CORPS_PLANCHER}px`);
    expect(page).toHaveAttribute('tabindex', '0');

    parPixel.valeur = 2;
    act(() => window.dispatchEvent(new Event('resize')));
    expect(page.style.fontSize).toBe('');
    expect(page).not.toHaveAttribute('tabindex');
  });
});
