'use strict';

/**
 * Logique pure de `routes/gl/auth.js` (O10) : parsing CSV en Set normalisé,
 * mapping rôle -> permissions, construction du payload public `auth`,
 * détection de configuration OAuth, autorisation d'email Google, normalisation
 * du mode OAuth, parsing booléen JSON permissif, construction d'URL de
 * redirection d'erreur OAuth, helpers de rôles staff (impersonation) et cible du
 * verrou anti-force-brute des connexions (`resolveGlLoginThrottleTarget`, B2).
 * Déplacement byte-identique depuis la route — aucune I/O directe, aucun accès
 * req/res/DB/bcrypt/JWT/cookies/process.env/crypto. Les fonctions OAuth pures
 * strictement identiques à ForetMap (`parseCsvLowercaseSet`,
 * `googleOauthConfigured`, `isGoogleEmailAllowed`) sont importées du module
 * partagé `../shared/oauthCommon` puis ré-exportées sous leurs noms actuels.
 */

// Fonctions OAuth pures partagées avec ForetMap (déplacement byte-identique).
const {
  parseCsvLowercaseSet,
  googleOauthConfigured,
  isGoogleEmailAllowed,
} = require('../shared/oauthCommon');
const { ACCOUNT_LOGIN_SCOPE, accountThrottleKey } = require('../loginThrottle');

// Permissions inscrites dans le JWT à l'ÉMISSION, pour le payload `auth` renvoyé au client.
//
// Depuis l'audit B6, elles ne font plus autorité : `requireGlAuth` / `requireGlPermission`
// recalculent les droits à chaque requête depuis le catalogue RBAC partagé
// (`lib/rbac.js` → `buildAuthzPayloadForRoleSlug`, cf. `lib/auth/glHydration.js`). Cette
// liste reste donc purement informative — l'alignement avec le catalogue est verrouillé par
// `tests/gl-permissions-catalog-alignment.test.js`.
//
// Le MJ n'a PAS `gl.settings.manage` (réservé à l'admin).
function getGlRolePermissions(roleSlug) {
  const role = String(roleSlug || '').toLowerCase();
  const staffBase = [
    'gl.read',
    'gl.content.manage',
    'gl.players.manage',
    'gl.game.manage',
    'gl.team.manage',
    'gl.event.emit',
    'gl.mascot.position',
  ];
  if (role === 'admin') {
    return [...staffBase, 'gl.settings.manage'];
  }
  if (role === 'mj') {
    return staffBase;
  }
  return ['gl.read', 'gl.action.request', 'gl.mascot.position'];
}

function exposeGlAuth(claims) {
  const auth = {
    product: 'gl',
    userType: claims.userType,
    userId: claims.userId,
    roleSlug: claims.roleSlug,
    displayName: claims.displayName || null,
    classId: claims.classId || null,
    teamId: claims.teamId || null,
    gameId: claims.gameId || null,
    permissions: claims.permissions || [],
    passwordMustReset: !!claims.passwordMustReset,
  };
  if (claims.impersonating && claims.actorUserType && claims.actorUserId != null) {
    auth.impersonating = true;
    auth.impersonatedBy = {
      userType: String(claims.actorUserType),
      userId: String(claims.actorUserId),
      roleSlug: String(claims.actorRoleSlug || ''),
    };
  }
  return auth;
}

function normalizeGlOAuthMode(value) {
  const raw = String(value || '').toLowerCase();
  if (raw === 'player') return 'player';
  if (raw === 'staff') return 'staff';
  return 'auto';
}

function parseBoolJsonSetting(rawValue, fallback = false) {
  try {
    if (rawValue == null) return fallback;
    return JSON.parse(String(rawValue)) === true;
  } catch (_) {
    return fallback;
  }
}

function buildGlOAuthFrontendErrorRedirect(frontendOrigin, code, mode) {
  const base = String(frontendOrigin || '').replace(/\/+$/, '');
  const modeParam =
    normalizeGlOAuthMode(mode) === 'player' ? '&oauth_mode=player' : '&oauth_mode=staff';
  return `${base}/#oauth_error=${encodeURIComponent(code)}${modeParam}`;
}

const GL_STAFF_IMPERSONATE_ROLE_SLUGS = new Set(['gl_admin', 'gl_mj']);

function canGlStaffImpersonate(auth) {
  if (!auth || auth.impersonating) return false;
  if (auth.userType !== 'gl_admin') return false;
  return GL_STAFF_IMPERSONATE_ROLE_SLUGS.has(String(auth.roleSlug || '').toLowerCase());
}

function glStaffRoleSlugToDbRole(roleSlug) {
  return String(roleSlug || '').toLowerCase() === 'gl_mj' ? 'mj' : 'admin';
}

function isGlStaffDbRole(role) {
  const normalized = String(role || '').toLowerCase();
  return normalized === 'admin' || normalized === 'mj';
}

/** Portée du verrou des connexions G&L quand aucun compte `users` unique n'est en jeu. */
const GL_LOGIN_THROTTLE_SCOPE = 'gl_login';

/**
 * Cible du verrou anti-force-brute d'une connexion G&L par mot de passe (B2, audit du
 * 20/12/2026) — même modèle que `/api/auth/login` (CDG-13) : le **compte** dont le mot de
 * passe sera essayé, pas l'identifiant saisi.
 *
 * Comptes en jeu : chaque joueur actif candidat (son compte `users` lié porte le mot de passe ;
 * un joueur sans compte lié n'a qu'un hachage G&L hérité → clé `gl_player:<id>`) et le compte
 * du repli staff (`resolveLoginAccountByIdentifier`).
 *
 * - **un seul compte `users`** → portée et clé de ForetMap (`login`, `user:<id>`) : un même
 *   compte n'a qu'un budget, quel que soit l'identifiant **et** le produit ;
 * - **un seul joueur sans compte lié** → `gl_login`, `gl_player:<id>` ;
 * - **aucun ou plusieurs** (identifiant partagé entre comptes, A6) → `gl_login` + identifiant
 *   saisi, que `loginThrottle` normalise (espaces, casse). Choisir l'un des comptes priverait
 *   les autres de connexion par cet identifiant ; les verrouiller tous ferait d'un identifiant
 *   ambigu un moyen de bloquer des tiers.
 *
 * @param {{ identifier: string, players?: Array<{ id: unknown, user_id?: unknown }>, staffAccount?: { id: unknown } | null }} input
 * @returns {{ scope: string, key: string }}
 */
function resolveGlLoginThrottleTarget({ identifier, players = [], staffAccount = null } = {}) {
  const keys = new Set();
  for (const player of players || []) {
    if (!player) continue;
    const userId = player.user_id;
    keys.add(
      userId != null && String(userId) !== ''
        ? accountThrottleKey(userId)
        : `gl_player:${player.id}`,
    );
  }
  if (staffAccount?.id != null && String(staffAccount.id) !== '') {
    keys.add(accountThrottleKey(staffAccount.id));
  }
  if (keys.size === 1) {
    const [key] = keys;
    return {
      scope: key.startsWith('user:') ? ACCOUNT_LOGIN_SCOPE : GL_LOGIN_THROTTLE_SCOPE,
      key,
    };
  }
  return { scope: GL_LOGIN_THROTTLE_SCOPE, key: identifier };
}

module.exports = {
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
};
