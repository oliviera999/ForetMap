import { describe, test, expect } from 'vitest';
import {
  actionDeLEquipeActive,
  CASES_A_VENIR_MAX,
  casesAVenirEnProjection,
  casesAVenirUtiles,
  equipeEnsuite,
  QUESTION_HORS_CASE_MAX_MS,
  questionsHorsCaseEnProjection,
  compteursDEquipe,
  equipesQuiSuivent,
  ordreDuTour,
  pagesEnAttenteDeLecteur,
  equipesLectrices,
  phraseDArrivee,
  sablierDEquipe,
} from '../../src/gl/utils/glProjectionColonne.js';
import { tenirCaseEffetSummary } from '../../src/shared/glTenirCaseEffetCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot L4b (plan « le tour au tableau », 14/12/2026) — la colonne de la projection : qui joue,
 * quoi faire, qui suit, le sablier de l'équipe, la phrase d'arrivée, les cases à venir, les
 * pages qui attendent un lecteur.
 */
const T0 = Date.parse('2026-12-14T10:00:00.000Z');
const a = (ms) => new Date(T0 + ms).toISOString();

const LICORNES = {
  id: 3,
  name: 'Licornes A',
  type: 'unicorn',
  hasRolledDiceThisRound: false,
  desProchainJet: 2,
};
const GNOMES = { id: 5, name: 'Gnomes B', type: 'gnome', hasRolledDiceThisRound: false };
const ROUND = { number: 2, phase: 'jeu', equipeActiveId: 3, ordre: [5, 3, 8] };

describe('actionDeLEquipeActive — la bande « {équipe} : lancez les dés » (T5)', () => {
  test('pas encore lancé : lancez les dés ; un seul dé dû : lancez le dé', () => {
    expect(actionDeLEquipeActive({ round: ROUND, team: LICORNES })).toEqual({
      texte: 'Licornes A : lancez les dés',
    });
    expect(
      actionDeLEquipeActive({ round: ROUND, team: { ...LICORNES, desProchainJet: 1 } }).texte,
    ).toBe('Licornes A : lancez le dé');
  });

  test('une question posée passe avant tout', () => {
    expect(
      actionDeLEquipeActive({
        round: ROUND,
        team: { ...LICORNES, hasRolledDiceThisRound: true },
        questionPosee: true,
      }).texte,
    ).toBe('Licornes A : répondez à la question');
  });

  test('après le jet : fouillez tant qu’il reste des fouilles, sinon « a joué ses dés et ses fouilles »', () => {
    const lance = { ...LICORNES, hasRolledDiceThisRound: true };
    expect(
      actionDeLEquipeActive({ round: ROUND, team: { ...lance, fouilles: { restantes: 2 } } }).texte,
    ).toBe('Licornes A : fouillez le paysage');
    expect(
      actionDeLEquipeActive({ round: ROUND, team: { ...lance, fouilles: { restantes: 0 } } }).texte,
    ).toBe('Licornes A a joué ses dés et ses fouilles.');
    // Fouilles non servies (avant L3) : la même phrase.
    expect(actionDeLEquipeActive({ round: ROUND, team: lance }).texte).toBe(
      'Licornes A a joué ses dés et ses fouilles.',
    );
  });

  test('une sonde due (bonne réponse de case) passe avant les fouilles, après le jet', () => {
    const lance = { ...LICORNES, hasRolledDiceThisRound: true };
    expect(
      actionDeLEquipeActive({
        round: ROUND,
        team: { ...lance, sondeDue: true, fouilles: { restantes: 2 } },
      }).texte,
    ).toBe('Licornes A : sondez le paysage');
    expect(
      actionDeLEquipeActive({
        round: ROUND,
        team: { ...lance, sondeDue: true, fouilles: { restantes: 0 } },
      }).texte,
    ).toBe('Licornes A : sondez le paysage');
    expect(
      actionDeLEquipeActive({
        round: ROUND,
        team: { ...lance, sondeDue: false, fouilles: { restantes: 1 } },
      }).texte,
    ).toBe('Licornes A : fouillez le paysage');
    // Pas encore lancé : les dés d'abord ; une question posée : la question d'abord.
    expect(
      actionDeLEquipeActive({ round: ROUND, team: { ...LICORNES, sondeDue: true } }).texte,
    ).toBe('Licornes A : lancez les dés');
    expect(
      actionDeLEquipeActive({
        round: ROUND,
        team: { ...lance, sondeDue: true },
        questionPosee: true,
      }).texte,
    ).toBe('Licornes A : répondez à la question');
  });

  test('hors jeu, sans équipe active, ou pour une autre équipe : rien', () => {
    expect(actionDeLEquipeActive({ round: { ...ROUND, phase: 'souffle' }, team: LICORNES })).toBe(
      null,
    );
    expect(
      actionDeLEquipeActive({ round: { ...ROUND, equipeActiveId: null }, team: LICORNES }),
    ).toBe(null);
    expect(actionDeLEquipeActive({ round: ROUND, team: GNOMES })).toBe(null);
    expect(actionDeLEquipeActive({ round: null, team: LICORNES })).toBe(null);
    expect(actionDeLEquipeActive()).toBe(null);
  });
});

describe('ordreDuTour — « Puis : … »', () => {
  const teams = [LICORNES, GNOMES, { id: 8, name: 'Gnomes C', type: 'gnome' }];

  test('conforme à round.ordre, l’équipe active marquée', () => {
    expect(ordreDuTour(ROUND, teams)).toEqual([
      { id: 5, name: 'Gnomes B', active: false },
      { id: 3, name: 'Licornes A', active: true },
      { id: 8, name: 'Gnomes C', active: false },
    ]);
  });

  test('une équipe inconnue est sautée ; sans ordre, rien', () => {
    expect(ordreDuTour({ ordre: [9, 5] }, teams)).toEqual([
      { id: 5, name: 'Gnomes B', active: false },
    ]);
    expect(ordreDuTour(null, teams)).toEqual([]);
  });

  test('les équipes qui suivent l’équipe active ; la dernière n’en a pas', () => {
    expect(equipesQuiSuivent(ROUND, teams).map((t) => t.name)).toEqual(['Gnomes C']);
    expect(equipesQuiSuivent({ ...ROUND, equipeActiveId: 5 }, teams).map((t) => t.name)).toEqual([
      'Licornes A',
      'Gnomes C',
    ]);
    expect(equipesQuiSuivent({ ...ROUND, equipeActiveId: 8 }, teams)).toEqual([]);
    expect(equipesQuiSuivent({ ...ROUND, equipeActiveId: null }, teams)).toEqual([]);
  });
});

describe('sablierDEquipe — le sablier de l’équipe active (T7)', () => {
  const EVENTS = [
    { id: 1, eventType: 'tour_ouvert', payload: { roundNumber: 2 }, createdAt: a(-60000) },
    {
      id: 2,
      eventType: 'tour_phase',
      payload: { roundNumber: 2, phase: 'jeu' },
      createdAt: a(0),
    },
  ];

  test('départ à l’entrée en jeu, puis à chaque « Équipe suivante »', () => {
    expect(
      sablierDEquipe({
        round: ROUND,
        events: EVENTS,
        equipeSecondes: 180,
        maintenant: T0 + 30000,
        surface: 'tableau',
      }),
    ).toEqual({ secondes: 180, restantSecondes: 150 });
    const apres = [
      ...EVENTS,
      {
        id: 3,
        eventType: 'turn_change',
        payload: { teamId: 3, roundNumber: 2 },
        createdAt: a(100000),
      },
    ];
    expect(
      sablierDEquipe({
        round: ROUND,
        events: apres,
        equipeSecondes: 180,
        maintenant: T0 + 110000,
        surface: 'tableau',
      }),
    ).toEqual({ secondes: 180, restantSecondes: 170 });
    // Sonné : zéro, jamais négatif.
    expect(
      sablierDEquipe({
        round: ROUND,
        events: apres,
        equipeSecondes: 180,
        maintenant: T0 + 900000,
        surface: 'tableau',
      }).restantSecondes,
    ).toBe(0);
  });

  test('un passage de main d’un autre tour ne compte pas', () => {
    const autres = [
      { id: 0, eventType: 'turn_change', payload: { roundNumber: 1 }, createdAt: a(20000) },
      ...EVENTS,
    ];
    expect(
      sablierDEquipe({
        round: ROUND,
        events: autres,
        equipeSecondes: 60,
        maintenant: T0 + 10000,
        surface: 'tableau',
      }),
    ).toEqual({ secondes: 60, restantSecondes: 50 });
  });

  test('nul hors du tableau, hors jeu, sans durée ou sans départ connu', () => {
    const base = { round: ROUND, events: EVENTS, equipeSecondes: 180, maintenant: T0 };
    expect(sablierDEquipe({ ...base, surface: 'tablette' })).toBe(null);
    expect(sablierDEquipe({ ...base, surface: null })).toBe(null);
    expect(
      sablierDEquipe({ ...base, surface: 'tableau', round: { ...ROUND, phase: 'souffle' } }),
    ).toBe(null);
    expect(sablierDEquipe({ ...base, surface: 'tableau', equipeSecondes: null })).toBe(null);
    expect(sablierDEquipe({ ...base, surface: 'tableau', events: [] })).toBe(null);
  });
});

describe('phraseDArrivee — « {équipe} avance de {n} cases : {case}. {effet} » (D4)', () => {
  const SOUFFLE = { id: 41, label: 'Brume du col', event_type: 'souffle', order_index: 9 };
  const TRAME = { id: 42, label: 'Fils de la forêt', event_type: 'trame', order_index: 10 };
  const ETAPE = { id: 43, label: 'Clairière', event_type: 'step', order_index: 11 };
  const MARKERS = [SOUFFLE, TRAME, ETAPE];
  const TEAMS = [LICORNES, GNOMES];

  function jet(marker, { total = 5, equipe = 3, extra = [] } = {}) {
    return [
      {
        id: 10,
        teamId: equipe,
        eventType: 'dice_roll',
        payload: { total, faces: [2, 3], beneficiaryTeamId: equipe, roundNumber: 2 },
        createdAt: a(0),
      },
      {
        id: 11,
        teamId: equipe,
        eventType: 'move',
        payload: { markerId: marker.id, markerLabel: marker.label, index: 9, fromDice: true },
        createdAt: a(0),
      },
      ...extra,
    ];
  }

  /** Le résumé que le moteur écrit à l'arrivée sur une case qui se joue. */
  const effetMoteur = (marker, effectSummary, id = 12) => ({
    id,
    teamId: 3,
    eventType: 'marker_effect',
    payload: { markerId: marker.id, markerLabel: marker.label, effectSummary },
    createdAt: a(0),
  });

  test('case Souffle : l’effet écrit par le moteur à l’arrivée', () => {
    const effet = tenirCaseEffetSummary(SOUFFLE, 'unicorn');
    expect(effet).toMatch(/Souffle/);
    const phrase = phraseDArrivee({
      events: jet(SOUFFLE, { extra: [effetMoteur(SOUFFLE, effet)] }),
      teams: TEAMS,
      markers: MARKERS,
      round: ROUND,
    });
    expect(phrase).toEqual({
      cle: 'jet:10',
      texte: `Licornes A avance de 5 cases : Brume du col. ${effet}`,
    });
  });

  test('case Trame, un seul point : « d’une case »', () => {
    const effet = tenirCaseEffetSummary(TRAME, 'unicorn');
    expect(effet).toMatch(/Trame/);
    const phrase = phraseDArrivee({
      events: jet(TRAME, { total: 1, extra: [effetMoteur(TRAME, effet)] }),
      teams: TEAMS,
      markers: MARKERS,
      round: ROUND,
    });
    expect(phrase.texte).toBe(`Licornes A avance d’une case : Fils de la forêt. ${effet}`);
  });

  test('le résumé du moteur fait foi (Sentier) : jamais le noyau recalculé', () => {
    const sentier = 'Sentier : la case Souffle n’a aucun effet sur l’équipe.';
    const phrase = phraseDArrivee({
      events: jet(SOUFFLE, { extra: [effetMoteur(SOUFFLE, sentier)] }),
      teams: TEAMS,
      markers: MARKERS,
      round: ROUND,
    });
    expect(phrase.texte).toBe(`Licornes A avance de 5 cases : Brume du col. ${sentier}`);
  });

  test('sans `marker_effect` (case posée sans se jouer, relance possible) : aucun effet', () => {
    const phrase = phraseDArrivee({
      events: jet(SOUFFLE),
      teams: TEAMS,
      markers: MARKERS,
      round: ROUND,
    });
    expect(phrase.texte).toBe('Licornes A avance de 5 cases : Brume du col.');
    expect(phrase.texte).not.toContain(tenirCaseEffetSummary(SOUFFLE, 'unicorn'));
  });

  test('une case sans effet : la phrase sans seconde partie', () => {
    const phrase = phraseDArrivee({
      events: jet(ETAPE),
      teams: TEAMS,
      markers: MARKERS,
      round: ROUND,
    });
    expect(phrase.texte).toBe('Licornes A avance de 5 cases : Clairière.');
  });

  test('une case « avance de 2 » qui enchaîne : le jet seul, la case du jet, son effet ; rien d’additionné', () => {
    const avance = { id: 44, label: 'Vent arrière', event_type: 'step', order_index: 12 };
    const resume = 'Vent arrière : avancez de 2 cases.';
    const phrase = phraseDArrivee({
      events: jet(avance, {
        total: 4,
        extra: [
          effetMoteur(avance, resume),
          {
            id: 13,
            teamId: 3,
            eventType: 'move',
            payload: {
              markerId: ETAPE.id,
              markerLabel: ETAPE.label,
              source: 'marker_effect',
              moveDelta: 2,
              skipDestinationEffects: true,
            },
            createdAt: a(0),
          },
        ],
      }),
      teams: TEAMS,
      markers: [...MARKERS, avance],
      round: ROUND,
    });
    expect(phrase.texte).toBe(`Licornes A avance de 4 cases : Vent arrière. ${resume}`);
    expect(phrase.texte).not.toMatch(/6 cases|Clairière/);
  });

  test('rien : jet d’une autre équipe, geste suivant fait, hors jeu, sans équipe active', () => {
    expect(
      phraseDArrivee({
        events: jet(SOUFFLE, { equipe: 5 }),
        teams: TEAMS,
        markers: MARKERS,
        round: ROUND,
      }),
    ).toBe(null);
    const suivi = jet(SOUFFLE, {
      extra: [{ id: 13, teamId: 3, eventType: 'fouille', payload: {}, createdAt: a(60000) }],
    });
    expect(phraseDArrivee({ events: suivi, teams: TEAMS, markers: MARKERS, round: ROUND })).toBe(
      null,
    );
    expect(
      phraseDArrivee({
        events: jet(SOUFFLE),
        teams: TEAMS,
        markers: MARKERS,
        round: { ...ROUND, phase: 'souffle' },
      }),
    ).toBe(null);
    expect(
      phraseDArrivee({
        events: jet(SOUFFLE),
        teams: TEAMS,
        markers: MARKERS,
        round: { ...ROUND, equipeActiveId: null },
      }),
    ).toBe(null);
    expect(phraseDArrivee()).toBe(null);
  });

  test('aucun mot interdit', () => {
    for (const m of MARKERS) {
      const phrase = phraseDArrivee({
        events: jet(m, { extra: [effetMoteur(m, tenirCaseEffetSummary(m, 'unicorn'))] }),
        teams: TEAMS,
        markers: MARKERS,
        round: ROUND,
      });
      expect(findForbiddenString(phrase.texte)).toBe(null);
    }
  });
});

describe('casesAVenirEnProjection — la légende là où elle sert (D4)', () => {
  test('pastille du tiroir et effet du noyau, case retrouvée par son rang dans le chemin', () => {
    // Le chemin se trie par `order_index` : l'ordre du tableau ne compte pas.
    const markers = [
      { id: 3, label: 'Fils', event_type: 'trame', order_index: 2 },
      { id: 1, label: 'Départ', event_type: 'start', order_index: 0 },
      { id: 2, label: 'Brume', event_type: 'souffle', order_index: 1 },
      { id: 4, label: null, event_type: 'question', order_index: 3 },
    ];
    const team = {
      type: 'gnome',
      casesAVenir: [
        { index: 1, label: 'Brume', eventType: 'souffle', tonalite: 'souffle' },
        { index: 2, label: 'Fils', eventType: 'trame', tonalite: 'trame' },
        { index: 3, label: null, eventType: 'question', tonalite: null },
      ],
    };
    const cases = casesAVenirEnProjection({ team, markers });
    expect(cases.map((c) => [c.numero, c.complet, c.symbole])).toEqual([
      [2, 'Brume', 'GL_symbole_souffle'],
      [3, 'Fils', 'GL_symbole_trame'],
      [4, 'Question', 'GL_symbole_question'],
    ]);
    expect(cases[0].effet).toBe(tenirCaseEffetSummary(markers[2], 'gnome'));
    expect(cases[1].effet).toBe(tenirCaseEffetSummary(markers[0], 'gnome'));
    expect(cases[2].effet).toBe('');
  });

  test('sans cases à venir ou sans équipe : rien', () => {
    expect(casesAVenirEnProjection({ team: { casesAVenir: [] }, markers: [] })).toEqual([]);
    expect(casesAVenirEnProjection()).toEqual([]);
  });
});

describe('pagesEnAttenteDeLecteur — la coopération se voit (5.2)', () => {
  test('trouvée pas encore tenue : l’autre peuple la lit ; le titre du carnet, jamais l’indice', () => {
    const carnet = {
      pages: [
        { etat: 'endormie', indice: 'Sous la pierre…' },
        { etat: 'trouvee', titre: 'La source', trouveePar: { name: 'Gnomes B', type: 'gnome' } },
        { etat: 'reparee', titre: null, trouveePar: { name: 'Licornes A', type: 'unicorn' } },
        { etat: 'tenue', titre: 'Le gué', trouveePar: { name: 'Gnomes B', type: 'gnome' } },
      ],
    };
    expect(pagesEnAttenteDeLecteur(carnet)).toMatchObject([
      { titre: 'La source', peupleQuiLit: 'Licornes' },
      { titre: 'Page 3', peupleQuiLit: 'Gnomes' },
    ]);
    expect(JSON.stringify(pagesEnAttenteDeLecteur(carnet))).not.toContain('Sous la pierre');
  });

  test('chaque page porte sa clé de zone et l’équipe qui l’a trouvée (lecture au tableau)', () => {
    const trouveePar = { id: 4, name: 'Gnomes B', type: 'gnome' };
    const carnet = {
      pages: [{ zoneKey: 'cz-1', etat: 'trouvee', titre: 'La source', trouveePar }],
    };
    expect(pagesEnAttenteDeLecteur(carnet)).toEqual([
      { titre: 'La source', peupleQuiLit: 'Licornes', zoneKey: 'cz-1', trouveePar },
    ]);
  });

  test('le serveur dit qu’elle n’attend pas encore (escalier) : rien', () => {
    const carnet = {
      pages: [
        {
          etat: 'trouvee',
          titre: 'La source',
          attendUnLecteur: false,
          trouveePar: { type: 'gnome' },
        },
      ],
    };
    expect(pagesEnAttenteDeLecteur(carnet)).toEqual([]);
    expect(pagesEnAttenteDeLecteur(null)).toEqual([]);
  });
});

describe('equipesLectrices — qui peut lire une page (projection-3)', () => {
  const teams = [
    { id: 1, name: 'Gnomes A', type: 'gnome' },
    { id: 2, name: 'Licornes A', type: 'unicorn' },
    { id: 3, name: 'Gnomes B', type: 'gnome' },
    { id: 4, name: 'Licornes B', type: 'licorne' },
  ];
  test('seulement l’autre peuple que l’équipe qui l’a trouvée, dans l’ordre du tour', () => {
    const page = { trouveePar: { id: 1, type: 'gnome' } };
    expect(equipesLectrices({ page, teams, ordre: [4, 3, 2, 1] })).toEqual([
      { id: 4, name: 'Licornes B' },
      { id: 2, name: 'Licornes A' },
    ]);
    expect(
      equipesLectrices({ page: { trouveePar: { type: 'unicorn' } }, teams }).map((t) => t.id),
    ).toEqual([1, 3]);
  });
  test('sans découvreuse connue : personne', () => {
    expect(equipesLectrices({ page: { trouveePar: null }, teams })).toEqual([]);
    expect(equipesLectrices({ page: null, teams })).toEqual([]);
  });
});

describe('compteursDEquipe — les petits signes sur la pastille (5.2)', () => {
  test('dés lancés, fouilles restantes servies ; rien hors jeu', () => {
    expect(
      compteursDEquipe({ hasRolledDiceThisRound: true, fouilles: { restantes: 2 } }, ROUND),
    ).toEqual(['dés lancés', '2 fouilles restantes']);
    expect(compteursDEquipe({ fouilles: { restantes: 1 } }, ROUND)).toEqual(['1 fouille restante']);
    expect(compteursDEquipe({ hasRolledDiceThisRound: true }, ROUND)).toEqual(['dés lancés']);
    expect(compteursDEquipe({ hasRolledDiceThisRound: false }, ROUND)).toEqual([]);
    expect(
      compteursDEquipe({ hasRolledDiceThisRound: true }, { ...ROUND, phase: 'souffle' }),
    ).toEqual([]);
  });
});

/**
 * Lot projection-4 (chantier « projection », 16/12/2026) — la colonne « le plateau d'abord » :
 * les cases à venir utiles, la mention « ensuite », et les questions de zone ou de lecture lues
 * dans le journal pour le flou en lecture seule (`DEC-141`).
 */
describe('projection-4 — colonne et flou en lecture seule', () => {
  test('casesAVenirUtiles : à effet ou à symbole, jamais une simple étape ; cinq au plus', () => {
    const cases = [
      { cle: 'a', symbole: 'GL_symbole_etape', effet: '' },
      { cle: 'b', symbole: 'GL_symbole_etape', effet: 'Avancez de 2 cases.' },
      { cle: 'c', symbole: 'GL_symbole_question', effet: '' },
      ...Array.from({ length: 6 }, (_, i) => ({ cle: `s${i}`, symbole: 'GL_symbole_souffle' })),
    ];
    const utiles = casesAVenirUtiles(cases);
    expect(CASES_A_VENIR_MAX).toBe(5);
    expect(utiles.map((c) => c.cle)).toEqual(['b', 'c', 's0', 's1', 's2']);
    expect(casesAVenirUtiles(null)).toEqual([]);
  });

  test('equipeEnsuite : l’équipe qui joue après l’active ; personne après la dernière', () => {
    const teams = [
      { id: 3, name: 'Licornes A' },
      { id: 5, name: 'Gnomes B' },
    ];
    expect(equipeEnsuite({ ordre: [3, 5], equipeActiveId: 3 }, teams)?.id).toBe(5);
    expect(equipeEnsuite({ ordre: [3, 5], equipeActiveId: 5 }, teams)).toBeNull();
    expect(equipeEnsuite({ ordre: [], equipeActiveId: 3 }, teams)).toBeNull();
  });

  describe('questionsHorsCaseEnProjection', () => {
    const round = { number: 2, phase: 'jeu' };
    const teams = [
      { id: 3, name: 'Licornes A', type: 'unicorn' },
      { id: 5, name: 'Gnomes B', type: 'gnome' },
    ];
    const carnet = {
      pages: [
        { zoneKey: 'z1', etat: 'endormie' },
        { zoneKey: 'z2', etat: 'trouvee', trouveePar: { id: 5, type: 'gnome' } },
      ],
    };
    const maintenant = Date.parse('2026-12-16T10:00:00Z');
    const at = (ms) => new Date(maintenant - ms).toISOString();
    const ouvert = {
      id: 1,
      eventType: 'tour_ouvert',
      payload: { roundNumber: 2 },
      createdAt: at(60000),
    };
    const lire = (events) =>
      questionsHorsCaseEnProjection({
        round,
        events: [ouvert, ...events],
        carnet,
        teams,
        maintenant,
      });

    test('une fouille au verdict « zone » : question de zone ouverte, jusqu’à la page trouvée ou un « pas encore »', () => {
      const fouille = {
        id: 2,
        teamId: 3,
        eventType: 'fouille',
        payload: { verdict: 'zone', zoneKey: 'z1' },
        createdAt: at(1000),
      };
      expect(lire([fouille])).toEqual([{ teamId: 3, kind: 'zone' }]);
      expect(
        lire([
          fouille,
          { id: 3, teamId: 3, eventType: 'page_trouvee', payload: {}, createdAt: at(500) },
        ]),
      ).toEqual([]);
      expect(
        lire([
          fouille,
          {
            id: 3,
            teamId: 3,
            eventType: 'pas_encore',
            payload: { kind: 'chasse' },
            createdAt: at(500),
          },
        ]),
      ).toEqual([]);
      // Le « pas encore » d'une autre équipe ne la referme pas.
      expect(
        lire([
          fouille,
          {
            id: 3,
            teamId: 5,
            eventType: 'pas_encore',
            payload: { kind: 'chasse' },
            createdAt: at(500),
          },
        ]),
      ).toEqual([{ teamId: 3, kind: 'zone' }]);
      // Une fouille « chaud » ou « froid » ne pose rien.
      expect(lire([{ ...fouille, payload: { verdict: 'chaud' } }])).toEqual([]);
    });

    test('une page lue par l’autre peuple : question de lecture, jusqu’à la page tenue ou un « pas encore »', () => {
      const lue = {
        id: 2,
        teamId: 3,
        eventType: 'page_lue',
        payload: { zoneKey: 'z2' },
        createdAt: at(1000),
      };
      expect(lire([lue])).toEqual([{ teamId: 3, kind: 'lecture' }]);
      expect(
        lire([lue, { id: 3, teamId: 3, eventType: 'page_tenue', payload: {}, createdAt: at(500) }]),
      ).toEqual([]);
      expect(
        lire([
          lue,
          {
            id: 3,
            teamId: 3,
            eventType: 'pas_encore',
            payload: { kind: 'lecture' },
            createdAt: at(500),
          },
        ]),
      ).toEqual([]);
      // Lue par le peuple qui l'a trouvée : aucune question (elle ne peut pas la faire tenir).
      expect(lire([{ ...lue, teamId: 5 }])).toEqual([]);
    });

    test('hors du jeu, hors du tour en cours, ou trop vieille : rien', () => {
      const fouille = {
        id: 2,
        teamId: 3,
        eventType: 'fouille',
        payload: { verdict: 'zone' },
        createdAt: at(QUESTION_HORS_CASE_MAX_MS + 1000),
      };
      expect(lire([fouille])).toEqual([]);
      const recente = { ...fouille, createdAt: at(1000) };
      expect(
        questionsHorsCaseEnProjection({
          round: { ...round, phase: 'souffle' },
          events: [ouvert, recente],
          carnet,
          teams,
          maintenant,
        }),
      ).toEqual([]);
      // Une fouille d'avant l'ouverture du tour ne compte pas.
      expect(
        questionsHorsCaseEnProjection({
          round,
          events: [{ ...recente, id: 0 }, ouvert],
          carnet,
          teams,
          maintenant,
        }),
      ).toEqual([]);
    });
  });
});
