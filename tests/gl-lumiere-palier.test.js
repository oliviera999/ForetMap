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
    `INSERT INTO gl_game_lumiere (game_id, total, trame_total, paliers_json, updated_at)
     VALUES (?, ?, 0, '[]', NOW())
     ON DUPLICATE KEY UPDATE total = VALUES(total), trame_total = 0, paliers_json = '[]',
       updated_at = NOW()`,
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

// ---------------------------------------------------------------------
// Lot moteur-5, étape 3 (décision 7 du 19/11) — la Trame apporte un palier de Lumière par
// chapitre au plus : la source `defi_trame` est plafonnée à `lumiere_palier` dans la partie,
// comptée dans `gl_game_lumiere.trame_total`. Team Spirit et l'erreur d'Olu ne le sont pas.
// ---------------------------------------------------------------------

/** Un ajout sur la jauge telle qu'elle est (sans la remettre à zéro). */
async function apporter(n, source, resolved = RESOLVED, gameId = ctx.game.id) {
  let res;
  await withTransaction(async (tx) => {
    res = await ajouterLumiereTx(tx, { gameId, n, resolved, roundNumber: 1, source });
  });
  const jauge = await queryOne(
    'SELECT total, trame_total, paliers_json FROM gl_game_lumiere WHERE game_id = ?',
    [gameId],
  );
  return {
    res,
    ajout: res ? res.etat.ajout : 0,
    total: Number(jauge?.total) || 0,
    trame: Number(jauge?.trame_total) || 0,
    paliers: JSON.parse(jauge?.paliers_json || '[]').length,
  };
}

test('onze réussites d’équipe : 100 de Lumière venues de la Trame, pas 110 ; les cartes gardent le palier suivant atteignable', async () => {
  await poserJauge(0);
  let apporte = 0;
  let r;
  for (let i = 1; i <= 10; i += 1) {
    r = await apporter(10, 'defi_trame');
    apporte += r.ajout;
    assert.equal(r.trame, 10 * i, `réussite ${i}`);
  }
  // La dixième atteint le palier : un recul, la jauge repart à 0 (lot moteur-1), une seule fois.
  assert.equal(r.res.paliers, 1);
  assert.equal(r.total, 0);
  assert.equal(r.paliers, 1);
  // La onzième n'ajoute plus rien : ni Lumière, ni évènement, ni recul.
  const onzieme = await apporter(10, 'defi_trame');
  apporte += onzieme.ajout;
  assert.equal(onzieme.res, null);
  assert.equal(apporte, 100, 'somme des apports de la Trame');
  assert.equal(onzieme.trame, 100);
  assert.equal(onzieme.total, 0);
  assert.equal(onzieme.paliers, 1);
  const voile = await queryOne('SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.equal(Number(voile.voile_position), 15, 'un seul recul du voile');
  // Les cartes Team Spirit et l'erreur d'Olu ne sont pas plafonnées : le palier suivant tombe.
  const cartes = await apporter(60, 'team_spirit');
  assert.equal(cartes.ajout, 60);
  assert.equal(cartes.total, 60);
  assert.equal(cartes.trame, 100, 'les cartes ne comptent pas pour la Trame');
  const olu = await apporter(1, 'olu_corrige');
  assert.equal(olu.total, 61);
  assert.equal(olu.trame, 100);
  assert.equal((await apporter(10, 'defi_trame')).res, null, 'toujours au plafond');
  const suivant = await apporter(39, 'team_spirit');
  assert.equal(suivant.res.paliers, 1, 'second palier, par les cartes');
  assert.equal(suivant.total, 0);
  assert.equal(suivant.paliers, 2);
  assert.equal(suivant.trame, 100);
});

test('plafond de la Trame : il vaut le palier de la partie, se coupe au point près, et se compte par partie', async () => {
  // Palier 25 : 10, 10, puis 5 seulement, puis plus rien.
  const palier25 = { ...RESOLVED, lumiere_palier: 25 };
  await poserJauge(0);
  assert.equal((await apporter(10, 'defi_trame', palier25)).ajout, 10);
  assert.equal((await apporter(10, 'defi_trame', palier25)).ajout, 10);
  const coupe = await apporter(10, 'defi_trame', palier25);
  assert.equal(coupe.ajout, 5, 'l’ajout est coupé au plafond');
  assert.equal(coupe.trame, 25);
  assert.equal(coupe.res.paliers, 1);
  assert.equal(coupe.total, 0);
  assert.equal((await apporter(10, 'defi_trame', palier25)).res, null);
  // Une autre partie (un autre chapitre) a son propre compteur.
  const autre = await createTenirGame({ stamp: Date.now() + 1 });
  const ailleurs = await apporter(10, 'defi_trame', RESOLVED, autre.game.id);
  assert.equal(ailleurs.ajout, 10);
  assert.equal(ailleurs.trame, 10);
  assert.equal(ailleurs.total, 10);
});

test('plafond de la Trame, escalier fermé : la jauge s’arrête sous le palier, la Trame compte quand même ce qu’elle apporte', async () => {
  await poserJauge(95);
  const r = await apporter(10, 'defi_trame', ESCALIER_FERME);
  assert.equal(r.total, 99);
  assert.equal(r.res.paliers, 0);
  assert.equal(r.trame, 10);
  // Lumière coupée par le prof : rien ne s'ajoute, rien ne se compte.
  const coupee = await apporter(10, 'defi_trame', { ...RESOLVED, lumiere: false });
  assert.equal(coupee.res, null);
  assert.equal(coupee.trame, 10);
});
