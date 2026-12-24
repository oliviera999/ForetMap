'use strict';

/**
 * Photo d'une question du quiz ForêtMap (E13, E36) : mêmes règles que le QCM G&L.
 * Seules les adresses `https://` ou `/uploads/` s'écrivent (fiche et import) ; une adresse hors
 * règle déjà enregistrée reste lisible et la question modifiable ; le connecteur ne fait pas
 * suivre le crédit de l'ancienne photo.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const fx = require('./helpers/mcpFixtures');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { applyFmQuizImport } = require('../lib/fmQuizImport');

fx.enableMcpEnv();

const { app } = require('../server');

const stamp = Date.now();
const CATEGORY = `photoq${stamp}`.slice(0, 60);
const CODE = `QP${String(stamp).slice(-8)}`;
const HORS_REGLE = 'http://exemple.org/ancienne.jpg';
const URL_API = `/api/quiz/admin/questions/${CODE}`;
let teacherToken;
let mcpToken;

const body = (extra = {}) => ({
  question_code: CODE,
  categorie_slug: CATEGORY,
  numero_dans_categorie: 1,
  question: 'Que montre la photo ?',
  choix_a: 'Un pin',
  choix_b: 'Un cèdre',
  choix_c: 'Un chêne',
  reponse_correcte: 'A',
  niveau: 'college',
  ...extra,
});

const put = (extra) =>
  request(app).put(URL_API).set('Authorization', `Bearer ${teacherToken}`).send(body(extra));

const photoEnBase = () =>
  queryOne(
    'SELECT question, photo_url, photo_credit, photo_licence FROM quiz_questions WHERE question_code = ?',
    [CODE],
  );

test.before(async () => {
  await initSchema();
  teacherToken = await ensureAdminTeacherAuthToken();
  const admin = await fx.createAccount('admin');
  mcpToken = (await fx.obtainTokens(app, admin)).access_token;
  await execute(
    `INSERT INTO quiz_categories (slug, nom, theme, order_index) VALUES (?, 'Photos', 'sciences', 994)`,
    [CATEGORY],
  );
});

test.beforeEach(async () => {
  await execute('DELETE FROM quiz_questions WHERE categorie_slug = ?', [CATEGORY]);
  await execute(
    `INSERT INTO quiz_questions
       (question_code, categorie_slug, numero_dans_categorie, question, choix_a, choix_b, choix_c,
        reponse_correcte, niveau, statut, photo_url, photo_credit, photo_licence)
     VALUES (?, ?, 1, 'Ancienne question ?', 'Un pin', 'Un cèdre', 'Un chêne', 'A', 'college',
        'actif', ?, 'Ancien crédit', 'CC BY 4.0')`,
    [CODE, CATEGORY, HORS_REGLE],
  );
});

test.after(async () => {
  await execute('DELETE FROM quiz_questions WHERE categorie_slug = ?', [CATEGORY]);
  await execute('DELETE FROM quiz_categories WHERE slug = ?', [CATEGORY]);
});

test('PUT : adresse nouvelle hors règle → 400, rien n’est enregistré', async () => {
  for (const photo_url of [
    'http://exemple.org/nouvelle.jpg',
    'javascript:alert(1)',
    'photo.jpg',
    '//exemple.org/a.jpg',
  ]) {
    const res = await put({ photo_url }).expect(400);
    assert.match(res.body.error, /https:\/\/.*\/uploads\//);
  }
  const row = await photoEnBase();
  assert.equal(row.photo_url, HORS_REGLE);
  assert.equal(row.question, 'Ancienne question ?');
});

test('POST : adresse hors règle → 400, la question n’est pas créée', async () => {
  const code = `${CODE}N`;
  await request(app)
    .post('/api/quiz/admin/questions')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send(body({ question_code: code, numero_dans_categorie: 2, photo_url: 'http://a.org/b.jpg' }))
    .expect(400);
  assert.equal(
    (await queryAll('SELECT 1 FROM quiz_questions WHERE question_code = ?', [code])).length,
    0,
  );
});

test('PUT : adresses https:// et /uploads/, ou photo retirée → enregistrées', async () => {
  for (const photo_url of ['https://exemple.org/a.jpg', '/uploads/quiz/a.jpg', '']) {
    await put({ photo_url }).expect(200);
    assert.equal((await photoEnBase()).photo_url, photo_url || null);
  }
});

test('question ancienne hors règle : lisible, et modifiable sans toucher à la photo', async () => {
  const lue = await request(app)
    .get(URL_API)
    .set('Authorization', `Bearer ${teacherToken}`)
    .expect(200);
  assert.equal(lue.body.question.photo_url, HORS_REGLE);
  await put({ photo_url: HORS_REGLE, photo_credit: 'Ancien crédit' }).expect(200);
  const row = await photoEnBase();
  assert.equal(row.question, 'Que montre la photo ?');
  assert.equal(row.photo_url, HORS_REGLE);
});

test('import : adresse hors règle → erreur de ligne ; adresse ancienne inchangée → acceptée', async () => {
  const deps = { queryAll, queryOne, execute };
  const categories = [{ categorie_slug: CATEGORY, categorie_nom: 'Photos', theme: 'sciences' }];
  const refuse = await applyFmQuizImport(deps, categories, [body({ photo_url: 'photo.jpg' })]);
  assert.equal(refuse.totals.valid, 0);
  assert.deepEqual(
    refuse.errors.map((e) => e.field),
    ['photo_url'],
  );
  assert.equal((await photoEnBase()).photo_url, HORS_REGLE);

  await execute('UPDATE quiz_questions SET photo_url = ? WHERE question_code = ?', [
    'photo.jpg',
    CODE,
  ]);
  const garde = await applyFmQuizImport(deps, categories, [body({ photo_url: 'photo.jpg' })]);
  assert.deepEqual(garde.errors, []);
  assert.equal((await photoEnBase()).question, 'Que montre la photo ?');
});

test('connecteur : changer la seule adresse vide l’ancien crédit et l’ancienne licence', async () => {
  const update = (data) =>
    fx.callTool(app, mcpToken, 'foretmap_quiz', { action: 'update', question_code: CODE, data });
  await update({ question: 'Énoncé repris ?' });
  assert.equal((await photoEnBase()).photo_credit, 'Ancien crédit');

  await update({ photo_url: 'https://exemple.org/neuve.jpg' });
  let row = await photoEnBase();
  assert.equal(row.photo_url, 'https://exemple.org/neuve.jpg');
  assert.equal(row.photo_credit, null);
  assert.equal(row.photo_licence, null);

  await update({ photo_url: 'https://exemple.org/autre.jpg', photo_credit: 'Nouvel auteur' });
  row = await photoEnBase();
  assert.equal(row.photo_credit, 'Nouvel auteur');
});
