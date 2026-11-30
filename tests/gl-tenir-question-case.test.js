'use strict';

/**
 * « Tenir à deux » — la question de case (règles § 4 ; décisions 17 et 37 du 24/11/2026) :
 * une bonne réponse fait avancer l'équipe d'**une case**, de **trois si elle est sous le voile**
 * au moment de la réponse ; elle ne rend plus le dé. La case d'arrivée du bonus joue, sauf une
 * case question (jamais deux questions de suite) ; au camp, on s'arrête au camp. Aucun score,
 * aucune ressource. « Pas encore » : rien ne bouge.
 *
 * Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
 * 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 */

require('./helpers/setup');
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll } = db;
const { createTenirGame, readPlayerBourses } = require('./helpers/glTenirFixtures');
const glTour = require('../lib/glTour');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const posOf = async (teamId) =>
  Number(
    (await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]))
      .position_marker_id,
  );
const indexOf = (markerId) => ctx.markers.findIndex((m) => Number(m.id) === Number(markerId));
const rangDe = async (teamId) => indexOf(await posOf(teamId));

async function correctChoiceId(presentation, questionCode) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const expected = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return presentation.choices.findIndex((c) => c.text === expected);
}

async function present(teamId, markerId) {
  const res = await request(app)
    .post(api(`/markers/${markerId}/present-question`))
    .set(auth(ctx.adminToken))
    .send({ teamId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

/** Pose l'équipe au rang voulu ; elle a déjà lancé ce tour (`last_dice_round_number = 1`). */
const poser = (teamId, rang) =>
  execute('UPDATE gl_teams SET position_marker_id = ?, last_dice_round_number = 1 WHERE id = ?', [
    ctx.markers[rang].id,
    teamId,
  ]);

/** Le voile couvre les cases jusqu'à ce rang, inclus (-1 : aucun voile). */
const poserLeVoile = (rang) =>
  execute(
    `INSERT INTO gl_game_tenir_state (game_id, voile_position) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE voile_position = VALUES(voile_position)`,
    [ctx.game.id, rang],
  );

/** Le prof présente la question du repère `rangQuestion` à l'équipe, qui répond juste. */
async function bonneReponse(teamId, rangQuestion) {
  const p = await present(teamId, ctx.markers[rangQuestion].id);
  const res = await request(app)
    .post(api('/qcm/answer'))
    .set(auth(ctx.adminToken))
    .send({
      teamId,
      questionCode: p.questionCode,
      presentationToken: p.presentation.presentationToken,
      choiceId: await correctChoiceId(p.presentation, p.questionCode),
    });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, true);
  return res.body;
}

const dernierBonus = async (teamId) => {
  const row = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'relance_bonus' ORDER BY id DESC LIMIT 1",
    [ctx.game.id, teamId],
  );
  return row ? JSON.parse(row.payload_json) : null;
};

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tablette',
    JSON.stringify({ surface: 'tablette' }),
    ctx.game.id,
  ]);
  await request(app).post(api('/tenir/tour/ouvrir')).set(auth(ctx.adminToken));
  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'jeu' });
});

beforeEach(async () => {
  await poserLeVoile(-1);
});

test('bonne réponse hors du voile : une case de plus, dé non réarmé, aucun score ni ressource', async () => {
  const team = ctx.teams[0];
  await poser(team.id, 1); // Question 1 → rang 2 = Trame 1
  const members = ctx.players.filter((p) => p.teamId === Number(team.id));
  for (const m of members)
    await execute('UPDATE gl_players SET health_points = 3, power_points = 3 WHERE id = ?', [m.id]);
  const body = await bonneReponse(team.id, 1);
  assert.equal(body.scoreDelta, 0);
  assert.equal(body.tenir.bonusCase, true);
  assert.deepEqual(body.tenir.bonus, { cases: 1, sousVoile: false, relance: false });
  assert.equal(await rangDe(team.id), 2);
  const teamRow = await queryOne(
    'SELECT last_dice_round_number, last_move_round_number FROM gl_teams WHERE id = ?',
    [team.id],
  );
  assert.equal(Number(teamRow.last_dice_round_number), 1, 'le dé n’est pas rendu');
  // L'équipe ne peut pas relancer : son jet du tour est joué (le prof lance pour elle).
  const second = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id, mode: 'physique', faces: [1, 2] });
  assert.equal(second.status, 409, JSON.stringify(second.body));
  assert.equal(second.body.code, 'DICE_ALREADY_ROLLED');
  assert.equal(await rangDe(team.id), 2, 'le jet refusé ne déplace rien');
  const score = await queryOne(
    'SELECT score FROM gl_team_scores WHERE game_id = ? AND team_id = ?',
    [ctx.game.id, team.id],
  );
  assert.ok(!score, 'aucun score en mode tenir');
  // La case bonus (Trame) s'applique : +1 gemme (M3), même pour une équipe gnome.
  for (const m of members) assert.deepEqual(await readPlayerBourses(m.id), { health: 3, power: 4 });
  const evt = await dernierBonus(team.id);
  assert.equal(evt.cases, 1);
  assert.equal(evt.sousVoile, false);
  assert.equal(evt.relance, false);
  assert.equal(evt.sortDuVoile, undefined, 'hors du voile, rien à dire de la sortie');
  assert.equal(Number(evt.markerId), Number(ctx.markers[2].id));
});

test('mauvaise réponse : position inchangée, aucun delta, feedback « pas encore » sans « faux »', async () => {
  const team = ctx.teams[2];
  const quiz = ctx.markers[5]; // Question 2
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [quiz.id, team.id]);
  const p = await present(team.id, quiz.id);
  const good = await correctChoiceId(p.presentation, p.questionCode);
  const wrong = (good + 1) % p.presentation.choices.length;
  const res = await request(app).post(api('/qcm/answer')).set(auth(ctx.adminToken)).send({
    teamId: team.id,
    questionCode: p.questionCode,
    presentationToken: p.presentation.presentationToken,
    choiceId: wrong,
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, false);
  assert.equal(res.body.tenir, undefined);
  assert.match(res.body.feedback, /^Pas encore/);
  assert.doesNotMatch(res.body.feedback.toLowerCase(), /faux|raté|perdu/);
  assert.equal(await posOf(team.id), Number(quiz.id));
});

test('sous le voile : trois cases de plus, et l’évènement dit si l’équipe en sort', async () => {
  const team = ctx.teams[1];
  // Le voile couvre jusqu'au rang 2 : l'équipe au rang 1 est dessous ; + 3 → rang 4, dehors.
  await poserLeVoile(2);
  await poser(team.id, 1);
  const body = await bonneReponse(team.id, 1);
  assert.deepEqual(body.tenir.bonus, { cases: 3, sousVoile: true, relance: false });
  assert.equal(await rangDe(team.id), 4);
  assert.equal(body.tenir.target.index, 4);
  // La case d'arrivée du bonus joue : Souffle 1 pose « un seul dé au prochain tour ».
  assert.equal(body.tenir.arrival.unDe, true);
  let evt = await dernierBonus(team.id);
  assert.equal(evt.cases, 3);
  assert.equal(evt.sousVoile, true);
  assert.equal(evt.sortDuVoile, true);
  assert.equal(evt.relance, false);

  // Le voile couvre jusqu'au rang 9 : + 3 depuis le rang 5 → rang 8, encore dessous.
  await poserLeVoile(9);
  await poser(team.id, 5);
  const encore = await bonneReponse(team.id, 5);
  assert.deepEqual(encore.tenir.bonus, { cases: 3, sousVoile: true, relance: false });
  assert.equal(await rangDe(team.id), 8);
  evt = await dernierBonus(team.id);
  assert.equal(evt.sortDuVoile, false);
  const teamRow = await queryOne('SELECT last_dice_round_number FROM gl_teams WHERE id = ?', [
    team.id,
  ]);
  assert.equal(
    Number(teamRow.last_dice_round_number),
    1,
    'sous le voile non plus, pas de dé rendu',
  );
});

test('« sous le voile » s’apprécie au moment de la réponse : juste devant le voile, une seule case', async () => {
  const team = ctx.teams[3];
  await poserLeVoile(4);
  await poser(team.id, 5); // un rang devant le voile
  const body = await bonneReponse(team.id, 5);
  assert.deepEqual(body.tenir.bonus, { cases: 1, sousVoile: false, relance: false });
  assert.equal(await rangDe(team.id), 6);
  // La case d'arrivée du bonus joue : ici la case « Péripétie » (elle en tire une quand le
  // catalogue des péripéties est chargé).
  assert.equal(body.tenir.arrival.eventType, 'event');
  assert.equal(body.tenir.arrival.question, false);
});

test('le bonus finit sur une case question : pas de seconde question', async () => {
  const team = ctx.teams[2];
  const joueur = ctx.players.find((p) => p.teamId === Number(team.id));
  // Rang 4 (Souffle 1) : le prof présente la question 1 à distance ; + 1 → rang 5, Question 2.
  await poser(team.id, 4);
  const body = await bonneReponse(team.id, 1);
  assert.equal(await rangDe(team.id), 5);
  assert.equal(body.tenir.arrival.question, false, 'la case question ne pose pas sa question');
  assert.equal(body.tenir.arrival.eventType, 'quiz');
  const q2 = ctx.markers[5];
  // Rien n'attend l'équipe : l'écran ne propose pas « Répondre ».
  const tour = await request(app).get(api('/tenir/tour')).set(auth(joueur.token));
  assert.equal(tour.status, 200);
  assert.deepEqual(
    tour.body.round.questionsEnAttente.filter((q) => Number(q.teamId) === Number(team.id)),
    [],
  );
  assert.equal(
    await glTour.questionDeCaseDue(db, {
      gameId: ctx.game.id,
      roundNumber: 1,
      teamId: team.id,
      markerId: q2.id,
    }),
    false,
  );
  // L'équipe posée sur la case ne peut pas présenter sa question — ni le prof pour elle.
  for (const [token, corps] of [
    [joueur.token, {}],
    [ctx.adminToken, { teamId: team.id }],
  ]) {
    const refus = await request(app)
      .post(api(`/markers/${q2.id}/present-question`))
      .set(auth(token))
      .send(corps);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'CASE_SANS_QUESTION');
    assert.equal(refus.body.error, 'Cette case ne pose pas de question ce tour-ci.');
  }
  // Un nouveau jet qui ramène l'équipe sur cette case rouvre sa question.
  // (La trace qu'écrit l'arrivée d'un jet : une question due, sans issue.)
  await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'question_case', ?, ?, NOW())`,
    [ctx.game.id, team.id, JSON.stringify({ markerId: Number(q2.id) })],
  );
  assert.equal(
    await glTour.caseSansQuestion(db, {
      gameId: ctx.game.id,
      roundNumber: 1,
      teamId: team.id,
      markerId: q2.id,
    }),
    false,
  );
  const rouverte = await request(app)
    .post(api(`/markers/${q2.id}/present-question`))
    .set(auth(joueur.token))
    .send({});
  assert.equal(rouverte.status, 200, JSON.stringify(rouverte.body));
});

test('sous le voile, le bonus de trois cases qui finit sur une case question ne pose pas de question non plus', async () => {
  const team = ctx.teams[0];
  await poserLeVoile(3);
  await poser(team.id, 2); // rang 2, sous le voile ; + 3 → rang 5, Question 2
  // (Cette équipe a déjà répondu à la question 1 ce tour : le prof lui présente la 3.)
  const body = await bonneReponse(team.id, 9);
  assert.deepEqual(body.tenir.bonus, { cases: 3, sousVoile: true, relance: false });
  assert.equal(await rangDe(team.id), 5);
  assert.equal(body.tenir.arrival.question, false);
});

test('le bonus finit au camp : on s’arrête au camp, même à trois cases', async () => {
  const camp = ctx.markers.length - 1;
  const team = ctx.teams[3];
  await poser(team.id, camp - 1); // Souffle 2, une case avant le camp
  const une = await bonneReponse(team.id, 9);
  assert.equal(await rangDe(team.id), camp);
  assert.equal(une.tenir.arrival.camp, true);
  assert.equal(une.tenir.target.index, camp);

  // Sous le voile, à deux cases du camp : trois cases demandées, le camp arrête la mascotte.
  const autre = ctx.teams[1];
  await poserLeVoile(camp - 1);
  await poser(autre.id, 9);
  const trois = await bonneReponse(autre.id, 9);
  assert.deepEqual(trois.tenir.bonus, { cases: 3, sousVoile: true, relance: false });
  assert.equal(await rangDe(autre.id), camp);
  assert.equal(trois.tenir.arrival.camp, true);
  const arrivees = await queryAll(
    "SELECT team_id FROM gl_game_events WHERE game_id = ? AND event_type = 'arrivee_camp'",
    [ctx.game.id],
  );
  assert.deepEqual(arrivees.map((r) => Number(r.team_id)).sort(), [team.id, autre.id].sort());
});

test('plus aucune relance : aucun effet « relance_case », aucun évènement qui rende le dé', async () => {
  const effets = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'relance_case'",
    [ctx.game.id],
  );
  assert.equal(Number(effets.n), 0);
  const bonus = await queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'relance_bonus'",
    [ctx.game.id],
  );
  assert.ok(bonus.length >= 6, 'les bonnes réponses de cette suite ont toutes leur évènement');
  for (const row of bonus) {
    const p = JSON.parse(row.payload_json);
    assert.equal(p.relance, false);
    assert.ok(p.cases === 1 || p.cases === 3);
    assert.equal(typeof p.sousVoile, 'boolean');
    assert.equal(p.cases, p.sousVoile ? 3 : 1);
  }
});
