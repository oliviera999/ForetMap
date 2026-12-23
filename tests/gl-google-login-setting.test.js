'use strict';

// D6 (audit shared du 20/12/2026) : la connexion Google de G&L suit le réglage ForêtMap
// `integration.google.enabled`, et ses domaines par défaut viennent de la même source.

require('./helpers/setup');
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const { getSettingValue, setSetting, invalidateSettingsCache } = require('../lib/settings');
const { GOOGLE_ALLOWED_DOMAINS_DEFAULT } = require('../lib/authRouteHelpers');
const { setGoogleOAuthHooks } = require('../lib/googleOAuthShared');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');

const KEY = 'integration.google.enabled';
const CLIENT_ID = 'gl-test-client-id';
const ENV = {
  GL_GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
  GOOGLE_OAUTH_CLIENT_SECRET: 'gl-test-secret',
  GL_GOOGLE_OAUTH_ALLOWED_DOMAINS: undefined,
  GL_GOOGLE_OAUTH_ALLOWED_EMAILS: undefined,
  GOOGLE_OAUTH_ALLOWED_DOMAINS: undefined,
  GOOGLE_OAUTH_ALLOWED_EMAILS: undefined,
};
const savedEnv = {};
const stamp = Date.now();
let savedSetting;
let googleCalls = 0;
let email = '';

function setEnv(values) {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

const claims = () => ({
  email,
  email_verified: true,
  iss: 'https://accounts.google.com',
  aud: CLIENT_ID,
  sub: `sub-${email}`,
  name: 'Personne de test',
});

before(async () => {
  await initSchema();
  for (const key of Object.keys(ENV)) savedEnv[key] = process.env[key];
  setEnv(ENV);
  savedSetting = await getSettingValue(KEY, true);
  setGoogleOAuthHooks({
    exchangeCode: async () => {
      googleCalls += 1;
      return { id_token: 'jeton-factice' };
    },
    verifyIdToken: async () => {
      googleCalls += 1;
      return claims();
    },
  });
  const admin = await createGlAdmin({ email: `d6.admin.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe D6 ${stamp}`, adminId: admin.id });
  for (const [i, domain] of GOOGLE_ALLOWED_DOMAINS_DEFAULT.entries()) {
    await createGlPlayer({
      classId: cls.id,
      pseudo: `d6_${i}_${stamp}`,
      password: 'secret1234',
      email: `d6.${stamp}@${domain}`,
    });
  }
});

beforeEach(async () => {
  googleCalls = 0;
  email = `d6.${stamp}@${GOOGLE_ALLOWED_DOMAINS_DEFAULT[0]}`;
  await setSetting(KEY, true, {});
});

after(async () => {
  setGoogleOAuthHooks({});
  setEnv(savedEnv);
  await setSetting(KEY, savedSetting, {});
});

const postGoogle = (mode = 'player') =>
  request(app).post('/api/gl/auth/google').send({ idToken: 'jeton-factice', mode });
const callback = (mode = 'player') =>
  request(app)
    .get('/api/gl/auth/google/callback?state=abc&code=xyz')
    .set('Cookie', ['gl_oauth_state=abc', `gl_oauth_mode=${mode}`]);

test('réglage coupé : le bouton disparaît de l’écran de connexion (config)', async () => {
  await setSetting(KEY, false, {});
  const res = await request(app).get('/api/gl/auth/config').expect(200);
  assert.equal(res.body.allowGoogleStaff, false);
  assert.equal(res.body.allowGooglePlayer, false);
});

test('réglage coupé : le départ est refusé, comme dans ForêtMap', async () => {
  await setSetting(KEY, false, {});
  const res = await request(app).get('/api/gl/auth/google/start?mode=auto');
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'Connexion Google désactivée par l’administrateur');
  assert.equal(res.headers['set-cookie'], undefined, 'aucun cookie d’état posé');
});

test('réglage coupé pendant la connexion : le retour revient à l’écran sans session', async () => {
  await setSetting(KEY, false, {});
  const res = await callback();
  assert.equal(res.status, 302);
  assert.match(res.headers.location, /oauth_error=oauth_not_configured/);
  assert.doesNotMatch(res.headers.location, /#oauth=/);
  assert.equal(googleCalls, 0, 'Google n’est pas appelé');
  assert.match(res.headers['set-cookie'].join(';'), /gl_oauth_state=;/, 'cookies effacés');
});

test('réglage coupé : POST /google (jeton Google direct) est refusé aussi', async () => {
  await setSetting(KEY, false, {});
  const res = await postGoogle();
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'Connexion Google désactivée par l’administrateur');
  assert.equal(googleCalls, 0);
});

test('réglage jamais enregistré : Google reste ouvert (valeur par défaut)', async () => {
  await execute('DELETE FROM app_settings WHERE `key` = ?', [KEY]);
  invalidateSettingsCache();
  const config = await request(app).get('/api/gl/auth/config').expect(200);
  assert.equal(config.body.allowGooglePlayer, true);
  assert.equal(config.body.allowGoogleStaff, true);
  assert.equal((await request(app).get('/api/gl/auth/google/start')).status, 302);
  assert.equal((await postGoogle()).status, 200);
});

test('réglage ouvert : les domaines acceptés sont ceux de ForêtMap, sans changement', async () => {
  assert.deepEqual(GOOGLE_ALLOWED_DOMAINS_DEFAULT, ['pedagolyautey.org', 'lyceelyautey.org']);
  for (const domain of GOOGLE_ALLOWED_DOMAINS_DEFAULT) {
    email = `d6.${stamp}@${domain}`;
    assert.equal((await postGoogle()).status, 200, domain);
    assert.match((await callback()).headers.location, /#oauth=/, domain);
  }
  email = `d6.${stamp}@ailleurs.example`;
  assert.equal((await postGoogle()).status, 403);
  assert.match((await callback()).headers.location, /oauth_error=oauth_email_not_allowed/);
});

test('domaines : la variable propre à G&L prime, puis celle de ForêtMap', async () => {
  email = `d6.${stamp}@${GOOGLE_ALLOWED_DOMAINS_DEFAULT[0]}`;
  try {
    setEnv({ GOOGLE_OAUTH_ALLOWED_DOMAINS: 'autre.example' });
    assert.equal((await postGoogle()).status, 403);
    setEnv({ GL_GOOGLE_OAUTH_ALLOWED_DOMAINS: GOOGLE_ALLOWED_DOMAINS_DEFAULT[0] });
    assert.equal((await postGoogle()).status, 200);
  } finally {
    setEnv({
      GOOGLE_OAUTH_ALLOWED_DOMAINS: undefined,
      GL_GOOGLE_OAUTH_ALLOWED_DOMAINS: undefined,
    });
  }
});

test('le code du routeur G&L n’écrit plus aucun domaine en dur', () => {
  const source = require('node:fs').readFileSync(require.resolve('../routes/gl/auth.js'), 'utf8');
  for (const domain of GOOGLE_ALLOWED_DOMAINS_DEFAULT) assert.ok(!source.includes(domain), domain);
});
