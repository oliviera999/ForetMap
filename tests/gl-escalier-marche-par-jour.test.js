'use strict';

/**
 * L'escalier du chapitre 1 : **une marche par jour au plus** (décision 19, 23/11/2026).
 * À la clôture d'un tour, la marche ne monte que si la dernière montée de la partie — son
 * dernier évènement `escalier_pas`, ou sa création tant qu'aucune marche n'a été montée — date
 * de plus de 12 h. « Ouvrir la suite » du prof n'est pas bridé. La comparaison se fait en base
 * (`NOW()` contre `created_at`) : le test vieillit lui-même ces dates par SQL. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const escalier = require('../lib/glEscalier');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const prof = () => auth(ctx.adminToken);
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;

const pas = async () =>
  (await request(app).get(api('/tenir')).set(prof())).body.escalier?.pas ?? null;
const marches = async () =>
  (
    await db.queryAll(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'escalier_pas' ORDER BY id ASC",
      [ctx.game.id],
    )
  ).map((r) => JSON.parse(r.payload_json));

/** Un tour entier : ouvert, joué, clos. */
async function unTour() {
  await ouvrirTourEnJeu(request, app, ctx);
  for (const phase of ['souffle', 'clos']) {
    const r = await request(app)
      .post(api('/tenir/tour/phase'))
      .set(prof())
      .send({ phase, ...(phase === 'souffle' ? { dort: true } : {}) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
}

/** Treize heures passent : la création de la partie et ses montées vieillissent d'autant. */
async function treizeHeuresPlusTard() {
  await db.execute('UPDATE gl_games SET created_at = created_at - INTERVAL 13 HOUR WHERE id = ?', [
    ctx.game.id,
  ]);
  await db.execute(
    `UPDATE gl_game_events SET created_at = created_at - INTERVAL 13 HOUR
      WHERE game_id = ? AND event_type = 'escalier_pas'`,
    [ctx.game.id],
  );
  await db.execute(
    `UPDATE gl_game_rounds SET ended_at = ended_at - INTERVAL 13 HOUR
      WHERE game_id = ? AND ended_at IS NOT NULL`,
    [ctx.game.id],
  );
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({
    stamp: Date.now(),
    overrides: { escalier: true, escalier_pas: 1 },
  });
});

test('le jour de la création : la clôture d’un tour ne monte rien (la création vaut marche 1)', async () => {
  assert.equal(await pas(), 1);
  assert.equal(await escalier.derniereMonteeDePlusDUnJourTx(db, ctx.game.id), false);
  await unTour();
  assert.equal(await pas(), 1);
  assert.deepEqual(await marches(), []);
});

test('deux tours clos le même jour : une seule marche', async () => {
  await treizeHeuresPlusTard();
  assert.equal(await escalier.derniereMonteeDePlusDUnJourTx(db, ctx.game.id), true);
  await unTour();
  assert.equal(await pas(), 2, 'le lendemain de la création, la clôture monte la marche 2');
  await unTour();
  assert.equal(await pas(), 2, 'un second tour clos le même jour ne monte rien');
  const montees = await marches();
  assert.equal(montees.length, 1);
  assert.deepEqual(
    { pas: montees[0].pas, motif: montees[0].motif },
    { pas: 2, motif: 'tour_clos' },
  );
});

test('un tour clos 13 h plus tard : la marche suivante', async () => {
  await treizeHeuresPlusTard();
  await unTour();
  assert.equal(await pas(), 3);
  assert.deepEqual(
    (await marches()).map((m) => [m.pas, m.motif]),
    [
      [2, 'tour_clos'],
      [3, 'tour_clos'],
    ],
  );
});

test('« Ouvrir la suite » le même jour : le prof monte quand même', async () => {
  assert.equal(await escalier.derniereMonteeDePlusDUnJourTx(db, ctx.game.id), false);
  const suite = await request(app).post(api('/tenir/escalier/suite')).set(prof());
  assert.equal(suite.status, 200, JSON.stringify(suite.body));
  assert.equal(suite.body.escalier.pas, 4);
  // Et la clôture qui suit, le même jour, ne monte pas une marche de plus.
  await unTour();
  assert.equal(await pas(), 4);
  assert.deepEqual(
    (await marches()).map((m) => [m.pas, m.motif]),
    [
      [2, 'tour_clos'],
      [3, 'tour_clos'],
      [4, 'prof'],
    ],
  );
});

test('escalier remis par le prof : il repart de la séance atteinte à une marche par jour', async () => {
  // Tours clos : 1 (jour de la création), 2 et 3 (le lendemain), 4 (le surlendemain), 5 (le même
  // jour) — soit deux montées par les clôtures : séance 3. L'avance du prof ne se rejoue pas.
  assert.equal(await escalier.seanceParJoursTx(db, ctx.game.id), 3);
  const profil = (overrides) =>
    request(app).put(api('/tenir/profil')).set(prof()).send({ profil: 'complet', overrides });
  const coupe = await profil({ escalier: false });
  assert.equal(coupe.status, 200, JSON.stringify(coupe.body));
  assert.equal(await pas(), null);
  const remis = await profil({ escalier: true });
  assert.equal(remis.status, 200, JSON.stringify(remis.body));
  assert.equal(remis.body.settings.escalier_pas, 3);
});
