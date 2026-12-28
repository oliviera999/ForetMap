'use strict';

/**
 * Audit « Découvrir sans compte » du 28/12/2026 (`docs/AUDIT_GL_DECOUVRIR_SANS_COMPTE_2026-12-28.md`),
 * côté serveur :
 * - D3 : un visiteur ne joue que le lot d'essai ; il ne retrouve plus la réponse d'une autre question ;
 * - D6 : listes de questions et quiz du récit fermés, un seul chapitre servi, pages sans coût ni gain.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { createGlAdmin } = require('./helpers/glFixtures');
const {
  GUEST_QUIZ_POOL_SIZE,
  findGuestChapter,
  listGuestQuizCodes,
  setGuestQuizPoolForTests,
} = require('../lib/gl/guestShowcase');

const db = { queryAll, queryOne };
const stamp = Date.now();
const chapterSlug = `gvi-premier-${stamp}`.slice(0, 80);
const autreSlug = `gvi-autre-${stamp}`.slice(0, 80);
const catSlug = `gvicat${stamp}`.slice(0, 64);
const biome = 'savane';
const autreBiome = 'taiga';
const prefix = `GV${String(stamp).slice(-6)}`;
const NB = GUEST_QUIZ_POOL_SIZE + 6;
const horsMonde = `${prefix}-X`;

let guestToken = '';
let adminToken = '';
const chapterIds = [];
const auth = (token) => ({ Authorization: `Bearer ${token}` });

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  await execute("DELETE FROM gl_settings WHERE `key` = 'platform.guest_mode_enabled'");
  // Premier monde : plateau 1 et ordre négatif, devant tout chapitre laissé par une autre suite.
  for (const [slug, plateau, ordre] of [
    [autreSlug, 2, -20],
    [chapterSlug, 1, -10],
  ]) {
    await execute(
      `INSERT INTO gl_chapters (slug, title, plateau_number, order_index, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [slug, slug, plateau, ordre],
    );
    const row = await queryOne('SELECT id FROM gl_chapters WHERE slug = ?', [slug]);
    chapterIds.push(row.id);
  }
  await execute('INSERT INTO gl_chapter_biomes (chapter_id, biome_slug) VALUES (?, ?)', [
    chapterIds[1],
    biome,
  ]);
  await execute(
    `INSERT IGNORE INTO gl_qcm_categories (slug, nom, order_index) VALUES (?, 'Vitrine', 999)`,
    [catSlug],
  );
  const questions = Array.from({ length: NB }, (_, i) => [`${prefix}-${i}`, biome, i + 1]);
  questions.push([horsMonde, autreBiome, NB + 1]);
  for (const [code, slug, n] of questions) {
    await execute(
      `INSERT INTO gl_qcm_questions
        (question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
         choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, niveau)
       VALUES (?, ?, ?, ?, 'Quelle réponse ?', 'Bonne', 'Autre 1', 'Autre 2', 'Autre 3', 'Autre 4', 'A', 'college')`,
      [code, slug, catSlug, n],
    );
  }
  setGuestQuizPoolForTests(null);
  const guest = await request(app).post('/api/gl/auth/guest').expect(200);
  guestToken = guest.body.authToken;
  const admin = await createGlAdmin({ email: `gvi.${stamp}@ecole.local`, role: 'admin' });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
    displayName: 'Admin vitrine',
  });
});

after(async () => {
  setGuestQuizPoolForTests(null);
  await execute('DELETE FROM gl_qcm_questions WHERE categorie_slug = ?', [catSlug]);
  await execute('DELETE FROM gl_qcm_categories WHERE slug = ?', [catSlug]);
  for (const id of chapterIds) await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
});

test('D6 : le visiteur ne reçoit que le chapitre du premier monde', async () => {
  assert.equal((await findGuestChapter(db)).slug, chapterSlug);
  const liste = await request(app).get('/api/gl/chapters').set(auth(guestToken)).expect(200);
  assert.deepEqual(
    liste.body.map((c) => c.slug),
    [chapterSlug],
  );
  await request(app).get(`/api/gl/chapters/${chapterSlug}`).set(auth(guestToken)).expect(200);
  const refus = await request(app)
    .get(`/api/gl/chapters/${autreSlug}`)
    .set(auth(guestToken))
    .expect(403);
  assert.equal(refus.body.guestBlocked, true);
  // Un compte garde toute la liste.
  const prof = await request(app).get('/api/gl/chapters').set(auth(adminToken)).expect(200);
  const slugs = prof.body.map((c) => c.slug);
  assert.ok(slugs.includes(chapterSlug) && slugs.includes(autreSlug));
});

test('D3 : le lot d’essai est borné, stable et pris dans le premier monde', async () => {
  const lot = await listGuestQuizCodes(db);
  assert.equal(lot.length, GUEST_QUIZ_POOL_SIZE);
  setGuestQuizPoolForTests(null);
  assert.deepEqual(await listGuestQuizCodes(db), lot);
  assert.ok(!lot.includes(horsMonde));
  // Le visiteur demande un autre biome : il tire quand même dans le lot.
  for (let i = 0; i < 5; i += 1) {
    const tirage = await request(app)
      .get(`/api/gl/qcm/draw?biomeSlugs=${autreBiome}`)
      .set(auth(guestToken))
      .expect(200);
    assert.ok(lot.includes(tirage.body.question_code));
  }
});

test('D3 : une question tirée se joue ; hors du lot, ni présentation ni correction', async () => {
  const tirage = await request(app).get('/api/gl/qcm/draw').set(auth(guestToken)).expect(200);
  const code = tirage.body.question_code;
  const present = await request(app)
    .get(`/api/gl/qcm/questions/${code}/present`)
    .set(auth(guestToken))
    .expect(200);
  await request(app)
    .post(`/api/gl/qcm/questions/${code}/answer`)
    .set(auth(guestToken))
    .send({
      presentationToken: present.body.presentationToken,
      choiceId: present.body.choices[0].id,
    })
    .expect(200);

  const refus = await request(app)
    .get(`/api/gl/qcm/questions/${horsMonde}/present`)
    .set(auth(guestToken))
    .expect(403);
  assert.equal(refus.body.guestBlocked, true);
  // Présentation obtenue avec un compte, réponse envoyée avec le jeton anonyme.
  const compte = await request(app)
    .get(`/api/gl/qcm/questions/${horsMonde}/present`)
    .set(auth(adminToken))
    .expect(200);
  const reponse = await request(app)
    .post(`/api/gl/qcm/questions/${horsMonde}/answer`)
    .set(auth(guestToken))
    .send({ presentationToken: compte.body.presentationToken, choiceId: 0 })
    .expect(403);
  assert.equal(reponse.body.correct, undefined);
});

test('D6 : listes de questions et quiz du récit fermés au visiteur, ouverts à un compte', async () => {
  for (const path of [
    '/api/gl/qcm/questions',
    '/api/gl/lore/qcm/categories',
    '/api/gl/lore/qcm/scopes',
    '/api/gl/lore/qcm/questions',
    '/api/gl/lore/qcm/draw?chapitreSlug=ch1',
    '/api/gl/lore/qcm/questions/LQCM80001/present',
  ]) {
    const res = await request(app).get(path).set(auth(guestToken));
    assert.equal(res.status, 403, path);
    assert.equal(res.body.guestBlocked, true, path);
  }
  await request(app).get('/api/gl/qcm/questions').set(auth(adminToken)).expect(200);
  await request(app).get('/api/gl/lore/qcm/scopes').set(auth(adminToken)).expect(200);
});

test('D6 : les pages de la vitrine ne portent ni coût ni gain', async () => {
  const res = await request(app)
    .get('/api/gl/lore/demo-feuillets')
    .set(auth(guestToken))
    .expect(200);
  for (const page of res.body.items) {
    assert.equal('coutGemme' in page, false);
    assert.equal('gainCoeur' in page, false);
  }
});
