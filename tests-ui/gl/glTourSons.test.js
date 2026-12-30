import { describe, test, expect } from 'vitest';
import {
  TOUR_SONS_MAX_PAR_LECTURE,
  instantaneDesSons,
  sonsDuTour,
} from '../../src/gl/utils/glTourSons.js';

/**
 * Lot ecrans-11, étape 5 — de quel évènement naît chaque son du tour, et sur quel écran : la
 * projection entend tout ; la tablette, les sons de sa propre équipe seulement ; le compte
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
const carnet = (trouvees = 0) => ({
  pages: Array.from({ length: 4 }, (_, i) => ({
    zoneKey: `z${i}`,
    etat: i < trouvees ? 'trouvee' : 'endormie',
  })),
});
const base = [{ id: 1, eventType: 'tour_ouvert' }];

function sons(
  nouveaux,
  { surface = 'projection', teamId = null, avantC, apresC, auCamp, verdictAuTableau } = {},
) {
  const avant = instantaneDesSons({ events: base, carnet: avantC ?? carnet() });
  const apres = instantaneDesSons({
    events: [...base, ...nouveaux],
    carnet: apresC ?? carnet(),
    auCamp,
  });
  return sonsDuTour({
    avant,
    apres,
    surface,
    teamId,
    teams,
    roster,
    plateau: 2,
    verdictAuTableau,
  }).map((s) => s.kind);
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

  test('S3 : la note suit le rang porté par l’évènement, même si le carnet n’est pas encore relu', () => {
    const avant = instantaneDesSons({ events: base, carnet: carnet(2) });
    const apres = instantaneDesSons({
      events: [...base, { id: 2, eventType: 'page_trouvee', teamId: 2, payload: { rang: 3 } }],
      carnet: carnet(2),
    });
    const r = sonsDuTour({ avant, apres, surface: 'tablette', teamId: 2, plateau: 2 });
    expect(r).toEqual([{ kind: 'page-trouvee', options: { plateau: 2, index: 2 } }]);
  });

  test('les sons ajoutés : le tour s’ouvre, un sort part, un défi est relevé, le carnet est complet', () => {
    const nouveaux = [
      { id: 2, eventType: 'tour_ouvert' },
      { id: 3, eventType: 'spell_cast', teamId: 3 },
      { id: 4, eventType: 'defi_case_releve', teamId: 3 },
      { id: 5, eventType: 'carnet_complet' },
    ];
    expect(sons(nouveaux)).toEqual(['tour-ouvert', 'sort-lance', 'defi-releve', 'carnet-complet']);
    expect(sons(nouveaux, { surface: 'tablette', teamId: 3 })).toEqual([
      'sort-lance',
      'defi-releve',
    ]);
    expect(sons(nouveaux, { surface: 'tablette', teamId: 2 })).toEqual([]);
    // Un défi à reprendre ne fait aucun son.
    expect(sons([{ id: 2, eventType: 'defi_case_pas_encore', teamId: 3 }])).toEqual([]);
  });

  test('surface « Tablettes » : la projection tait le « pas encore » d’une équipe, sa tablette non', () => {
    const revoir = [
      { id: 2, eventType: 'pas_encore', teamId: 2 },
      { id: 3, eventType: 'coup_de_main', teamId: 2, payload: { aideId: 3, correct: false } },
    ];
    expect(sons(revoir, { verdictAuTableau: false })).toEqual([]);
    expect(sons(revoir)).toEqual(['pas-encore', 'pas-encore']);
    expect(sons(revoir, { surface: 'tablette', teamId: 2, verdictAuTableau: false })).toEqual([
      'pas-encore',
      'pas-encore',
    ]);
  });

  test('un sort qui nomme répare la page sans déplacer l’oiseau : aucun battement d’ailes', () => {
    expect(
      sons([{ id: 2, eventType: 'page_reparee', teamId: 3, payload: { via: 'nommer' } }]),
    ).toEqual([]);
  });

  test('le voile avance : aucun son, la musique pâlit — en projection seulement', () => {
    expect(sons([{ id: 2, eventType: 'voile_avance' }])).toEqual(['palir']);
    expect(
      sons([{ id: 2, eventType: 'voile_avance' }], { surface: 'tablette', teamId: 2 }),
    ).toEqual([]);
  });

  test('chaque sort porte son code jusqu’au son ; les dés montrés se taisent ici', () => {
    const events = [
      { id: 2, eventType: 'spell_cast', teamId: 3, payload: { spellCode: 'SL038' } },
      { id: 3, eventType: 'dice_roll', teamId: 3 },
    ];
    const dus = (options) =>
      sonsDuTour({
        avant: instantaneDesSons({ events: base }),
        apres: instantaneDesSons({ events: [...base, ...events] }),
        surface: 'projection',
        teams: [{ id: 3, type: 'unicorn' }],
        ...options,
      });
    expect(dus({})).toEqual([
      { kind: 'sort-lance', options: { sort: 'SL038' } },
      { kind: 'des', options: { people: 'unicorn' } },
    ]);
    expect(dus({ desMontres: true })[1]).toEqual({
      kind: 'des-montres',
      options: { roulent: false },
    });
  });

  test('S3 : la fouille remue la terre, l’oiseau se pose avec la sonde ou la réparation', () => {
    expect(sons([{ id: 2, eventType: 'fouille', teamId: 3 }])).toEqual(['fouille']);
    expect(sons([{ id: 2, eventType: 'chasse_sonde', teamId: 3 }])).toEqual(['oiseau-pose']);
    expect(sons([{ id: 2, eventType: 'page_reparee', teamId: 3 }])).toEqual(['oiseau-pose']);
  });

  test('tablette : seuls sonnent les gestes de sa propre équipe', () => {
    const autre = { surface: 'tablette', teamId: 2 };
    for (const [eventType, kind, payload] of [
      ['dice_roll', 'des', {}],
      ['fouille', 'fouille', {}],
      ['qcm_answer', 'bonne-reponse', { correct: true }],
      ['pas_encore', 'pas-encore', {}],
      ['page_trouvee', 'page-trouvee', { rang: 1 }],
      ['page_tenue', 'page-tenue', {}],
    ]) {
      expect(sons([{ id: 2, eventType, teamId: 3, payload }], autre), eventType).toEqual([]);
      expect(sons([{ id: 2, eventType, teamId: 2, payload }], autre), eventType).toEqual([kind]);
    }
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: { playerId: 11 } }], autre)).toEqual(
      [],
    );
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: { playerId: 10 } }], autre)).toEqual([
      'chapardeur',
    ]);
    // Le chapardé tu (aucune équipe, aucun membre) : la tablette se tait.
    expect(sons([{ id: 2, eventType: 'chapardeur', payload: {} }], autre)).toEqual([]);
    // Ni palier, ni camp, ni ouverture du tour sur la tablette.
    expect(sons([{ id: 2, eventType: 'lumiere_palier' }], autre)).toEqual([]);
    expect(sons([{ id: 2, eventType: 'tour_ouvert' }], autre)).toEqual([]);
    expect(sons([], { ...autre, auCamp: true })).toEqual([]);
  });

  test('tablette : un geste joué à deux sonne chez les deux équipes', () => {
    const tenue = {
      id: 2,
      eventType: 'page_tenue',
      teamId: 3,
      payload: { tenanteTeamId: 3, decouvreuseTeamId: 2 },
    };
    const coup = {
      id: 2,
      eventType: 'coup_de_main',
      teamId: 2,
      payload: { aideId: 3, correct: true },
    };
    for (const teamId of [2, 3]) {
      expect(sons([tenue], { surface: 'tablette', teamId })).toEqual(['page-tenue']);
      expect(sons([coup], { surface: 'tablette', teamId })).toEqual(['bonne-reponse']);
    }
    expect(sons([tenue], { surface: 'tablette', teamId: 9 })).toEqual([]);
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
