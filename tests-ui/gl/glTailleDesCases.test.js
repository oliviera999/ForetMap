import { describe, test, expect } from 'vitest';
import {
  DEPASSEMENT_IMAGE,
  PION_HAUTEUR,
  descenteDuPion,
  diametresMaxDesCases,
  ecartsEntreCases,
  largeurDuPion,
  zoomMaxDuPion,
  placeDuDessin,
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
    expect(largeurDuPion({ plateau: { largeur: 376 }, diametreDeCase: 19 })).toBe(38);
    expect(largeurDuPion({ plateau: { largeur: 376 }, diametreDeCase: 10 })).toBe(36);
    expect(largeurDuPion({ plateau: { largeur: 764 }, diametreDeCase: 40 })).toBe(72);
    expect(
      largeurDuPion({ plateau: { largeur: 1400 }, diametreDeCase: 70, projection: true }),
    ).toBeCloseTo(112);
    expect(largeurDuPion({ plateau: { largeur: 0 }, diametreDeCase: 0 })).toBe(0);
  });
});

describe('zoomMaxDuPion : jusqu’où un pion grossit avec la carte', () => {
  test('tablette : le personnage s’arrête à 96 px de haut ; téléphone : il grossit davantage', () => {
    expect(zoomMaxDuPion({ largeurPx: 64 }) * 64 * PION_HAUTEUR).toBeCloseTo(96, 0);
    expect(zoomMaxDuPion({ largeurPx: 38 })).toBeCloseTo(2.25, 1);
  });

  test('jamais moins de × 1,2 ni plus de × 2,5 ; à la projection, la borne haute', () => {
    expect(zoomMaxDuPion({ largeurPx: 110 })).toBe(1.2);
    expect(zoomMaxDuPion({ largeurPx: 20 })).toBe(2.5);
    expect(zoomMaxDuPion({ largeurPx: 0 })).toBe(2.5);
    expect(zoomMaxDuPion({ largeurPx: 110, projection: true })).toBe(2.5);
  });
});

describe('placeDuDessin : le personnage, et non son image, a la taille du pion', () => {
  // Deux packs de prod (256 × 256) : un gnome de 204 px de haut, une licorne de 190.
  const gnome = { largeur: 256, hauteur: 256, dessin: { x: 73, y: 39, l: 110, h: 204 } };
  const licorne = { largeur: 256, hauteur: 256, dessin: { x: 62, y: 53, l: 130, h: 190 } };
  /** Le personnage à l'écran : sa hauteur, ses pieds (depuis le bas du pion) et son milieu. */
  const rendu = (cadre, p, echelle = 1) => {
    const k = (p.hauteur * echelle) / cadre.hauteur;
    const milieuImage = p.gauche + p.largeur / 2;
    return {
      hauteur: cadre.dessin.h * k,
      pieds: p.bas + (cadre.hauteur - cadre.dessin.y - cadre.dessin.h) * k,
      milieu: milieuImage + (cadre.dessin.x + cadre.dessin.l / 2 - cadre.largeur / 2) * k,
    };
  };

  test('même hauteur d’un pack à l’autre, pieds sur la ligne, au milieu ; `displayScale` compris', () => {
    for (const cadre of [gnome, licorne]) {
      for (const echelle of [1, 1.4, 0.8]) {
        const r = rendu(cadre, placeDuDessin({ cadre, largeurPx: 60, echelle }), echelle);
        expect(r.hauteur).toBeCloseTo(60 * PION_HAUTEUR, 0);
        expect(r.pieds).toBeCloseTo(0, 0);
        expect(r.milieu).toBeCloseTo(30, 0);
      }
    }
  });

  test('un dessin très large est borné en largeur ; sans mesure, rien à placer', () => {
    const large = { largeur: 256, hauteur: 256, dessin: { x: 6, y: 150, l: 240, h: 90 } };
    const p = placeDuDessin({ cadre: large, largeurPx: 60 });
    expect((240 * p.largeur) / 256).toBeCloseTo(75, 0);
    expect(placeDuDessin({ cadre: null, largeurPx: 60 })).toBeNull();
    expect(placeDuDessin({ cadre: { largeur: 256, hauteur: 256 }, largeurPx: 60 })).toBeNull();
    expect(placeDuDessin({ cadre: gnome, largeurPx: 0 })).toBeNull();
  });
});

describe('descenteDuPion : la tête reste sous la bordure peinte', () => {
  test('rien au milieu du plateau, juste ce qui manque en haut, jamais loin de la case', () => {
    expect(descenteDuPion({ piedPx: 200, hauteurPx: 70, hautPx: 28 })).toBe(0);
    expect(descenteDuPion({ piedPx: 80, hauteurPx: 70, hautPx: 28 })).toBe(18);
    expect(descenteDuPion({ piedPx: 20, hauteurPx: 70, hautPx: 28 })).toBe(28);
  });

  test('groupe sur deux rangs : le rang de derrière compte', () => {
    expect(descenteDuPion({ piedPx: 100, hauteurPx: 70, hautPx: 28, fond: 0.38 })).toBe(25);
    expect(descenteDuPion({ piedPx: 20, hauteurPx: 70, hautPx: 28, fond: 0.38 })).toBe(39);
  });
});
