'use strict';

/**
 * Chantier G&L « décisions », lot moteur-1, étape 1 (décision 18 du 23/11) — les heures d'un
 * tour sont écrites par la même horloge.
 *
 * En prod, la partie 16 a montré un tour de « −57 min » : `started_at` était écrit par `NOW()`
 * (heure de la session MySQL, UTC+1) et `ended_at` par un `new Date()` JS (UTC, lu comme tel par
 * le pool `timezone: 'Z'`). Le test rejoue la situation en passant la session de la transaction
 * à `+01:00` : avant le correctif, la clôture tombait une heure AVANT l'ouverture.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, queryOne } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { getGameplaySettings } = require('../lib/glSettings');
const tour = require('../lib/glTour');
const { summarizeRounds } = require('../lib/glDiagnostic');

let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

test('summarizeRounds : un tour laissé ouvert plusieurs jours ne fausse pas la moyenne', () => {
  const out = summarizeRounds([
    {
      round_number: 1,
      phase: 'clos',
      started_at: '2026-12-01T09:00:00Z',
      ended_at: '2026-12-01T09:40:00Z',
    },
    {
      round_number: 2,
      phase: 'clos',
      started_at: '2026-12-01T09:40:00Z',
      ended_at: '2026-12-08T09:40:00Z',
    },
  ]);
  assert.equal(out.dureeMoyenneMinutes, 40);
  assert.equal(out.dureeMaxMinutes, 40);
  assert.equal(out.toursSurPlusieursSeances, 1);
  assert.match(out.items[1].note, /au-delà d’une séance/);
  assert.equal(out.items[1].dureeMinutes, 7 * 24 * 60, 'la durée brute reste lisible');
});

test('summarizeRounds : une durée négative sort `null` avec la note « horodatage incohérent »', () => {
  const out = summarizeRounds([
    {
      round_number: 1,
      phase: 'clos',
      started_at: '2026-11-23 13:00:00',
      ended_at: '2026-11-23 13:40:00',
    },
    // Partie 16, tour 2 : ouvert à 14:22:43, « clos » à 13:25:56.
    {
      round_number: 2,
      phase: 'clos',
      started_at: '2026-11-23 14:22:43',
      ended_at: '2026-11-23 13:25:56',
    },
  ]);
  const [t1, t2] = out.items;
  assert.equal(t1.dureeMinutes, 40);
  assert.equal(t1.note, undefined, 'un tour sain ne porte pas de note');
  assert.equal(t2.dureeMinutes, null);
  assert.equal(t2.note, 'horodatage incohérent');
  assert.equal(out.dureeMoyenneMinutes, 40, 'le tour incohérent ne fausse pas la moyenne');
  assert.equal(out.dureeMaxMinutes, 40);
  assert.equal(out.toursClos, 2, 'il reste compté comme clos');
});

test('un tour ouvert puis clos sous une session à +01:00 : ended_at >= started_at, durée ≥ 0', async () => {
  const settings = await getGameplaySettings();
  const gameId = ctx.game.id;
  const actorId = ctx.admin?.id ?? 'prof';
  await withTransaction(async (tx) => {
    await tx.execute("SET time_zone = '+01:00'");
    try {
      await tour.ouvrirTourTx(tx, { gameId, actorId, settings });
      for (const phase of ['jeu', 'souffle', 'clos']) {
        await tour.changerPhaseTx(tx, { gameId, phase, actorId, settings, faces: [3] });
      }
    } finally {
      await tx.execute('SET time_zone = @@global.time_zone');
    }
  });
  const row = await queryOne(
    `SELECT round_number, phase, started_at, ended_at, chapardeur_at,
            ended_at >= started_at AS ordonne
       FROM gl_game_rounds WHERE game_id = ? AND round_number = 1`,
    [gameId],
  );
  assert.equal(row.phase, 'clos');
  assert.ok(row.ended_at, 'ended_at posé');
  assert.equal(Number(row.ordonne), 1, 'la clôture ne précède jamais l’ouverture');
  const diag = summarizeRounds([row]);
  assert.ok(diag.items[0].dureeMinutes >= 0, `durée ${diag.items[0].dureeMinutes}`);
  assert.equal(diag.items[0].note, undefined);
});
