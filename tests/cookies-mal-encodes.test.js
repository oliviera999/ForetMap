'use strict';

/**
 * Cookie mal encodé (`%E0%A4%A`) sur les trois retours qui relisent un cookie : Google ForêtMap,
 * Google G&L, lancement LTI. Il compte comme absent, comme dans `lib/accessGate.js`, au lieu de
 * faire échouer la requête en 500 (F4, audit du 20/12/2026).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema } = require('../database');
const { setSetting, getSettingValue } = require('../lib/settings');
const { LTI_SETTING_KEYS } = require('../lib/lti/settingsRegistry');
const { startFakeLtiPlatform, applyLtiEnv } = require('./helpers/fakeLtiPlatform');

const MAL_ENCODE = '%E0%A4%A';
const ENV = {
  GOOGLE_OAUTH_CLIENT_ID: 'test-client-id',
  GOOGLE_OAUTH_CLIENT_SECRET: 'test-client-secret',
  GL_GOOGLE_OAUTH_CLIENT_ID: 'gl-test-client-id',
  GL_GOOGLE_OAUTH_CLIENT_SECRET: 'gl-test-client-secret',
};
const SETTINGS = { 'integration.google.enabled': true, [LTI_SETTING_KEYS.enabled]: true };
const savedEnv = {};
const savedSettings = {};
let platform;
let restoreLtiEnv;

before(async () => {
  await initSchema();
  for (const [key, value] of Object.entries(ENV)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }
  for (const [key, value] of Object.entries(SETTINGS)) {
    savedSettings[key] = await getSettingValue(key, undefined);
    await setSetting(key, value, {});
  }
  platform = await startFakeLtiPlatform();
  restoreLtiEnv = applyLtiEnv(platform.env);
});

after(async () => {
  if (restoreLtiEnv) restoreLtiEnv();
  if (platform) await platform.close();
  for (const key of Object.keys(ENV)) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  for (const key of Object.keys(SETTINGS)) {
    if (savedSettings[key] !== undefined) await setSetting(key, savedSettings[key], {});
  }
});

for (const [produit, chemin, prefixe] of [
  ['ForêtMap', '/api/auth/google/callback', 'foretmap_oauth'],
  ['G&L', '/api/gl/auth/google/callback', 'gl_oauth'],
]) {
  test(`retour Google ${produit} : un cookie d’état mal encodé renvoie à la connexion, sans 500`, async () => {
    const res = await request(app)
      .get(`${chemin}?state=abc&code=xyz`)
      .set('Cookie', [`${prefixe}_state=${MAL_ENCODE}`]);
    assert.equal(res.status, 302, JSON.stringify(res.body));
    assert.match(res.headers.location, /oauth_error=oauth_invalid_state/);
  });

  test(`retour Google ${produit} : un cookie de mode mal encodé n’empêche pas la suite`, async () => {
    const res = await request(app)
      .get(`${chemin}?state=abc`)
      .set('Cookie', [`${prefixe}_state=abc`, `${prefixe}_mode=${MAL_ENCODE}`]);
    assert.equal(res.status, 302, JSON.stringify(res.body));
    assert.match(res.headers.location, /oauth_error=oauth_missing_code/);
  });
}

test('lancement LTI : un cookie OIDC mal encodé est refusé en 401, sans 500', async () => {
  const res = await request(app)
    .post('/api/lti/launch')
    .set('Cookie', [`foretmap_lti_oidc=${MAL_ENCODE}`])
    .type('form')
    .send({ id_token: 'x', state: 'abc' });
  assert.equal(res.status, 401, JSON.stringify(res.body));
  assert.equal(res.body.error, 'État OIDC LTI invalide ou expiré');
});
