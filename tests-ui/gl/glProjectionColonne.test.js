import { describe, test, expect } from 'vitest';
import {
  actionDeLEquipeActive,
  contenuDeLaBande,
  equipeEnsuite,
  QUESTION_HORS_CASE_MAX_MS,
  questionsHorsCaseEnProjection,
  fouillesDeLEquipeActive,
  questionDejaTentee,
  equipesQuiSuivent,
  ordreDuTour,
  pagesALirePar,
  phraseQuiRepond,
  pagesEnAttenteDeLecteur,
  equipesLectrices,
  indicesPresDuPion,
  sablierDEquipe,
} from '../../src/gl/utils/glProjectionColonne.js';

/**
 * Lot L4b (plan « le tour au tableau », 14/12/2026) — la colonne de la projection : qui joue,
 * quoi faire, qui suit, le sablier de l'équipe, les pages qui attendent un lecteur, et la bande de
 * lecture (chantier « corrections visuelles »). (La phrase d'arrivée, `phraseDArrivee`, est partie au lot case-1 : la carte de la case
 * la remplace.)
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

describe('la bande de lecture — une seule chose, la première vraie (DEC-191)', () => {
  const betise = { moment: 'erreur' };
  const ligne = { moment: 'jet' };

  test('indices, puis une ligne d’Olu, puis les pages après le jet, puis la bêtise, puis rien', () => {
    const tout = { indices: true, ligne, pages: true, aLance: true };
    expect(contenuDeLaBande(tout)).toBe('indices');
    expect(contenuDeLaBande({ ...tout, indices: false })).toBe('olu');
    expect(contenuDeLaBande({ ligne: betise, pages: true, aLance: true })).toBe('pages');
    expect(contenuDeLaBande({ ligne: betise, pages: true, aLance: false })).toBe('betise');
    expect(contenuDeLaBande({ ligne: betise, aLance: true })).toBe('betise');
    expect(contenuDeLaBande({ pages: true, aLance: false })).toBeNull();
    expect(contenuDeLaBande()).toBeNull();
  });

  test('la bêtise jamais pendant une lecture ; « Lire une page » passe devant Olu', () => {
    expect(contenuDeLaBande({ ligne: betise, reflexion: true, aLance: true })).toBeNull();
    expect(contenuDeLaBande({ ligne, pages: true, choixDePage: true, aLance: true })).toBe('pages');
  });

  test('sans équipe active (tablettes) : les pages quand Olu n’a rien à dire', () => {
    expect(contenuDeLaBande({ pages: true, aLance: null })).toBe('pages');
    expect(contenuDeLaBande({ ligne: betise, pages: true, aLance: null })).toBe('betise');
  });

  test('indicesPresDuPion : dans l’ordre servi, le texte du carnet ; une page trouvée n’y est plus', () => {
    const carnet = {
      indicesProches: ['z3', 'z1', 'z2', 'inconnue'],
      pages: [
        { zoneKey: 'z1', etat: 'endormie', indice: ' Au pied du géant : à l’ombre ' },
        { zoneKey: 'z2', etat: 'trouvee', indice: 'Au bord de l’eau' },
        { zoneKey: 'z3', etat: 'revelee', indice: 'Sous la pierre' },
      ],
    };
    expect(indicesPresDuPion(carnet)).toEqual([
      { cle: 'z3', texte: 'Sous la pierre' },
      { cle: 'z1', texte: 'Au pied du géant\u00a0: à l’ombre' },
    ]);
    // Rien de servi (tablette, hors jeu) : rien, même si des pages dorment.
    expect(indicesPresDuPion({ pages: carnet.pages })).toEqual([]);
    expect(indicesPresDuPion(null)).toEqual([]);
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

describe('phraseQuiRepond — le flou dit sa raison (constat U1)', () => {
  test('une équipe, deux, puis leur nombre ; « Les … » au pluriel ; personne : rien', () => {
    expect(phraseQuiRepond(['Gnomes A'])).toBe('Gnomes A répond à une question');
    expect(phraseQuiRepond(['Les Racines'])).toBe('Les Racines répondent à une question');
    expect(phraseQuiRepond(['Gnomes A', 'Licornes B'])).toBe(
      'Gnomes A et Licornes B répondent à une question',
    );
    expect(phraseQuiRepond(['A', 'B', 'C'])).toBe('3 équipes répondent à une question');
    expect(phraseQuiRepond([])).toBe('');
  });
});

describe('fouillesDeLEquipeActive — un nombre, là où il sert', () => {
  test('l’équipe active seule, pendant le jeu ; `null` ailleurs', () => {
    const round = { ...ROUND, phase: 'jeu', equipeActiveId: 3 };
    expect(fouillesDeLEquipeActive({ id: 3, fouilles: { restantes: 2 } }, round)).toEqual({
      n: 2,
      nom: '2 fouilles restantes',
    });
    expect(fouillesDeLEquipeActive({ id: 3, fouilles: { restantes: 1 } }, round).nom).toBe(
      '1 fouille restante',
    );
    expect(fouillesDeLEquipeActive({ id: 4, fouilles: { restantes: 2 } }, round)).toBeNull();
    expect(fouillesDeLEquipeActive({ id: 3 }, round)).toBeNull();
    expect(
      fouillesDeLEquipeActive(
        { id: 3, fouilles: { restantes: 2 } },
        { ...round, phase: 'souffle' },
      ),
    ).toBeNull();
  });
});

describe('la consigne dit la question due (chantier « corrections visuelles »)', () => {
  const round = {
    number: 3,
    phase: 'jeu',
    equipeActiveId: 3,
    questionsEnAttente: [{ teamId: 3, markerId: 40 }],
  };
  const team = { id: 3, name: 'Licornes A', hasRolledDiceThisRound: true };
  const pasEncore = {
    id: 9,
    eventType: 'pas_encore',
    teamId: 3,
    payload: { kind: 'case', markerId: 40, roundNumber: 3 },
  };

  test('due, pas encore posée : « répondez à la question », avant les fouilles', () => {
    expect(
      actionDeLEquipeActive({ round, team: { ...team, fouilles: { restantes: 2 } } }).texte,
    ).toBe('Licornes A : répondez à la question');
  });

  test('déjà tentée : les fouilles d’abord, puis de nouveau la question', () => {
    const events = [pasEncore];
    expect(
      actionDeLEquipeActive({ round, events, team: { ...team, fouilles: { restantes: 2 } } }).texte,
    ).toBe('Licornes A : fouillez le paysage');
    expect(
      actionDeLEquipeActive({ round, events, team: { ...team, fouilles: { restantes: 0 } } }).texte,
    ).toBe('Licornes A : répondez à la question');
  });

  test('« lisez une page » quand il ne reste que ce geste', () => {
    const calme = { ...round, questionsEnAttente: [] };
    const dire = (restantes, pagesALire) =>
      actionDeLEquipeActive({
        round: calme,
        pagesALire,
        team: { ...team, fouilles: { restantes } },
      }).texte;
    expect(dire(1, 2)).toBe('Licornes A : fouillez le paysage');
    expect(dire(0, 2)).toBe('Licornes A : lisez une page');
    expect(dire(0, 0)).not.toContain('lisez');
  });

  test('pagesALirePar : les pages de l’autre peuple, « tenir » ouvert', () => {
    const carnet = {
      pages: [
        { zoneKey: 'a', etat: 'trouvee', attendUnLecteur: true, trouveePar: { type: 'gnome' } },
        { zoneKey: 'b', etat: 'trouvee', attendUnLecteur: true, trouveePar: { type: 'licorne' } },
        { zoneKey: 'c', etat: 'trouvee', attendUnLecteur: false, trouveePar: { type: 'gnome' } },
      ],
    };
    const cles = (type) => pagesALirePar({ carnet, team: { type } }).map((p) => p.zoneKey);
    expect(cles('licorne')).toEqual(['a']);
    expect(cles('gnome')).toEqual(['b']);
    expect(pagesALirePar({ carnet, team: null })).toEqual([]);
  });

  test('questionDejaTentee : la même case, la même équipe, le même tour', () => {
    const question = round.questionsEnAttente[0];
    expect(questionDejaTentee({ round, events: [pasEncore], question })).toBe(true);
    expect(
      questionDejaTentee({ round: { ...round, number: 4 }, events: [pasEncore], question }),
    ).toBe(false);
    expect(questionDejaTentee({ round, events: [{ ...pasEncore, teamId: 5 }], question })).toBe(
      false,
    );
    expect(questionDejaTentee({ round, events: [pasEncore], question: null })).toBe(false);
  });
});

/**
 * Lot projection-4 (chantier « projection », 16/12/2026) — la colonne « le plateau d'abord » :
 * la mention « ensuite », et les questions de zone ou de lecture lues
 * dans le journal pour le flou en lecture seule (`DEC-141`).
 */
describe('projection-4 — colonne et flou en lecture seule', () => {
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
