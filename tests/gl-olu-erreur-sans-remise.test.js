'use strict';

/**
 * Chantier G&L « décisions », lot moteur-1, étape 2 (décision 18 du 23/11) — l'erreur du jour
 * d'Olu se tire SANS remise dans une partie : aucune ne revient tant que le pool du plateau
 * n'est pas épuisé, et la première d'un nouveau cycle n'est jamais celle du tour d'avant.
 *
 * Fixtures propres (une base factice) : le test ne dépend pas du catalogue réel
 * `data/gl/tenir/olu-lignes.json` (le plateau 1 y passe de 2 à 6 lignes au lot contenu-1).
 */

require('./helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tirerErreurDuJour } = require('../lib/glTour');

const LIGNES = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    id: `p1-${n}`,
    texte: `Erreur ${n} du plateau 1.`,
    correction: `Correction ${n}.`,
    plateaux_json: '[1]',
  })),
  { id: 'p2-1', texte: 'Erreur du plateau 2.', correction: null, plateaux_json: '[2]' },
  { id: 'tous-1', texte: 'Erreur de tous les plateaux.', correction: null, plateaux_json: null },
];

/**
 * Base factice : les lignes d'Olu, et les tours déjà joués de la partie (leur
 * `olu_erreur_json`), comme `ouvrirTourTx` les range.
 */
function fausseBase(lignes = LIGNES) {
  const tours = [];
  return {
    tours,
    async queryAll(sql) {
      if (/FROM gl_tenir_olu_lignes/.test(sql)) return lignes;
      if (/FROM gl_game_rounds/.test(sql)) {
        return tours.map((t, i) => ({ round_number: i + 1, olu_erreur_json: t }));
      }
      throw new Error(`requête inattendue : ${sql}`);
    },
    jouer(erreur) {
      tours.push(erreur ? JSON.stringify(erreur) : null);
    },
  };
}

test('6 lignes au plateau, 6 tours : 6 erreurs différentes ; le 7e tour en redit une, jamais celle du 6e', async () => {
  for (let essai = 0; essai < 25; essai += 1) {
    const db = fausseBase();
    const tirees = [];
    for (let t = 0; t < 6; t += 1) {
      const e = await tirerErreurDuJour(db, 1, 9000 + essai);
      tirees.push(e.id);
      db.jouer(e);
    }
    assert.equal(new Set(tirees).size, 6, `essai ${essai} : ${tirees.join(', ')}`);
    assert.ok(
      tirees.every((id) => id.startsWith('p1-')),
      'seulement le plateau 1',
    );
    const septieme = await tirerErreurDuJour(db, 1, 9000 + essai);
    assert.ok(tirees.includes(septieme.id), 'une erreur déjà vue');
    assert.notEqual(septieme.id, tirees[5], 'jamais celle du tour 6');
    db.jouer(septieme);
    // Le deuxième cycle est lui aussi sans remise.
    const cycle2 = [septieme.id];
    for (let t = 0; t < 5; t += 1) {
      const e = await tirerErreurDuJour(db, 1, 9000 + essai);
      cycle2.push(e.id);
      db.jouer(e);
    }
    assert.equal(new Set(cycle2).size, 6, `cycle 2 : ${cycle2.join(', ')}`);
  }
});

test('un tour sans erreur (réglage coupé) ou une erreur d’un autre plateau ne compte pas', async () => {
  const db = fausseBase();
  db.jouer(null);
  db.jouer({ id: 'p2-1', texte: 'Erreur du plateau 2.' });
  const tirees = [];
  for (let t = 0; t < 6; t += 1) {
    const e = await tirerErreurDuJour(db, 1, 4242);
    tirees.push(e.id);
    db.jouer(e);
  }
  assert.equal(new Set(tirees).size, 6);
});

test('replis inchangés : « tous » quand le plateau n’a rien, puis toutes, puis rien', async () => {
  const db = fausseBase();
  const e1 = await tirerErreurDuJour(db, 3, 77);
  assert.equal(e1.id, 'tous-1', 'repli sur « tous »');
  db.jouer(e1);
  const e2 = await tirerErreurDuJour(db, 3, 77);
  assert.equal(e2.id, 'tous-1', 'une seule ligne : elle revient (rien d’autre à dire)');
  const sansTous = fausseBase(LIGNES.filter((l) => l.id !== 'tous-1'));
  const e3 = await tirerErreurDuJour(sansTous, 3, 77);
  assert.ok(e3.id.startsWith('p'), 'repli sur toutes');
  assert.equal(await tirerErreurDuJour(fausseBase([]), 1, 77), null);
});

test('sans partie (gameId absent) : aucun historique lu, tirage comme avant', async () => {
  const db = {
    async queryAll(sql) {
      if (/FROM gl_game_rounds/.test(sql)) throw new Error('aucun historique sans partie');
      return LIGNES;
    },
  };
  const e = await tirerErreurDuJour(db, 1);
  assert.ok(e.id.startsWith('p1-'));
});
