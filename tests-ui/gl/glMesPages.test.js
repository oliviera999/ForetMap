import { beforeEach, describe, expect, test } from 'vitest';
import { PROLOGUE_PAGES } from '../../src/shared/glPrologueCore.js';
import {
  lirePagesVues,
  mondeDeLaPage,
  pageDuSoir,
  pageDuSoirMontree,
  pagesArrivees,
  pagesNeuves,
  pagesParMonde,
  retenirPageDuSoir,
  retenirPagesVues,
} from '../../src/gl/utils/glMesPages.js';

const page = (feuilletCode, plus = {}) => ({
  feuilletCode,
  titre: feuilletCode,
  progressStatus: 'discovered',
  luParMoi: false,
  plateauNumber: 1,
  ordreVoyage: 1,
  arriveeLe: '2026-12-01T10:00:00Z',
  ...plus,
});

beforeEach(() => localStorage.clear());

describe('glMesPages — les mondes', () => {
  test('le prologue porte le plateau 1 mais vient de la boîte ; le double fond aussi', () => {
    expect(mondeDeLaPage(page('a', { plateauNumber: 3 }))).toBe(3);
    expect(mondeDeLaPage(page('ep-IV-01', { liasse: 'IV' }))).toBe(0);
    expect(mondeDeLaPage(page('GL2P-01', { plateauNumber: null, offertOuverture: true }))).toBe(0);
    expect(mondeDeLaPage(page('ep-finale', { plateauNumber: 5 }))).toBe(0);
  });

  test('dans l’ordre du voyage, les dernières arrivées en tête ; un monde vide ne se montre pas', () => {
    const mondes = pagesParMonde(
      [
        page('c', { ordreVoyage: 3 }),
        page('a', { ordreVoyage: 1 }),
        page('b', { ordreVoyage: 2 }),
        page('boite', { plateauNumber: null, ordreVoyage: 0 }),
      ],
      { mondeEnCours: 2, arrivees: new Set(['b']) },
    );
    expect(mondes.map((m) => m.numero)).toEqual([0, 1, 2]);
    expect(mondes[1].pages.map((p) => p.feuilletCode)).toEqual(['b', 'a', 'c']);
    expect(mondes[2]).toMatchObject({ enCours: true, pages: [] });
  });

  test('40 pages : toutes rangées, une seule fois', () => {
    const pages = Array.from({ length: 40 }, (_, i) =>
      page(`p${i}`, { ordreVoyage: 40 - i, plateauNumber: (i % 5) + 1 }),
    );
    const rangees = pagesParMonde(pages, { mondeEnCours: 1 }).flatMap((m) => m.pages);
    expect(new Set(rangees.map((p) => p.feuilletCode)).size).toBe(40);
    expect(rangees).toHaveLength(40);
  });
});

describe('glMesPages — « neuve », par compte', () => {
  test('deux élèves sur la même tablette : chacun ses pages neuves', () => {
    const pages = [page('a'), page('b')];
    retenirPagesVues(7, [page('a')]);
    retenirPagesVues(8, pages);
    expect(pagesNeuves(pages, lirePagesVues(7)).map((p) => p.feuilletCode)).toEqual(['b']);
    expect(pagesNeuves(pages, lirePagesVues(8))).toEqual([]);
  });

  test('une page déjà lue n’est pas neuve, même arrivée depuis', () => {
    const lue = page('a', { luParMoi: true });
    expect(pagesArrivees([lue], [])).toEqual([lue]);
    expect(pagesNeuves([lue], [])).toEqual([]);
  });

  test('sans mémoire sur l’appareil : neuve pendant une semaine, pas tout le carnet', () => {
    const jour = new Date('2026-12-05T10:00:00Z').getTime();
    const vieille = page('vieille', { arriveeLe: '2026-10-01T10:00:00Z' });
    expect(pagesNeuves([page('a'), vieille], null, jour).map((p) => p.feuilletCode)).toEqual(['a']);
  });
});

describe('glMesPages — la page du soir (DEC-185)', () => {
  test('la plus ancienne non lue', () => {
    expect(
      pageDuSoir([
        page('recente', { arriveeLe: '2026-12-03T10:00:00Z' }),
        page('ancienne', { arriveeLe: '2026-11-03T10:00:00Z' }),
        page('lue', { arriveeLe: '2026-10-03T10:00:00Z', luParMoi: true }),
      ]).feuilletCode,
    ).toBe('ancienne');
  });

  test('le prologue d’abord, dans son ordre d’arrivée, même plus récent', () => {
    const prologue = [...PROLOGUE_PAGES]
      .reverse()
      .map((code, i) =>
        page(code, { liasse: 'IV', arriveeLe: '2026-12-03T10:00:00Z', ordreVoyage: i }),
      );
    expect(pageDuSoir([page('vieille'), ...prologue]).feuilletCode).toBe(PROLOGUE_PAGES[0]);
  });

  test('tout est lu : aucune', () => {
    expect(pageDuSoir([page('a', { luParMoi: true })])).toBeNull();
    expect(pageDuSoir([])).toBeNull();
  });

  test('une fois par jour et par compte ; le lendemain, de nouveau', () => {
    const lundi = new Date(2026, 11, 7, 19);
    retenirPageDuSoir(7, lundi);
    expect(pageDuSoirMontree(7, new Date(2026, 11, 7, 23))).toBe(true);
    expect(pageDuSoirMontree(8, lundi)).toBe(false);
    expect(pageDuSoirMontree(7, new Date(2026, 11, 8, 7))).toBe(false);
  });
});
