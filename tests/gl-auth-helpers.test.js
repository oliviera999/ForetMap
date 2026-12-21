'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parseCsvLowercaseSet,
  getGlRolePermissions,
  exposeGlAuth,
  googleOauthConfigured,
  isGoogleEmailAllowed,
  normalizeGlOAuthMode,
  parseBoolJsonSetting,
  buildGlOAuthFrontendErrorRedirect,
  GL_STAFF_IMPERSONATE_ROLE_SLUGS,
  canGlStaffImpersonate,
  glStaffRoleSlugToDbRole,
  isGlStaffDbRole,
  GL_LOGIN_THROTTLE_SCOPE,
  resolveGlLoginThrottleTarget,
} = require('../lib/gl/authRouteHelpers');

test('parseCsvLowercaseSet: parse, trim, lowercase, filtre les vides', () => {
  const set = parseCsvLowercaseSet(' A , b,, C ');
  assert.ok(set instanceof Set);
  assert.deepEqual([...set], ['a', 'b', 'c']);
});

test('parseCsvLowercaseSet: valeur vide -> defaults normalisés', () => {
  const set = parseCsvLowercaseSet('', ['Foo.ORG', ' bar ', '']);
  assert.deepEqual([...set], ['foo.org', 'bar']);
  assert.deepEqual([...parseCsvLowercaseSet(null, [])], []);
});

test('getGlRolePermissions: admin -> permissions étendues avec gl.settings.manage', () => {
  const admin = getGlRolePermissions('admin');
  assert.ok(admin.includes('gl.settings.manage'));
  assert.ok(admin.includes('gl.read'));
});

test('getGlRolePermissions: mj -> permissions staff SANS gl.settings.manage (réservé admin)', () => {
  const mj = getGlRolePermissions('MJ');
  assert.ok(mj.includes('gl.read'));
  assert.ok(mj.includes('gl.content.manage'));
  assert.ok(mj.includes('gl.mascot.position'));
  // Isolement admin/mj : le MJ ne doit pas pouvoir gérer les réglages globaux GL.
  assert.equal(mj.includes('gl.settings.manage'), false);
});

test('getGlRolePermissions: autre rôle -> permissions joueur (avec gl.mascot.position)', () => {
  assert.deepEqual(getGlRolePermissions('player'), [
    'gl.read',
    'gl.action.request',
    'gl.mascot.position',
  ]);
  assert.deepEqual(getGlRolePermissions(null), [
    'gl.read',
    'gl.action.request',
    'gl.mascot.position',
  ]);
});

test('exposeGlAuth: payload public de base', () => {
  const auth = exposeGlAuth({
    userType: 'gl_player',
    userId: '7',
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
  });
  assert.equal(auth.product, 'gl');
  assert.equal(auth.userType, 'gl_player');
  assert.equal(auth.displayName, null);
  assert.equal(auth.passwordMustReset, false);
  assert.equal(auth.impersonating, undefined);
});

test('exposeGlAuth: ajoute impersonatedBy quand impersonating', () => {
  const auth = exposeGlAuth({
    userType: 'gl_player',
    userId: '7',
    roleSlug: 'gl_player',
    impersonating: true,
    actorUserType: 'gl_admin',
    actorUserId: 42,
    actorRoleSlug: 'gl_admin',
  });
  assert.equal(auth.impersonating, true);
  assert.deepEqual(auth.impersonatedBy, {
    userType: 'gl_admin',
    userId: '42',
    roleSlug: 'gl_admin',
  });
});

test('googleOauthConfigured: requiert clientId, clientSecret, redirectUri', () => {
  assert.equal(googleOauthConfigured({ clientId: 'a', clientSecret: 'b', redirectUri: 'c' }), true);
  assert.equal(googleOauthConfigured({ clientId: 'a', clientSecret: 'b' }), false);
  assert.equal(googleOauthConfigured(null), false);
});

test('isGoogleEmailAllowed: email explicitement autorisé', () => {
  const emails = new Set(['vip@example.com']);
  assert.equal(isGoogleEmailAllowed('vip@example.com', null, new Set(), emails), true);
});

test('isGoogleEmailAllowed: domaine autorisé', () => {
  const domains = new Set(['lyceelyautey.org']);
  assert.equal(isGoogleEmailAllowed('prof@lyceelyautey.org', null, domains, new Set()), true);
  assert.equal(isGoogleEmailAllowed('prof@other.org', null, domains, new Set()), false);
});

test('isGoogleEmailAllowed: hd doit correspondre au domaine autorisé', () => {
  const domains = new Set(['lyceelyautey.org']);
  assert.equal(
    isGoogleEmailAllowed('prof@lyceelyautey.org', 'lyceelyautey.org', domains, new Set()),
    true,
  );
  assert.equal(isGoogleEmailAllowed('', null, domains, new Set()), false);
});

test('normalizeGlOAuthMode: player/staff/auto', () => {
  assert.equal(normalizeGlOAuthMode('player'), 'player');
  assert.equal(normalizeGlOAuthMode('STAFF'), 'staff');
  assert.equal(normalizeGlOAuthMode('inconnu'), 'auto');
  assert.equal(normalizeGlOAuthMode(null), 'auto');
});

test('parseBoolJsonSetting: parse JSON booléen, fallback sinon', () => {
  assert.equal(parseBoolJsonSetting('true'), true);
  assert.equal(parseBoolJsonSetting('false'), false);
  assert.equal(parseBoolJsonSetting(null, true), true);
  assert.equal(parseBoolJsonSetting('pas-du-json', false), false);
  assert.equal(parseBoolJsonSetting('1'), false);
});

test("buildGlOAuthFrontendErrorRedirect: URL d'erreur avec mode", () => {
  assert.equal(
    buildGlOAuthFrontendErrorRedirect('https://gl.example.org/', 'oauth_invalid_state', 'player'),
    'https://gl.example.org/#oauth_error=oauth_invalid_state&oauth_mode=player',
  );
  assert.equal(
    buildGlOAuthFrontendErrorRedirect('https://gl.example.org', 'x', 'auto'),
    'https://gl.example.org/#oauth_error=x&oauth_mode=staff',
  );
});

test('canGlStaffImpersonate: gl_admin avec roleSlug autorisé', () => {
  assert.equal(canGlStaffImpersonate({ userType: 'gl_admin', roleSlug: 'gl_admin' }), true);
  assert.equal(canGlStaffImpersonate({ userType: 'gl_admin', roleSlug: 'gl_mj' }), true);
  assert.equal(canGlStaffImpersonate({ userType: 'gl_admin', roleSlug: 'autre' }), false);
  assert.equal(canGlStaffImpersonate({ userType: 'gl_player', roleSlug: 'gl_admin' }), false);
  assert.equal(
    canGlStaffImpersonate({ userType: 'gl_admin', roleSlug: 'gl_admin', impersonating: true }),
    false,
  );
  assert.equal(canGlStaffImpersonate(null), false);
});

test('GL_STAFF_IMPERSONATE_ROLE_SLUGS: contenu attendu', () => {
  assert.ok(GL_STAFF_IMPERSONATE_ROLE_SLUGS.has('gl_admin'));
  assert.ok(GL_STAFF_IMPERSONATE_ROLE_SLUGS.has('gl_mj'));
  assert.equal(GL_STAFF_IMPERSONATE_ROLE_SLUGS.size, 2);
});

test('glStaffRoleSlugToDbRole: gl_mj -> mj sinon admin', () => {
  assert.equal(glStaffRoleSlugToDbRole('gl_mj'), 'mj');
  assert.equal(glStaffRoleSlugToDbRole('GL_MJ'), 'mj');
  assert.equal(glStaffRoleSlugToDbRole('gl_admin'), 'admin');
  assert.equal(glStaffRoleSlugToDbRole(null), 'admin');
});

test('isGlStaffDbRole: admin/mj uniquement', () => {
  assert.equal(isGlStaffDbRole('admin'), true);
  assert.equal(isGlStaffDbRole('MJ'), true);
  assert.equal(isGlStaffDbRole('player'), false);
  assert.equal(isGlStaffDbRole(null), false);
});

test('resolveGlLoginThrottleTarget (B2) : un compte sans ambiguïté → budget du compte, partagé avec ForetMap', () => {
  // Repli staff seul (connexion MJ) : même portée et même clé que `/api/auth/login` (CDG-13).
  assert.deepEqual(
    resolveGlLoginThrottleTarget({ identifier: 'Prof', staffAccount: { id: 't-1' } }),
    { scope: 'login', key: 'user:t-1' },
  );
  // Un joueur dont le mot de passe vit sur son compte `users` lié.
  assert.deepEqual(
    resolveGlLoginThrottleTarget({ identifier: 'lea', players: [{ id: 7, user_id: 'u-7' }] }),
    { scope: 'login', key: 'user:u-7' },
  );
  // Le joueur et le repli staff désignent le même compte : pas d'ambiguïté.
  assert.deepEqual(
    resolveGlLoginThrottleTarget({
      identifier: 'lea@ecole.local',
      players: [{ id: 7, user_id: 'u-7' }],
      staffAccount: { id: 'u-7' },
    }),
    { scope: 'login', key: 'user:u-7' },
  );
  // Joueur sans compte lié (hachage G&L hérité seulement) : clé du joueur, portée G&L.
  assert.deepEqual(resolveGlLoginThrottleTarget({ identifier: 'lea', players: [{ id: 7 }] }), {
    scope: GL_LOGIN_THROTTLE_SCOPE,
    key: 'gl_player:7',
  });
});

test('resolveGlLoginThrottleTarget (B2) : aucun compte ou plusieurs → identifiant saisi, portée G&L', () => {
  assert.deepEqual(resolveGlLoginThrottleTarget({ identifier: 'Inconnu' }), {
    scope: GL_LOGIN_THROTTLE_SCOPE,
    key: 'Inconnu',
  });
  assert.deepEqual(
    resolveGlLoginThrottleTarget({
      identifier: 'lea',
      players: [
        { id: 7, user_id: 'u-7' },
        { id: 8, user_id: 'u-8' },
      ],
    }),
    { scope: GL_LOGIN_THROTTLE_SCOPE, key: 'lea' },
  );
  assert.deepEqual(
    resolveGlLoginThrottleTarget({
      identifier: 'lea',
      players: [{ id: 7, user_id: 'u-7' }],
      staffAccount: { id: 't-1' },
    }),
    { scope: GL_LOGIN_THROTTLE_SCOPE, key: 'lea' },
  );
});
