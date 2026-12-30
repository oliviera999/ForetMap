import { describe, test, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  rectDeReposDansLeCadre,
  useGlCadrageDuPlateau,
} from '../../src/gl/hooks/useGlCadrageDuPlateau.js';
import { computeContainRect } from '../../src/shared/pct-map/pctMapFit.js';
import { CADRES_PEINTS } from '../../src/gl/utils/glCadrageDuPlateau.js';

/** Les cadres mesurés sur l'écran d'équipe, puis les écrans entiers (grand plateau). */
const CADRES = [
  [378, 255],
  [482, 241],
  [740, 407],
  [607, 573],
  [819, 573],
  [844, 390],
  [1024, 768],
  [1366, 768],
];
const DEBOUT = [390, 844];
const TABLETTE_DEBOUT = [768, 1024];
const IMAGE = { w: 2072, h: 1176 };
const PEINTURE = CADRES_PEINTS[1];
const monter = (props) =>
  renderHook((p) => useGlCadrageDuPlateau(p), {
    initialProps: { cadrage: 'rempli', plateau: 1, peint: true, markers: [], ...props },
  });
const rect = (homeView, [w, h]) =>
  rectDeReposDansLeCadre({ homeView, imgSize: IMAGE, cadre: { w, h } });
/** Un point de l'image (en %), à l'écran. */
const placer = (r, xp, yp) => ({
  x: r.left + (xp / 100) * r.width,
  y: r.top + (yp / 100) * r.height,
});

describe('useGlCadrageDuPlateau — la carte remplit son cadre', () => {
  test.each(CADRES)('%i × %i : la peinture, sans sa pierre, couvre tout le cadre', (w, h) => {
    const { result } = monter();
    for (const pion of [null, { xp: 15, yp: 81 }, { xp: 44, yp: 40 }, { xp: 85, yp: 80 }]) {
      result.current.viserLePion(pion);
      const r = rect(result.current.homeView, [w, h]);
      const haut = placer(r, PEINTURE.x0, PEINTURE.y0);
      const bas = placer(r, PEINTURE.x1, PEINTURE.y1);
      expect(Math.max(haut.x, haut.y)).toBeLessThanOrEqual(0.01);
      expect(bas.x).toBeGreaterThanOrEqual(w - 0.01);
      expect(bas.y).toBeGreaterThanOrEqual(h - 0.01);
      if (!pion) continue;
      const p = placer(r, pion.xp, pion.yp);
      expect(p.x > 0 && p.x < w && p.y > 0 && p.y < h, 'le pion suivi est visible').toBe(true);
    }
  });

  test('tablette debout, en grand : l’image couvre l’écran, à un filet de pierre près', () => {
    const { result } = monter();
    result.current.viserLePion({ xp: 44, yp: 40 });
    const [w, h] = TABLETTE_DEBOUT;
    const r = rect(result.current.homeView, TABLETTE_DEBOUT);
    expect(Math.max(r.left, r.top)).toBeLessThanOrEqual(0);
    expect(r.left + r.width).toBeGreaterThanOrEqual(w);
    expect(r.top + r.height).toBeGreaterThanOrEqual(h);
    expect(placer(r, 50, PEINTURE.y0).y).toBeLessThan(h * 0.01);
  });

  test('téléphone debout, en grand : ni pierre ni bande, et le pion garde le milieu', () => {
    const { result } = monter();
    const [w, h] = DEBOUT;
    const pionPx = 36;
    result.current.mesurerLesPions({ pionPx, pions: [] });
    for (const pion of [
      { xp: 30, yp: 62 },
      { xp: 50, yp: 80 },
      { xp: 70, yp: 60 },
    ]) {
      // En route vers une case plus loin : la caméra le devance sans le laisser au bord.
      result.current.viserLePion(pion, { xp: pion.xp + 15, yp: 40 });
      const r = rect(result.current.homeView, DEBOUT);
      expect(r.width, 'un cinquième de la carte en largeur au moins').toBeLessThan(w * 5);
      const haut = placer(r, PEINTURE.x0, PEINTURE.y0);
      const bas = placer(r, PEINTURE.x1, PEINTURE.y1);
      expect(haut.y, 'la bordure du haut est hors de l’écran').toBeLessThanOrEqual(0.01);
      expect(bas.y, 'celle du bas aussi').toBeGreaterThanOrEqual(h - 0.01);
      const { x } = placer(r, pion.xp, pion.yp);
      expect(x).toBeGreaterThanOrEqual(w * 0.3 - 0.01);
      expect(x).toBeLessThanOrEqual(w * 0.7 + 0.01);
    }
  });

  test.each([...CADRES, DEBOUT, TABLETTE_DEBOUT])(
    '%i × %i, « entier » : la zone de jeu tient toute',
    (w, h) => {
      const { result } = monter({ cadrage: 'entier' });
      const r = rect(result.current.homeView, [w, h]);
      const haut = placer(r, PEINTURE.x0, PEINTURE.y0);
      const bas = placer(r, PEINTURE.x1, PEINTURE.y1);
      expect(Math.min(haut.x, haut.y)).toBeGreaterThanOrEqual(-0.01);
      expect(bas.x).toBeLessThanOrEqual(w + 0.01);
      expect(bas.y).toBeLessThanOrEqual(h + 0.01);
    },
  );

  test('« Toute la carte » vaut dès l’appel suivant du moteur, et « Recentrer » la défait', () => {
    const { result } = monter();
    const { homeView } = result.current;
    const remplie = rect(homeView, [607, 573]).width;
    act(() => {
      result.current.voirEntiere(true);
      expect(rect(homeView, [607, 573]).width).toBeLessThan(remplie);
    });
    expect(result.current.entiere).toBe(true);
    act(() => result.current.voirEntiere(false));
    expect(rect(homeView, [607, 573]).width).toBe(remplie);
    // La fonction donnée au moteur ne change pas d'un rendu à l'autre.
    expect(result.current.homeView).toBe(homeView);
  });

  test.each(['rempli', 'entier'])(
    '« %s » : au bord de la carte, aucun fanion n’est coupé',
    (cadrage) => {
      const { result } = monter({ cadrage });
      const cadre = [482, 241];
      const pionPx = 36;
      for (const pion of [
        { xp: 14.5, yp: 81 },
        { xp: 44, yp: 18 },
      ]) {
        result.current.mesurerLesPions({ pionPx, pions: [pion] });
        result.current.viserLePion(pion);
        const r = rect(result.current.homeView, cadre);
        const k = r.width / computeContainRect(IMAGE.w, IMAGE.h, ...cadre).width;
        const p = placer(r, pion.xp, pion.yp);
        expect(p.x - 1.04 * pionPx * k, 'à gauche').toBeGreaterThanOrEqual(-0.01);
        expect(p.y - 0.8 * pionPx * k, 'en haut').toBeGreaterThanOrEqual(-0.01);
      }
    },
  );

  test('éteint (éditeur, vitrine) : aucune vue de repos, le moteur garde l’image entière', () => {
    expect(monter({ cadrage: null }).result.current).toMatchObject({
      actif: false,
      homeView: null,
    });
  });

  test('image déposée par le prof : elle garde ses bords', () => {
    const { result } = monter({ peint: false });
    expect(result.current.zone).toEqual({ x0: 0, y0: 0, x1: 100, y1: 100 });
  });
});
