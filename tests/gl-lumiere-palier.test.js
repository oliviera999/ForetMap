'use strict';

/**
 * Chantier G&L « décisions », lot moteur-1, étape 4 (décision 2 du 19/11) — au palier, la jauge
 * de Lumière repart à 0 : un seul palier par ajout, un seul recul du voile, quel que soit le
 * dépassement. Tant que l'escalier du chapitre 1 n'a pas ouvert la Lumière, la jauge s'arrête
 * juste sous le palier (inchangé).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, execute, queryOne, withTransaction } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { ajouterLumiereTx } = require('../lib/glTour');

let ctx;
const RESOLVED = { lumiere: true, lumiere_palier: 100, recul_lumiere: 5 };
// Escalier du chapitre 1 à la première marche : la Lumière n'est pas encore ouverte.
const ESCALIER_FERME = { ...RESOLVED, escalier: true, escalier_pas: 1 };

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

async function poserJauge(total) {
  const gameId = ctx.game.id;
  await execute(
    `INSERT INTO gl_game_lumiere (game_id, total, paliers_json, updated_at) VALUES (?, ?, '[]', NOW())
     ON DUPLICATE KEY UPDATE total = VALUES(total), paliers_json = '[]', updated_at = NOW()`,
    [gameId, total],
  );
  await execute(
    `INSERT INTO gl_game_tenir_state (game_id, voile_position) VALUES (?, 20)
     ON DUPLICATE KEY UPDATE voile_position = 20`,
    [gameId],
  );
}

async function ajouter(depart, n, resolved = RESOLVED) {
  await poserJauge(depart);
  let res;
  await withTransaction(async (tx) => {
    res = await ajouterLumiereTx(tx, {
      gameId: ctx.game.id,
      n,
      resolved,
      roundNumber: 1,
      source: 'team_spirit',
    });
  });
  const jauge = await queryOne(
    'SELECT total, paliers_json FROM gl_game_lumiere WHERE game_id = ?',
    [ctx.game.id],
  );
  const voile = await queryOne('SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const types = (res?.events || []).map((e) => e?.event_type ?? e?.eventType ?? e?.type);
  return {
    res,
    total: Number(jauge.total),
    historique: JSON.parse(jauge.paliers_json || '[]'),
    voile: Number(voile.voile_position),
    paliersEvts: types.filter((t) => t === 'lumiere_palier').length,
    reculsEvts: types.filter((t) => t === 'voile_recul').length,
  };
}

for (const [depart, n] of [
  [95, 10],
  [99, 1],
  [50, 250],
]) {
  test(`${depart} + ${n} : un palier, un recul, la jauge repart à 0`, async () => {
    const r = await ajouter(depart, n);
    assert.equal(r.total, 0, 'jauge à 0');
    assert.equal(r.res.paliers, 1);
    assert.equal(r.res.etat.total, 0);
    assert.equal(r.paliersEvts, 1, 'un seul évènement lumiere_palier');
    assert.equal(r.reculsEvts, 1, 'un seul recul du voile');
    assert.equal(r.voile, 15, 'le voile recule de 5 cases, une fois');
    assert.equal(r.historique.length, 1);
  });
}

test('sous le palier : la jauge monte, rien ne recule', async () => {
  const r = await ajouter(40, 10);
  assert.equal(r.total, 50);
  assert.equal(r.res.paliers, 0);
  assert.equal(r.paliersEvts, 0);
  assert.equal(r.voile, 20);
});

test('escalier fermé : 95 + 10 → 99, aucun recul', async () => {
  const r = await ajouter(95, 10, ESCALIER_FERME);
  assert.equal(r.total, 99);
  assert.equal(r.res.paliers, 0);
  assert.equal(r.paliersEvts, 0);
  assert.equal(r.reculsEvts, 0);
  assert.equal(r.voile, 20);
});
