import { describe, expect, test } from 'vitest';
import {
  ROULEAU_SORT_A_MS,
  ROULEAU_VOL_MS,
  TROUVAILLE_CREUSE_MS,
  TROUVAILLE_MS,
  oiseauLePlusRecent,
  pagesGagneesCeTour,
  trouvailleALire,
} from '../../src/gl/utils/glTrouvaille.js';
import { KRAA_VOL_MS } from '../../src/gl/components/tenir/GLKraaWitness.jsx';
import { rangsDesJetons } from '../../src/gl/components/tenir/projection/GLProjectionCarnet.jsx';

describe('glTrouvaille — la scène de l’oiseau, en durées et en faits', () => {
  test('le rouleau sort pendant que l’oiseau creuse encore, et arrive avec la question', () => {
    expect(ROULEAU_SORT_A_MS).toBeGreaterThan(KRAA_VOL_MS);
    expect(ROULEAU_SORT_A_MS).toBeLessThanOrEqual(KRAA_VOL_MS + TROUVAILLE_CREUSE_MS);
    expect(ROULEAU_SORT_A_MS + ROULEAU_VOL_MS).toBe(TROUVAILLE_MS);
  });

  test('l’oiseau le plus récent des deux ; le même carnet quand rien ne change', () => {
    const carnet = { pages: [], kraa: { x: 0.1, y: 0.1, at: '2026-12-31T10:00:00.000Z' } };
    const neuf = { x: 0.6, y: 0.6, at: '2026-12-31T10:00:05.000Z' };
    expect(oiseauLePlusRecent(carnet, neuf)).toEqual({ pages: [], kraa: neuf });
    expect(oiseauLePlusRecent({ ...carnet, kraa: null }, neuf).kraa).toBe(neuf);
    expect(oiseauLePlusRecent(carnet, null)).toBe(carnet);
    expect(oiseauLePlusRecent(carnet, carnet.kraa)).toBe(carnet);
    const relu = { ...carnet, kraa: { ...neuf, at: '2026-12-31T10:00:09.000Z' } };
    expect(oiseauLePlusRecent(relu, neuf)).toBe(relu);
    expect(oiseauLePlusRecent(null, neuf)).toBeNull();
  });

  test('en lecture seule : la dernière fouille « une page dort ici », jamais une déjà vue', () => {
    const fouille = (id, verdict) => ({
      id,
      teamId: 4,
      eventType: 'fouille',
      payload: { verdict, x: 0.2, y: 0.8 },
    });
    const events = [fouille(3, 'zone'), fouille(5, 'zone'), fouille(6, 'froid')];
    expect(trouvailleALire(events, { depuisId: 0 })).toEqual({ id: 5, teamId: 4, x: 0.2, y: 0.8 });
    expect(trouvailleALire(events, { depuisId: 5 })).toBeNull();
    expect(trouvailleALire(null)).toBeNull();
  });

  test('les pages gagnées ce tour, et leur rang : posées en dernier', () => {
    const e = (eventType, zoneKey, roundNumber) => ({
      eventType,
      payload: { zoneKey, roundNumber },
    });
    const gagnees = pagesGagneesCeTour({
      round: { number: 3 },
      events: [
        e('page_trouvee', 'z1', 3),
        e('page_tenue', 'z3', 3),
        e('page_trouvee', 'z2', 2),
        e('page_lue', 'z4', 3),
      ],
    });
    expect([...gagnees].sort()).toEqual(['z1', 'z3']);
    const pages = ['z1', 'z2', 'z3', 'z4'].map((zoneKey) => ({ zoneKey }));
    expect(rangsDesJetons(pages, gagnees)).toEqual([2, 0, 3, 1]);
    expect(pagesGagneesCeTour({ round: null, events: [e('page_trouvee', 'z1', 0)] }).size).toBe(0);
  });
});
