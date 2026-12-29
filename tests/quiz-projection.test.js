'use strict';

/**
 * Projection d'une question au tableau (`GET /api/quiz/questions/:code/projection`) : pas de
 * réponse avant `?reponse=1`, aucune tentative enregistrée, réservé à `plants.manage`, rien de
 * nominatif.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { initSchema, execute, queryOne } = require('../database');
const { app } = require('../server');
const { setSetting } = require('../lib/settings');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');

const stamp = Date.now().toString(36);
const CATEGORY = `projection${stamp}`.slice(0, 60);
const CODE = `QP${String(Date.now()).slice(-8)}`;
const CODE_CASSE = `QR${String(Date.now()).slice(-8)}`;
const CHOICES = ['Une coccinelle', 'Un puceron', 'Une fourmi', 'Un carabe'];
let prof = '';
let eleve = '';
let eleveId = '';

const projeter = (code, token, query = '') => {
  const req = request(app).get(`/api/quiz/questions/${code}/projection${query}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};
const tentatives = async () =>
  Number((await queryOne('SELECT COUNT(*) AS n FROM user_quiz_attempts')).n);

before(async () => {
  await initSchema();
  prof = await ensureAdminTeacherAuthToken();
  await execute(
    `INSERT INTO quiz_categories (slug, nom, theme, order_index) VALUES (?, ?, 'sciences', 992)`,
    [CATEGORY, `Projection ${stamp}`],
  );
  const insert = `INSERT INTO quiz_questions
       (question_code, categorie_slug, numero_dans_categorie, question,
        choix_a, choix_b, choix_c, choix_d, reponse_correcte, niveau, difficulte,
        feedback_correct, feedback_b, photo_url, photo_credit, photo_licence, photo_legende, statut)
     VALUES (?, ?, ?, 'Quel est cet insecte ?', ?, ?, ?, ?, ?, 'college', 1,
             'Ses élytres rouges à sept points.', 'Le puceron est sa proie.',
             'https://upload.wikimedia.org/Coccinella_septempunctata.jpg', 'A. Auteur', 'CC BY',
             'Coccinelle à sept points', 'actif')`;
  await execute(insert, [CODE, CATEGORY, 1, ...CHOICES, 'A']);
  await execute(insert, [CODE_CASSE, CATEGORY, 2, 'Seul choix', '', '', '', 'A']);
  const reg = await request(app)
    .post('/api/auth/register')
    .send({
      firstName: 'Proj',
      lastName: `Eleve${stamp}`,
      pseudo: `projeleve${stamp}`,
      password: 'testpass1234',
    })
    .expect(201);
  eleve = reg.body.authToken;
  eleveId = reg.body.id;
});

after(async () => {
  await setSetting('privacy.external_assets_mode', 'local', {});
  if (eleveId) await execute('DELETE FROM users WHERE id = ?', [eleveId]);
  await execute('DELETE FROM quiz_questions WHERE categorie_slug = ?', [CATEGORY]);
  await execute('DELETE FROM quiz_categories WHERE slug = ?', [CATEGORY]);
});

test('avant le geste : la question et ses choix, sans rien qui dise la réponse', async () => {
  const { body } = await projeter(CODE, prof).expect(200);
  // Liste fermée : tout champ ajouté plus tard (réponse, jeton, nom) fait échouer ce test.
  assert.deepEqual(Object.keys(body).sort(), [
    'choices',
    'photoCredit',
    'photoLicence',
    'photoUrl',
    'question',
    'questionCode',
  ]);
  assert.deepEqual(body.choices.map((c) => c.text).sort(), [...CHOICES].sort());
  for (const c of body.choices) assert.deepEqual(Object.keys(c).sort(), ['id', 'text']);
  assert.doesNotMatch(JSON.stringify(body), /élytres|sept points|septempunctata/i);
});

test('le nom du fichier reste caché même si les images viennent de leur hébergeur', async () => {
  await setSetting('privacy.external_assets_mode', 'external', {});
  const { body } = await projeter(CODE, prof).expect(200);
  assert.match(body.photoUrl, /^\/api\/quiz\/questions\/.+\/photo\?v=/);
  await setSetting('privacy.external_assets_mode', 'local', {});
});

test('après le geste : bonne réponse, explication et légende, dans le même ordre', async () => {
  const avant = (await projeter(CODE, prof).expect(200)).body;
  const { body } = await projeter(CODE, prof, '?reponse=1').expect(200);
  assert.deepEqual(body.choices, avant.choices);
  assert.equal(body.choices[body.correctChoiceId].text, 'Une coccinelle');
  assert.equal(body.explication, 'Ses élytres rouges à sept points.');
  assert.equal(body.photoLegende, 'Coccinelle à sept points');
});

test('projeter puis montrer la réponse n’enregistre aucune tentative', async () => {
  const avant = await tentatives();
  await projeter(CODE, prof).expect(200);
  await projeter(CODE, prof, '?reponse=1').expect(200);
  assert.equal(await tentatives(), avant);
});

test('refusé à un élève et sans compte, réponse demandée ou non', async () => {
  for (const query of ['', '?reponse=1']) {
    const refus = await projeter(CODE, eleve, query).expect(403);
    assert.doesNotMatch(JSON.stringify(refus.body), /coccinelle/i);
    await projeter(CODE, '', query).expect(401);
  }
});

test('question inconnue ou incomplète', async () => {
  await projeter('QZ000000', prof).expect(404);
  const { body } = await projeter(CODE_CASSE, prof).expect(400);
  assert.match(body.error, /incomplète/);
});
