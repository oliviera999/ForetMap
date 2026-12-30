import { describe, test, expect } from 'vitest';
import {
  DEPASSEMENT_IMAGE,
  diametresMaxDesCases,
  ecartsEntreCases,
  largeurDuPion,
} from '../../src/gl/utils/glTailleDesCases.js';

const caseEn = (id, x_pct, y_pct = 50) => ({ id, x_pct, y_pct });
const TELEPHONE = { largeur: 400, hauteur: 200 };

describe('la taille des cases suit l’écart entre voisines', () => {
  test('l’écart se mesure en px à l’écran, dans les deux directions', () => {
    // 5 % de 400 = 20 px à l'horizontale ; 5 % de 200 = 10 px à la verticale.
    expect(ecartsEntreCases([caseEn(1, 10), caseEn(2, 15)], TELEPHONE)).toEqual([20, 20]);
    const [vertical] = ecartsEntreCases([caseEn(1, 10, 50), caseEn(2, 10, 55)], TELEPHONE);
    expect(vertical).toBeCloseTo(10);
  });

  test('chemin régulier : toutes les cases à l’écart, bord transparent de l’image compris', () => {
    const chemin = [1, 2, 3, 4, 5].map((i) => caseEn(i, i * 5));
    const { commun, parCase } = diametresMaxDesCases(chemin, TELEPHONE);
    expect(commun).toBeCloseTo(20 * DEPASSEMENT_IMAGE);
    expect([...parCase.values()].every((d) => d === commun)).toBe(true);
    // Un plateau deux fois plus grand : des cases deux fois plus grandes.
    expect(diametresMaxDesCases(chemin, { largeur: 800, hauteur: 400 }).commun).toBeCloseTo(
      commun * 2,
    );
  });

  test('un passage serré : seules ces cases rétrécissent, jamais deux voisines ne se couvrent', () => {
    const chemin = [caseEn(1, 5), caseEn(2, 10), caseEn(3, 15), caseEn(4, 18.6), caseEn(5, 23.6)];
    const { commun, parCase } = diametresMaxDesCases(chemin, TELEPHONE);
    expect(parCase.get(1)).toBe(commun);
    expect(parCase.get(3)).toBeLessThan(commun);
    for (let i = 1; i < chemin.length; i += 1) {
      const ecart = ((chemin[i].x_pct - chemin[i - 1].x_pct) / 100) * TELEPHONE.largeur;
      const pierres = (parCase.get(i) + parCase.get(i + 1)) / 2 / DEPASSEMENT_IMAGE;
      expect(pierres).toBeLessThanOrEqual(ecart + 0.01);
    }
  });

  test('deux cases au même point ne disparaissent pas ; plateau non mesuré : rien à borner', () => {
    const chemin = [caseEn(1, 5), caseEn(2, 10), caseEn(3, 10), caseEn(4, 15), caseEn(5, 20)];
    const { commun, parCase } = diametresMaxDesCases(chemin, TELEPHONE);
    expect(parCase.get(2)).toBeCloseTo(commun * 0.6);
    expect(diametresMaxDesCases(chemin, { largeur: 0, hauteur: 0 }).commun).toBe(0);
    expect(diametresMaxDesCases([caseEn(1, 5)], TELEPHONE).parCase.size).toBe(0);
    expect(diametresMaxDesCases(null, TELEPHONE).commun).toBe(0);
  });
});

describe('la largeur d’un pion suit celle des cases', () => {
  test('téléphone, tablette, projection, plateau non mesuré', () => {
    expect(largeurDuPion({ plateau: { largeur: 376 }, diametreDeCase: 19 })).toBeCloseTo(34.2);
    expect(largeurDuPion({ plateau: { largeur: 376 }, diametreDeCase: 10 })).toBe(32);
    expect(largeurDuPion({ plateau: { largeur: 764 }, diametreDeCase: 40 })).toBe(64);
    expect(
      largeurDuPion({ plateau: { largeur: 1400 }, diametreDeCase: 70, projection: true }),
    ).toBeCloseTo(98);
    expect(largeurDuPion({ plateau: { largeur: 0 }, diametreDeCase: 0 })).toBe(0);
  });
});
