import { describe, test, expect } from 'vitest';
import {
  VITRINE_SEUILS,
  chapitreDuPlateau1,
  cheminDeLaVitrine,
  cheminDeRepli,
  jetDeLaVitrine,
  lancerUnDe,
  mascotteDeLaVitrine,
  verdictDeFouille,
  voileApresLeTour,
} from '../../src/gl/utils/glVitrineTenir.js';
import { getRuntimeFeuilletZonesForPlateau } from '../../src/gl/data/glFeuilletZonesBundle.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const ZONES = getRuntimeFeuilletZonesForPlateau(1);

describe('glVitrineTenir — vitrine « Tenir à deux »', () => {
  test('le plateau 1 compte autant de pages que l’arc découverte (quatre)', () => {
    expect(ZONES.map((z) => z.feuilletCode)).toEqual(['ep-I-01', 'ep-I-02', 'ep-I-03', 'ep-I-04']);
  });

  test('chapitreDuPlateau1 : le premier chapitre du plateau 1, liste nue ou enveloppée', () => {
    const liste = [
      { slug: 'classique', plateau_number: null },
      { slug: 'tropiques', plateau_number: 1 },
      { slug: 'autre', plateau_number: 1 },
    ];
    expect(chapitreDuPlateau1(liste)?.slug).toBe('tropiques');
    expect(chapitreDuPlateau1({ chapters: liste })?.slug).toBe('tropiques');
    expect(chapitreDuPlateau1([{ slug: 'x', chapter_plateau_number: 1 }])?.slug).toBe('x');
    expect(chapitreDuPlateau1([])).toBeNull();
    expect(chapitreDuPlateau1(null)).toBeNull();
  });

  test('cheminDeLaVitrine : les cases du chapitre triées, sinon le chemin de repli', () => {
    const markers = [
      { id: 2, x_pct: 20, y_pct: 50, order_index: 20 },
      { id: 1, x_pct: 10, y_pct: 50, order_index: 10 },
    ];
    expect(cheminDeLaVitrine(markers, ZONES).map((m) => m.id)).toEqual([1, 2]);
    const repli = cheminDeLaVitrine([], ZONES);
    expect(repli).toEqual(cheminDeRepli(ZONES));
    // Départ + 3 cases entre chaque point + le centre de chaque page.
    expect(repli).toHaveLength(1 + ZONES.length * 4);
    expect(repli[0]).toMatchObject({ event_type: 'start', label: 'Départ', order_index: 0 });
    expect(new Set(repli.map((m) => m.id)).size).toBe(repli.length);
    expect(repli.every((m) => m.id < 0)).toBe(true);
  });

  test('mascotteDeLaVitrine : un gnome d’abord, puis une licorne, puis le premier ; null sans pack', () => {
    expect(
      mascotteDeLaVitrine([
        { id: 'a', type: null },
        { id: 'b', type: 'unicorn' },
        { id: 'c', type: 'gnome' },
      ])?.id,
    ).toBe('c');
    expect(mascotteDeLaVitrine([{ id: 'a' }, { id: 'b', type: 'unicorn' }])?.id).toBe('b');
    expect(mascotteDeLaVitrine([{ id: 'a' }])?.id).toBe('a');
    expect(mascotteDeLaVitrine([])).toBeNull();
    expect(mascotteDeLaVitrine(undefined)).toBeNull();
  });

  test('lancerUnDe : toujours de 1 à 6', () => {
    expect(lancerUnDe(() => 0)).toBe(1);
    expect(lancerUnDe(() => 0.999)).toBe(6);
    expect(lancerUnDe(() => 0.5)).toBe(4);
  });

  test('jetDeLaVitrine : l’équipe avance, s’arrête au camp, la phrase reprend celle de l’écran d’équipe', () => {
    const chemin = Array.from({ length: 10 }, (_, i) => ({
      id: i,
      label: i === 5 ? 'Liane providentielle' : '',
      event_type: 'behavior',
    }));
    const jet = jetDeLaVitrine({ depart: 1, nbCases: 10, faces: [1, 3], chemin });
    expect(jet).toMatchObject({ total: 4, arrivee: 5, avance: 4 });
    expect(jet.texte).toBe('Les dés font 1 et 3. Vous avancez de 4 cases : Liane providentielle.');
    const auBout = jetDeLaVitrine({ depart: 7, nbCases: 10, faces: [6, 6], chemin });
    expect(auBout).toMatchObject({ arrivee: 9, avance: 2 });
    const auCamp = jetDeLaVitrine({ depart: 9, nbCases: 10, faces: [2, 2], chemin });
    expect(auCamp.avance).toBe(0);
    expect(auCamp.texte).toContain('Vous êtes au camp');
    for (const j of [jet, auBout, auCamp]) expect(findForbiddenString(j.texte)).toBeNull();
  });

  test('verdictDeFouille : page trouvée dans la zone ou tout près, puis chaud, tiède, froid', () => {
    const z = ZONES[0];
    const centre = { x: z.centreXp / 100, y: z.centreYp / 100 };
    expect(verdictDeFouille(centre, ZONES, [])).toEqual({
      verdict: 'page_trouvee',
      zoneId: z.zoneId,
    });
    const pres = { x: centre.x + VITRINE_SEUILS.trouvee * 0.9, y: centre.y };
    expect(verdictDeFouille(pres, ZONES, []).verdict).toBe('page_trouvee');
    const chaud = {
      x: centre.x,
      y: centre.y + (VITRINE_SEUILS.trouvee + VITRINE_SEUILS.chaud) / 2,
    };
    expect(verdictDeFouille(chaud, ZONES, []).verdict).toBe('chaud');
    expect(verdictDeFouille({ x: 0.98, y: 0.02 }, ZONES, []).verdict).toBe('froid');
    // Une page déjà trouvée ne se retrouve pas.
    expect(verdictDeFouille(centre, ZONES, new Set([z.zoneId])).verdict).not.toBe('page_trouvee');
    // Plus aucune page ne dort : froid partout.
    expect(
      verdictDeFouille(
        centre,
        ZONES,
        ZONES.map((x) => x.zoneId),
      ),
    ).toEqual({
      verdict: 'froid',
      zoneId: null,
    });
  });

  test('voileApresLeTour : deux cases par tour, jamais sur l’équipe, jamais en arrière', () => {
    expect(voileApresLeTour(-1, 10)).toBe(1);
    expect(voileApresLeTour(1, 10)).toBe(3);
    expect(voileApresLeTour(7, 9)).toBe(8);
    expect(voileApresLeTour(8, 9)).toBe(8);
    expect(voileApresLeTour(-1, 0)).toBe(-1);
  });
});
