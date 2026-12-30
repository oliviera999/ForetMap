import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  PERIPETIE_MAX_MS,
  VERDICT_MS,
  VERDICT_RETENU_MS,
  additionDuJet,
  dernierDeGris,
  dernierJet,
  nombreSousLesDes,
  peripetieEnCours,
  plusGrandId,
  retourAAfficher,
  texteDuDeGris,
  titreDuVerdict,
  verdictEnProjection,
} from '../../src/gl/utils/glProjectionMoments.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot L4a (plan du 14/12/2026) — les moments du tour en projection, en fonctions pures : le
 * dernier jet de dés, le dé gris du voile, le verdict d'une question et la péripétie en cours.
 */

const MAINTENANT = Date.parse('2026-12-14T10:00:00Z');
const il_y_a = (ms) => new Date(MAINTENANT - ms).toISOString();

const jet = (id, payload = {}, extra = {}) => ({
  id,
  teamId: 7,
  eventType: 'dice_roll',
  createdAt: il_y_a(1000),
  payload: {
    mode: 'serveur',
    faces: [5, 3],
    values: [5, 3],
    total: 8,
    serverRoll: true,
    ...payload,
  },
  ...extra,
});

describe('dernierJet', () => {
  test('le dernier dice_roll : faces, total, mode, équipe', () => {
    const events = [jet(3, { faces: [1, 2], values: [1, 2], total: 3 }), jet(9)];
    expect(dernierJet(events)).toEqual({
      id: 9,
      teamId: 7,
      faces: [5, 3],
      total: 8,
      mode: 'serveur',
      unDe: false,
    });
  });

  test('le plus grand identifiant gagne, quel que soit l’ordre de la liste', () => {
    expect(dernierJet([jet(9), jet(3)]).id).toBe(9);
  });

  test('un jet déjà vu ne revient pas (depuisId)', () => {
    const events = [jet(3), jet(9)];
    expect(dernierJet(events, { depuisId: 9 })).toBeNull();
    expect(dernierJet(events, { depuisId: 3 }).id).toBe(9);
    expect(dernierJet(events, { depuisId: 12 })).toBeNull();
  });

  test('jet physique : mode « physique » ; un seul dé : unDe', () => {
    const physique = jet(4, { mode: 'physique', serverRoll: false, faces: [6, 2], total: 8 });
    expect(dernierJet([physique]).mode).toBe('physique');
    const unDe = jet(5, { faces: [4], values: [4], total: 4, unDe: true });
    expect(dernierJet([unDe])).toMatchObject({ faces: [4], total: 4, unDe: true });
  });

  test('une avance libre (sort) n’est pas un jet ; rien → null', () => {
    expect(
      dernierJet([{ id: 2, eventType: 'avance_libre', payload: { cases: 3 } }, null]),
    ).toBeNull();
    expect(dernierJet(null)).toBeNull();
    expect(dernierJet([])).toBeNull();
  });

  test('faces illisibles écartées ; repli sur values', () => {
    const e = {
      id: 2,
      teamId: 1,
      eventType: 'dice_roll',
      payload: { values: [2, 9, 'x'], total: 2 },
    };
    expect(dernierJet([e])).toMatchObject({ faces: [2], total: 2, mode: 'physique' });
  });
});

describe('dernierDeGris', () => {
  // Face tirée, bonus du plateau, position avant et après (`lib/glVoile.js`).
  const voile = (id, { face, bonus = 0, from = 2, to } = {}) => ({
    id,
    eventType: 'voile_avance',
    payload: {
      ...(face !== undefined ? { faces: [face] } : {}),
      bonus,
      total: (Number(face) || 0) + bonus,
      from,
      to: to ?? from + (Number(face) || 0) + bonus,
    },
  });

  test('le cube montre la face tirée, la phrase l’avance réelle (bonus du plateau compris)', () => {
    // Face 3, bonus 4 : le cube dit 3 (jamais 7), le voile avance de 7.
    expect(dernierDeGris([voile(4, { face: 3, bonus: 4 })])).toEqual({
      id: 4,
      face: 3,
      avance: 7,
    });
    expect(dernierDeGris([voile(4, { face: 5 })])).toEqual({ id: 4, face: 5, avance: 5 });
  });

  test('l’avance réelle est `to − from` : bornée avant le camp, elle peut être plus courte', () => {
    expect(dernierDeGris([voile(4, { face: 6, bonus: 2, from: 10, to: 12 })])).toEqual({
      id: 4,
      face: 6,
      avance: 2,
    });
    // Repli : `total` quand `from` ou `to` manque.
    const sansPositions = { id: 5, eventType: 'voile_avance', payload: { faces: [2], total: 4 } };
    expect(dernierDeGris([sansPositions])).toEqual({ id: 5, face: 2, avance: 4 });
  });

  test('face illisible : `null` ; sans face ni avance : rien à montrer', () => {
    // Évènement d'avant le champ `faces` : la phrase seule, aucun cube.
    expect(dernierDeGris([voile(4, { face: undefined, bonus: 3 })])).toEqual({
      id: 4,
      face: null,
      avance: 3,
    });
    expect(dernierDeGris([voile(4, { face: 7 })])).toEqual({ id: 4, face: null, avance: 7 });
    expect(dernierDeGris([voile(4, { face: undefined })])).toBeNull();
    expect(dernierDeGris([{ id: 4, eventType: 'voile_avance', payload: {} }])).toBeNull();
  });

  test('le dernier seulement, et jamais un déjà vu', () => {
    expect(dernierDeGris([voile(4, { face: 3 }), voile(8, { face: 5 })])).toMatchObject({
      id: 8,
      face: 5,
    });
    expect(
      dernierDeGris([voile(4, { face: 3 }), voile(8, { face: 5 })], { depuisId: 8 }),
    ).toBeNull();
    // Le dernier n'a rien de lisible : rien (on ne remonte pas au précédent).
    expect(dernierDeGris([voile(4, { face: 3 }), voile(8, { face: undefined })])).toBeNull();
  });
});

describe('verdictEnProjection', () => {
  const round = { number: 2, phase: 'jeu' };
  const ouvert = (id, n) => ({ id, eventType: 'tour_ouvert', payload: { roundNumber: n } });
  const reponse = (id, correct, ms = 1000, payload = {}) => ({
    id,
    teamId: 7,
    eventType: 'qcm_answer',
    createdAt: il_y_a(ms),
    payload: { markerId: 2, questionCode: 'QCM0042', correct, choiceId: 1, ...payload },
  });

  test('la dernière réponse du tour, avec son retour s’il est servi', () => {
    const events = [
      ouvert(10, 2),
      reponse(12, false),
      reponse(14, true, 500, { retour: ' Oui ! ' }),
    ];
    expect(verdictEnProjection({ round, events, maintenant: MAINTENANT })).toEqual({
      id: 14,
      teamId: 7,
      correct: true,
      retour: 'Oui !',
    });
  });

  test('sans retour (partie d’avant L3) : retour null', () => {
    const v = verdictEnProjection({
      round,
      events: [ouvert(10, 2), reponse(12, false)],
      maintenant: MAINTENANT,
    });
    expect(v).toEqual({ id: 12, teamId: 7, correct: false, retour: null });
  });

  test('nul après deux minutes (marge pour les horloges), affiché huit secondes', () => {
    expect(VERDICT_MS).toBe(8000);
    expect(VERDICT_RETENU_MS).toBe(120000);
    const events = [ouvert(10, 2), reponse(12, true, VERDICT_RETENU_MS)];
    expect(verdictEnProjection({ round, events, maintenant: MAINTENANT })).toBeNull();
    const encore = [ouvert(10, 2), reponse(12, true, VERDICT_RETENU_MS - 1)];
    expect(verdictEnProjection({ round, events: encore, maintenant: MAINTENANT })).not.toBeNull();
  });

  test('une réponse d’un tour précédent ne compte pas', () => {
    const events = [ouvert(5, 1), reponse(6, true), ouvert(10, 2)];
    expect(verdictEnProjection({ round, events, maintenant: MAINTENANT })).toBeNull();
  });

  test('sans tour, sans date : null', () => {
    expect(verdictEnProjection({ round: null, events: [reponse(12, true)] })).toBeNull();
    const sansDate = { ...reponse(12, true), createdAt: null };
    expect(verdictEnProjection({ round, events: [sansDate], maintenant: MAINTENANT })).toBeNull();
  });
});

describe('peripetieEnCours', () => {
  const peripetie = (id, teamId, cle, ms = 5000) => ({
    id,
    teamId,
    eventType: 'peripetie',
    createdAt: il_y_a(ms),
    payload: { id: cle, texte: `Texte ${cle}` },
  });
  const passee = (id, teamId, cle) => ({
    id,
    teamId,
    eventType: 'peripetie_passee',
    createdAt: il_y_a(1000),
    payload: { id: cle },
  });

  test('la dernière péripétie, toutes équipes', () => {
    const events = [peripetie(3, 7, 'per-01'), peripetie(6, 8, 'per-02')];
    expect(peripetieEnCours(events, { maintenant: MAINTENANT })).toEqual({
      id: 'per-02',
      teamId: 8,
      texte: 'Texte per-02',
    });
  });

  test('nulle après peripetie_passee de même identifiant', () => {
    const events = [peripetie(3, 7, 'per-01'), passee(4, 7, 'per-01')];
    expect(peripetieEnCours(events, { maintenant: MAINTENANT })).toBeNull();
    // Un « passer » d'une autre péripétie ne la ferme pas.
    const autre = [peripetie(3, 7, 'per-01'), passee(4, 7, 'per-09')];
    expect(peripetieEnCours(autre, { maintenant: MAINTENANT })?.id).toBe('per-01');
  });

  test('la même péripétie tirée à nouveau après un « passer » se présente', () => {
    const events = [peripetie(3, 7, 'per-01'), passee(4, 7, 'per-01'), peripetie(9, 8, 'per-01')];
    expect(peripetieEnCours(events, { maintenant: MAINTENANT })?.teamId).toBe(8);
  });

  test('fermée sur cet écran (passees), ou trop vieille : null', () => {
    const events = [peripetie(3, 7, 'per-01')];
    expect(
      peripetieEnCours(events, { maintenant: MAINTENANT, passees: new Set(['per-01']) }),
    ).toBeNull();
    const vieille = [peripetie(3, 7, 'per-01', PERIPETIE_MAX_MS + 1)];
    expect(peripetieEnCours(vieille, { maintenant: MAINTENANT })).toBeNull();
  });

  test('sans identifiant dans le payload : evt-{id}', () => {
    const e = {
      id: 5,
      teamId: 7,
      eventType: 'peripetie',
      createdAt: il_y_a(10),
      payload: { texte: 'X' },
    };
    expect(peripetieEnCours([e], { maintenant: MAINTENANT })?.id).toBe('evt-5');
  });

  test('PERIPETIE_MAX_MS : l’écran d’équipe importe la même constante', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../../src/gl/hooks/useGlTenirEquipe.js'),
      'utf8',
    );
    expect(source).toMatch(
      /import \{ PERIPETIE_MAX_MS \} from '\.\.\/utils\/glProjectionMoments\.js'/,
    );
    expect(PERIPETIE_MAX_MS).toBe(10 * 60 * 1000);
  });
});

describe('textes', () => {
  test('additionDuJet : « 5 + 3 = 8 », un seul dé « 4 », sans face le total', () => {
    expect(additionDuJet({ faces: [5, 3], total: 8 })).toBe('5 + 3 = 8');
    expect(additionDuJet({ faces: [4], total: 4 })).toBe('4');
    // Cordée : le total servi peut dépasser la somme ; l'addition reste juste.
    expect(additionDuJet({ faces: [2, 1], total: 9 })).toBe('2 + 1 = 3 → 9');
    expect(additionDuJet({ faces: [], total: 6 })).toBe('6');
  });

  test('nombreSousLesDes : rien quand les faces disent l’avance, le nombre seul sinon', () => {
    expect(nombreSousLesDes({ type: 'jet', faces: [5, 3], total: 8 })).toBe('');
    expect(nombreSousLesDes({ type: 'jet', faces: [4], total: 4 })).toBe('');
    expect(nombreSousLesDes({ type: 'jet', faces: [2, 1], total: 9 })).toBe('9');
    expect(nombreSousLesDes({ type: 'jet', faces: [], total: 6 })).toBe('6');
    expect(nombreSousLesDes({ type: 'jet', faces: [2, 1] })).toBe('');
    expect(nombreSousLesDes({ type: 'gris', face: 3, avance: 3 })).toBe('');
    expect(nombreSousLesDes({ type: 'gris', face: 3, avance: 7 })).toBe('+7');
    expect(nombreSousLesDes({ type: 'gris', face: null, avance: 2 })).toBe('+2');
    expect(nombreSousLesDes(null)).toBe('');
  });

  test('titreDuVerdict : bonne réponse, pas encore — jamais « faux »', () => {
    expect(titreDuVerdict({ correct: true, equipe: 'Les Racines' })).toBe(
      'Les Racines : bonne réponse !',
    );
    expect(titreDuVerdict({ correct: false, equipe: 'Les Racines' })).toBe(
      'Les Racines : pas encore',
    );
    expect(titreDuVerdict({ correct: false })).toBe('Pas encore');
    expect(titreDuVerdict({ correct: true })).toBe('Bonne réponse !');
    for (const correct of [true, false]) {
      expect(findForbiddenString(titreDuVerdict({ correct, equipe: 'Les Racines' }))).toBeNull();
    }
    expect(findForbiddenString(texteDuDeGris(3))).toBeNull();
    expect(texteDuDeGris(7)).toBe('Le voile avance de 7 cases');
    expect(texteDuDeGris(1)).toBe('Le voile avance d’une case');
    expect(texteDuDeGris(0)).toBe('Le voile ne bouge pas');
  });

  test('retourAAfficher : le verdict ne se répète pas', () => {
    expect(retourAAfficher('Pas encore. Le calao disperse les graines.')).toBe(
      'Le calao disperse les graines.',
    );
    expect(retourAAfficher('Pas encore : la page dort encore ici.')).toBe(
      'La page dort encore ici.',
    );
    expect(retourAAfficher('Bonne réponse !')).toBeNull();
    expect(retourAAfficher('Oui, le calao.')).toBe('Oui, le calao.');
    expect(retourAAfficher(null)).toBeNull();
  });

  test('plusGrandId', () => {
    expect(plusGrandId([{ id: 3 }, { id: 11 }, { id: 4 }])).toBe(11);
    expect(plusGrandId(null)).toBe(0);
  });
});
