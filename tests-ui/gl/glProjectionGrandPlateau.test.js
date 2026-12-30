import { describe, test, expect } from 'vitest';
import {
  GRAND_APRES_LA_FOUILLE_MS,
  GRAND_APRES_LE_PION_MS,
  GRAND_SANS_ANIMATION_MS,
  actionDuPlateau,
  dureeDuTrajet,
  grandPlateau,
  plateauCouvert,
  verdictDuPaysage,
} from '../../src/gl/utils/glProjectionGrandPlateau.js';

const evt = (id, eventType, payload = {}, teamId = 3) => ({ id, teamId, eventType, payload });
const lire = (events, options = {}) => actionDuPlateau(events, { equipeActiveId: 3, ...options });

describe('actionDuPlateau', () => {
  test('un sort, une case qui déplace, une case de plus, une avance libre', () => {
    expect(lire([evt(5, 'move', { spell: 'SL037' })])).toEqual({
      id: 5,
      type: 'deplacement',
      duree: dureeDuTrajet(1) + GRAND_APRES_LE_PION_MS,
    });
    expect(lire([evt(5, 'move', { source: 'marker_effect', moveDelta: -3 })]).duree).toBe(
      dureeDuTrajet(3) + GRAND_APRES_LE_PION_MS,
    );
    expect(lire([evt(5, 'move', { bonus: true })]).type).toBe('deplacement');
    expect(lire([evt(5, 'avance_libre', { cases: 4 })]).duree).toBe(
      dureeDuTrajet(4) + GRAND_APRES_LE_PION_MS,
    );
  });

  test('le jet : suivi par les dés de la projection ; compté ici en mouvement réduit seulement', () => {
    const jet = [evt(5, 'dice_roll', { total: 7 }), evt(6, 'move', { fromDice: true })];
    expect(lire(jet)).toBeNull();
    expect(lire(jet, { jetsAnimes: false, reduit: true })).toEqual({
      id: 5,
      type: 'deplacement',
      duree: GRAND_SANS_ANIMATION_MS + GRAND_APRES_LE_PION_MS,
    });
  });

  test('fouille et sonde, sauf le flair du témoin et la fouille que la commande suit', () => {
    expect(lire([evt(5, 'fouille', { roundNumber: 2 })])).toEqual({
      id: 5,
      type: 'fouille',
      duree: GRAND_APRES_LA_FOUILLE_MS,
    });
    expect(lire([evt(5, 'chasse_sonde')]).type).toBe('fouille');
    expect(lire([evt(5, 'fouille', { flair: true })])).toBeNull();
    expect(lire([evt(5, 'fouille')], { fouilles: false })).toBeNull();
  });

  test('la plus récente, de l’équipe active, après ce qui est déjà vu', () => {
    const suite = [evt(9, 'fouille'), evt(4, 'move', { bonus: true }), evt(12, 'fouille', {}, 5)];
    expect(lire(suite).id).toBe(9);
    expect(lire(suite, { depuisId: 9 })).toBeNull();
    expect(lire(suite, { equipeActiveId: null })).toBeNull();
    expect(lire([evt(5, 'avance_libre', { cases: 2, beneficiaryTeamId: 3 }, 8)]).id).toBe(5);
    expect(lire(null)).toBeNull();
    expect(lire([null, {}, evt(3, 'spell_cast')])).toBeNull();
  });

  test('durée du trajet : bornée d’une à douze cases', () => {
    expect(dureeDuTrajet(0)).toBe(850);
    expect(dureeDuTrajet(4)).toBe(2500);
    expect(dureeDuTrajet(40)).toBe(dureeDuTrajet(12));
  });
});

describe('plateauCouvert et grandPlateau', () => {
  test('tout ce qui se lit par-dessus l’écran ; les dés et la carte de la case, non', () => {
    for (const p of [
      { carteOuverte: true },
      { question: true },
      { recit: true },
      { deGris: true },
      ...['intro', 'visite', 'recit', 'peripetie', 'question', 'retour', 'verdict', 'moment'].map(
        (surcouche) => ({ surcouche }),
      ),
    ]) {
      expect(plateauCouvert(p), JSON.stringify(p)).toBe(true);
      expect(grandPlateau({ couvert: true, auTableau: true, arme: true, fixe: true }).grand).toBe(
        false,
      );
    }
    for (const surcouche of [null, 'des', 'case', 'gain', 'notification']) {
      expect(plateauCouvert({ surcouche })).toBe(false);
    }
  });

  test('l’ordre des raisons : la fouille, le déplacement, le clic', () => {
    const p = { auTableau: true, fixe: true };
    expect(grandPlateau({ ...p, arme: true, action: 'deplacement' }).raison).toBe('fouille');
    expect(grandPlateau({ ...p, action: 'fouille' }).raison).toBe('fouille');
    expect(grandPlateau({ ...p, action: 'deplacement' }).raison).toBe('deplacement');
    expect(grandPlateau(p)).toEqual({ grand: true, raison: 'fixe' });
    expect(grandPlateau({ auTableau: true })).toEqual({ grand: false, raison: null });
  });

  test('sur tablettes, ou rendu d’un clic : rien d’office, le clic reste possible', () => {
    expect(grandPlateau({ auTableau: false, action: 'deplacement' }).grand).toBe(false);
    expect(grandPlateau({ auTableau: true, refuse: true, arme: true }).grand).toBe(false);
    expect(grandPlateau({ auTableau: false, action: 'deplacement', fixe: true }).raison).toBe(
      'fixe',
    );
  });

  test('la carte de la case se lit sur le grand plateau du déplacement ; seule, elle n’agrandit rien', () => {
    const p = { auTableau: true, surcouche: 'case' };
    expect(grandPlateau({ ...p, avant: 'deplacement' }).raison).toBe('deplacement');
    expect(grandPlateau({ ...p, avant: 'fouille' }).grand).toBe(false);
    expect(grandPlateau(p).grand).toBe(false);
  });

  test('verdictDuPaysage : un toucher, pas une réponse', () => {
    expect(verdictDuPaysage({ verdict: 'froid', at: 1 })).toBe(true);
    expect(verdictDuPaysage({ verdict: 'pas_encore', at: 1 })).toBe(false);
    expect(verdictDuPaysage({ verdict: 'page_trouvee', at: 1 })).toBe(false);
    expect(verdictDuPaysage(null)).toBe(false);
  });
});
