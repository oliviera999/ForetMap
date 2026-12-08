'use strict';

/**
 * P5 (audit G&L du 01/12/2026, lot O) — score QCM du jeu classique.
 *
 * Décision du prof : un point quand l'équipe répond juste à la question de la case où elle
 * ARRIVE, par son jet ou déplacée par le MJ. Un effet de case ou un sort ne compte pas, ni une
 * question présentée à distance par le MJ. Le jeton de présentation est lié à l'arrivée : après
 * un nouveau déplacement, il ne rapporte plus ; une arrivée ne rapporte qu'une fois.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne } = db;
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const { serializeEventConfig } = require('../lib/glMarkerEventConfig');
const { insertGameEvent } = require('../lib/glGameEvents');
const { invalidateGameplayCache } = require('../lib/glSettings');

const stamp = Date.now();
const questionCode = `QCS${String(stamp).slice(-6)}`;
const categorySlug = `qcm-arrivee-${stamp}`.slice(0, 64);
let admin;
let cls;
let adminToken = '';

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

function decodeJwt(token) {
  return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8'));
}

function correctChoiceIdOf(presentation) {
  return presentation.choices.findIndex((choice) => choice.text === 'Charlie');
}

before(async () => {
  await initSchema();
  admin = await createGlAdmin({ email: `qcm-arrivee.admin.${stamp}@ecole.local` });
  cls = await createGlClass({ adminId: admin.id, name: `Classe QcmArrivee ${stamp}` });
  ({ adminToken } = await signTokens({ adminId: admin.id }));
  await execute(
    `INSERT INTO gl_qcm_categories (slug, nom, order_index, created_at, updated_at)
     VALUES (?, 'Test arrivée', 0, NOW(), NOW())
     ON DUPLICATE KEY UPDATE nom = VALUES(nom), updated_at = NOW()`,
    [categorySlug],
  );
  await execute(
    `INSERT INTO gl_qcm_questions (
       question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
       choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut, created_at, updated_at
     ) VALUES (?, 'sahara', ?, 1, 'Question arrivée ?',
       'Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'C', 'actif', NOW(), NOW())`,
    [questionCode, categorySlug],
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.scoring_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateGameplayCache();
});

/** Partie classique en cours, une équipe d'un joueur, un repère question ; équipe hors repère. */
async function createGame() {
  const s = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const { chapter } = await createGlChapterWithMarker({
    slug: `qcm-arrivee-ch-${s}`,
    title: `Chapitre arrivée ${s}`,
    markerLabel: 'Repère quiz',
  });
  await execute(
    `UPDATE gl_chapter_markers SET event_type = 'question', event_config_json = ?
      WHERE chapter_id = ?`,
    [
      serializeEventConfig({
        version: 1,
        question: {
          mode: 'fixed',
          fixedQuestionCode: questionCode,
          pool: { biomeMode: 'chapter' },
        },
      }),
      chapter.id,
    ],
  );
  const marker = await queryOne(
    'SELECT id FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY id DESC LIMIT 1',
    [chapter.id],
  );
  const { game, teams } = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    teams: [{ name: 'Equipe A' }],
  });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `qcm-arrivee-p-${s}` });
  await assignPlayerToGameTeam({ gameId: game.id, teamId: teams[0].id, playerId: player.id });
  const { playerToken } = await signTokens({
    playerId: player.id,
    playerPseudo: player.pseudo,
    teamId: teams[0].id,
  });
  return {
    gameId: Number(game.id),
    teamId: Number(teams[0].id),
    markerId: Number(marker.id),
    playerToken,
  };
}

/** Arrivée simulée sur le repère (évènement `move` + position), avec un payload donné. */
async function arriveWith(ctx, extraPayload = {}, actorType = 'team') {
  await insertGameEvent(db, {
    gameId: ctx.gameId,
    teamId: ctx.teamId,
    actorType,
    actorId: 'test',
    eventType: 'move',
    payload: { markerId: ctx.markerId, ...extraPayload },
  });
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markerId,
    ctx.teamId,
  ]);
}

async function mjMove(ctx, payload) {
  await request(app)
    .post(`/api/gl/games/${ctx.gameId}/events`)
    .set(auth(adminToken))
    .send({ teamId: ctx.teamId, eventType: 'move', payload })
    .expect(201);
}

async function present(ctx, { asMj = false } = {}) {
  const res = await request(app)
    .post(`/api/gl/games/${ctx.gameId}/markers/${ctx.markerId}/present-question`)
    .set(auth(asMj ? adminToken : ctx.playerToken))
    .send(asMj ? { teamId: ctx.teamId } : {})
    .expect(200);
  return res.body;
}

async function answer(ctx, presented, { asMj = false } = {}) {
  const res = await request(app)
    .post(`/api/gl/games/${ctx.gameId}/qcm/answer`)
    .set(auth(asMj ? adminToken : ctx.playerToken))
    .send({
      questionCode: presented.questionCode,
      presentationToken: presented.presentation.presentationToken,
      choiceId: correctChoiceIdOf(presented.presentation),
      ...(asMj ? { teamId: ctx.teamId } : {}),
    })
    .expect(200);
  assert.equal(res.body.correct, true);
  return res.body;
}

async function scoreOf(ctx) {
  const row = await queryOne(
    'SELECT score FROM gl_team_scores WHERE game_id = ? AND team_id = ? LIMIT 1',
    [ctx.gameId, ctx.teamId],
  );
  return Number(row?.score || 0);
}

test('P5 : arrivée par le jet → +1, arrivée gravée dans le jeton et dans le journal', async () => {
  const ctx = await createGame();
  await arriveWith(ctx);
  const presented = await present(ctx);
  const claims = decodeJwt(presented.presentation.presentationToken);
  assert.ok(Number(claims.game.arrivalId) > 0, 'arrivalId gravé dans le jeton');
  const body = await answer(ctx, presented);
  assert.equal(body.scoreDelta, 1);
  assert.equal(await scoreOf(ctx), 1);
  const scoreEvent = await queryOne(
    `SELECT payload_json FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'score' ORDER BY id DESC LIMIT 1`,
    [ctx.gameId, ctx.teamId],
  );
  assert.equal(JSON.parse(scoreEvent.payload_json).arrivalId, Number(claims.game.arrivalId));
});

test('P5 : déplacée par le MJ sur la case → +1', async () => {
  const ctx = await createGame();
  await mjMove(ctx, { markerId: ctx.markerId });
  assert.equal((await answer(ctx, await present(ctx))).scoreDelta, 1);
  assert.equal(await scoreOf(ctx), 1);
});

test('P5 : posée par un effet de case → 0', async () => {
  const ctx = await createGame();
  await arriveWith(ctx, { source: 'marker_effect', originMarkerId: ctx.markerId }, 'system');
  const body = await answer(ctx, await present(ctx));
  assert.equal(body.scoreDelta, 0);
  assert.equal(body.scoreSkippedReason, 'no_arrival');
  assert.equal(await scoreOf(ctx), 0);
});

test('P5 : posée par un sort → 0', async () => {
  const ctx = await createGame();
  await arriveWith(ctx, { spell: 'SL001' }, 'mj');
  const body = await answer(ctx, await present(ctx));
  assert.equal(body.scoreDelta, 0);
  assert.equal(body.scoreSkippedReason, 'no_arrival');
  assert.equal(await scoreOf(ctx), 0);
});

test('P5 : posée sans aucun déplacement (pose directe) → 0', async () => {
  const ctx = await createGame();
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markerId,
    ctx.teamId,
  ]);
  const body = await answer(ctx, await present(ctx));
  assert.equal(body.scoreDelta, 0);
  assert.equal(await scoreOf(ctx), 0);
});

test('P5 : jeton présenté sur la case, puis l’équipe est déplacée → 0', async () => {
  const ctx = await createGame();
  await arriveWith(ctx);
  const presented = await present(ctx);
  await mjMove(ctx, { xp: 10, yp: 10 });
  const body = await answer(ctx, presented);
  assert.equal(body.scoreDelta, 0);
  assert.equal(body.scoreSkippedReason, 'arrival_outdated');
  assert.equal(await scoreOf(ctx), 0);
});

test('P5 : présentation à distance par le MJ → 0', async () => {
  const ctx = await createGame();
  // Une ancienne arrivée par le jet, puis l'équipe repart ailleurs : le MJ présente à distance.
  await arriveWith(ctx);
  await mjMove(ctx, { xp: 10, yp: 10 });
  const presented = await present(ctx, { asMj: true });
  const claims = decodeJwt(presented.presentation.presentationToken);
  assert.equal(claims.game.arrivalId, undefined);
  const body = await answer(ctx, presented, { asMj: true });
  assert.equal(body.scoreDelta, 0);
  assert.equal(body.scoreSkippedReason, 'no_arrival');
  assert.equal(await scoreOf(ctx), 0);
});

test('P5 : le MJ présente la question d’une équipe arrivée sur la case → +1', async () => {
  const ctx = await createGame();
  await arriveWith(ctx);
  assert.equal(
    (await answer(ctx, await present(ctx, { asMj: true }), { asMj: true })).scoreDelta,
    1,
  );
});

test('P5 : seconde réponse juste à la même arrivée → 0', async () => {
  const ctx = await createGame();
  await arriveWith(ctx);
  // Deux jetons émis pour la même arrivée (deux appareils) : un seul point.
  const first = await present(ctx);
  const second = await present(ctx);
  assert.equal((await answer(ctx, first)).scoreDelta, 1);
  assert.equal((await answer(ctx, second)).scoreDelta, 0);
  assert.equal(await scoreOf(ctx), 1);
});

test('P5 : un effet de case ne réarme pas la question déjà comptée', async () => {
  const ctx = await createGame();
  await arriveWith(ctx);
  assert.equal((await answer(ctx, await present(ctx))).scoreDelta, 1);
  await arriveWith(ctx, { source: 'marker_effect', originMarkerId: ctx.markerId }, 'system');
  assert.equal((await answer(ctx, await present(ctx))).scoreDelta, 0);
  // Un vrai nouveau jet qui ramène l'équipe la réarme (re-déclenchement `every_arrival`).
  await arriveWith(ctx);
  assert.equal((await answer(ctx, await present(ctx))).scoreDelta, 1);
  assert.equal(await scoreOf(ctx), 2);
});
