import { describe, expect, it } from 'vitest';
import {
  CADRES_PEINTS,
  IMAGE_ENTIERE,
  centreDeCadrage,
  echellesDeCadrage,
  rapportUtile,
  zoneUtile,
} from '../../src/gl/utils/glCadrageDuPlateau.js';

const FIT = { width: 900, height: 500 };

describe('le cadrage du plateau', () => {
  it('rogne la bordure peinte, jamais une case', () => {
    expect(zoneUtile({ plateau: 1, markers: [{ x_pct: 50, y_pct: 50 }] })).toEqual(
      CADRES_PEINTS[1],
    );
    expect(zoneUtile({ plateau: 1, markers: [{ x_pct: 96, y_pct: 5 }] })).toMatchObject({
      x1: 100,
      y0: 1,
    });
    expect(zoneUtile({ plateau: 1, markers: [{ x_pct: null, y_pct: null }] })).toEqual(
      CADRES_PEINTS[1],
    );
  });

  it('garde entière une image inconnue ou déposée par le prof', () => {
    expect(zoneUtile({ plateau: 9 })).toEqual(IMAGE_ENTIERE);
    expect(zoneUtile({ plateau: 1, imageDeposee: true })).toEqual(IMAGE_ENTIERE);
    expect(zoneUtile()).toEqual(IMAGE_ENTIERE);
  });

  it('remplit le cadre, dans la limite de rognage', () => {
    const cadre = { w: 900, h: 750 };
    expect(echellesDeCadrage({ cadre, fit: FIT, zone: IMAGE_ENTIERE })).toEqual({
      entiere: 1,
      remplie: 1.5,
    });
    expect(
      echellesDeCadrage({ cadre, fit: FIT, zone: IMAGE_ENTIERE, rognageMax: 1.2 }).remplie,
    ).toBeCloseTo(1.2);
    expect(echellesDeCadrage({ cadre: { w: 0, h: 0 }, fit: FIT, zone: IMAGE_ENTIERE })).toEqual({
      entiere: 1,
      remplie: 1,
    });
  });

  it('suit le pion sans montrer la bordure', () => {
    const base = { cadre: { w: 900, h: 750 }, fit: FIT, zone: IMAGE_ENTIERE, echelle: 1.5 };
    // Un tiers de la largeur dépasse : le centre va de 33,3 % à 66,7 %.
    expect(centreDeCadrage({ ...base, cible: { xp: 5, yp: 90 } }).xp).toBeCloseTo(33.33, 1);
    expect(centreDeCadrage({ ...base, cible: { xp: 45, yp: 90 } })).toEqual({ xp: 45, yp: 50 });
    expect(centreDeCadrage(base)).toEqual({ xp: 50, yp: 50 });
  });

  it('donne au cadre la forme de la peinture utile', () => {
    expect(rapportUtile(CADRES_PEINTS[4], { largeur: 2064, hauteur: 1152 })).toBeCloseTo(1.947, 2);
    expect(rapportUtile(IMAGE_ENTIERE, null)).toBe(0);
  });
});
