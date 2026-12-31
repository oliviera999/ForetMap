import { describe, test, expect } from 'vitest';
import { placerLeFanion, visageDuPion } from '../../src/gl/utils/glPlaceDuFanion.js';

// Un pion de 60 × 70 debout en (100, 300) ; son nom fait 120 × 34, à droite d'abord.
const base = {
  pied: 300,
  pionPx: 70,
  hampe: 88,
  hampeMax: 280,
  cotes: [
    { vers: 'droite', x: 118, largeur: 120, hauteur: 34 },
    { vers: 'gauche', x: 82, largeur: 120, hauteur: 34 },
  ],
};
const pion = (x, pied) => visageDuPion({ x, pied, largeur: 60, hauteur: 70 });
const cache = ({ vers, hampe }, v) => {
  const cote = base.cotes.find((c) => c.vers === vers);
  const gauche = vers === 'gauche' ? cote.x - cote.largeur : cote.x;
  const haut = base.pied - hampe;
  return (
    gauche < v.droite - 0.5 &&
    gauche + cote.largeur > v.gauche + 0.5 &&
    haut < v.bas - 0.5 &&
    haut + cote.hauteur > v.haut + 0.5
  );
};

describe('placerLeFanion : le nom ne cache le visage d’aucune autre mascotte', () => {
  test('personne à côté : la hampe et le côté habituels', () => {
    expect(placerLeFanion({ ...base, visages: [] })).toEqual({ vers: 'droite', hampe: 88 });
    expect(placerLeFanion({ ...base, visages: [pion(400, 300)] }).hampe).toBe(88);
  });

  test('un pion sur la case voisine : la hampe s’allonge au-dessus de sa tête, du même côté', () => {
    const voisin = pion(170, 270);
    expect(cache({ vers: 'droite', hampe: 88 }, voisin)).toBe(true);
    const choix = placerLeFanion({ ...base, visages: [voisin] });
    expect(choix.vers).toBe('droite');
    expect(cache(choix, voisin)).toBe(false);
  });

  test('pas de place au-dessus : il change de côté', () => {
    const voisin = pion(170, 270);
    const choix = placerLeFanion({ ...base, hampeMax: 95, visages: [voisin] });
    expect(choix.vers).toBe('gauche');
    expect(cache(choix, voisin)).toBe(false);
  });

  test('aucune place libre : il en cache le moins possible, sans jamais sortir de la peinture', () => {
    const visages = [pion(170, 270), pion(30, 270)];
    const choix = placerLeFanion({ ...base, hampeMax: 95, visages });
    expect(choix.hampe).toBeGreaterThanOrEqual(88);
    expect(choix.hampe).toBeLessThanOrEqual(95);
  });
});
