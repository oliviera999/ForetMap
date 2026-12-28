'use strict';

/**
 * Audit « Découvrir sans compte » (accès invité G&L) du 14/12/2026 — correctifs côté serveur.
 *
 * - O2 : un invité de découverte ne passe pas par le flux de validation d'une ressource
 *   (`present` / `answer` avec contexte, QCM et lore) : 401 `LOGIN_REQUIRED`, même contrat que
 *   ForêtMap ; aucune ligne `gl_resource_gating_cooldowns` à son nom ;
 * - O5 : `platform.guest_mode_enabled` est un booléen strict ;
 * - M1 : le jeton invité vit deux heures au plus, même si les sessions de compte sont longues ;
 * - M6 : `/api/gl/auth/guest` a son propre plafond, hors du limiteur des connexions.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const glSettings = require('../lib/glSettings');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { presentQuestion } = require('../lib/qcmChoices');
const { registerGlCooldownOnWrongIfGating } = require('../lib/learningGatingRuntime');
const { GATING_PRODUCTS } = require('../lib/pedago/gatingProducts');
const { isGlDiscoveryGuest } = require('../lib/gl/discoveryGuest');
const { setGuestQuizPoolForTests } = require('../lib/gl/guestShowcase');
const { listAuthRateLimitPaths } = require('../lib/products');
const rateLimit = require('../lib/rateLimit');
const { getSettingValue, setSetting } = require('../lib/settings');
const { createGlAdmin } = require('./helpers/glFixtures');

const stamp = Date.now();
const catSlug = `gdecat${stamp}`.slice(0, 64);
const pageSlug = `gdepage${stamp}`.slice(0, 80);
const code = `GDE${String(stamp).slice(-6)}`.slice(0, 16);
const loreScope = `gdes${stamp}`.slice(0, 64);
const loreCat = `gdelc${stamp}`.slice(0, 64);
const loreCode = `LQCM8${String(stamp).slice(-5)}`.slice(0, 16);
const feuilletCode = `gde-${String(stamp).slice(-8)}`;

let guestToken = '';
let guestId = '';
let adminToken = '';
let savedTtl = null;
const savedGuestDisabled = process.env.GL_GUEST_MODE_DISABLED;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function cooldownRowsOfGuests() {
  const rows = await queryAll(
    `SELECT reader_user_type FROM gl_resource_gating_cooldowns
      WHERE reader_user_type = 'gl_guest' AND resource_ref IN (?, ?)`,
    [pageSlug, feuilletCode],
  );
  return rows.length;
}

before(async () => {
  delete process.env.GL_GUEST_MODE_DISABLED;
  await initSchema();
  await ensureRbacBootstrap();
  await execute("DELETE FROM gl_settings WHERE `key` = 'platform.guest_mode_enabled'");
  // Conditionnement allumé, délai après erreur actif (le flux qu'un invité contournait).
  glSettings.setGameplayCacheForTests({ tenirEnabled: false }, 3_600_000);
  glSettings.setGatingCacheForTests({
    enabled: true,
    granularity: 'player',
    defaultMode: 'any',
    retryCooldownHours: 6,
    lockMode: 'flow',
  });

  await execute(
    `INSERT IGNORE INTO gl_qcm_categories (slug, nom, order_index) VALUES (?, 'Découverte', 999)`,
    [catSlug],
  );
  await execute(
    `INSERT IGNORE INTO gl_qcm_questions
      (question_code, biome_slug, categorie_slug, numero_dans_categorie, question, choix_a, choix_b, choix_c, reponse_correcte, niveau)
     VALUES (?, 'savane', ?, 1, 'Quelle réponse ?', 'Bonne', 'Autre 1', 'Autre 2', 'A', 'college')`,
    [code, catSlug],
  );
  await execute(
    `INSERT INTO gl_content_pages (slug, title, body_markdown, updated_by, updated_at)
     VALUES (?, 'Page découverte', 'Corps', 'test', NOW())
     ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [pageSlug],
  );
  await execute(
    `INSERT IGNORE INTO gl_resource_question_links
      (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status)
     VALUES ('qcm', 'content_page', ?, ?, 1, 1, 'manual', 'approved')`,
    [pageSlug, code],
  );

  await execute(
    `INSERT IGNORE INTO gl_qcm_lore_scopes (slug, nom, order_index) VALUES (?, 'Scope découverte', 999)`,
    [loreScope],
  );
  await execute(
    `INSERT IGNORE INTO gl_qcm_lore_categories (slug, nom, order_index) VALUES (?, 'Cat découverte', 999)`,
    [loreCat],
  );
  await execute(
    `INSERT IGNORE INTO gl_qcm_lore_questions
      (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, question,
       choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut)
     VALUES (?, ?, ?, 1, 'Quelle page ?', 'Bonne', 'Autre 1', 'Autre 2', '', '', 'A', 'actif')`,
    [loreCode, loreScope, loreCat],
  );
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, titre, texte, statut)
     VALUES (?, 'Page découverte', 'Texte.', 'actif')
     ON DUPLICATE KEY UPDATE statut = 'actif'`,
    [feuilletCode],
  );
  await execute(
    `INSERT IGNORE INTO gl_resource_question_links
      (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status)
     VALUES ('qcm_lore', 'feuillet', ?, ?, 1, 1, 'manual', 'approved')`,
    [feuilletCode, loreCode],
  );

  // Le visiteur ne joue que le lot d'essai (audit du 28/12/2026, D3) : la question du test en est.
  setGuestQuizPoolForTests([code]);

  const guest = await request(app).post('/api/gl/auth/guest').expect(200);
  guestToken = guest.body.authToken;
  guestId = String(guest.body.auth.userId);

  const admin = await createGlAdmin({ email: `gde.${stamp}@ecole.local`, role: 'admin' });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.settings.manage'],
    displayName: 'Admin découverte',
  });
  savedTtl = await getSettingValue('security.jwt_ttl_base_seconds', 5400);
});

after(async () => {
  setGuestQuizPoolForTests(null);
  glSettings.setGatingCacheForTests(null);
  glSettings.setGameplayCacheForTests(null);
  if (savedTtl != null) await setSetting('security.jwt_ttl_base_seconds', savedTtl);
  await execute("DELETE FROM gl_settings WHERE `key` = 'platform.guest_mode_enabled'");
  await execute('DELETE FROM gl_resource_question_links WHERE question_code IN (?, ?)', [
    code,
    loreCode,
  ]).catch(() => {});
  await execute('DELETE FROM gl_resource_gating_cooldowns WHERE resource_ref IN (?, ?)', [
    pageSlug,
    feuilletCode,
  ]).catch(() => {});
  if (savedGuestDisabled === undefined) delete process.env.GL_GUEST_MODE_DISABLED;
  else process.env.GL_GUEST_MODE_DISABLED = savedGuestDisabled;
});

// ---------------------------------------------------------------------------------------
// O2 — flux de validation fermé à l'invité de découverte
// ---------------------------------------------------------------------------------------

test('O2 : présentation avec contexte en invité → 401 LOGIN_REQUIRED (QCM et lore)', async () => {
  const qcm = await request(app)
    .get(`/api/gl/qcm/questions/${code}/present?resourceType=content_page&resourceRef=${pageSlug}`)
    .set(auth(guestToken))
    .expect(401);
  assert.equal(qcm.body.code, 'LOGIN_REQUIRED');
  // Ni « expiré » ni « token invalide » : le client ne vide pas la session de la visite.
  assert.doesNotMatch(qcm.body.error, /expir|token invalide/i);

  const lore = await request(app)
    .get(
      `/api/gl/lore/qcm/questions/${loreCode}/present?resourceType=feuillet&resourceRef=${feuilletCode}`,
    )
    .set(auth(guestToken))
    .expect(401);
  assert.equal(lore.body.code, 'LOGIN_REQUIRED');
});

test('O2 : sans contexte, l’invité garde le quiz libre', async () => {
  const present = await request(app)
    .get(`/api/gl/qcm/questions/${code}/present`)
    .set(auth(guestToken));
  // Question conditionnante (`any` = non stricte) : servie hors flux.
  assert.equal(present.status, 200, JSON.stringify(present.body));
  const choice = present.body.choices.find((c) => c.text === 'Autre 1');
  const res = await request(app)
    .post(`/api/gl/qcm/questions/${code}/answer`)
    .set(auth(guestToken))
    .send({ presentationToken: present.body.presentationToken, choiceId: choice.id })
    .expect(200);
  assert.equal(res.body.correct, false);
  assert.equal(res.body.cooldown, undefined);
});

test('O2 : réponse d’un invité avec contexte (jeton ou corps) → 401, rien d’écrit', async () => {
  const before = await cooldownRowsOfGuests();
  // Jeton gravé avec un contexte (émis avant le correctif, par exemple) : refus avant usage.
  const row = await queryOne('SELECT * FROM gl_qcm_questions WHERE question_code = ?', [code]);
  const presentation = presentQuestion(row, [], {
    resource: { type: 'content_page', ref: pageSlug },
  });
  const wrong = presentation.choices.find((c) => c.text === 'Autre 1');
  const withToken = await request(app)
    .post(`/api/gl/qcm/questions/${code}/answer`)
    .set(auth(guestToken))
    .send({ presentationToken: presentation.presentationToken, choiceId: wrong.id })
    .expect(401);
  assert.equal(withToken.body.code, 'LOGIN_REQUIRED');

  // Contexte dans le corps seulement (sévérité `advisory`).
  const free = await request(app)
    .get(`/api/gl/qcm/questions/${code}/present`)
    .set(auth(guestToken))
    .expect(200);
  const withBody = await request(app)
    .post(`/api/gl/qcm/questions/${code}/answer`)
    .set(auth(guestToken))
    .send({
      presentationToken: free.body.presentationToken,
      choiceId: free.body.choices.find((c) => c.text === 'Autre 1').id,
      resourceType: 'content_page',
      resourceRef: pageSlug,
    })
    .expect(401);
  assert.equal(withBody.body.code, 'LOGIN_REQUIRED');

  // Lore : même refus.
  const loreRow = await queryOne('SELECT * FROM gl_qcm_lore_questions WHERE question_code = ?', [
    loreCode,
  ]);
  const lorePresentation = presentQuestion(loreRow, [], {
    resource: { type: 'feuillet', ref: feuilletCode },
  });
  const loreWrong = lorePresentation.choices.find((c) => c.text === 'Autre 1');
  const lore = await request(app)
    .post(`/api/gl/lore/qcm/questions/${loreCode}/answer`)
    .set(auth(guestToken))
    .send({ presentationToken: lorePresentation.presentationToken, choiceId: loreWrong.id })
    .expect(401);
  assert.equal(lore.body.code, 'LOGIN_REQUIRED');

  assert.equal(await cooldownRowsOfGuests(), before);
  const ofGuest = await queryOne(
    "SELECT COUNT(*) AS c FROM gl_resource_gating_cooldowns WHERE reader_user_type = 'gl_guest' AND reader_user_id = ?",
    [guestId],
  );
  assert.equal(Number(ofGuest.c), 0);
});

test('O2 : le moteur ne tient pas un invité de découverte pour un lecteur (aucun verrou)', async () => {
  const glAuth = { userType: 'gl_guest', userId: guestId, permissions: ['gl.read'] };
  assert.equal(isGlDiscoveryGuest(glAuth), true);
  assert.equal(GATING_PRODUCTS.gl.resolveLearner({ glAuth }).ok, false);
  const cooldown = await registerGlCooldownOnWrongIfGating(
    { queryAll, queryOne, execute },
    {
      glAuth,
      resourceType: 'content_page',
      resourceRef: pageSlug,
      questionCode: code,
      isCorrect: false,
    },
  );
  assert.equal(cooldown, null);
  assert.equal(await cooldownRowsOfGuests(), 0);
  // Une tablette d'équipe et une projection restent des lecteurs (comportement inchangé).
  const tablette = { ...glAuth, teamSession: { gameId: 1, teamId: 1, jti: 'x' } };
  assert.equal(isGlDiscoveryGuest(tablette), false);
  assert.equal(GATING_PRODUCTS.gl.resolveLearner({ glAuth: tablette }).ok, true);
  assert.equal(isGlDiscoveryGuest({ ...glAuth, projection: { gameId: 1, jti: 'y' } }), false);
  assert.equal(isGlDiscoveryGuest({ userType: 'gl_player', userId: '3' }), false);
});

// ---------------------------------------------------------------------------------------
// O5 — réglage booléen strict
// ---------------------------------------------------------------------------------------

test('O5 : platform.guest_mode_enabled refuse une chaîne, accepte un booléen', async () => {
  for (const value of ['false', 'true', 0, 1, null]) {
    const res = await request(app)
      .put('/api/gl/admin/settings/platform.guest_mode_enabled')
      .set(auth(adminToken))
      .send({ value });
    assert.equal(res.status, 400, `valeur ${JSON.stringify(value)} : ${JSON.stringify(res.body)}`);
  }
  await request(app)
    .put('/api/gl/admin/settings/platform.guest_mode_enabled')
    .set(auth(adminToken))
    .send({ value: false })
    .expect(200);
  const config = await request(app).get('/api/gl/auth/config').expect(200);
  assert.equal(config.body.guestModeEnabled, false);
  await request(app).post('/api/gl/auth/guest').expect(403);
  await request(app)
    .put('/api/gl/admin/settings/platform.guest_mode_enabled')
    .set(auth(adminToken))
    .send({ value: true })
    .expect(200);
  await request(app).post('/api/gl/auth/guest').expect(200);
  const { GL_SETTINGS_REGISTRY } = glSettings;
  assert.equal(GL_SETTINGS_REGISTRY['platform.guest_mode_enabled'].type, 'boolean');
  assert.equal(GL_SETTINGS_REGISTRY['platform.guest_mode_enabled'].default, true);
});

// ---------------------------------------------------------------------------------------
// M1 — durée propre au jeton invité
// ---------------------------------------------------------------------------------------

test('M1 : le jeton invité vit deux heures au plus, même avec des sessions de 7 jours', async () => {
  await setSetting('security.jwt_ttl_base_seconds', 604800);
  const res = await request(app).post('/api/gl/auth/guest').expect(200);
  const claims = jwt.decode(res.body.authToken);
  const span = claims.exp - claims.iat;
  assert.ok(span > 0 && span <= 7200, `durée attendue ≤ 7200 s, obtenue ${span}`);
  assert.equal(res.body.expiresInSeconds, 7200);

  // Sessions de compte plus courtes que deux heures : le jeton invité ne les dépasse pas.
  await setSetting('security.jwt_ttl_base_seconds', 3600);
  const court = await request(app).post('/api/gl/auth/guest').expect(200);
  const c = jwt.decode(court.body.authToken);
  assert.ok(c.exp - c.iat <= 3600);
  assert.equal(court.body.expiresInSeconds, 3600);
  await setSetting('security.jwt_ttl_base_seconds', savedTtl);
});

// ---------------------------------------------------------------------------------------
// M6 — plafond d'émission à part des connexions
// ---------------------------------------------------------------------------------------

test('M6 : /api/gl/auth/guest a son propre limiteur, hors du plafond des connexions', () => {
  assert.ok(!listAuthRateLimitPaths().includes('/api/gl/auth/guest'));
  assert.ok(listAuthRateLimitPaths().includes('/api/gl/auth/login'));
  assert.equal(typeof rateLimit.glGuestIssueLimiter, 'function');
});
