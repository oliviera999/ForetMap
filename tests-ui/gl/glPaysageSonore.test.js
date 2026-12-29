import { describe, test, expect } from 'vitest';
import {
  PAYSAGES,
  paysageDuMoment,
  paysageSEntend,
  sonsRetiresParLeVoile,
} from '../../src/gl/utils/glPaysageSonore.js';

/** Vingt et une cases de forêt, la case de passage, puis dix cases de landes (plateau 3). */
const cases = [
  ...Array.from({ length: 21 }, () => 'foret_caducifoliee'),
  'transition',
  ...Array.from({ length: 10 }, () => 'landes'),
].map((sous_biome_slug, i) => ({ id: i + 1, order_index: (i + 1) * 10, sous_biome_slug }));

const entendus = (entree) =>
  paysageDuMoment({ biomeSlug: 'foret_caducifoliee', markers: cases, ...entree })
    .sons.filter((s) => s.sEntend)
    .map((s) => s.cle);

describe('le paysage sonore d’un milieu', () => {
  test('un son se tait à chaque quart de la forêt recouvert ; au bout, plus un chant', () => {
    const retires = (voile) => sonsRetiresParLeVoile(cases, 'foret_caducifoliee', voile, 4);
    expect([-1, 0, 5, 6, 10, 11, 15, 16, 20, 31].map(retires)).toEqual([
      0, 1, 2, 2, 3, 3, 4, 4, 4, 4,
    ]);
    expect(entendus({ voile: -1 })).toHaveLength(4);
    expect(entendus({ voile: 0 })).toEqual(['merle-noir', 'crapaud-commun', 'chouette-hulotte']);
    expect(entendus({ voile: 20 })).toEqual([]);
  });

  test('une page tenue ramène un son, jamais plus que le milieu n’en a', () => {
    expect(entendus({ voile: 20, tenues: 1 })).toEqual(['chouette-hulotte']);
    expect(entendus({ voile: 20, tenues: 2 })).toEqual(['crapaud-commun', 'chouette-hulotte']);
    expect(entendus({ voile: 0, tenues: 9 })).toHaveLength(4);
  });

  test('un milieu sans paysage n’en a pas ; au camp, la classe entend la forêt traversée', () => {
    expect(paysageDuMoment({ biomeSlug: 'landes', markers: cases, voile: 3 })).toBeNull();
    expect(paysageDuMoment({ biomeSlug: null })).toBeNull();
    const auCamp = paysageDuMoment({
      biomeSlug: 'landes',
      markers: cases,
      voile: 25,
      tenues: 3,
      auCamp: true,
    });
    expect(auCamp.milieu).toBe('foret_caducifoliee');
    expect(auCamp.sons.filter((s) => s.sEntend)).toHaveLength(3);
    const ailleurs = cases.map((c) => ({ ...c, sous_biome_slug: 'savane' }));
    expect(paysageDuMoment({ biomeSlug: 'savane', markers: ailleurs, auCamp: true })).toBeNull();
  });

  test('il s’entend pendant le jeu, le souffle et au camp ; la musique garde le reste', () => {
    expect(paysageSEntend({ phase: 'jeu' })).toBe(true);
    expect(paysageSEntend({ phase: 'souffle' })).toBe(true);
    expect(paysageSEntend({ phase: 'clos', auCamp: true })).toBe(true);
    for (const phase of ['ouverture', 'clos', null]) expect(paysageSEntend({ phase })).toBe(false);
  });

  test('aucun corvidé, nulle part', () => {
    for (const p of Object.values(PAYSAGES)) {
      for (const s of [p.fond, ...p.sons]) {
        expect(`${s.cle} ${s.nom} ${s.url}`).not.toMatch(/corbeau|corneille|geai|pie\b|choucas/i);
      }
    }
  });
});
