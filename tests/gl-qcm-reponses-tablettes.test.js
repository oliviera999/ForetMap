'use strict';

/**
 * Réponses des tablettes d'équipe dans les statistiques par question (migration 436) : comptées,
 * sans trace de la partie, de l'équipe ni de la date, et sans rien changer pour les comptes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu, ouvrirTablette } = require('./helpers/glTenirFixtures');
const { serializeEventConfig } = require('../lib/glMarkerEventConfig');
const { computeQuestionFingerprint } = require('../lib/quizQuestionFingerprint');
const { countGlTeamAnswer, recordGlQcmAttempt } = require('../lib/glQcmAttempts');
const { recordGlQcmAttemptForReader } = require('../lib/learningGatingRuntime');
const { listGlQuestionStats } = require('../lib/gl/qcmQuestionStats');

const court = String(Date.now()).slice(-6);
const CAT = `qtab-${court}`;
const CODE = `QTB${court}`;
const TEXTES = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta' };
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const ligne = async () =>
  (await listGlQuestionStats(db, 'qcm')).stats.find((s) => s.question_code === CODE);
const compteurs = () =>
  db.queryAll(
    `SELECT question_empreinte, choix_lettre, reponses, justes FROM gl_qcm_team_answers
      WHERE question_code = ? ORDER BY choix_lettre`,
    [CODE],
  );

let questionRow;
/** Case du chapitre commun aux tests « Tenir », réglée ici puis remise en état. */
let caseReglee = null;

before(async () => {
  await db.initSchema();
  await db.execute(
    `INSERT INTO gl_qcm_categories (slug, nom, order_index, created_at, updated_at)
     VALUES (?, 'Test tablettes', 0, NOW(), NOW())`,
    [CAT],
  );
  await db.execute(
    `INSERT INTO gl_qcm_questions
       (question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
        choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut, created_at, updated_at)
     VALUES (?, 'sahara', ?, 1, 'Énoncé tablette ?', 'Alpha', 'Bravo', 'Charlie', 'Delta', '', 'C',
             'actif', NOW(), NOW())`,
    [CODE, CAT],
  );
  questionRow = await db.queryOne('SELECT * FROM gl_qcm_questions WHERE question_code = ?', [CODE]);
});

after(async () => {
  if (caseReglee) {
    await db.execute('UPDATE gl_chapter_markers SET event_config_json = ? WHERE id = ?', [
      caseReglee.event_config_json,
      caseReglee.id,
    ]);
  }
  await db.execute('DELETE FROM gl_qcm_team_answers WHERE question_code = ?', [CODE]);
  await db.execute('DELETE FROM gl_qcm_attempts WHERE question_code = ?', [CODE]);
  await db.execute('DELETE FROM gl_qcm_questions WHERE question_code = ?', [CODE]);
});

test('la table ne peut rien dire de l’équipe, de la partie ni de la date', async () => {
  const cols = await db.queryAll(
    `SELECT COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_qcm_team_answers'`,
  );
  assert.deepEqual(cols.map((c) => c.c).sort(), [
    'choix_lettre',
    'justes',
    'question_code',
    'question_dataset',
    'question_empreinte',
    'reponses',
  ]);
});

test('en partie : la réponse d’une tablette entre dans les statistiques, pas dans les tentatives', async () => {
  const ctx = await createTenirGame({ stamp: Date.now() });
  await ouvrirTourEnJeu(request, app, ctx);
  const team = ctx.teams[0];
  const quiz = ctx.markers.find((m) => m.event_type === 'quiz');
  caseReglee = await db.queryOne(
    'SELECT id, event_config_json FROM gl_chapter_markers WHERE id = ?',
    [quiz.id],
  );
  await db.execute('UPDATE gl_chapter_markers SET event_config_json = ? WHERE id = ?', [
    serializeEventConfig({
      version: 1,
      question: { mode: 'fixed', fixedQuestionCode: CODE, pool: { biomeMode: 'chapter' } },
    }),
    quiz.id,
  ]);
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [quiz.id, team.id]);
  // Une tablette ne présente qu'une question due : la trace qu'écrit l'arrivée d'un jet.
  await db.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     SELECT id, current_round_number, 'question_case', ?, ?, NOW() FROM gl_games WHERE id = ?`,
    [team.id, JSON.stringify({ markerId: Number(quiz.id) }), ctx.game.id],
  );
  const { token } = await ouvrirTablette({ gameId: ctx.game.id, teamId: team.id });
  const presented = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/markers/${quiz.id}/present-question`)
    .set(auth(token))
    .send({});
  assert.equal(presented.status, 200, JSON.stringify(presented.body));
  const { presentation } = presented.body;
  const corps = {
    questionCode: CODE,
    presentationToken: presentation.presentationToken,
    choiceId: presentation.choices.find((c) => c.text === TEXTES.B).id,
  };
  const repondre = () =>
    request(app).post(`/api/gl/games/${ctx.game.id}/qcm/answer`).set(auth(token)).send(corps);
  const res = await repondre();
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, false);
  // Rejouer la même présentation est refusé, et ne compte pas deux fois.
  assert.equal((await repondre()).status, 409);

  assert.deepEqual(
    (await compteurs()).map((r) => ({ ...r })),
    [
      {
        question_empreinte: computeQuestionFingerprint(questionRow),
        choix_lettre: 'B',
        reponses: 1,
        justes: 0,
      },
    ],
  );
  const tentatives = await db.queryOne(
    'SELECT COUNT(*) AS n FROM gl_qcm_attempts WHERE question_code = ?',
    [CODE],
  );
  assert.equal(Number(tentatives.n), 0);
  const stat = await ligne();
  assert.equal(stat.attempts, 1, 'la question paraît, même sans réponse d’un compte');
  assert.equal(stat.assez_de_reponses, false);
  assert.equal(stat.success_rate, null);
});

test('comptes et tablettes s’ajoutent : effectif, taux, répartition', async () => {
  const reponse = (choixLettre) => ({
    dataset: 'qcm',
    questionCode: CODE,
    isCorrect: choixLettre === 'C',
    choixLettre,
    questionRow,
  });
  for (const lettre of ['B', 'C', 'C']) await countGlTeamAnswer(db, reponse(lettre));
  const reader = { reader_user_type: 'gl_player', reader_user_id: `lecteur-${court}` };
  await recordGlQcmAttempt(db, { reader, ...reponse('C') });
  const stat = await ligne();
  assert.equal(stat.attempts, 5);
  assert.equal(stat.success_rate, 0.6);
  assert.deepEqual(
    stat.repartition.map((r) => [r.lettre, r.effectif]),
    [
      ['A', 0],
      ['B', 2],
      ['C', 3],
      ['D', 0],
    ],
  );
});

test('lettre ou version inconnue : dans le taux seulement ; autre jeu à part', async () => {
  await countGlTeamAnswer(db, { dataset: 'qcm', questionCode: CODE, isCorrect: true });
  const stat = await ligne();
  assert.equal(stat.attempts, 6);
  assert.equal(stat.choix_connus, 5);
  const lore = await listGlQuestionStats(db, 'qcm_lore');
  assert.equal(
    lore.stats.some((s) => s.question_code === CODE),
    false,
  );
});

test('la partie de démonstration n’est pas comptée', async () => {
  const ctx = await createTenirGame({ stamp: Date.now() + 1 });
  await db.execute('UPDATE gl_games SET is_demo = 1 WHERE id = ?', [ctx.game.id]);
  const comptee = await countGlTeamAnswer(db, {
    dataset: 'qcm',
    questionCode: CODE,
    isCorrect: true,
    gameId: ctx.game.id,
  });
  assert.equal(comptee, false);
  // Hors partie, l'appel ne nomme pas la partie : celle de la session de la tablette fait foi.
  await recordGlQcmAttemptForReader(db, {
    glAuth: { actor: { kind: 'team', gameId: ctx.game.id, teamId: ctx.teams[0].id } },
    dataset: 'qcm',
    questionCode: CODE,
    isCorrect: true,
  });
  assert.equal((await ligne()).attempts, 6);
});
