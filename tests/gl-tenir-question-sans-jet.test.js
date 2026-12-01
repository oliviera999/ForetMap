'use strict';

/**
 * « Tenir à deux » — une case question ne se joue qu'après un jet (audit du 1er décembre 2026,
 * M12, décision A + A′). Règles § 3 (« Porté par le vent : la case ne joue pas ») et § 4 (« une
 * seule question par arrivée de jet »).
 *
 * - Un élève ou une tablette ne présente que la question **due** par le jet de son équipe ce
 *   tour, qu'il soit posé sur le repère ou non : après le vent, un sort ou une pose à la main,
 *   409 `QUESTION_NON_DUE` (texte de `CASE_SANS_QUESTION`, aucun texte nouveau).
 * - À la réponse, le cas « aucune trace ce tour » ne rapporte que pour le prof (présentation à
 *   distance) : le jeton du prof rejoué par un élève ne fait rien avancer.
 * - Le plateau du prof (`useGLMarkerArrival`) envoie `arrivee: true` : une question non due est
 *   refusée (409) ; sans ce champ, la présentation manuelle du prof reste possible.
 *
 * Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
 * 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 * Fixtures anonymes, une partie par test.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll } = db;
const {
  createTenirGame,
  ouvrirTourEnJeu,
  ouvrirTablette,
  confirmerPresences,
} = require('./helpers/glTenirFixtures');
const glTour = require('../lib/glTour');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, path) => `/api/gl/games/${c.game.id}${path}`;
const membres = (c, i) => c.players.filter((p) => p.teamId === Number(c.teams[i].id));
const indexOf = async (c, teamId) => {
  const row = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  return c.markers.findIndex((m) => Number(m.id) === Number(row.position_marker_id));
};
const poser = (c, i, rang) =>
  execute('UPDATE gl_teams SET position_marker_id = ?, last_dice_round_number = 1 WHERE id = ?', [
    c.markers[rang].id,
    c.teams[i].id,
  ]);
const traces = (c, teamId) =>
  queryAll(
    "SELECT payload_json FROM gl_game_tenir_effets WHERE game_id = ? AND team_id = ? AND kind = 'question_case'",
    [c.game.id, teamId],
  );

async function correctChoiceId(presentation, questionCode) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const expected = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return presentation.choices.findIndex((ch) => ch.text === expected);
}

const presenter = (c, token, markerId, body = {}) =>
  request(app)
    .post(api(c, `/markers/${markerId}/present-question`))
    .set(auth(token))
    .send(body);

async function repondreJuste(c, token, p, body = {}) {
  return request(app)
    .post(api(c, '/qcm/answer'))
    .set(auth(token))
    .send({
      ...body,
      questionCode: p.questionCode,
      presentationToken: p.presentation.presentationToken,
      choiceId: await correctChoiceId(p.presentation, p.questionCode),
    });
}

const phase = (c, body) =>
  request(app).post(api(c, '/tenir/tour/phase')).set(auth(c.adminToken)).send(body);

let stamp = Date.now();
async function partie() {
  const c = await createTenirGame({ stamp: (stamp += 1) });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tablette',
    JSON.stringify({ surface: 'tablette' }),
    c.game.id,
  ]);
  return c;
}

function assertNonDue(res) {
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, 'QUESTION_NON_DUE');
  assert.equal(res.body.error, glTour.REFUS_REPONDRE.CASE_SANS_QUESTION);
}

before(async () => {
  await initSchema();
});

test('vent : la tablette de l’équipe posée sur une case question ne la présente pas (409)', async () => {
  const c = await partie();
  // Tour 1, clos sans rien jouer.
  await ouvrirTourEnJeu(request, app, c);
  assert.equal((await phase(c, { phase: 'souffle', dort: true })).status, 200);
  assert.equal((await phase(c, { phase: 'clos' })).status, 200);
  // Tour 2 : Gnomes A seule dernière (rang 2), le vent la pousse de 3 cases → Question 2.
  for (const [i, rang] of [
    [0, 2],
    [1, 6],
    [2, 7],
    [3, 8],
  ]) {
    await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      c.markers[rang].id,
      c.teams[i].id,
    ]);
  }
  const ouvert = await request(app).post(api(c, '/tenir/tour/ouvrir')).set(auth(c.adminToken));
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  assert.equal(ouvert.body.ventTeamId, Number(c.teams[0].id));
  assert.equal(await indexOf(c, c.teams[0].id), 5, 'le vent pose l’équipe sur Question 2');
  await confirmerPresences(c);
  assert.equal((await phase(c, { phase: 'jeu' })).status, 200);

  const quiz = c.markers[5];
  const tablette = await ouvrirTablette({ gameId: c.game.id, teamId: c.teams[0].id });
  assertNonDue(await presenter(c, tablette.token, quiz.id));
  assertNonDue(await presenter(c, membres(c, 0)[0].token, quiz.id));
  assert.equal((await traces(c, c.teams[0].id)).length, 0, 'aucune question notée');
  assert.equal(await indexOf(c, c.teams[0].id), 5, 'rien ne bouge');
});

test('élève posé à la main sur une case question, sans jet : 409', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  await poser(c, 0, 1);
  assertNonDue(await presenter(c, membres(c, 0)[0].token, c.markers[1].id));
});

test('élève : une question due par un jet se présente toujours (200)', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  await poser(c, 0, 1);
  await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'question_case', ?, ?, NOW())`,
    [c.game.id, c.teams[0].id, JSON.stringify({ markerId: Number(c.markers[1].id) })],
  );
  const p = await presenter(c, membres(c, 0)[0].token, c.markers[1].id);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await repondreJuste(c, membres(c, 0)[0].token, p.body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tenir.bonusCase, true);
  assert.equal(await indexOf(c, c.teams[0].id), 2);
});

test('prof : présentation à distance sans trace, puis bonne réponse → elle rapporte', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  await poser(c, 1, 1);
  const p = await presenter(c, c.adminToken, c.markers[1].id, { teamId: c.teams[1].id });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await repondreJuste(c, c.adminToken, p.body, { teamId: c.teams[1].id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tenir.bonusCase, true);
  assert.equal(await indexOf(c, c.teams[1].id), 2);
});

test('élève : le jeton du prof sans trace ne rapporte rien, rien n’est écrit', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  await poser(c, 2, 1);
  const p = await presenter(c, c.adminToken, c.markers[1].id, { teamId: c.teams[2].id });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await repondreJuste(c, membres(c, 2)[0].token, p.body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.correct, true);
  assert.equal(r.body.tenir?.bonusCase, false, 'aucune case gagnée sans jet');
  assert.equal(await indexOf(c, c.teams[2].id), 1);
  assert.equal((await traces(c, c.teams[2].id)).length, 0, 'aucune trace écrite');
});

test('prendreQuestionDeCaseTx : sans trace, faux et rien d’écrit pour un élève ; vrai pour le prof', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  const args = { gameId: c.game.id, roundNumber: 1, markerId: c.markers[1].id };
  const eleve = await db.withTransaction((tx) =>
    glTour.prendreQuestionDeCaseTx(tx, { ...args, teamId: c.teams[3].id, actorKind: 'player' }),
  );
  assert.equal(eleve, false);
  assert.equal((await traces(c, c.teams[3].id)).length, 0);
  const prof = await db.withTransaction((tx) =>
    glTour.prendreQuestionDeCaseTx(tx, { ...args, teamId: c.teams[3].id, actorKind: 'mj' }),
  );
  assert.equal(prof, true);
  assert.equal((await traces(c, c.teams[3].id)).length, 1, 'trace soldée écrite');
});

test('plateau du prof : `arrivee: true` et question non due → 409 ; due → 200 ; manuelle → 200', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  await poser(c, 0, 5);
  const quiz = c.markers[5];
  const refus = await presenter(c, c.adminToken, quiz.id, {
    teamId: c.teams[0].id,
    arrivee: true,
  });
  assertNonDue(refus);
  // Présentation manuelle (sans `arrivee`) : le prof garde la main.
  const manuelle = await presenter(c, c.adminToken, quiz.id, { teamId: c.teams[0].id });
  assert.equal(manuelle.status, 200, JSON.stringify(manuelle.body));
  // Question due par un jet : le plateau la présente.
  await poser(c, 1, 5);
  await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'question_case', ?, ?, NOW())`,
    [c.game.id, c.teams[1].id, JSON.stringify({ markerId: Number(quiz.id) })],
  );
  const due = await presenter(c, c.adminToken, quiz.id, {
    teamId: c.teams[1].id,
    arrivee: true,
  });
  assert.equal(due.status, 200, JSON.stringify(due.body));
});
