'use strict';

/**
 * T7 (audit des transferts du 29/12/2026) — réponse choisie et statistiques par question de G&L.
 *
 * La tentative garde la lettre EN BASE du choix retenu (les choix sont mélangés à l'affichage) et
 * l'empreinte de la question. L'écran du prof sert des chiffres par question, suspectes d'abord,
 * sans rien par élève ni par équipe.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { serializeEventConfig } = require('../lib/glMarkerEventConfig');
const { computeQuestionFingerprint } = require('../lib/quizQuestionFingerprint');
const { recordGlQcmAttempt } = require('../lib/glQcmAttempts');
const { listGlQuestionStats } = require('../lib/gl/qcmQuestionStats');

const stamp = Date.now();
const court = String(stamp).slice(-6);
const CAT = `qstats-${stamp}`;
const Q = {
  jeu: `QTJ${court}`,
  libre: `QTL${court}`,
  attire: `QTA${court}`,
  reussie: `QTR${court}`,
  rare: `QTP${court}`,
  prof: `QTM${court}`,
};
const LORE = `LQCM8${court.slice(-5)}`;
const TEXTES = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta' };
const OLD_FP = 'aaaaaaaaaaaa';
const LECTEUR = `lecteur-${stamp}`;

let admin;
let adminToken;
let playerToken;
let player;
let gameId;
let teamId;
let markerId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const choixDe = (presentation, lettre) =>
  presentation.choices.find((c) => c.text === TEXTES[lettre]).id;

function empreinteDe(code) {
  return computeQuestionFingerprint({
    question: `Énoncé ${code} ?`,
    choix_a: 'Alpha',
    choix_b: 'Bravo',
    choix_c: 'Charlie',
    choix_d: 'Delta',
    choix_e: '',
    reponse_correcte: 'C',
  });
}

async function derniereTentative(code) {
  return queryOne(
    `SELECT is_correct, choix_lettre, question_empreinte FROM gl_qcm_attempts
      WHERE question_code = ? ORDER BY id DESC LIMIT 1`,
    [code],
  );
}

/** `n` tentatives écrites en base ; lettre et empreinte facultatives. */
async function tentatives(code, n, options = {}) {
  const { ok = false, lettre = null, fp = null, type = 'gl_player', jeu = null } = options;
  for (let i = 0; i < n; i += 1) {
    await execute(
      `INSERT INTO gl_qcm_attempts
         (reader_user_type, reader_user_id, question_dataset, question_code, is_correct, game_id,
          choix_lettre, question_empreinte, answered_at)
       VALUES (?, ?, 'qcm', ?, ?, ?, ?, ?, NOW())`,
      [type, `${LECTEUR}-${i}`, code, ok ? 1 : 0, jeu, lettre, fp],
    );
  }
}

before(async () => {
  await initSchema();
  await execute(
    `INSERT INTO gl_qcm_categories (slug, nom, order_index, created_at, updated_at)
     VALUES (?, 'Test statistiques', 0, NOW(), NOW())`,
    [CAT],
  );
  for (const [i, code] of Object.values(Q).entries()) {
    await execute(
      `INSERT INTO gl_qcm_questions
         (question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
          choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut, created_at, updated_at)
       VALUES (?, 'sahara', ?, ?, ?, 'Alpha', 'Bravo', 'Charlie', 'Delta', '', 'C', 'actif', NOW(), NOW())`,
      [code, CAT, i + 1, `Énoncé ${code} ?`],
    );
  }
  await execute(
    `INSERT INTO gl_qcm_lore_scopes (slug, nom, order_index) VALUES (?, 'Test statistiques', 999)`,
    [CAT],
  );
  await execute(
    `INSERT INTO gl_qcm_lore_categories (slug, nom, order_index) VALUES (?, 'Test statistiques', 999)`,
    [CAT],
  );
  await execute(
    `INSERT INTO gl_qcm_lore_questions
       (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, question,
        choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut)
     VALUES (?, ?, ?, 1, ?, 'Alpha', 'Bravo', 'Charlie', 'Delta', '', 'C', 'actif')`,
    [LORE, CAT, CAT, `Énoncé ${LORE} ?`],
  );

  admin = await createGlAdmin({ email: `qstats.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe stats ${stamp}` });
  const { chapter } = await createGlChapterWithMarker({
    slug: `qstats-ch-${stamp}`,
    title: `Chapitre stats ${stamp}`,
    markerLabel: 'Repère quiz',
  });
  await execute(
    `UPDATE gl_chapter_markers SET event_type = 'question', event_config_json = ?
      WHERE chapter_id = ?`,
    [
      serializeEventConfig({
        version: 1,
        question: { mode: 'fixed', fixedQuestionCode: Q.jeu, pool: { biomeMode: 'chapter' } },
      }),
      chapter.id,
    ],
  );
  markerId = (
    await queryOne('SELECT id FROM gl_chapter_markers WHERE chapter_id = ? LIMIT 1', [chapter.id])
  ).id;
  const { game, teams } = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    teams: [{ name: 'Equipe A' }],
  });
  gameId = Number(game.id);
  teamId = Number(teams[0].id);
  player = await createGlPlayer({ classId: cls.id, pseudo: `qstats-p-${stamp}` });
  await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [markerId, teamId]);
  ({ adminToken, playerToken } = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    playerPseudo: player.pseudo,
    teamId,
  }));
});

after(async () => {
  const codes = [...Object.values(Q), LORE];
  const ph = codes.map(() => '?').join(', ');
  await execute(`DELETE FROM gl_qcm_attempts WHERE question_code IN (${ph})`, codes);
  await execute('DELETE FROM gl_qcm_questions WHERE categorie_slug = ?', [CAT]);
  await execute('DELETE FROM gl_qcm_lore_questions WHERE categorie_slug = ?', [CAT]);
});

test('migration 446 rejouable : deux colonnes NULL', async () => {
  await execute(
    `ALTER TABLE gl_qcm_attempts
       ADD COLUMN IF NOT EXISTS choix_lettre ENUM('A','B','C','D','E') NULL DEFAULT NULL,
       ADD COLUMN IF NOT EXISTS question_empreinte CHAR(12) NULL DEFAULT NULL`,
  );
  const cols = await queryAll(
    `SELECT COLUMN_NAME AS c, IS_NULLABLE AS n FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_qcm_attempts'
        AND COLUMN_NAME IN ('choix_lettre', 'question_empreinte')`,
  );
  assert.deepEqual(
    cols.map((c) => c.n),
    ['YES', 'YES'],
  );
});

test('en partie : la lettre en base est gardée, pour un élève comme pour le prof', async () => {
  for (const [token, lettre, corps] of [
    [playerToken, 'B', {}],
    [playerToken, 'C', {}],
    [adminToken, 'D', { teamId }],
  ]) {
    const presented = await request(app)
      .post(`/api/gl/games/${gameId}/markers/${markerId}/present-question`)
      .set(auth(token))
      .send(corps)
      .expect(200);
    const { presentation } = presented.body;
    const res = await request(app)
      .post(`/api/gl/games/${gameId}/qcm/answer`)
      .set(auth(token))
      .send({
        ...corps,
        questionCode: Q.jeu,
        presentationToken: presentation.presentationToken,
        choiceId: choixDe(presentation, lettre),
      })
      .expect(200);
    assert.equal(res.body.correct, lettre === 'C');
    assert.equal(JSON.stringify(res.body).includes('empreinte'), false, 'rien de plus à l’élève');
    const row = await derniereTentative(Q.jeu);
    assert.equal(row.choix_lettre, lettre);
    assert.equal(row.question_empreinte, empreinteDe(Q.jeu));
  }
});

test('hors partie : questions des biomes et du récit', async () => {
  for (const [base, code] of [
    ['/api/gl/qcm/questions', Q.libre],
    ['/api/gl/lore/qcm/questions', LORE],
  ]) {
    const presented = await request(app)
      .get(`${base}/${code}/present`)
      .set(auth(playerToken))
      .expect(200);
    await request(app)
      .post(`${base}/${code}/answer`)
      .set(auth(playerToken))
      .send({
        presentationToken: presented.body.presentationToken,
        choiceId: choixDe(presented.body, 'A'),
      })
      .expect(200);
    const row = await derniereTentative(code);
    assert.equal(row.choix_lettre, 'A');
    assert.equal(row.question_empreinte, empreinteDe(code));
  }
});

test('sans lettre connue, les deux colonnes restent NULL', async () => {
  const reader = { reader_user_type: 'gl_player', reader_user_id: LECTEUR };
  for (const choixLettre of [undefined, '', '2', 'Z']) {
    await recordGlQcmAttempt(
      { execute },
      { reader, dataset: 'qcm', questionCode: Q.libre, isCorrect: false, choixLettre },
    );
    const row = await derniereTentative(Q.libre);
    assert.equal(row.choix_lettre, null);
    assert.equal(row.question_empreinte, null);
  }
});

test('statistiques : suspectes d’abord, seuils, anciennes tentatives, essais du prof', async () => {
  // Attire : 3 B, 2 C sur la version actuelle ; 5 anciennes justes ; 2 d'une autre version.
  await tentatives(Q.attire, 3, { lettre: 'B', fp: empreinteDe(Q.attire) });
  await tentatives(Q.attire, 2, { ok: true, lettre: 'C', fp: empreinteDe(Q.attire) });
  await tentatives(Q.attire, 5, { ok: true });
  await tentatives(Q.attire, 2, { ok: true, lettre: 'D', fp: OLD_FP });
  // Réussie : 6 justes ; 1 fausse dont la lettre est inconnue.
  await tentatives(Q.reussie, 6, { ok: true, lettre: 'C', fp: empreinteDe(Q.reussie) });
  await tentatives(Q.reussie, 1);
  // Rare : 4 réponses, toutes fausses.
  await tentatives(Q.rare, 4, { lettre: 'A', fp: empreinteDe(Q.rare) });
  // Prof : 5 essais hors partie (écartés).
  await tentatives(Q.prof, 5, { lettre: 'A', fp: empreinteDe(Q.prof), type: 'gl_admin' });

  const res = await request(app)
    .get('/api/gl/admin/qcm/question-stats')
    .set(auth(adminToken))
    .expect(200);
  const { stats } = res.body;
  const ligne = (code) => stats.find((s) => s.question_code === code);
  const rang = (code) => stats.findIndex((s) => s.question_code === code);

  const attire = ligne(Q.attire);
  assert.equal(attire.attempts, 12);
  assert.equal(attire.success_rate, 0.75, 'les anciennes tentatives comptent dans le taux');
  assert.equal(attire.choix_connus, 5, 'mais pas dans la répartition');
  assert.deepEqual(
    attire.repartition.map((r) => [r.lettre, r.texte, r.effectif, r.pourcentage, r.correcte]),
    [
      ['A', 'Alpha', 0, 0, false],
      ['B', 'Bravo', 3, 60, false],
      ['C', 'Charlie', 2, 40, true],
      ['D', 'Delta', 0, 0, false],
    ],
  );
  assert.deepEqual(attire.attracteurs, ['B']);
  assert.equal(attire.suspect, true);
  assert.equal(attire.signaux.attracteur, true);

  assert.equal(ligne(Q.reussie).suspect, false);
  assert.equal(ligne(Q.reussie).success_rate, 0.857);

  const rare = ligne(Q.rare);
  assert.equal(rare.attempts, 4);
  assert.equal(rare.assez_de_reponses, false);
  assert.equal(rare.suspect, false);
  assert.equal(rare.success_rate, null, 'le taux ne sort pas sous le seuil');
  assert.deepEqual(rare.repartition, []);

  assert.equal(ligne(Q.prof), undefined, 'essais du prof hors partie écartés');
  assert.ok(rang(Q.attire) < rang(Q.reussie), 'suspecte avant réussie');
  assert.ok(rang(Q.reussie) < rang(Q.rare), 'trop peu de réponses à la fin');
  assert.equal(res.body.min_attempts_for_flag, 5);
  assert.ok(res.body.questions_a_relire >= 1);
  assert.equal(
    stats.some((s) => s.question_code === LORE),
    false,
  );
});

test('choix connu pour trop peu de réponses : ni répartition ni signal', async () => {
  await tentatives(Q.libre, 6, { ok: true });
  const { stats } = await listGlQuestionStats({ queryAll }, 'qcm');
  const libre = stats.find((s) => s.question_code === Q.libre);
  assert.equal(libre.assez_de_reponses, true);
  assert.equal(libre.choix_connus, 1);
  assert.deepEqual(libre.repartition, []);
  assert.deepEqual(libre.attracteurs, []);
  assert.equal(libre.signaux.attracteur, false);
});

test('question du récit : sa propre route', async () => {
  const res = await request(app)
    .get('/api/gl/lore/admin/qcm/question-stats')
    .set(auth(adminToken))
    .expect(200);
  assert.ok(res.body.stats.some((s) => s.question_code === LORE));
  assert.equal(
    res.body.stats.some((s) => s.question_code === Q.attire),
    false,
  );
});

test('réservé au contenu ; aucun élève ni équipe dans la réponse', async () => {
  const teacherToken = await ensureAdminTeacherAuthToken();
  for (const route of [
    '/api/gl/admin/qcm/question-stats',
    '/api/gl/lore/admin/qcm/question-stats',
  ]) {
    await request(app).get(route).expect(401);
    await request(app).get(route).set(auth(playerToken)).expect(403);
    const croise = await request(app).get(route).set(auth(teacherToken));
    assert.ok([401, 403].includes(croise.status), 'jeton ForetMap refusé');
  }
  const res = await request(app)
    .get('/api/gl/admin/qcm/question-stats')
    .set(auth(adminToken))
    .expect(200);
  assert.equal(JSON.stringify(res.body).includes(LECTEUR), false);
  assert.deepEqual(Object.keys(res.body).sort(), [
    'min_attempts_for_flag',
    'questions_a_relire',
    'questions_repondues',
    'stats',
  ]);
  for (const ligne of res.body.stats) {
    assert.deepEqual(Object.keys(ligne).sort(), [
      'assez_de_reponses',
      'attempts',
      'attracteurs',
      'categorie_slug',
      'choix_connus',
      'distracteurs_morts',
      'question',
      'question_code',
      'repartition',
      'signaux',
      'success_rate',
      'suspect',
    ]);
  }
});
