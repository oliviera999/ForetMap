'use strict';

/**
 * État d'avancement d'une carte buildiot (`lib/buildiot/etat.js`) : validation, normalisation,
 * plafonds. Sans base.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  ETAT_MAX_OCTETS,
  REFS_MAX,
  AVANCE_HORLOGE_MAX_MS,
  normaliserEtat,
  lireEtatStocke,
  versDatetimeSql,
} = require('../lib/buildiot/etat');

const CIBLE = { profil: 'msp1', carte: '7', maintenantMs: Date.parse('2026-12-09T20:00:00.000Z') };

function etat(extra = {}) {
  return {
    v: 1,
    profil: 'msp1',
    carte: '7',
    depart: true,
    entree: 'j1',
    posees: ['R1', 'R2', 'LED5'],
    pasRecues: ['JP22'],
    controles: { 'C1.0': true, 'C1.1': false },
    maj: '2026-12-09T19:59:00.000Z',
    ...extra,
  };
}

test('un état complet est accepté tel quel', () => {
  const r = normaliserEtat(etat(), CIBLE);
  assert.equal(r.ok, true);
  assert.deepEqual(r.etat, etat());
  assert.equal(r.majMs, Date.parse('2026-12-09T19:59:00.000Z'));
});

test('les clés inconnues sont ignorées, jamais stockées', () => {
  const r = normaliserEtat(etat({ nom: 'Prénom Nom', etape: 3 }), CIBLE);
  assert.equal(r.ok, true);
  assert.equal('nom' in r.etat, false);
  assert.equal('etape' in r.etat, false);
});

test('doublons retirés des listes, ordre conservé', () => {
  const r = normaliserEtat(etat({ posees: ['R2', 'R1', 'R2'] }), CIBLE);
  assert.deepEqual(r.etat.posees, ['R2', 'R1']);
});

test('profil ou carte différents de l’adresse : refus', () => {
  assert.equal(normaliserEtat(etat({ carte: '8' }), CIBLE).ok, false);
  assert.equal(normaliserEtat(etat({ profil: 'n3pp' }), CIBLE).ok, false);
});

test('forme invalide : refus 400 avec un message', () => {
  for (const mauvais of [
    null,
    [],
    'texte',
    etat({ v: 2 }),
    etat({ depart: 'oui' }),
    etat({ posees: ['R1', '<script>'] }),
    etat({ posees: 'R1' }),
    etat({ controles: { 'C1.0': 'oui' } }),
    etat({ controles: { 'clé invalide': true } }),
    etat({ entree: 'j 1' }),
    etat({ maj: 'hier' }),
  ]) {
    const r = normaliserEtat(mauvais, CIBLE);
    assert.equal(r.ok, false, JSON.stringify(mauvais));
    assert.equal(r.statut, 400);
    assert.ok(r.erreur);
  }
});

test('plafonds : nombre de références et taille totale', () => {
  const trop = Array.from({ length: REFS_MAX + 1 }, (_, i) => `R${i}`);
  assert.equal(normaliserEtat(etat({ posees: trop }), CIBLE).ok, false);
  // Sous le plafond de nombre, mais au-delà de la taille : 413.
  const longues = Array.from({ length: REFS_MAX }, (_, i) => `R${String(i).padStart(20, '0')}`);
  const r = normaliserEtat(etat({ posees: longues, pasRecues: longues }), CIBLE);
  assert.equal(r.ok, false);
  assert.equal(r.statut, 413);
  assert.ok(ETAT_MAX_OCTETS < JSON.stringify(longues).length * 2);
});

test('horloge trop en avance : refus, une petite avance reste acceptée', () => {
  const futur = new Date(CIBLE.maintenantMs + AVANCE_HORLOGE_MAX_MS + 60000).toISOString();
  const r = normaliserEtat(etat({ maj: futur }), CIBLE);
  assert.equal(r.ok, false);
  assert.equal(r.statut, 400);
  assert.match(r.erreur, /horloge/);
  // À la borne (2 min pile) et en deçà : accepté tel quel.
  const borne = new Date(CIBLE.maintenantMs + AVANCE_HORLOGE_MAX_MS).toISOString();
  assert.equal(normaliserEtat(etat({ maj: borne }), CIBLE).etat.maj, borne);
  const proche = new Date(CIBLE.maintenantMs + 30000).toISOString();
  assert.equal(normaliserEtat(etat({ maj: proche }), CIBLE).etat.maj, proche);
});

test('numéro de carte : lettres et chiffres, 20 caractères au plus', () => {
  const c = (carte) => normaliserEtat(etat({ carte }), { ...CIBLE, carte }).ok;
  assert.equal(c('A-12'), true);
  assert.equal(c('équipe 3'), true);
  assert.equal(c(''), false);
  assert.equal(c(' 7'), false);
  assert.equal(c('x'.repeat(21)), false);
  assert.equal(c('7/../8'), false);
});

test('lireEtatStocke ne lève jamais', () => {
  assert.equal(lireEtatStocke('pas du json'), null);
  assert.equal(lireEtatStocke('[1,2]'), null);
  assert.equal(lireEtatStocke(null), null);
  assert.deepEqual(lireEtatStocke('{"v":1}'), { v: 1 });
});

test('versDatetimeSql : UTC à la milliseconde', () => {
  assert.equal(versDatetimeSql(Date.parse('2026-12-09T21:04:05.123Z')), '2026-12-09 21:04:05.123');
});
