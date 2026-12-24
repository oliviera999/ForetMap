'use strict';

/**
 * Audit du 01/12/2026, lot M, J17 — « Fermer » une question de case sans y répondre :
 * `POST /api/gl/games/:id/tenir/question-case/fermer` écrit `question_case_fermee`, que la
 * projection lit comme une fin de présentation (le flou se lève). La route n'est jamais refusée
 * pour l'état de la question : sans question due et présentée, elle répond `fermee: false`.
 *
 * - tablette : l'évènement est écrit, la main se rend ; un second appel est sans effet ;
 * - prof : l'équipe vient du corps (`teamId`) ;
 * - question non due, non présentée, déjà répondue, ou élève spectateur → rien ;
 * - après la fermeture, la question reste due : au tableau, `equipe-suivante` répond toujours
 *   `QUESTION_DUE` (rien ne se retire, elle reste à jouer).
 *
 * Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
 * 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne } = db;
const { createTenirGame, ouvrirTablette, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');
const { presentTenirJournalEvent, TENIR_EVENT_TYPES } = require('../lib/glJournalPresentTenir');
const { codeDeLaQuestionOuverte } = require('../lib/glQuestionCaseFermee');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (ctx, p) => `/api/gl/games/${ctx.game.id}${p}`;
const RANG_QUESTION = 5;

let serie = 0;
async function nouvellePartie(surface) {
  serie += 1;
  const ctx = await createTenirGame({ stamp: `fermee-${Date.now()}-${serie}` });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    surface,
    JSON.stringify({ surface }),
    ctx.game.id,
  ]);
  await ouvrirTourEnJeu(request, app, ctx);
  return ctx;
}

const markerQuestion = (ctx) => Number(ctx.markers[RANG_QUESTION].id);

/** Le prof lance pour l'équipe, posée au rang 3 : 1 + 1 l'amène sur « Question 2 » (rang 5). */
async function amenerSurLaQuestion(ctx, teamId) {
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[3].id,
    teamId,
  ]);
  const jet = await request(app)
    .post(api(ctx, '/tenir/lancer'))
    .set(auth(ctx.adminToken))
    .send({ mode: 'physique', teamId, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  assert.equal((await questionsDues(ctx, teamId)).length, 1, 'la question de la case est due');
}

async function questionsDues(ctx, teamId) {
  const res = await request(app).get(api(ctx, '/tenir/tour')).set(auth(ctx.adminToken));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return (res.body.round.questionsEnAttente || []).filter(
    (q) => Number(q.teamId) === Number(teamId),
  );
}

function fermer(ctx, token, body) {
  return request(app).post(api(ctx, '/tenir/question-case/fermer')).set(auth(token)).send(body);
}

async function evenementsFermes(ctx, teamId) {
  const row = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'question_case_fermee'",
    [ctx.game.id, teamId],
  );
  return Number(row.n);
}

async function dernierFerme(ctx) {
  const row = await queryOne(
    "SELECT team_id, actor_type, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'question_case_fermee' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  return row
    ? {
        teamId: Number(row.team_id),
        actorType: row.actor_type,
        payload: JSON.parse(row.payload_json),
      }
    : null;
}

async function mainDe(ctx, token) {
  const res = await request(app).get(api(ctx, '')).set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.tenir?.equipe?.main ?? null;
}

before(async () => {
  await initSchema();
});

test('tablette : « Fermer » écrit question_case_fermee et rend la main ; un second appel est sans effet', async () => {
  const ctx = await nouvellePartie('tablette');
  const team = ctx.teams[0];
  await amenerSurLaQuestion(ctx, team.id);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });
  const autre = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });

  const question = await request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(tablette.token))
    .send({});
  assert.equal(question.status, 200, JSON.stringify(question.body));
  assert.equal((await mainDe(ctx, autre.token))?.geste, 'repondre', 'la tablette tient la main');

  const res = await fermer(ctx, tablette.token, { markerId: markerQuestion(ctx) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.ok, true);
  assert.equal(res.body.fermee, true);
  const evt = await dernierFerme(ctx);
  assert.equal(evt.teamId, Number(team.id));
  assert.equal(evt.actorType, 'team');
  assert.deepEqual(evt.payload, { markerId: markerQuestion(ctx), roundNumber: 1 });
  assert.equal(await mainDe(ctx, autre.token), null, 'la main est rendue');

  // Rien ne se retire : la question reste due, à jouer.
  assert.equal((await questionsDues(ctx, team.id)).length, 1, 'la question reste due');

  const encore = await fermer(ctx, tablette.token, { markerId: markerQuestion(ctx) });
  assert.equal(encore.status, 200, JSON.stringify(encore.body));
  assert.equal(encore.body.fermee, false);
  assert.equal(await evenementsFermes(ctx, team.id), 1, 'un seul évènement');

  // Représentée, la question est de nouveau posée : on peut la refermer.
  const reposee = await request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(tablette.token))
    .send({});
  assert.equal(reposee.status, 200, JSON.stringify(reposee.body));
  const refermee = await fermer(ctx, tablette.token, { markerId: markerQuestion(ctx) });
  assert.equal(refermee.body.fermee, true);
  assert.equal(await evenementsFermes(ctx, team.id), 2);
});

test('« Reprendre la question » : la question restée ouverte, la même ; fermée ou répondue, un tirage ordinaire', async () => {
  const ctx = await nouvellePartie('tableau');
  const { equipe_active_id: active } = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  const teamId = Number(active);
  await amenerSurLaQuestion(ctx, teamId);
  const presenter = async (body) => {
    const res = await request(app)
      .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
      .set(auth(ctx.adminToken))
      .send({ teamId, ...body });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body;
  };
  const cle = {
    gameId: Number(ctx.game.id),
    teamId,
    markerId: markerQuestion(ctx),
    roundNumber: 1,
  };
  assert.equal(await codeDeLaQuestionOuverte(db, cle), null, 'due, jamais présentée');
  const premiere = await presenter({ reprendre: true });
  assert.equal(await codeDeLaQuestionOuverte(db, cle), premiere.questionCode);
  for (let i = 0; i < 4; i += 1) {
    const reprise = await presenter({ reprendre: true });
    assert.equal(reprise.questionCode, premiere.questionCode, 'la même question');
    assert.notEqual(
      reprise.presentation.presentationToken,
      premiere.presentation.presentationToken,
      'un jeton neuf',
    );
  }
  await fermer(ctx, ctx.adminToken, { markerId: markerQuestion(ctx), teamId });
  assert.equal(await codeDeLaQuestionOuverte(db, cle), null, 'fermée : plus rien à reprendre');
});

test('prof au tableau : l’équipe vient du corps ; la question reste due et retient toujours la main (QUESTION_DUE)', async () => {
  const ctx = await nouvellePartie('tableau');
  const active = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  const teamId = Number(active.equipe_active_id);
  await amenerSurLaQuestion(ctx, teamId);
  const presentee = await request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(ctx.adminToken))
    .send({ teamId });
  assert.equal(presentee.status, 200, JSON.stringify(presentee.body));

  const res = await fermer(ctx, ctx.adminToken, { markerId: markerQuestion(ctx), teamId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.fermee, true);
  const evt = await dernierFerme(ctx);
  assert.equal(evt.teamId, teamId);
  assert.equal(evt.actorType, 'mj');

  assert.equal((await questionsDues(ctx, teamId)).length, 1, 'la question reste due');
  const suivante = await request(app)
    .post(api(ctx, '/tenir/tour/equipe-suivante'))
    .set(auth(ctx.adminToken))
    .send({});
  assert.equal(suivante.status, 409, JSON.stringify(suivante.body));
  assert.equal(suivante.body.code, 'QUESTION_DUE');

  // Le prof sans équipe : rien à fermer, jamais d'erreur sur l'état de la question.
  const sansEquipe = await fermer(ctx, ctx.adminToken, { markerId: markerQuestion(ctx) });
  assert.equal(sansEquipe.status, 200, JSON.stringify(sansEquipe.body));
  assert.equal(sansEquipe.body.fermee, false);
});

test('rien à fermer : question non due, non présentée, déjà répondue, ou élève spectateur', async () => {
  const ctx = await nouvellePartie('tablette');
  const [t0, t1, t2] = ctx.teams;

  // Non due : l'équipe n'est pas arrivée sur la case question ce tour.
  const nonDue = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: t0.id,
  });
  assert.equal(nonDue.status, 200, JSON.stringify(nonDue.body));
  assert.equal(nonDue.body.fermee, false);

  // Due, mais jamais présentée.
  await amenerSurLaQuestion(ctx, t1.id);
  const nonPresentee = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: t1.id,
  });
  assert.equal(nonPresentee.body.fermee, false);

  // Présentée puis répondue (« pas encore » : elle reste due, mais n'est plus à l'écran).
  const p = await request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(ctx.adminToken))
    .send({ teamId: t1.id });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [p.body.questionCode],
  );
  const juste = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  const faux = p.body.presentation.choices.findIndex((c) => c.text !== juste);
  const rep = await request(app).post(api(ctx, '/qcm/answer')).set(auth(ctx.adminToken)).send({
    teamId: t1.id,
    questionCode: p.body.questionCode,
    presentationToken: p.body.presentation.presentationToken,
    choiceId: faux,
  });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.equal(rep.body.correct, false);
  const repondue = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: t1.id,
  });
  assert.equal(repondue.body.fermee, false);

  // Élève spectateur (en retrait) : rien, jamais de refus.
  await amenerSurLaQuestion(ctx, t2.id);
  await request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(ctx.adminToken))
    .send({ teamId: t2.id })
    .expect(200);
  const spectateur = ctx.players.find((pl) => Number(pl.teamId) === Number(t2.id));
  await execute('INSERT INTO gl_game_retraits (game_id, player_id) VALUES (?, ?)', [
    ctx.game.id,
    spectateur.id,
  ]);
  const vu = await fermer(ctx, spectateur.token, { markerId: markerQuestion(ctx) });
  assert.equal(vu.status, 200, JSON.stringify(vu.body));
  assert.deepEqual([vu.body.ok, vu.body.fermee], [true, false]);

  for (const t of [t0, t1, t2]) assert.equal(await evenementsFermes(ctx, t.id), 0);
});

test('journal : libellé de la question refermée, sans mot interdit', () => {
  assert.ok(TENIR_EVENT_TYPES.includes('question_case_fermee'));
  const out = presentTenirJournalEvent(
    'question_case_fermee',
    { markerId: 4, roundNumber: 1 },
    { teamLabel: 'Les Racines' },
  );
  assert.equal(out.title, 'Question refermée');
  assert.equal(
    out.body,
    'L’équipe « Les Racines » referme la question de la case sans répondre : rien ne se retire, elle reste à jouer.',
  );
  assert.equal(findForbiddenString(`${out.title} ${out.body}`), null);
});

/**
 * Audit du 02/12/2026, J26 — « Fermer » ne referme que la présentation de celui qui ferme.
 * Le plateau du prof présente seul la question à l'arrivée ; la tablette peut la présenter à
 * nouveau (`every_arrival`). Sans garde, le prof qui ferme sa fenêtre pour laisser l'équipe
 * répondre levait le flou de la projection pendant que l'équipe répondait (et l'inverse après
 * « Autre question » du prof).
 */
function presenter(ctx, token, body = {}) {
  return request(app)
    .post(api(ctx, `/markers/${markerQuestion(ctx)}/present-question`))
    .set(auth(token))
    .send(body);
}

test('J26 : le prof ferme après la présentation de la tablette → rien n’est écrit', async () => {
  const ctx = await nouvellePartie('tablette');
  const team = ctx.teams[0];
  await amenerSurLaQuestion(ctx, team.id);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });

  const prof = await presenter(ctx, ctx.adminToken, { teamId: team.id, arrivee: true });
  assert.equal(prof.status, 200, JSON.stringify(prof.body));
  const eleves = await presenter(ctx, tablette.token);
  assert.equal(eleves.status, 200, JSON.stringify(eleves.body));

  // Avec le code de sa propre présentation, comme sans code (client en cache) : rien.
  const avecCode = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: team.id,
    questionCode: prof.body.questionCode,
  });
  assert.equal(avecCode.status, 200, JSON.stringify(avecCode.body));
  assert.equal(avecCode.body.fermee, false);
  const sansCode = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: team.id,
  });
  assert.equal(sansCode.body.fermee, false);
  assert.equal(await evenementsFermes(ctx, team.id), 0, 'la tablette répond : aucun flou levé');

  // La tablette, elle, ferme bien sa propre présentation.
  const parLaTablette = await fermer(ctx, tablette.token, {
    markerId: markerQuestion(ctx),
    questionCode: eleves.body.questionCode,
  });
  assert.equal(parLaTablette.body.fermee, true);
  assert.equal(await evenementsFermes(ctx, team.id), 1);
});

test('J26 symétrique : la tablette ferme après « Autre question » du prof → rien, et la main se rend', async () => {
  const ctx = await nouvellePartie('tablette');
  const team = ctx.teams[0];
  await amenerSurLaQuestion(ctx, team.id);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });
  const autre = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });

  const eleves = await presenter(ctx, tablette.token);
  assert.equal(eleves.status, 200, JSON.stringify(eleves.body));
  const prof = await presenter(ctx, ctx.adminToken, {
    teamId: team.id,
    excludeCodes: [eleves.body.questionCode],
  });
  assert.equal(prof.status, 200, JSON.stringify(prof.body));

  const res = await fermer(ctx, tablette.token, {
    markerId: markerQuestion(ctx),
    questionCode: eleves.body.questionCode,
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.fermee, false);
  assert.equal(await evenementsFermes(ctx, team.id), 0);
  assert.equal(await mainDe(ctx, autre.token), null, 'la main se rend comme avant');
});

test('J26 : le prof présente X puis Y — fermer avec X ne fait rien, avec Y écrit', async () => {
  const ctx = await nouvellePartie('tablette');
  const team = ctx.teams[0];
  await amenerSurLaQuestion(ctx, team.id);
  const x = await presenter(ctx, ctx.adminToken, { teamId: team.id, arrivee: true });
  assert.equal(x.status, 200, JSON.stringify(x.body));
  const y = await presenter(ctx, ctx.adminToken, {
    teamId: team.id,
    excludeCodes: [x.body.questionCode],
  });
  assert.equal(y.status, 200, JSON.stringify(y.body));
  assert.notEqual(y.body.questionCode, x.body.questionCode);

  const avecX = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: team.id,
    questionCode: x.body.questionCode,
  });
  assert.equal(avecX.status, 200, JSON.stringify(avecX.body));
  assert.equal(avecX.body.fermee, false);
  assert.equal(await evenementsFermes(ctx, team.id), 0);

  const avecY = await fermer(ctx, ctx.adminToken, {
    markerId: markerQuestion(ctx),
    teamId: team.id,
    questionCode: y.body.questionCode,
  });
  assert.equal(avecY.body.fermee, true);
  assert.equal(await evenementsFermes(ctx, team.id), 1);
});
