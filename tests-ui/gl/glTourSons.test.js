import { describe, test, expect } from 'vitest';
import {
  TOUR_SONS_MAX_PAR_LECTURE,
  instantaneDesSons,
  sonsDuTour,
} from '../../src/gl/utils/glTourSons.js';

/**
 * Lot ecrans-11, étape 5 — de quel évènement naît chaque son du tour, et sur quel écran : la
 * projection entend tout ; la tablette, les sons communs et ceux de sa propre équipe ; le compte
 * d'un élève, rien.
 */

const teams = [
  { id: 2, type: 'unicorn' },
  { id: 3, type: 'gnome' },
];
const roster = [
  { playerId: 10, teamId: 2 },
  { playerId: 11, teamId: 3 },
];
const carnet = (trouvees = 0, kraaAt = null) => ({
  pages: Array.from({ length: 4 }, (_, i) => ({
    zoneKey: `z${i}`,
    etat: i < trouvees ? 'trouvee' : 'endormie',
  })),
  kraa: kraaAt ? { at: kraaAt } : null,
});
const base = [{ id: 1, eventType: 'tour_ouvert' }];

function sons(nouveaux, { surface = 'projection', teamId = null, avantC, apresC, auCamp } = {}) {
  const avant = instantaneDesSons({ events: base, carnet: avantC ?? carnet() });
  const apres = instantaneDesSons({
    events: [...base, ...nouveaux],
    carnet: apresC ?? carnet(),
    auCamp,
  });
  return sonsDuTour({ avant, apres, surface, teamId, teams, roster, plateau: 2 }).map(
    (s) => s.kind,
  );
}

describe('sonsDuTour', () => {
  test('la première lecture ne sonne pas ; aucune surface (compte, console) : rien', () => {
    const apres = instantaneDesSons({ events: [{ id: 5, eventType: 'dice_roll', teamId: 2 }] });
    expect(sonsDuTour({ avant: null, apres, surface: 'projection' })).toEqual([]);
    expect(
      sons([{ id: 2, eventType: 'qcm_answer', payload: { correct: true } }], { surface: null }),
    ).toEqual([]);
    expect(
      sons([{ id: 2, eventType: 'qcm_answer', payload: { correct: true } }], {
        surface: 'compte',
      }),
    ).toEqual([]);
  });

  test('chaque son naît de son évènement', () => {
    expect(sons([{ id: 2, eventType: 'qcm_answer', payload: { correct: true } }])).toEqual([
      'bonne-reponse',
    ]);
    expect(sons([{ id: 2, eventType: 'qcm_answer', payload: { correct: false } }])).toEqual([]);
    expect(sons([{ id: 2, eventType: 'pas_encore', teamId: 3 }])).toEqual(['pas-encore']);
    expect(sons([{ id: 2, eventType: 'page_tenue' }])).toEqual(['page-tenue']);
    expect(sons([{ id: 2, eventType: 'lumiere_palier' }])).toEqual(['lumiere-palier']);
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: { playerId: 11 } }])).toEqual([
      'chapardeur',
    ]);
  });

  test('dés révélés : le peuple de l’équipe qui a lancé', () => {
    const avant = instantaneDesSons({ events: base });
    const apres = instantaneDesSons({
      events: [...base, { id: 2, eventType: 'dice_roll', teamId: 2 }],
    });
    expect(sonsDuTour({ avant, apres, surface: 'projection', teams })).toEqual([
      { kind: 'des', options: { people: 'unicorn' } },
    ]);
  });

  test('page trouvée : la note suivante du motif (rang = pages déjà trouvées)', () => {
    const avant = instantaneDesSons({ events: base, carnet: carnet(2) });
    const apres = instantaneDesSons({
      events: [
        ...base,
        { id: 2, eventType: 'page_trouvee', teamId: 2 },
        { id: 3, eventType: 'page_trouvee', teamId: 3 },
      ],
      carnet: carnet(4),
    });
    const r = sonsDuTour({ avant, apres, surface: 'projection', plateau: 2 });
    expect(r.map((s) => s.options.index)).toEqual([2, 3]);
    expect(r.every((s) => s.kind === 'page-trouvee' && s.options.plateau === 2)).toBe(true);
  });

  test('le voile avance : aucun son, la musique pâlit — en projection seulement', () => {
    expect(sons([{ id: 2, eventType: 'voile_avance' }])).toEqual(['palir']);
    expect(
      sons([{ id: 2, eventType: 'voile_avance' }], { surface: 'tablette', teamId: 2 }),
    ).toEqual([]);
  });

  test('l’oiseau se pose : quand kraa.at change ; jamais au premier chargement du carnet', () => {
    const fouille = { id: 2, eventType: 'fouille', teamId: 3 };
    expect(sons([fouille], { apresC: carnet(0, 't2') })).toEqual(['oiseau-pose']);
    const avant = instantaneDesSons({ events: base, carnet: null });
    const apres = instantaneDesSons({ events: base, carnet: carnet(0, 't1') });
    expect(sonsDuTour({ avant, apres, surface: 'projection' })).toEqual([]);
  });

  test('tablette : un jet, l’oiseau ou le chapardeur d’une autre équipe ne sonne pas', () => {
    const autre = { surface: 'tablette', teamId: 2 };
    expect(sons([{ id: 2, eventType: 'dice_roll', teamId: 3 }], autre)).toEqual([]);
    expect(sons([{ id: 2, eventType: 'dice_roll', teamId: 2 }], autre)).toEqual(['des']);
    expect(
      sons([{ id: 2, eventType: 'fouille', teamId: 3 }], { ...autre, apresC: carnet(0, 't') }),
    ).toEqual([]);
    expect(
      sons([{ id: 2, eventType: 'fouille', teamId: 2 }], { ...autre, apresC: carnet(0, 't') }),
    ).toEqual(['oiseau-pose']);
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: { playerId: 11 } }], autre)).toEqual(
      [],
    );
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: { playerId: 10 } }], autre)).toEqual([
      'chapardeur',
    ]);
    // Le chapardé tu (aucune équipe, aucun membre) : la tablette se tait.
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: {} }], autre)).toEqual([]);
    // Les sons communs sonnent sur toutes les tablettes.
    expect(sons([{ id: 2, eventType: 'page_tenue' }], autre)).toEqual(['page-tenue']);
    expect(sons([{ id: 2, eventType: 'pas_encore', teamId: 3 }], autre)).toEqual(['pas-encore']);
    // Ni palier, ni camp sur la tablette.
    expect(sons([{ id: 2, eventType: 'lumiere_palier' }], autre)).toEqual([]);
    expect(sons([], { ...autre, auCamp: true })).toEqual([]);
  });

  test('la première équipe arrive au camp : les notes trouvées, au tableau seulement', () => {
    const avant = instantaneDesSons({ events: base, carnet: carnet(3) });
    const apres = instantaneDesSons({
      events: [
        ...base,
        { id: 2, eventType: 'arrivee_camp', teamId: 2, payload: { premiere: true } },
      ],
      carnet: carnet(3),
    });
    expect(sonsDuTour({ avant, apres, surface: 'projection', plateau: 1 })).toEqual([
      { kind: 'camp', options: { plateau: 1, trouvees: 3 } },
    ]);
    expect(sonsDuTour({ avant, apres, surface: 'tablette', teamId: 2 })).toEqual([]);
    const suivante = instantaneDesSons({
      events: [
        ...base,
        { id: 2, eventType: 'arrivee_camp', teamId: 3, payload: { premiere: false } },
      ],
      carnet: carnet(3),
    });
    expect(sonsDuTour({ avant, apres: suivante, surface: 'projection' })).toEqual([]);
  });

  test('le camp : les notes trouvées du chapitre, au tableau', () => {
    const avant = instantaneDesSons({ events: base, carnet: carnet(3) });
    const apres = instantaneDesSons({ events: base, carnet: carnet(3), auCamp: true });
    expect(sonsDuTour({ avant, apres, surface: 'projection', plateau: 4 })).toEqual([
      { kind: 'camp', options: { plateau: 4, trouvees: 3 } },
    ]);
  });

  test('une rafale : quatre sons au plus, le voile passe toujours', () => {
    const rafale = Array.from({ length: 8 }, (_, i) => ({ id: i + 2, eventType: 'page_tenue' }));
    const r = sons([...rafale, { id: 20, eventType: 'voile_avance' }]);
    expect(r[0]).toBe('palir');
    expect(r.filter((k) => k === 'page-tenue')).toHaveLength(TOUR_SONS_MAX_PAR_LECTURE);
  });
});
