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

  test('le second milieu du plateau a ses propres parts : le voile de la forêt n’y fait rien taire', () => {
    const lande = (voile, tenues = 0) =>
      paysageDuMoment({ biomeSlug: 'landes', markers: cases, voile, tenues })
        .sons.filter((s) => s.sEntend)
        .map((s) => s.cle);
    expect(lande(21)).toEqual([
      'fauvette-pitchou',
      'traquet-patre',
      'grouse-rouge',
      'engoulevent-d-europe',
    ]);
    expect(lande(22)).toEqual(['traquet-patre', 'grouse-rouge', 'engoulevent-d-europe']);
    expect(lande(31)).toEqual([]);
    expect(lande(31, 1)).toEqual(['engoulevent-d-europe']);
  });

  test('trois sons : un par tiers ; deux sons : un par moitié', () => {
    const retires = (total) =>
      [-1, 0, 2, 3, 5].map((voile) =>
        sonsRetiresParLeVoile(
          Array.from({ length: 6 }, (_, i) => ({ id: i, order_index: i, sous_biome_slug: 'x' })),
          'x',
          voile,
          total,
        ),
      );
    expect(retires(3)).toEqual([0, 1, 2, 2, 3]);
    expect(retires(2)).toEqual([0, 1, 1, 2, 2]);
  });

  test('au camp, le milieu atteint ; sinon, le premier du chapitre qui a un paysage', () => {
    const auCamp = (biomeSlug, markers = cases) =>
      paysageDuMoment({ biomeSlug, markers, auCamp: true })?.milieu ?? null;
    expect(auCamp('landes')).toBe('landes');
    expect(auCamp('mangrove')).toBe('foret_caducifoliee');
    expect(auCamp('mangrove', [])).toBeNull();
    expect(paysageDuMoment({ biomeSlug: 'mangrove', markers: cases, voile: 3 })).toBeNull();
    expect(paysageDuMoment({ biomeSlug: null })).toBeNull();
  });

  test('chaque milieu : de deux à quatre sons, un nom abrégé qui ne se répète pas', () => {
    for (const [slug, p] of Object.entries(PAYSAGES)) {
      expect(p.milieu).toBe(slug);
      expect(p.titre).toMatch(/^Les sons /);
      expect(p.sons.length).toBeGreaterThanOrEqual(2);
      expect(p.sons.length).toBeLessThanOrEqual(4);
      const abreges = p.sons.map((s) => s.nom.split(' ').slice(0, s.mots).join(' '));
      expect(new Set(abreges).size).toBe(p.sons.length);
    }
  });

  test('il s’entend pendant le jeu, le souffle et au camp ; ailleurs, la musique seule', () => {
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
