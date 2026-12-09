'use strict';

/**
 * Retour de la connexion Google vers le site externe buildiot : **aucun jeton dans l'URL**.
 * Le rappel pose un cookie httpOnly limité à `/api/buildiot/session` et renvoie vers
 * `#foretmap=connecte` ; le site obtient ensuite un jeton court par `POST /api/buildiot/session`.
 * Second facteur : jeton intermédiaire en cookie, code saisi sur le site
 * (`POST /api/buildiot/session/code`). Google est simulé par les crochets du routeur.
 */

require('./helpers/setup');
const crypto = require('node:crypto');
process.env.TOTP_ENCRYPTION_KEY =
  process.env.TOTP_ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');

const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app } = require('../server');
const authRouter = require('../routes/auth');
const { initSchema, execute, queryOne } = require('../database');
const { setSetting } = require('../lib/settings');
const { setAssignedRole, recomputeUserRole } = require('../lib/effectiveRole');
const totp = require('../lib/auth/totp');
const store = require('../lib/auth/totpStore');
const session = require('../lib/buildiot/session');
const { snapshotSetting, restoreSetting } = require('./helpers/settingsSnapshot');

const HOTE = 'foretmap.olution.test';
const ORIGINE = 'https://buildiot.olution.test';
const CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const ENV_KEYS = [
  'GOOGLE_OAUTH_CLIENT_ID',
  'GOOGLE_OAUTH_CLIENT_SECRET',
  'GOOGLE_OAUTH_REDIRECT_URI',
  'GOOGLE_OAUTH_ALLOWED_DOMAINS',
  'GOOGLE_OAUTH_ALLOWED_EMAILS',
  'FRONTEND_ORIGIN',
  'FRONTEND_ORIGINS',
  'FORETMAP_OAUTH_RETURN_ORIGINS',
];
const SETTING_KEYS = [
  'security.totp.enforcement',
  'integration.google.enabled',
  'ui.auth.allow_google_teacher',
  'ui.auth.allow_google_student',
  'ui.auth.allow_register',
];
const savedEnv = {};
const snapshots = [];
const created = [];

before(async () => {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  process.env.GOOGLE_OAUTH_CLIENT_ID = CLIENT_ID;
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-google-client-secret';
  process.env.GOOGLE_OAUTH_REDIRECT_URI = `https://${HOTE}/api/auth/google/callback`;
  process.env.GOOGLE_OAUTH_ALLOWED_DOMAINS = 'example.org';
  process.env.GOOGLE_OAUTH_ALLOWED_EMAILS = '';
  process.env.FRONTEND_ORIGIN = `https://${HOTE}`;
  process.env.FRONTEND_ORIGINS = `https://${HOTE},${ORIGINE}`;
  delete process.env.FORETMAP_OAUTH_RETURN_ORIGINS;
  await initSchema();
  for (const key of SETTING_KEYS) snapshots.push(await snapshotSetting(key));
  await setSetting('integration.google.enabled', true, {});
  await setSetting('ui.auth.allow_google_teacher', true, {});
  await setSetting('ui.auth.allow_google_student', true, {});
  await setSetting('ui.auth.allow_register', true, {});
  await setSetting('security.totp.enforcement', 'enroll', {});
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  for (const snap of snapshots) await restoreSetting(snap);
  authRouter.__setGoogleOAuthHooks();
  await execute("DELETE FROM users WHERE email LIKE 'bio.%@example.org'");
  if (created.length) {
    await execute(`DELETE FROM users WHERE id IN (${created.map(() => '?').join(', ')})`, created);
  }
});

afterEach(() => {
  authRouter.__setGoogleOAuthHooks();
});

async function creerCompte({ userType, roleSlug }) {
  const id = crypto.randomUUID();
  const stamp = crypto.randomUUID().slice(0, 8);
  const email = `bio.${stamp}@example.org`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, first_name, last_name, display_name, auth_provider, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'Alex', ?, ?, 'google', 1, NOW(), NOW())`,
    [id, userType, email, `bio_${stamp}`, stamp, `Alex ${stamp}`],
  );
  if (roleSlug) {
    const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
    await setAssignedRole(id, role.id);
  }
  await recomputeUserRole(id);
  created.push(id);
  return { id, email };
}

async function enroler(userId) {
  const current = totp.timeStep(Date.now());
  const started = await store.startEnrollment(userId);
  const confirmNow = (current - 1) * 30000 + 1000;
  const res = await store.confirmEnrollment(userId, totp.totpAt(started.secret, confirmNow), {
    nowMs: confirmNow,
  });
  assert.equal(res.ok, true);
  return { secret: started.secret, lastStep: current - 1 };
}

function codeFrais(enrole) {
  const step = Math.max(totp.timeStep(Date.now()) - 1, enrole.lastStep + 1);
  enrole.lastStep = step;
  return totp.hotp(enrole.secret, step);
}

/** Rappel Google simulé, parti de buildiot (cookie d'origine posé par `/google/start`). */
async function rappel({ email, origine = ORIGINE }) {
  authRouter.__setGoogleOAuthHooks({
    exchangeCode: async () => ({ id_token: 'id-token-buildiot' }),
    verifyIdToken: async () => ({
      aud: CLIENT_ID,
      iss: 'https://accounts.google.com',
      email_verified: true,
      email,
      hd: 'example.org',
      sub: `sub-${email}`,
      name: 'Alex Test',
    }),
  });
  const state = crypto.randomUUID();
  const res = await request(app)
    .get(`/api/auth/google/callback?state=${state}&code=code-buildiot`)
    .set('Host', HOTE)
    .set('Cookie', [
      `foretmap_oauth_state=${state}`,
      'foretmap_oauth_mode=student',
      `foretmap_oauth_origin=${encodeURIComponent(origine)}`,
    ])
    .expect(302);
  const cookies = [].concat(res.headers['set-cookie'] || []);
  const cookie = (name) => cookies.find((c) => c.startsWith(`${name}=`)) || null;
  return { location: String(res.headers.location || ''), cookie };
}

const paire = (setCookie) => String(setCookie).split(';')[0];

test('départ de buildiot : le cookie d’origine retient https://buildiot…', async () => {
  const res = await request(app)
    .get(`/api/auth/google/start?mode=student&return_origin=${encodeURIComponent(ORIGINE)}`)
    .set('Host', HOTE)
    .expect(302);
  const cookies = [].concat(res.headers['set-cookie'] || []).join('\n');
  assert.ok(cookies.includes(`foretmap_oauth_origin=${encodeURIComponent(ORIGINE)}`));
  assert.match(String(res.headers.location), /^https:\/\/accounts\.google\.com\//);
});

test('élève : retour sans jeton dans l’URL, cookie httpOnly, puis jeton court par l’API', async () => {
  const { email } = await creerCompte({ userType: 'student' });
  const { location, cookie } = await rappel({ email });
  assert.equal(location, `${ORIGINE}/#foretmap=connecte`);
  assert.ok(!location.includes('oauth='), 'pas de charge #oauth=');
  assert.ok(!/eyJ/.test(location), 'aucun JWT dans l’URL');
  const c = cookie(session.SESSION_COOKIE);
  assert.ok(c, 'cookie de session posé');
  assert.match(c, /HttpOnly/i);
  assert.match(c, /SameSite=Strict/i);
  assert.match(c, /Path=\/api\/buildiot\/session/);
  const ouvert = await request(app)
    .post('/api/buildiot/session')
    .set('Host', HOTE)
    .set('Origin', ORIGINE)
    .set('Cookie', paire(c))
    .expect(200);
  assert.equal(ouvert.body.connecte, true);
  assert.equal(ouvert.body.utilisateur.prenom, 'Alex');
  assert.equal(ouvert.body.utilisateur.enseignant, false);
  await request(app)
    .get('/api/buildiot/avancement/msp1/7')
    .set('Host', HOTE)
    .set('Authorization', `Bearer ${ouvert.body.jeton}`)
    .expect(200);
  const evt = await queryOne(
    "SELECT action FROM security_events WHERE action = 'auth.buildiot.session' ORDER BY id DESC LIMIT 1",
  );
  assert.equal(evt?.action, 'auth.buildiot.session');
});

test('enseignant non enrôlé : session directe, droit enseignant', async () => {
  const { email } = await creerCompte({ userType: 'teacher', roleSlug: 'prof' });
  const { location, cookie } = await rappel({ email });
  assert.equal(location, `${ORIGINE}/#foretmap=connecte`);
  const ouvert = await request(app)
    .post('/api/buildiot/session')
    .set('Host', HOTE)
    .set('Origin', ORIGINE)
    .set('Cookie', paire(cookie(session.SESSION_COOKIE)))
    .expect(200);
  assert.equal(ouvert.body.utilisateur.enseignant, true);
  await request(app)
    .get('/api/buildiot/cartes')
    .set('Host', HOTE)
    .set('Authorization', `Bearer ${ouvert.body.jeton}`)
    .expect(200);
});

test('enseignant enrôlé : code demandé sur le site, jeton intermédiaire en cookie seulement', async () => {
  const compte = await creerCompte({ userType: 'teacher', roleSlug: 'prof' });
  const enrole = await enroler(compte.id);
  const { location, cookie } = await rappel({ email: compte.email });
  assert.equal(location, `${ORIGINE}/#foretmap=code`);
  assert.equal(cookie(session.SESSION_COOKIE), null, 'pas de session avant le code');
  const mfa = cookie(session.MFA_COOKIE);
  assert.ok(mfa);
  assert.match(mfa, /HttpOnly/i);
  assert.match(mfa, /Path=\/api\/buildiot\/session\/code/);
  const faux = await request(app)
    .post('/api/buildiot/session/code')
    .set('Host', HOTE)
    .set('Origin', ORIGINE)
    .set('Cookie', paire(mfa))
    .send({ code: '000000' });
  assert.equal(faux.status, 401);
  const ok = await request(app)
    .post('/api/buildiot/session/code')
    .set('Host', HOTE)
    .set('Origin', ORIGINE)
    .set('Cookie', paire(mfa))
    .send({ code: codeFrais(enrole) })
    .expect(200);
  assert.equal(ok.body.connecte, true);
  assert.equal(ok.body.utilisateur.enseignant, true);
  const cookies = [].concat(ok.headers['set-cookie'] || []).join('\n');
  assert.ok(cookies.includes(`${session.SESSION_COOKIE}=`), 'session posée après le code');
  // Le jeton intermédiaire ne sert qu'une fois.
  await request(app)
    .post('/api/buildiot/session/code')
    .set('Host', HOTE)
    .set('Origin', ORIGINE)
    .set('Cookie', paire(mfa))
    .send({ code: codeFrais(enrole) })
    .expect(401);
  // Session marquée « second facteur validé » : la vue enseignant s'ouvre.
  await request(app)
    .get('/api/buildiot/cartes')
    .set('Host', HOTE)
    .set('Authorization', `Bearer ${ok.body.jeton}`)
    .expect(200);
});

test('refus Google (adresse hors domaine) : erreur dans le fragment, aucun cookie de session', async () => {
  const { location, cookie } = await rappel({ email: 'bio.dehors@ailleurs.test' });
  assert.match(location, new RegExp(`^${ORIGINE}/#oauth_error=`));
  assert.equal(cookie(session.SESSION_COOKIE), null);
});

test('retour vers ForêtMap lui-même : comportement habituel inchangé (#oauth=)', async () => {
  const { email } = await creerCompte({ userType: 'student' });
  const { location, cookie } = await rappel({ email, origine: `https://${HOTE}` });
  assert.match(location, new RegExp(`^https://${HOTE.replace(/\./g, '\\.')}/#oauth=`));
  assert.equal(cookie(session.SESSION_COOKIE), null);
});
