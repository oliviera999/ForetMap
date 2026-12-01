'use strict';

/**
 * « Tenir à deux » — la chasse sous gestes simultanés (audit du 30 novembre 2026, M7).
 *
 * La base tourne en REPEATABLE READ : une lecture simple dans une transaction renvoie
 * l'instantané pris à la PREMIÈRE lecture de cette transaction — dans la route, celle de
 * `gesteDEquipeTx`, avant tout verrou. Le `SELECT … FOR UPDATE` de l'équipe attend bien la
 * transaction concurrente, mais le comptage qui suit relisait l'instantané, sans voir ce qu'elle
 * venait d'écrire.
 *
 * Rejeu déterministe : la transaction A lit (son instantané naît), la transaction B fait tout son
 * geste et valide, puis A fait le sien. C'est l'ordre réel quand le prof et l'équipe fouillent au
 * même instant, ou quand deux équipes tiennent les deux dernières pages ensemble.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, withTransaction } = db;
const chasse = require('../lib/glChasse');
const { getGameplaySettings } = require('../lib/glSettings');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
  setGlSetting,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const BONNE_REPONSE = 'Que la forêt respire';

async function nouvellePartie() {
  const ctx = await createTenirGame({ stamp: `${Date.now()}${Math.floor(Math.random() * 1e4)}` });
  await importExempleChasse(db, { game: ctx.game });
  await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir`)
    .set(auth(ctx.adminToken))
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  const game = await queryOne('SELECT current_round_number AS r FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  return { ...ctx, roundNumber: Number(game.r) || 0 };
}

async function zoneId(zoneKey) {
  return Number(
    (await queryOne('SELECT id FROM gl_chasse_zones WHERE zone_key = ?', [zoneKey])).id,
  );
}

async function trouverPage(ctx, zoneKey, teamId) {
  await execute(
    `UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ?, trouvee_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [teamId, ctx.game.id, await zoneId(zoneKey)],
  );
}

/** Ouvre une page pour un élève de l'autre peuple : renvoie de quoi la tenir (bonne réponse). */
async function ouvrirPourTenir(ctx, zoneKey, player) {
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/chasse/pages/${zoneKey}/ouvrir`)
    .set(auth(player.token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.question?.presentationToken, 'question de lecture jointe');
  const right = res.body.question.choices.find((c) => c.text === BONNE_REPONSE);
  return {
    presentationToken: res.body.question.presentationToken,
    questionCode: res.body.question.questionCode,
    choiceId: right.id,
  };
}

/**
 * A lit (instantané), B fait tout son geste et valide, puis A fait le sien. Aucune relance sur
 * interblocage pour A : le rejeu doit dire ce que fait la transaction, pas ce qu'en fait une
 * seconde tentative. Renvoie `{ a: { ok, value | error }, b }`.
 */
async function rejeu(gameId, { a, b }) {
  let lacher;
  const porte = new Promise((resolve) => {
    lacher = resolve;
  });
  let instantanePris;
  const instantane = new Promise((resolve) => {
    instantanePris = resolve;
  });
  const transactionA = withTransaction(
    async (tx) => {
      await tx.queryOne('SELECT id FROM gl_games WHERE id = ? LIMIT 1', [gameId]);
      instantanePris();
      await porte;
      return a(tx);
    },
    { deadlockRetries: 0 },
  ).then(
    (value) => ({ ok: true, value }),
    (error) => ({ ok: false, error }),
  );
  await instantane;
  const resultatB = await withTransaction(b);
  lacher();
  return { a: await transactionA, b: resultatB };
}

before(async () => {
  await initSchema();
});

after(async () => {
  await setGlSetting('gameplay.tenir_pages_par_semaine', 4);
});

test('quota de fouilles : le prof et l’équipe fouillent ensemble la dernière fouille → une seule passe', async () => {
  const ctx = await nouvellePartie();
  const team = ctx.teams[2]; // Licornes A : 2 fouilles par tour
  const player = ctx.players[2];
  const premiere = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/chasse/fouiller`)
    .set(auth(player.token))
    .send({ x: 0.9, y: 0.9 });
  assert.equal(premiere.status, 201, JSON.stringify(premiere.body));
  assert.equal(premiere.body.fouilles.restantes, 1);

  const settings = await getGameplaySettings();
  const fouille = (x, actor) => (tx) =>
    chasse.fouillerTx(tx, {
      gameId: ctx.game.id,
      teamId: team.id,
      playerId: actor === 'team' ? player.id : null,
      x,
      y: 0.9,
      roundNumber: ctx.roundNumber,
      settings,
      actorType: actor,
      actorId: actor === 'team' ? String(player.id) : String(ctx.admin.id),
    });
  const { a, b } = await rejeu(ctx.game.id, { a: fouille(0.85, 'mj'), b: fouille(0.8, 'team') });
  assert.equal(b.verdict, 'froid', 'la fouille de l’équipe passe');
  assert.equal(a.ok, false, `la fouille du prof doit être refusée : ${JSON.stringify(a.value)}`);
  assert.equal(a.error.message, 'FOUILLES_EPUISEES');
  const empreintes = await queryOne(
    `SELECT COUNT(*) AS c FROM gl_game_chasse_empreintes
      WHERE game_id = ? AND team_id = ? AND round_number = ? AND sonde = 0`,
    [ctx.game.id, team.id, ctx.roundNumber],
  );
  assert.equal(Number(empreintes.c), 2, 'deux empreintes pour un quota de deux');
});

test('carnet complet : les deux dernières pages tenues en même temps → carnet complet une fois, voile −3', async () => {
  const ctx = await nouvellePartie();
  await trouverPage(ctx, 'cz-p1-01', ctx.teams[0].id);
  await trouverPage(ctx, 'cz-p1-02', ctx.teams[1].id);
  await execute('UPDATE gl_game_tenir_state SET voile_position = 4 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const licorneA = ctx.players[2];
  const licorneB = ctx.players[3];
  const reponseA = await ouvrirPourTenir(ctx, 'cz-p1-01', licorneA);
  const reponseB = await ouvrirPourTenir(ctx, 'cz-p1-02', licorneB);
  const settings = await getGameplaySettings();
  const tenir = (player, reponse) => (tx) =>
    chasse.tenirPageTx(tx, {
      gameId: ctx.game.id,
      teamId: player.teamId,
      playerId: player.id,
      roundNumber: ctx.roundNumber,
      ...reponse,
      via: 'tour',
      settings,
      actorType: 'team',
      actorId: String(player.id),
    });
  const { a, b } = await rejeu(ctx.game.id, {
    a: tenir(licorneA, reponseA),
    b: tenir(licorneB, reponseB),
  });
  assert.equal(b.correct, true);
  assert.equal(a.ok, true, a.error?.stack);
  assert.equal(a.value.correct, true);

  const state = await queryOne(
    'SELECT voile_position, carnet_complet_at FROM gl_game_tenir_state WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.ok(state.carnet_complet_at, 'le carnet complet est vu par la seconde page tenue');
  assert.equal(Number(state.voile_position), 1, '4 − 3');
  const events = await queryOne(
    "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type = 'carnet_complet'",
    [ctx.game.id],
  );
  assert.equal(Number(events.c), 1);
});

test('carnet complet : deux pages tenues au même instant par l’API → carnet complet une fois, voile −3', async () => {
  const ctx = await nouvellePartie();
  await trouverPage(ctx, 'cz-p1-01', ctx.teams[0].id);
  await trouverPage(ctx, 'cz-p1-02', ctx.teams[1].id);
  await execute('UPDATE gl_game_tenir_state SET voile_position = 4 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const licorneA = ctx.players[2];
  const licorneB = ctx.players[3];
  const reponseA = await ouvrirPourTenir(ctx, 'cz-p1-01', licorneA);
  const reponseB = await ouvrirPourTenir(ctx, 'cz-p1-02', licorneB);
  const tenir = (zoneKey, player, reponse) =>
    request(app)
      .post(`/api/gl/games/${ctx.game.id}/chasse/pages/${zoneKey}/tenir`)
      .set(auth(player.token))
      .send(reponse);
  const [ra, rb] = await Promise.all([
    tenir('cz-p1-01', licorneA, reponseA),
    tenir('cz-p1-02', licorneB, reponseB),
  ]);
  assert.equal(ra.status, 200, JSON.stringify(ra.body));
  assert.equal(rb.status, 200, JSON.stringify(rb.body));
  assert.equal(ra.body.correct, true);
  assert.equal(rb.body.correct, true);
  const state = await queryOne(
    'SELECT voile_position, carnet_complet_at FROM gl_game_tenir_state WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.ok(state.carnet_complet_at);
  assert.equal(Number(state.voile_position), 1, '4 − 3');
  const events = await queryOne(
    "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type = 'carnet_complet'",
    [ctx.game.id],
  );
  assert.equal(Number(events.c), 1);
});

test('veillée : deux pages tenues ensemble par le même élève, limite d’une page → une seule compte', async () => {
  const ctx = await nouvellePartie();
  await trouverPage(ctx, 'cz-p1-01', ctx.teams[0].id);
  await trouverPage(ctx, 'cz-p1-02', ctx.teams[0].id);
  const licorneA = ctx.players[2];
  const reponse1 = await ouvrirPourTenir(ctx, 'cz-p1-01', licorneA);
  const reponse2 = await ouvrirPourTenir(ctx, 'cz-p1-02', licorneA);
  await setGlSetting('gameplay.tenir_pages_par_semaine', 1);
  const settings = await getGameplaySettings({ forceRefresh: true });
  const tenir = (reponse) => (tx) =>
    chasse.tenirPageTx(tx, {
      gameId: ctx.game.id,
      teamId: licorneA.teamId,
      playerId: licorneA.id,
      roundNumber: ctx.roundNumber,
      ...reponse,
      via: 'veillee',
      settings,
      actorType: 'team',
      actorId: String(licorneA.id),
    });
  const { a, b } = await rejeu(ctx.game.id, { a: tenir(reponse1), b: tenir(reponse2) });
  assert.equal(b.correct, true, 'la première page de la semaine compte');
  assert.equal(a.ok, false, `la seconde dépasse la limite : ${JSON.stringify(a.value)}`);
  assert.equal(a.error.message, 'VEILLEE_LIMITE');
  const gains = await queryOne(
    `SELECT COUNT(*) AS c FROM gl_game_chasse_ouvertures
      WHERE game_id = ? AND player_id = ? AND via = 'veillee' AND gain = 1`,
    [ctx.game.id, licorneA.id],
  );
  assert.equal(Number(gains.c), 1);
});
