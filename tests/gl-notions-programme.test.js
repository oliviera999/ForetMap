'use strict';

/**
 * T17 (audit des transferts du 29/12/2026) — notions du programme dans Gnomes & Licornes.
 *
 * Une question hérite des notions de sa catégorie, sauf exclusion, et peut en recevoir d'autres.
 * L'administration filtre par notion ; le prof lit ce que la partie entière a fait travailler,
 * d'après les questions posées au journal, sans rien par élève ni par équipe.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne, splitSqlStatements } = require('../database');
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
const { listGlQuestionNotions } = require('../lib/gl/notionsProgramme');

const stamp = Date.now();
const court = String(stamp).slice(-6);
const CAT = `notions-${stamp}`;
const CAT_VIDE = `notions-vide-${stamp}`;
const Q = {
  heritee: `QNH${court}`,
  exclue: `QNX${court}`,
  ajoutee: `QNA${court}`,
  cycle4: `QNC${court}`,
  sans: `QNS${court}`,
  jamais: `QNJ${court}`,
};

let adminToken;
let playerToken;
let gameId;
let autreGameId;
let teams;
let markerId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const ids = (notions) => notions.map((n) => n.id);
const notionsDe = async (code) => ids(await listGlQuestionNotions({ queryAll }, code));

function poser(type, payload, { partie = gameId, equipe = null } = {}) {
  return execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, event_type, payload_json)
     VALUES (?, ?, 'system', ?, ?)`,
    [partie, equipe, type, JSON.stringify(payload)],
  );
}

before(async () => {
  await initSchema();
  for (const slug of [CAT, CAT_VIDE]) {
    await execute(
      `INSERT INTO gl_qcm_categories (slug, nom, order_index, created_at, updated_at)
       VALUES (?, 'Test notions', 0, NOW(), NOW())`,
      [slug],
    );
  }
  for (const [i, [cle, code]] of Object.entries(Q).entries()) {
    await execute(
      `INSERT INTO gl_qcm_questions
         (question_code, biome_slug, categorie_slug, numero_dans_categorie, question, niveau,
          choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut, created_at, updated_at)
       VALUES (?, 'sahara', ?, ?, ?, ?, 'Alpha', 'Bravo', 'Charlie', 'Delta', '', 'C', 'actif', NOW(), NOW())`,
      [
        code,
        cle === 'sans' || cle === 'ajoutee' ? CAT_VIDE : CAT,
        i + 1,
        `Énoncé ${code} ?`,
        cle === 'cycle4' ? 'cycle 4' : '6ème',
      ],
    );
  }
  await execute(
    `INSERT INTO gl_qcm_category_notions (categorie_slug, notion_id)
     VALUES (?, 'C3-ENV'), (?, 'C4-TERRE')`,
    [CAT, CAT],
  );
  await execute(
    `INSERT INTO gl_qcm_question_notions (question_code, notion_id, mode)
     VALUES (?, 'C3-ENV', 'exclusion'), (?, 'C3-MATORG', 'ajout')`,
    [Q.exclue, Q.ajoutee],
  );

  const admin = await createGlAdmin({ email: `notions.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe notions ${stamp}` });
  const { chapter } = await createGlChapterWithMarker({
    slug: `notions-ch-${stamp}`,
    title: `Chapitre notions ${stamp}`,
    markerLabel: 'Repère',
  });
  const creer = () =>
    createGlGameWithTeams({
      classId: cls.id,
      chapterId: chapter.id,
      createdBy: admin.id,
      teams: [{ name: 'Equipe A' }, { name: 'Equipe B' }],
    });
  const partie = await creer();
  gameId = Number(partie.game.id);
  teams = partie.teams.map((t) => Number(t.id));
  autreGameId = Number((await creer()).game.id);
  const marker = await queryOne('SELECT id FROM gl_chapter_markers WHERE chapter_id = ? LIMIT 1', [
    chapter.id,
  ]);
  markerId = Number(marker.id);
  await execute(
    `UPDATE gl_chapter_markers SET event_type = 'question', event_config_json = ? WHERE id = ?`,
    [
      serializeEventConfig({
        version: 1,
        question: { mode: 'fixed', fixedQuestionCode: Q.heritee, pool: { biomeMode: 'chapter' } },
      }),
      markerId,
    ],
  );
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [markerId, teams[1]]);
  const player = await createGlPlayer({ classId: cls.id, pseudo: `notions-p-${stamp}` });
  await assignPlayerToGameTeam({ gameId, teamId: teams[0], playerId: player.id });
  ({ adminToken, playerToken } = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    playerPseudo: player.pseudo,
    teamId: teams[0],
  }));
});

after(async () => {
  await execute('DELETE FROM gl_game_events WHERE game_id IN (?, ?)', [gameId, autreGameId]);
  await execute('DELETE FROM gl_qcm_questions WHERE categorie_slug IN (?, ?)', [CAT, CAT_VIDE]);
  await execute('DELETE FROM gl_qcm_categories WHERE slug IN (?, ?)', [CAT, CAT_VIDE]);
});

test('migration 435 rejouable : mêmes liaisons', async () => {
  const lire = async () => ({
    categories: await queryAll(
      'SELECT * FROM gl_qcm_category_notions ORDER BY categorie_slug, notion_id',
    ),
    questions: await queryAll(
      'SELECT * FROM gl_qcm_question_notions ORDER BY question_code, notion_id',
    ),
  });
  const sql = fs.readFileSync(
    path.join(__dirname, '../migrations/435_gl_notions_programme.sql'),
    'utf8',
  );
  const rejouer = async () => {
    for (const stmt of splitSqlStatements(sql)) await execute(stmt);
    return lire();
  };
  // Deux passages : la base de test peut avoir reçu une question visée après la migration.
  const premier = await rejouer();
  assert.ok(premier.questions.length > 0);
  assert.deepEqual(await rejouer(), premier);
});

test('héritage de la catégorie, exclusion, ajout, niveau de la question', async () => {
  assert.deepEqual(await notionsDe(Q.heritee), ['C3-ENV', 'C4-TERRE'], 'cycle 3 d’abord');
  assert.deepEqual(await notionsDe(Q.exclue), ['C4-TERRE']);
  assert.deepEqual(await notionsDe(Q.ajoutee), ['C3-MATORG']);
  assert.deepEqual(await notionsDe(Q.cycle4), ['C4-TERRE'], 'pas de notion de cycle 3 héritée');
  assert.deepEqual(await notionsDe(Q.sans), []);
});

test('administration : liste des notions, filtre, notions sur la fiche', async () => {
  const liste = await request(app)
    .get('/api/gl/admin/qcm/notions')
    .set(auth(adminToken))
    .expect(200);
  const env = liste.body.find((n) => n.id === 'C3-ENV');
  assert.equal(env.niveau_label, 'Cycle 3 (CM1–6e)');
  assert.ok(env.questions >= 2);
  assert.ok(
    liste.body.every((n) => n.questions > 0),
    'une notion sans question n’est pas proposée',
  );

  const filtre = async (query) => {
    const res = await request(app)
      .get(`/api/gl/admin/qcm/questions?categorieSlug=${CAT}&${query}`)
      .set(auth(adminToken))
      .expect(200);
    return res.body.items.map((q) => q.question_code).sort();
  };
  assert.deepEqual(await filtre('notionId=C3-ENV'), [Q.heritee, Q.jamais].sort());
  assert.deepEqual(await filtre('notionId=c3-env&niveau=6%C3%A8me&q=QNH'), [Q.heritee]);
  assert.deepEqual(await filtre('notionId=C3-MATORG'), []);

  const fiche = await request(app)
    .get(`/api/gl/admin/qcm/questions/${Q.ajoutee}`)
    .set(auth(adminToken))
    .expect(200);
  assert.deepEqual(ids(fiche.body.question.notions), ['C3-MATORG']);
});

test('partie sans question posée : bilan vide', async () => {
  const res = await request(app)
    .get(`/api/gl/games/${autreGameId}/notions-travaillees`)
    .set(auth(adminToken))
    .expect(200);
  assert.deepEqual(res.body, { questions: 0, sans_notion: 0, notions: [] });
});

test('une question présentée sur sa case entre dans le bilan sans être répondue', async () => {
  await request(app)
    .post(`/api/gl/games/${gameId}/markers/${markerId}/present-question`)
    .set(auth(adminToken))
    .send({ teamId: teams[1] })
    .expect(200);
  const res = await request(app)
    .get(`/api/gl/games/${gameId}/notions-travaillees`)
    .set(auth(adminToken))
    .expect(200);
  assert.equal(res.body.questions, 1);
  assert.deepEqual(ids(res.body.notions), ['C3-ENV', 'C4-TERRE']);
});

test('bilan : questions posées sur case et à la fouille, une fois chacune', async () => {
  const [a, b] = teams;
  await poser('marker_question_presented', { questionCode: Q.heritee }, { equipe: a });
  await poser('marker_question_presented', { questionCode: Q.heritee }, { equipe: b });
  await poser('marker_question_presented', { questionCode: Q.exclue }, { equipe: a });
  await poser('fouille', { verdict: 'zone', questionCode: Q.ajoutee }, { equipe: b });
  await poser('fouille', { verdict: 'zone', questionCode: Q.sans }, { equipe: b });
  // Hors compte : fouille sans question, question du récit ou de lecture, autre partie.
  await poser('fouille', { verdict: 'vide' }, { equipe: b });
  await poser('marker_question_presented', { questionCode: 'LQCM0001', qcmSet: 'lore' });
  await poser('marker_question_presented', { questionCode: Q.jamais }, { partie: autreGameId });

  const res = await request(app)
    .get(`/api/gl/games/${gameId}/notions-travaillees`)
    .set(auth(adminToken))
    .expect(200);
  assert.equal(res.body.questions, 4);
  assert.equal(res.body.sans_notion, 1);
  assert.deepEqual(res.body.notions.map((n) => [n.id, n.questions]).sort(), [
    ['C3-ENV', 1],
    ['C3-MATORG', 1],
    ['C4-TERRE', 2],
  ]);
  assert.deepEqual(Object.keys(res.body).sort(), ['notions', 'questions', 'sans_notion']);
  for (const n of res.body.notions) {
    assert.deepEqual(Object.keys(n).sort(), [
      'id',
      'niveau',
      'niveau_label',
      'notion',
      'questions',
      'theme',
    ]);
  }
});

test('réservé au prof et à l’administration de G&L', async () => {
  const { token: fmToken } = await ensureAdminTeacherAuthToken().then((t) =>
    typeof t === 'string' ? { token: t } : t,
  );
  for (const url of ['/api/gl/admin/qcm/notions', `/api/gl/games/${gameId}/notions-travaillees`]) {
    await request(app).get(url).expect(401);
    await request(app).get(url).set(auth(playerToken)).expect(403);
    const croise = await request(app).get(url).set(auth(fmToken));
    assert.ok([401, 403].includes(croise.status), 'jeton ForetMap refusé');
  }
});
