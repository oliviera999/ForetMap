import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const convention = { current: null };
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  plateauBoardImg: () => convention.current,
}));
vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  useGlAssetsReady: () => true,
}));

import { CADRES_PEINTS } from '../../src/gl/utils/glCadrageDuPlateau.js';
import { useRatioDuPlateau } from '../../src/gl/components/tenir/projection/useRatioDuPlateau.js';

const { x0, y0, x1, y1 } = CADRES_PEINTS[1];
const LARGE = (x1 - x0) / 100;
const HAUTE = (y1 - y0) / 100;

/** La cellule du plateau et son image, déjà chargée à la taille donnée. */
function cellule(src, largeur, hauteur) {
  const el = document.createElement('div');
  const img = document.createElement('img');
  img.className = 'gl-board-image';
  img.src = src;
  Object.defineProperty(img, 'naturalWidth', { value: largeur });
  Object.defineProperty(img, 'naturalHeight', { value: hauteur });
  el.appendChild(img);
  document.body.appendChild(el);
  return { ref: { current: el }, charger: () => act(() => img.dispatchEvent(new Event('load'))) };
}
const lire = (c, options) => {
  const { result } = renderHook(() => useRatioDuPlateau(c.ref, options));
  c.charger();
  return result.current;
};

describe('useRatioDuPlateau : la forme de la peinture utile', () => {
  beforeEach(() => {
    convention.current = '/uploads/media-library/plateau-1.webp';
  });

  test('l’image du plateau : sans sa bordure peinte', () => {
    const c = cellule('/uploads/media-library/plateau-1.webp', 2072, 1176);
    expect(lire(c, { plateau: 1 })).toBeCloseTo((2072 * LARGE) / (1176 * HAUTE), 3);
  });

  test('une case près d’un bord élargit la zone gardée', () => {
    const c = cellule('/uploads/media-library/plateau-1.webp', 2072, 1176);
    const ratio = lire(c, { plateau: 1, markers: [{ x_pct: 50, y_pct: 96 }] });
    expect(ratio).toBeCloseTo((2072 * LARGE) / (1176 * (1 - y0 / 100)), 3);
  });

  test('image déposée, repli, plateau inconnu : l’image entière', () => {
    const deposee = cellule('/uploads/maps/ma-foret.png', 1600, 1000);
    expect(lire(deposee, { plateau: 1 })).toBeCloseTo(1.6, 5);
    const inconnu = cellule('/uploads/media-library/plateau-1.webp', 1600, 1000);
    expect(lire(inconnu, { plateau: 9 })).toBeCloseTo(1.6, 5);
  });

  test('avant l’image : la forme attendue, rien ne saute à son arrivée', () => {
    const ref = { current: document.createElement('div') };
    const { result } = renderHook(() => useRatioDuPlateau(ref, { plateau: 1 }));
    expect(result.current).toBeCloseTo((1376 * LARGE) / (768 * HAUTE), 3);
  });
});
