const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { queryOne, execute } = require('../../database');
const { signAuthToken, JWT_SECRET } = require('../../middleware/requireTeacher');
const { signJwtToken } = require('../../lib/auth/jwtPipeline');
const { getAuthJwtTtls } = require('../../lib/settings');
const { brandText } = require('../../lib/brand');
const { requireGlAuth, isMj } = require('../../middleware/requireGlAuth');
const { logAudit, logSecurityEvent } = require('../../lib/auditLog');
const { resolveGlStaffLogin, buildGlAdminClaims } = require('../../lib/glStaffAuth');
const { resolveGlPlayerLogin } = require('../../lib/glPlayerAuth');
const { getGlModulesSettings } = require('../../lib/glSettings');
const { parseBrandFromGlSettings } = require('../../lib/glBrand');
const { saveBase64ToDisk, deleteFile } = require('../../lib/uploads');
const {
  MAX_AVATAR_BYTES,
  normalizeEmail,
  normalizeOptionalString,
  detectAvatarExtension,
  validatePlayerProfileInput,
  validateStaffProfileInput,
} = require('../../lib/glProfile');
const { readCookie } = require('../../lib/readCookie');
const {
  GOOGLE_ALLOWED_DOMAINS_DEFAULT,
  GOOGLE_ALLOWED_EMAILS_DEFAULT,
} = require('../../lib/authRouteHelpers');
const { isGoogleLoginEnabled } = require('../../lib/auth/googleAuthService');
const {
  makeGoogleOAuthState,
  buildOAuthFrontendRedirect,
  exchangeGoogleCode,
  verifyGoogleIdToken,
} = require('../../lib/googleOAuthShared');
const { logRouteError } = require('../../lib/routeLog');
const {
  resolveOAuthPublicOrigin,
  resolveOAuthRedirectUriForCallback,
} = require('../../lib/oauthPublicUrl');
const logger = require('../../lib/logger');
const { truncateClientIp } = require('../../lib/rateLimit');
const { queuePasswordResetEmail } = require('../../lib/mailer');
const {
  EMAIL_RE,
  createPasswordResetToken,
  consumePasswordResetToken,
  peekPasswordResetTokenType,
  getPasswordMinLength,
  getPasswordMinLengthFor,
  makeResetUrl,
  forgotPasswordAllowed,
} = require('../../lib/passwordReset');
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
  resolveGlLoginThrottleTarget,
} = require('../../lib/gl/authRouteHelpers');

const asyncHandler = require('../../lib/asyncHandler');
const {
  findGlPlayerById,
  findGlPlayerCandidatesByIdentifier,
  findGlPlayerByEmail,
  isGlPlayerLoginActive,
  verifyGlPlayerPassword,
  setGlPlayerPassword,
  toGlPlayerProfile,
  isGlPseudoOtherAccountIdentifier,
} = require('../../lib/glPlayerIdentity');
const {
  syncForetmapUserForGlPlayer,
  upsertForetmapUserForGlPlayer,
} = require('../../lib/glGroupBridge');
const { deleteStudentById } = require('../../lib/studentDeletion');
const {
  getUserTokenEpoch,
  bumpUserTokenEpoch,
  resolveUserIdForGlClaims,
} = require('../../lib/auth/tokenEpoch');
const { loginThrottle, sendLoginThrottled } = require('../../lib/loginThrottle');
const { nowDbTimestamp } = require('../../lib/shared/isoTimestamp');
const { exportLimiter } = require('../../lib/rateLimit');
// Mode découverte : lu aussi à chaque requête d'un jeton invité (A11, lib/auth/glGuestValidity.js).
const { isGlGuestModeEnabled } = require('../../lib/glGuestMode');
const { getSettingValue } = require('../../lib/settings');
const { applyEmailChangeEffects } = require('../../lib/accounts/emailChange');
const { buildGlPlayerExport, sendExportArchive } = require('../../lib/accounts/personalDataExport');
const { resolveGlPlayerActiveMembership } = require('../../lib/glPlayerMembership');

const router = express.Router();

const GL_OAUTH_STATE_COOKIE = 'gl_oauth_state';
const GL_OAUTH_MODE_COOKIE = 'gl_oauth_mode';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

/**
 * Signe un jeton G&L.
 *
 * Époque de jeton du compte `users` porteur des secrets (joueur lié / enseignant du staff) :
 * un changement de mot de passe l'incrémente et invalide ce jeton à l'hydratation. `tokenEpoch`
 * fourni : repris tel quel (jeton rendu par « Quitter », A22 : époque du jeton d'origine, pas
 * celle du lien actuel).
 *
 * `notAfter` (secondes Unix, A22) : le jeton n'expire jamais après cette date —
 * `expiresIn = min(durée d'un jeton, notAfter − maintenant)`. Rend `null` s'il ne reste rien :
 * l'appelant répond 401. Une prise de contrôle ou son retour ne prolongent ainsi jamais la
 * session d'origine.
 *
 * @returns {Promise<string|null>}
 */
async function signGlToken(payload, { notAfter = null, tokenEpoch } = {}) {
  let epoch = tokenEpoch;
  if (epoch === undefined) {
    const epochUserId = await resolveUserIdForGlClaims(payload);
    epoch = epochUserId ? await getUserTokenEpoch(epochUserId) : 0;
  }
  const full = { ...payload, tokenEpoch: Number(epoch || 0), product: 'gl' };
  if (notAfter == null) return signAuthToken(full);
  const { baseSeconds } = await getAuthJwtTtls();
  // `exp` posé en absolu, à partir de la même lecture de l'horloge : avec `expiresIn`,
  // jsonwebtoken relit l'heure pour `iat` et, si une seconde tombe entre les deux lectures,
  // le jeton dépassait `notAfter` d'une seconde.
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = Math.min(Number(baseSeconds), Math.floor(Number(notAfter)) - now);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) return null;
  const sessionStartedAt = Number(payload?.sessionStartedAt) || now;
  return signJwtToken({ ...full, sessionStartedAt, iat: now, exp: now + expiresIn }, JWT_SECRET);
}

/** Il reste moins que cela au jeton de l'acteur : la prise de contrôle est refusée (A22). */
const IMPERSONATE_MIN_REMAINING_SECONDS = 60;
const SESSION_ENDING_ERROR =
  'Votre session se termine bientôt : reconnectez-vous avant de prendre le contrôle d’un compte.';

/** A24 : ligne staff sans lien — le lien ne se refait que par la connexion. */
function staffUnlinkedError() {
  return brandText(
    'Ce compte maître du jeu n’est rattaché à aucun compte {app} : reconnectez-vous pour le rattacher.',
    'Ce compte maître du jeu n’est rattaché à aucun compte enseignant : reconnectez-vous pour le rattacher.',
  );
}

const LINK_THROTTLE_SCOPE = 'gl_link_foretmap';
const LINK_IMPERSONATION_ERROR = 'Liaison indisponible pendant une prise de contrôle';
const ACCOUNT_IMPERSONATION_ERROR =
  'Pas de changement de profil ni de mot de passe en prise de contrôle';

// Même réglage et même message que ForêtMap (`integration.google.enabled`, D6 de l'audit du
// 20/12/2026) : couper Google dans ForêtMap le coupe aussi dans le jeu.
const GOOGLE_LOGIN_DISABLED_ERROR = 'Connexion Google désactivée par l’administrateur';
const GL_GOOGLE_CALLBACK_PATH = '/api/gl/auth/google/callback';
let glRedirectUriWarned = false;

function buildGoogleConfig(req) {
  const clientId =
    normalizeOptionalString(process.env.GL_GOOGLE_OAUTH_CLIENT_ID) ||
    normalizeOptionalString(process.env.GOOGLE_OAUTH_CLIENT_ID);
  const clientSecret = normalizeOptionalString(process.env.GOOGLE_OAUTH_CLIENT_SECRET);
  const { redirectUri, envIgnored } = resolveOAuthRedirectUriForCallback(req, {
    envRedirectUri: process.env.GL_GOOGLE_OAUTH_REDIRECT_URI,
    callbackPath: GL_GOOGLE_CALLBACK_PATH,
  });
  if (envIgnored && !glRedirectUriWarned) {
    glRedirectUriWarned = true;
    logger.warn(
      { envRedirectUri: envIgnored, redirectUri },
      'GL_GOOGLE_OAUTH_REDIRECT_URI ne pointe pas le rappel G&L (/api/gl/auth/google/callback) : valeur ignorée, URI dérivée de la requête — corriger le .env et la console Google',
    );
  }
  const frontendOrigin = resolveOAuthPublicOrigin(req, process.env.GL_FRONTEND_ORIGIN);
  const allowedDomains = parseCsvLowercaseSet(
    process.env.GL_GOOGLE_OAUTH_ALLOWED_DOMAINS || process.env.GOOGLE_OAUTH_ALLOWED_DOMAINS,
    GOOGLE_ALLOWED_DOMAINS_DEFAULT,
  );
  const allowedEmails = parseCsvLowercaseSet(
    process.env.GL_GOOGLE_OAUTH_ALLOWED_EMAILS || process.env.GOOGLE_OAUTH_ALLOWED_EMAILS,
    GOOGLE_ALLOWED_EMAILS_DEFAULT,
  );
  return { clientId, clientSecret, redirectUri, frontendOrigin, allowedDomains, allowedEmails };
}

const { resolveLoginAccountByIdentifier } = require('../../lib/identity');
const { comparePasswordConstantTime } = require('../../lib/auth/timingEqualizer');
const { readPasswordInput, passwordMatches } = require('../../lib/auth/passwordInput');

/**
 * Connexion staff par mot de passe (compte ForetMap). `account` : compte déjà résolu par
 * l'appelant (`resolveLoginAccountByIdentifier`, `null` compris) pour indexer le verrou ; à
 * défaut, résolu ici. Un échec porte `passwordVerified: true` quand le mot de passe était bon
 * (compte inactif, élève, compte non MJ) : comme côté ForetMap, ce refus ne compte pas dans le
 * budget d'échecs du compte (B2). `reason` : motif journalisé, jamais montré à la personne.
 */
async function attemptGlStaffPasswordLogin(
  identifier,
  password,
  { rejectStudent = false, account: resolvedAccount } = {},
) {
  const account =
    resolvedAccount !== undefined
      ? resolvedAccount
      : await resolveLoginAccountByIdentifier(identifier);
  // bcrypt s'exécute dans tous les cas (hachage factice si compte absent ou sans mot de
  // passe) : le temps de réponse ne trahit plus l'existence du compte (AC5, 2026-09-30).
  const passOk = await comparePasswordConstantTime(password, account?.password_hash);
  // Compte absent ou sans mot de passe (Google seul) : même message générique, sans dire que
  // le compte existe ni comment il se connecte (A15, audit G&L 30/11 ; même réponse que la
  // connexion ForetMap, `routes/auth.js`), sur `/login` comme sur `/staff/login`.
  const refused = { ok: false, status: 401, error: 'Identifiant ou mot de passe incorrect' };
  if (!account) return { ...refused, reason: 'account_not_found' };
  if (!account.password_hash) return { ...refused, reason: 'password_not_set' };
  if (!passOk) return { ...refused, reason: 'password_invalid' };
  // « Compte inactif » seulement avec le bon mot de passe, comme côté ForetMap (CDG-13).
  if (account.is_active != null && !Number(account.is_active)) {
    return {
      ok: false,
      passwordVerified: true,
      status: 401,
      error: 'Compte inactif',
      reason: 'account_inactive',
    };
  }

  const userType = String(account.user_type || '').toLowerCase();
  if (userType === 'student') {
    if (rejectStudent) {
      return {
        ok: false,
        passwordVerified: true,
        status: 403,
        error: 'Les comptes élèves ForetMap ne peuvent pas se connecter en tant que MJ.',
        reason: 'gl_staff_denied',
      };
    }
    return {
      ok: false,
      passwordVerified: true,
      status: 401,
      error: 'Identifiant ou mot de passe incorrect',
      reason: 'gl_staff_denied',
    };
  }
  if (userType !== 'teacher') {
    return {
      ok: false,
      passwordVerified: true,
      status: 403,
      error: 'Compte non autorisé pour la connexion MJ.',
      reason: 'gl_staff_denied',
    };
  }

  const loginKey = identifier.trim().toLowerCase();
  const pseudoKey = normalizeOptionalString(account.pseudo)?.toLowerCase() || null;
  const emailFromAccount = normalizeEmail(account.email);
  const emailFromLogin = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginKey) ? loginKey : null;
  const email = emailFromAccount || emailFromLogin;
  const displayName =
    normalizeOptionalString(account.display_name) ||
    normalizeOptionalString(account.pseudo) ||
    email ||
    identifier;
  const alternateLoginIdentifiers = [];
  if (pseudoKey && pseudoKey !== loginKey) alternateLoginIdentifiers.push(pseudoKey);
  const resolved = await resolveGlStaffLogin({
    email,
    displayName,
    googleSub: null,
    teacherId: account.id,
    loginIdentifier: loginKey,
    alternateLoginIdentifiers,
  });
  if (!resolved.ok) {
    return {
      ok: false,
      passwordVerified: true,
      status: resolved.status || 403,
      error: resolved.error,
      reason: 'gl_staff_denied',
    };
  }
  const session = await issueGlStaffSession(resolved.admin, resolved.glRole);
  return { ok: true, session, admin: resolved.admin };
}

const GL_STAFF_LOGIN = 'gl.auth.login.staff';
const GL_STAFF_GOOGLE_LOGIN = 'gl.auth.login.staff.oauth_google';

/**
 * Connexion du personnel au journal de sécurité, comme `auth.login` côté ForêtMap (D8). Ni
 * l'identifiant saisi ni l'adresse Google n'y figurent : un mot de passe tapé dans le mauvais
 * champ serait lisible (CDG-13), et le compte, quand il existe, est désigné par son id.
 * @param {object} req
 * @param {string} action
 * @param {{ account?: { id: string, user_type?: string }|null, admin?: object, reason?: string,
 *   payload?: object }} options `account` : compte ForêtMap visé ; `admin` : ligne `gl_admins`
 *   ouverte, posée seulement si la connexion a réussi
 */
async function logGlStaffLogin(req, action, { account, admin, reason, payload } = {}) {
  await logSecurityEvent(action, {
    req,
    actorUserType: admin ? 'gl_admin' : account?.user_type,
    actorUserId: admin ? String(admin.id) : account?.id,
    targetType: account?.user_type,
    targetId: account?.id,
    result: admin ? 'success' : 'failure',
    reason: admin ? null : reason,
    payload,
  });
}

/** `/login` est partagé avec les joueurs : seul un compte enseignant y relève du personnel. */
function isStaffAccount(account) {
  return String(account?.user_type || '').toLowerCase() === 'teacher';
}

async function isForetmapLinkEnabled() {
  const row = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'platform.allow_player_link_foretmap' LIMIT 1",
  );
  return parseBoolJsonSetting(row?.value_json, false);
}

/**
 * Durée de vie maximale d'un jeton invité de découverte : deux heures, et jamais plus qu'une
 * session de compte (`security.jwt_ttl_base_seconds`, 90 min par défaut). Sans cette borne,
 * allonger les sessions des comptes (jusqu'à 7 jours) allongeait aussi celle des jetons
 * créés sans compte (audit « Découvrir sans compte » du 14/12/2026, M1).
 */
const GL_GUEST_TOKEN_MAX_SECONDS = 2 * 60 * 60;

/**
 * Journal d'émission des jetons de découverte (audit du 14/12/2026, M6) : la première émission
 * puis une sur `GL_GUEST_ISSUE_LOG_EVERY`, avec le total depuis le démarrage — assez pour voir
 * un abus dans les journaux sans une ligne par visiteur. Aucune donnée personnelle (préfixe
 * d'adresse seulement).
 */
const GL_GUEST_ISSUE_LOG_EVERY = 25;
let glGuestIssuedSinceStart = 0;

function logGlGuestIssued(req, expiresInSeconds) {
  glGuestIssuedSinceStart += 1;
  if (glGuestIssuedSinceStart !== 1 && glGuestIssuedSinceStart % GL_GUEST_ISSUE_LOG_EVERY !== 0) {
    return;
  }
  logger.info(
    {
      msg: 'gl_guest_issued',
      requestId: req.requestId,
      issuedSinceStart: glGuestIssuedSinceStart,
      expiresInSeconds,
      clientIpTruncated: truncateClientIp(req.ip),
    },
    'Jeton invité de découverte G&L émis (échantillon)',
  );
}

async function issueGlGuestSession() {
  const claims = {
    userType: 'gl_guest',
    userId: `guest-${crypto.randomUUID()}`,
    roleSlug: 'gl_observateur',
    displayName: 'Visiteur',
    permissions: ['gl.read'],
  };
  const now = Math.floor(Date.now() / 1000);
  const notAfter = now + GL_GUEST_TOKEN_MAX_SECONDS;
  const token = await signGlToken(claims, { notAfter });
  const { baseSeconds } = await getAuthJwtTtls();
  const expiresInSeconds = Math.min(Number(baseSeconds) || 0, GL_GUEST_TOKEN_MAX_SECONDS);
  return { authToken: token, auth: exposeGlAuth(claims), expiresInSeconds };
}

async function issueGlPlayerSession(player, options = {}) {
  const preferredGameId = options.preferredGameId ?? null;
  // L'équipe portée par le jeton vient de l'appartenance par partie (`gl_team_members`),
  // jamais du pointeur global `gl_players.team_id` (cf. lib/glPlayerMembership.js).
  const membership = await resolveGlPlayerActiveMembership(player.id, { preferredGameId });
  const claims = {
    userType: 'gl_player',
    userId: String(player.id),
    roleSlug: 'gl_player',
    displayName: player.pseudo,
    classId: player.class_id ? Number(player.class_id) : null,
    teamId: membership?.teamId || null,
    gameId: membership?.gameId || null,
    passwordMustReset: !!Number(player.password_must_reset || 0),
    permissions: getGlRolePermissions('player'),
  };
  const token = await signGlToken(claims);
  return { authToken: token, auth: exposeGlAuth(claims) };
}

async function issueGlStaffSession(admin, glRole) {
  const baseClaims = buildGlAdminClaims(admin, glRole);
  const claims = {
    ...baseClaims,
    permissions: getGlRolePermissions(glRole === 'mj' ? 'mj' : 'admin'),
  };
  const token = await signGlToken(claims);
  return { authToken: token, auth: exposeGlAuth(claims) };
}

/**
 * Connexion Google du personnel au journal. En mode `auto`, une adresse sans compte enseignant
 * peut être celle d'un élève : rien n'est noté.
 */
async function logGlStaffGoogleLogin(req, { teacher, resolved, mode }) {
  if (!teacher && mode !== 'staff') return;
  await logGlStaffLogin(req, GL_STAFF_GOOGLE_LOGIN, {
    account: teacher,
    admin: resolved.ok ? resolved.admin : null,
    reason: teacher ? 'gl_staff_denied' : 'account_not_found',
  });
}

async function completeGlGoogleOAuth({ req, cfg, payload, mode }) {
  const email = normalizeEmail(payload?.email);
  const issuer = String(payload?.iss || '');
  const emailVerified =
    payload?.email_verified === true || String(payload?.email_verified) === 'true';
  const audience = String(payload?.aud || '');
  if (
    !email ||
    !emailVerified ||
    audience !== cfg.clientId ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(issuer)
  ) {
    return {
      errorRedirect: buildGlOAuthFrontendErrorRedirect(
        cfg.frontendOrigin,
        'oauth_claims_invalid',
        mode,
      ),
    };
  }
  if (!isGoogleEmailAllowed(email, payload?.hd, cfg.allowedDomains, cfg.allowedEmails)) {
    return {
      errorRedirect: buildGlOAuthFrontendErrorRedirect(
        cfg.frontendOrigin,
        'oauth_email_not_allowed',
        mode,
      ),
    };
  }

  const displayName = normalizeOptionalString(payload?.name) || email;
  const googleSub = normalizeOptionalString(payload?.sub);
  const oauthMode = normalizeGlOAuthMode(mode);

  if (oauthMode === 'player' || oauthMode === 'auto') {
    const resolved = await resolveGlPlayerLogin({ email, googleSub });
    if (resolved.ok) {
      const session = await issueGlPlayerSession(resolved.player);
      return {
        successRedirect: buildOAuthFrontendRedirect(cfg.frontendOrigin, {
          type: 'gl_player',
          token: session.authToken,
          auth: session.auth,
        }),
      };
    }
    if (oauthMode === 'player') {
      return {
        errorRedirect: buildGlOAuthFrontendErrorRedirect(
          cfg.frontendOrigin,
          'oauth_gl_player_denied',
          'player',
        ),
      };
    }
  }

  const teacher = await queryOne(
    "SELECT id, user_type FROM users WHERE user_type = 'teacher' AND LOWER(email)=LOWER(?) LIMIT 1",
    [email],
  );
  const resolved = await resolveGlStaffLogin({
    email,
    displayName,
    googleSub,
    teacherId: teacher?.id || null,
  });
  await logGlStaffGoogleLogin(req, { teacher, resolved, mode: oauthMode });
  if (!resolved.ok) {
    const code = oauthMode === 'auto' ? 'oauth_gl_login_denied' : 'oauth_gl_staff_denied';
    return {
      errorRedirect: buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, code, oauthMode),
    };
  }
  const session = await issueGlStaffSession(resolved.admin, resolved.glRole);
  return {
    successRedirect: buildOAuthFrontendRedirect(cfg.frontendOrigin, {
      type: 'gl_staff',
      token: session.authToken,
      auth: session.auth,
    }),
  };
}

/** GET /api/gl/auth/config — libellés écran connexion (public). */
router.get(
  '/config',
  asyncHandler(async (req, res) => {
    const titleRow = await queryOne(
      "SELECT value_json FROM gl_settings WHERE `key` = 'platform.title' LIMIT 1",
    );
    const subtitleRow = await queryOne(
      "SELECT value_json FROM gl_settings WHERE `key` = 'platform.subtitle' LIMIT 1",
    );
    const brandRow = await queryOne(
      "SELECT value_json FROM gl_settings WHERE `key` = 'platform.brand' LIMIT 1",
    );
    let title = 'Gnomes & Licornes';
    let subtitle = '';
    try {
      if (titleRow?.value_json) title = JSON.parse(titleRow.value_json);
    } catch (_) {
      /* noop */
    }
    try {
      if (subtitleRow?.value_json) subtitle = JSON.parse(subtitleRow.value_json);
    } catch (_) {
      /* noop */
    }
    const brand = parseBrandFromGlSettings([
      { key: 'platform.brand', value_json: brandRow?.value_json },
    ]);
    const clientId =
      normalizeOptionalString(process.env.GL_GOOGLE_OAUTH_CLIENT_ID) ||
      normalizeOptionalString(process.env.GOOGLE_OAUTH_CLIENT_ID);
    const modules = await getGlModulesSettings();
    const allowPlayerLinkForetmap = await isForetmapLinkEnabled();
    const guestModeEnabled = await isGlGuestModeEnabled();
    const externalAssetsMode = await getSettingValue('privacy.external_assets_mode', 'local');
    const clearLocalDataOnLogout = await getSettingValue(
      'privacy.clear_local_data_on_logout',
      true,
    );
    const googleReady = !!clientId && Boolean(await isGoogleLoginEnabled());
    const { getSocketIoRealtimePublicConfig } = require('../../lib/socketIoTransport');
    return res.json({
      title: String(title || 'Gnomes & Licornes'),
      subtitle: String(subtitle || ''),
      brand,
      allowGoogleStaff: googleReady,
      allowGooglePlayer: googleReady,
      allowPlayerLinkForetmap,
      guestModeEnabled,
      externalAssetsMode: externalAssetsMode === 'external' ? 'external' : 'local',
      clearLocalDataOnLogout: clearLocalDataOnLogout !== false,
      modules,
      realtime: getSocketIoRealtimePublicConfig(),
    });
  }),
);

/**
 * POST /api/gl/auth/guest — jeton invité de découverte, deux heures au plus (lecture gl.read
 * uniquement). Plafond par IP à part des connexions (`glGuestIssueLimiter`, server.js).
 */
router.post(
  '/guest',
  asyncHandler(async (req, res) => {
    try {
      const enabled = await isGlGuestModeEnabled();
      if (!enabled) {
        return res.status(403).json({ error: 'Mode découverte désactivé' });
      }
      const session = await issueGlGuestSession();
      logGlGuestIssued(req, session.expiresInSeconds);
      return res.json({
        ok: true,
        authToken: session.authToken,
        auth: session.auth,
        expiresInSeconds: session.expiresInSeconds,
      });
    } catch (err) {
      logRouteError(err, req, 'gl.auth.guest');
      return res.status(500).json({ error: 'Impossible d’ouvrir le mode découverte' });
    }
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const identifier =
      normalizeOptionalString(req.body?.identifier) || normalizeOptionalString(req.body?.pseudo);
    // Compat legacy: "pin" reste accepté pour les clients existants.
    const password = readPasswordInput(req.body?.password) || readPasswordInput(req.body?.pin);
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
    }

    // Le mot de passe du joueur vit sur son compte `users` lié (unification, migration 211) ;
    // `verifyGlPlayerPassword` adopte encore un hash GL hérité à sa première utilisation.
    // Plusieurs joueurs peuvent répondre au même identifiant (pseudo de jeu de l'un, e-mail
    // ou pseudo du compte lié d'un autre) : le mot de passe est essayé sur chacun (A6).
    const candidates = await findGlPlayerCandidatesByIdentifier(identifier);
    const activeCandidates = candidates.filter((p) => isGlPlayerLoginActive(p));
    // Anti-force-brute indexé sur le COMPTE quand l'identifiant n'en désigne qu'un (B2, audit
    // du 20/12/2026) : un seul budget d'échecs, quel que soit l'identifiant saisi, partagé avec
    // la connexion ForetMap. Résolu avant le contrôle, comme `/api/auth/login` (CDG-13).
    const staffAccount = await resolveLoginAccountByIdentifier(identifier);
    const throttle = resolveGlLoginThrottleTarget({
      identifier,
      players: activeCandidates,
      staffAccount,
    });
    const throttled = loginThrottle.check(throttle.scope, throttle.key);
    if (throttled.blocked) {
      if (isStaffAccount(staffAccount)) {
        await logGlStaffLogin(req, GL_STAFF_LOGIN, {
          account: staffAccount,
          reason: 'throttled',
          payload: { retry_after_seconds: throttled.retryAfterSeconds },
        });
      }
      return sendLoginThrottled(res, throttled);
    }

    if (candidates.length > 0 && activeCandidates.length === 0) {
      // Même coût qu'une vraie vérification : un joueur désactivé ne se devine pas (AC5).
      await comparePasswordConstantTime(password, null);
      loginThrottle.recordFailure(throttle.scope, throttle.key);
      return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect' });
    }
    for (const player of activeCandidates) {
      const verified = await verifyGlPlayerPassword(player, password);
      if (verified.ok) {
        loginThrottle.clear(throttle.scope, throttle.key);
        await touchGlPlayerLastSeen(player);
        if (verified.adoptedLegacy) {
          await logSecurityEvent('gl.auth.legacy_password_adopted', {
            req,
            actorUserType: 'gl_player',
            actorUserId: String(player.id),
            targetType: 'gl_player',
            targetId: String(player.id),
          });
        }
        return res.json(await issueGlPlayerSession(player));
      }
    }

    const staffOutcome = await attemptGlStaffPasswordLogin(identifier, password, {
      account: staffAccount,
    });
    if (isStaffAccount(staffAccount)) {
      await logGlStaffLogin(req, GL_STAFF_LOGIN, {
        account: staffAccount,
        admin: staffOutcome.admin,
        reason: staffOutcome.reason,
        payload: { via: 'identifier' },
      });
    }
    if (staffOutcome.ok) {
      loginThrottle.clear(throttle.scope, throttle.key);
      return res.json(staffOutcome.session);
    }
    // Bon mot de passe mais connexion refusée (élève sans joueur, compte inactif…) : pas un
    // échec de devinette, il ne consomme pas le budget du compte (comme côté ForetMap).
    if (!staffOutcome.passwordVerified) loginThrottle.recordFailure(throttle.scope, throttle.key);
    if (candidates.length > 0) {
      return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect' });
    }
    return res.status(staffOutcome.status || 401).json({ error: staffOutcome.error });
  }),
);

async function touchGlPlayerLastSeen(player) {
  await execute('UPDATE gl_players SET last_seen = NOW(), updated_at = NOW() WHERE id = ?', [
    player.id,
  ]);
  if (player.user_id) {
    await execute('UPDATE users SET last_seen = ?, updated_at = NOW() WHERE id = ?', [
      nowDbTimestamp(),
      player.user_id,
    ]);
  }
  try {
    const { recordAuthenticatedTouch } = require('../../lib/userTracking');
    void recordAuthenticatedTouch({
      product: 'gl',
      userType: 'gl_player',
      userId: String(player.id),
      action: 'login',
    });
  } catch (_) {
    /* ignore */
  }
}

const FORGOT_PASSWORD_NEUTRAL_MESSAGE =
  'Si un compte existe, un email de réinitialisation a été envoyé.';

async function findTeacherForGlPasswordReset(email) {
  let teacher = await queryOne(
    "SELECT id, email, is_active FROM users WHERE user_type = 'teacher' AND LOWER(email) = LOWER(?) LIMIT 1",
    [email],
  );
  if (teacher) return teacher;
  const glAdmin = await queryOne(
    'SELECT foretmap_user_id FROM gl_admins WHERE LOWER(email) = LOWER(?) LIMIT 1',
    [email],
  );
  if (!glAdmin?.foretmap_user_id) return null;
  return queryOne(
    "SELECT id, email, is_active FROM users WHERE user_type = 'teacher' AND id = ? LIMIT 1",
    [String(glAdmin.foretmap_user_id)],
  );
}

/** POST /api/gl/auth/forgot-password — email de réinitialisation joueur GL ou MJ/Admin (réponse neutre). */
router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email ?? req.body?.mail);
    if (!email || !EMAIL_RE.test(email)) {
      return res.json({ ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE });
    }

    // Plafond par adresse visée (CDG-52) : réponse neutre, sans envoi, au-delà de la fenêtre.
    if (!forgotPasswordAllowed(email)) {
      return res.json({ ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE });
    }

    const player = await findGlPlayerByEmail(email);
    if (
      player &&
      isGlPlayerLoginActive(player) &&
      (player.user_password_hash || player.legacy_password_hash)
    ) {
      const token = await createPasswordResetToken('gl_player', player.id);
      const displayName =
        normalizeOptionalString(player.pseudo) ||
        `${player.first_name || ''} ${player.last_name || ''}`.trim() ||
        'Joueur';
      // Sans attendre le SMTP : la durée de réponse ne trahit pas l'existence du compte (AC5).
      queuePasswordResetEmail(
        {
          to: player.email,
          displayName,
          resetUrl: makeResetUrl('gl_player', token, { product: 'gl' }, req),
          roleLabel: 'Gnomes & Licornes (joueur)',
        },
        { requestId: req.requestId, userType: 'gl_player' },
      );
    }

    const teacher = await findTeacherForGlPasswordReset(email);
    if (teacher && Number(teacher.is_active)) {
      const token = await createPasswordResetToken('teacher', teacher.id);
      queuePasswordResetEmail(
        {
          to: teacher.email || email,
          displayName: 'MJ / Admin',
          resetUrl: makeResetUrl('teacher', token, { product: 'gl' }, req),
          roleLabel: 'Gnomes & Licornes (MJ/Admin)',
        },
        { requestId: req.requestId, userType: 'teacher' },
      );
    }

    return res.json({ ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE });
  }),
);

/** POST /api/gl/auth/reset-password — consomme un token émis pour gl_player ou teacher. */
router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const token = normalizeOptionalString(req.body?.token);
    const password = req.body?.password;
    // Un mot de passe qui n'est pas une chaîne (`{"password":12345678}`) passait le contrôle de
    // longueur, puis devenait le mot de passe d'un joueur ou faisait lever bcrypt (500) une fois
    // le jeton consommé : il vaut « absent », comme côté ForetMap (A9 ; B1, audit du 20/12/2026).
    if (!token || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Token et nouveau mot de passe requis' });
    }
    const minPasswordLen = await getPasswordMinLength();
    if (password.length < minPasswordLen) {
      return res
        .status(400)
        .json({ error: `Mot de passe trop court (min ${minPasswordLen} caractères)` });
    }

    // G7 : un token enseignant impose le plancher ForetMap (même `users.password_hash`), jamais
    // inférieur à celui des comptes à privilèges. Il se vérifie AVANT de consommer le jeton —
    // un mot de passe refusé ne doit pas griller le lien (B1) — d'où la lecture du type sans
    // consommation : le plancher joueur, plus bas, reste celui des liens joueur.
    const tokenType = await peekPasswordResetTokenType(token, ['gl_player', 'teacher']);
    if (tokenType === 'teacher') {
      const staffMinLen = await getPasswordMinLengthFor('teacher');
      if (password.length < staffMinLen) {
        return res
          .status(400)
          .json({ error: `Mot de passe trop court (min ${staffMinLen} caractères)` });
      }
    }

    const playerId = await consumePasswordResetToken('gl_player', token);
    if (playerId) {
      await setGlPlayerPassword(playerId, { password, mustReset: false });
      await logSecurityEvent('gl.auth.password_reset.confirm.player', {
        req,
        actorUserType: 'gl_player',
        actorUserId: String(playerId),
        targetType: 'gl_player',
        targetId: String(playerId),
      });
      return res.json({ ok: true });
    }

    const teacherId = await consumePasswordResetToken('teacher', token);
    if (teacherId) {
      // Même écriture que `/api/auth/teacher/reset-password` : `password_must_reset` retombe
      // (A10) et l'événement est journalisé.
      const passwordHash = await bcrypt.hash(password, 10);
      await execute(
        "UPDATE users SET password_hash = ?, password_must_reset = 0, updated_at = NOW() WHERE id = ? AND user_type = 'teacher'",
        [passwordHash, teacherId],
      );
      await bumpUserTokenEpoch(teacherId);
      await logSecurityEvent('gl.auth.password_reset.confirm.teacher', {
        req,
        actorUserType: 'teacher',
        actorUserId: String(teacherId),
        targetType: 'teacher',
        targetId: String(teacherId),
      });
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: 'Token invalide ou expiré' });
  }),
);

/** POST /api/gl/auth/staff/login — identifiant + mot de passe (compte ForetMap enseignant / admin). */
router.post(
  '/staff/login',
  asyncHandler(async (req, res) => {
    const identifier = normalizeOptionalString(req.body?.identifier);
    const password = readPasswordInput(req.body?.password);
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
    }

    // Verrou du COMPTE ForetMap vérifié (B2, audit du 20/12/2026) : même portée et même clé
    // que `/api/auth/login` (CDG-13) — alterner pseudo, e-mail, casse ou produit ne multiplie
    // plus le budget d'échecs d'un enseignant.
    const account = await resolveLoginAccountByIdentifier(identifier);
    const throttle = resolveGlLoginThrottleTarget({ identifier, staffAccount: account });
    const throttled = loginThrottle.check(throttle.scope, throttle.key);
    if (throttled.blocked) {
      await logGlStaffLogin(req, GL_STAFF_LOGIN, {
        account,
        reason: 'throttled',
        payload: { retry_after_seconds: throttled.retryAfterSeconds },
      });
      return sendLoginThrottled(res, throttled);
    }

    const staffOutcome = await attemptGlStaffPasswordLogin(identifier, password, {
      rejectStudent: true,
      account,
    });
    await logGlStaffLogin(req, GL_STAFF_LOGIN, {
      account,
      admin: staffOutcome.admin,
      reason: staffOutcome.reason,
      payload: { via: 'identifier' },
    });
    if (staffOutcome.ok) {
      loginThrottle.clear(throttle.scope, throttle.key);
      return res.json(staffOutcome.session);
    }
    // Un refus avec le bon mot de passe (élève, compte inactif, sans droits MJ) ne compte pas :
    // il verrouillerait aussi la connexion ForetMap du compte, sans rien protéger.
    if (!staffOutcome.passwordVerified) loginThrottle.recordFailure(throttle.scope, throttle.key);
    return res.status(staffOutcome.status || 401).json({ error: staffOutcome.error });
  }),
);

/** POST /api/gl/auth/google — ID token (compatibilité API / tests). Body : `{ idToken, mode?: 'player'|'staff' }`. */
router.post(
  '/google',
  asyncHandler(async (req, res) => {
    if (!(await isGoogleLoginEnabled())) {
      return res.status(403).json({ error: GOOGLE_LOGIN_DISABLED_ERROR });
    }
    try {
      const idToken = normalizeOptionalString(req.body?.idToken);
      if (!idToken) return res.status(400).json({ error: 'idToken requis' });
      const cfg = buildGoogleConfig(req);
      if (!cfg.clientId) return res.status(503).json({ error: 'OAuth Google GL non configuré' });

      const payload = await verifyGoogleIdToken({ idToken, audience: cfg.clientId });
      const email = normalizeEmail(payload?.email);
      const emailVerified =
        payload?.email_verified === true || String(payload?.email_verified) === 'true';
      if (
        !email ||
        !emailVerified ||
        !isGoogleEmailAllowed(email, payload?.hd, cfg.allowedDomains, cfg.allowedEmails)
      ) {
        return res
          .status(403)
          .json({ error: 'Adresse Google non autorisée pour Gnomes & Licornes' });
      }

      const mode = normalizeGlOAuthMode(req.body?.mode);
      const googleSub = normalizeOptionalString(payload?.sub);

      if (mode === 'player' || mode === 'auto') {
        const resolved = await resolveGlPlayerLogin({ email, googleSub });
        if (resolved.ok) {
          return res.json(await issueGlPlayerSession(resolved.player));
        }
        if (mode === 'player') {
          return res.status(resolved.status || 403).json({ error: resolved.error });
        }
      }

      const displayName = normalizeOptionalString(payload?.name) || email;
      const teacher = await queryOne(
        "SELECT id, user_type FROM users WHERE user_type = 'teacher' AND LOWER(email)=LOWER(?) LIMIT 1",
        [email],
      );
      const resolved = await resolveGlStaffLogin({
        email,
        displayName,
        googleSub,
        teacherId: teacher?.id || null,
      });
      await logGlStaffGoogleLogin(req, { teacher, resolved, mode });
      if (!resolved.ok) {
        return res.status(resolved.status || 403).json({ error: resolved.error });
      }
      return res.json(await issueGlStaffSession(resolved.admin, resolved.glRole));
    } catch (_) {
      return res.status(401).json({ error: 'Connexion Google impossible' });
    }
  }),
);

/** GET /api/gl/auth/google/start?mode=player|staff — redirection OAuth (comme ForetMap). */
router.get(
  '/google/start',
  asyncHandler(async (req, res) => {
    if (!(await isGoogleLoginEnabled())) {
      return res.status(403).json({ error: GOOGLE_LOGIN_DISABLED_ERROR });
    }
    const cfg = buildGoogleConfig(req);
    if (!googleOauthConfigured(cfg)) {
      return res.status(503).json({ error: 'OAuth Google non configuré' });
    }
    const mode = normalizeGlOAuthMode(req.query?.mode);
    const state = makeGoogleOAuthState();
    const cookieSecure = process.env.NODE_ENV === 'production';
    res.cookie(GL_OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: cookieSecure,
      maxAge: OAUTH_STATE_TTL_MS,
      path: '/api/gl/auth/google',
    });
    res.cookie(GL_OAUTH_MODE_COOKIE, mode, {
      httpOnly: true,
      sameSite: 'lax',
      secure: cookieSecure,
      maxAge: OAUTH_STATE_TTL_MS,
      path: '/api/gl/auth/google',
    });
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      include_granted_scopes: 'true',
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }),
);

/** GET /api/gl/auth/google/callback — retour OAuth vers gl.html#oauth=… */
router.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    const cfg = buildGoogleConfig(req);
    const stateCookie = readCookie(req, GL_OAUTH_STATE_COOKIE);
    const mode = normalizeGlOAuthMode(readCookie(req, GL_OAUTH_MODE_COOKIE));
    res.clearCookie(GL_OAUTH_STATE_COOKIE, { path: '/api/gl/auth/google' });
    res.clearCookie(GL_OAUTH_MODE_COOKIE, { path: '/api/gl/auth/google' });

    // Coupée pendant que la personne était chez Google : retour à l'écran, aucune session.
    if (!(await isGoogleLoginEnabled()) || !googleOauthConfigured(cfg)) {
      return res.redirect(
        buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_not_configured', mode),
      );
    }
    if (normalizeOptionalString(req.query?.error)) {
      return res.redirect(
        buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_google_refused', mode),
      );
    }
    const state = normalizeOptionalString(req.query?.state);
    if (!state || !stateCookie || state !== stateCookie) {
      return res.redirect(
        buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_invalid_state', mode),
      );
    }
    const code = normalizeOptionalString(req.query?.code);
    if (!code) {
      return res.redirect(
        buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_missing_code', mode),
      );
    }

    try {
      const tokenData = await exchangeGoogleCode({
        code,
        clientId: cfg.clientId,
        clientSecret: cfg.clientSecret,
        redirectUri: cfg.redirectUri,
      });
      const idToken = normalizeOptionalString(tokenData?.id_token);
      if (!idToken) {
        return res.redirect(
          buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_missing_id_token', mode),
        );
      }
      const payload = await verifyGoogleIdToken({ idToken, audience: cfg.clientId });
      const outcome = await completeGlGoogleOAuth({ req, cfg, payload, mode });
      if (outcome.errorRedirect) {
        return res.redirect(outcome.errorRedirect);
      }
      return res.redirect(outcome.successRedirect);
    } catch (err) {
      logRouteError(err, req, 'GET /api/gl/auth/google/callback');
      return res.redirect(
        buildGlOAuthFrontendErrorRedirect(cfg.frontendOrigin, 'oauth_server_error', mode),
      );
    }
  }),
);

router.get(
  '/me',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (req.glAuth.userType === 'gl_player') {
      const playerRow = await findGlPlayerById(req.glAuth.userId);
      // Équipe = appartenance par partie (partie du jeton en priorité), pas le pointeur global.
      const membership = playerRow
        ? await resolveGlPlayerActiveMembership(playerRow.id, {
            preferredGameId: req.glAuth.gameId,
            preferredTeamId: req.glAuth.teamId,
          })
        : null;
      const names = playerRow
        ? await queryOne(
            `SELECT c.name AS class_name, t.name AS team_name
               FROM gl_players p
          LEFT JOIN gl_classes c ON c.id = p.class_id
          LEFT JOIN gl_teams t ON t.id = ?
              WHERE p.id = ? LIMIT 1`,
            [membership?.teamId ?? null, playerRow.id],
          )
        : null;
      const player = playerRow
        ? {
            ...toGlPlayerProfile(playerRow),
            team_id: membership?.teamId ?? null,
            class_name: names?.class_name || null,
            team_name: names?.team_name || null,
          }
        : null;
      // Depuis l'unification, tout joueur a un compte ForetMap ; « lié » signifie ici que ce
      // compte est un VRAI compte élève (inscrit ou importé côté ForetMap), pas le miroir
      // créé par le jeu. C'est ce que le panneau « Liaison ForetMap » du profil affiche.
      let linkedForetmapStudent = null;
      if (playerRow?.user_id && playerRow.user_auth_provider !== 'gl_bridge') {
        linkedForetmapStudent = {
          id: String(playerRow.user_id),
          pseudo: playerRow.user_pseudo || null,
          email: playerRow.email || null,
        };
      }
      const refreshedAuth = exposeGlAuth({
        ...req.glAuth,
        userType: 'gl_player',
        userId: req.glAuth.userId,
        roleSlug: req.glAuth.roleSlug || 'gl_player',
        displayName: req.glAuth.displayName || player?.pseudo,
        classId: player?.class_id != null ? Number(player.class_id) : req.glAuth.classId,
        teamId: membership?.teamId || req.glAuth.teamId || null,
        gameId: membership?.gameId || req.glAuth.gameId || null,
        permissions: Array.isArray(req.glAuth.permissions)
          ? req.glAuth.permissions
          : getGlRolePermissions('player'),
        passwordMustReset:
          player?.password_must_reset != null
            ? !!Number(player.password_must_reset)
            : req.glAuth.passwordMustReset,
        impersonating: req.glAuth.impersonating,
        actorUserType: req.glAuth.impersonatedBy?.userType,
        actorUserId: req.glAuth.impersonatedBy?.userId,
        actorRoleSlug: req.glAuth.impersonatedBy?.roleSlug,
      });
      return res.json({
        auth: refreshedAuth,
        profile: player
          ? {
              ...player,
              activeGameId: membership?.gameId || null,
              team_id: membership?.teamId || null,
              linkedForetmapStudent: linkedForetmapStudent || null,
            }
          : null,
      });
    }
    const admin = await queryOne(
      `SELECT id, email, display_name, role, description, avatar_path, foretmap_user_id
       FROM gl_admins
      WHERE id = ?
      LIMIT 1`,
      [req.glAuth.userId],
    );
    let linkedForetmapUser = null;
    if (admin?.foretmap_user_id) {
      linkedForetmapUser = await queryOne(
        `SELECT id, user_type, pseudo, email, display_name
         FROM users
        WHERE id = ?
        LIMIT 1`,
        [admin.foretmap_user_id],
      );
    }
    return res.json({
      auth: req.glAuth,
      profile: admin ? { ...admin, linkedForetmapUser: linkedForetmapUser || null } : null,
    });
  }),
);

router.post(
  '/admin/impersonate',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (!canGlStaffImpersonate(req.glAuth)) {
      return res.status(403).json({ error: 'Action réservée au staff GL (MJ ou administrateur)' });
    }
    if (req.glAuth.impersonating) {
      return res.status(400).json({ error: 'Quittez d’abord la prise de contrôle en cours' });
    }

    const targetUserType = String(req.body?.userType || '')
      .trim()
      .toLowerCase();
    const targetUserId = String(req.body?.userId || '').trim();
    const rawGameId = req.body?.gameId;
    const preferredGameId = rawGameId == null || rawGameId === '' ? null : Number(rawGameId);
    if (targetUserType !== 'gl_player') {
      return res.status(400).json({ error: 'Type utilisateur invalide (gl_player uniquement)' });
    }
    if (!targetUserId) {
      return res.status(400).json({ error: 'Identifiant utilisateur requis' });
    }
    if (
      targetUserType ===
        String(req.glAuth.userType || '')
          .trim()
          .toLowerCase() &&
      targetUserId === String(req.glAuth.userId)
    ) {
      return res
        .status(400)
        .json({ error: 'Impossible de prendre le contrôle de votre propre compte' });
    }

    const actorRoleSlug = String(req.glAuth.roleSlug || 'gl_admin').toLowerCase();

    // A22 : le jeton de prise de contrôle n'expire pas après celui de l'acteur.
    const actorSession = req.glAuth.session || {};
    const actorExp = Number(actorSession.exp) || null;
    if (!actorExp || actorExp - Math.floor(Date.now() / 1000) < IMPERSONATE_MIN_REMAINING_SECONDS) {
      return res.status(401).json({ error: SESSION_ENDING_ERROR });
    }

    const actorAdmin = await queryOne(
      `SELECT id, email, display_name, role, is_active, foretmap_user_id
       FROM gl_admins
      WHERE id = ?
      LIMIT 1`,
      [req.glAuth.userId],
    );
    if (!actorAdmin || !Number(actorAdmin.is_active) || !isGlStaffDbRole(actorAdmin.role)) {
      return res.status(403).json({ error: 'Compte staff GL invalide ou inactif' });
    }

    const player = await findGlPlayerById(targetUserId);
    if (!player || !isGlPlayerLoginActive(player)) {
      return res.status(404).json({ error: 'Joueur introuvable ou inactif' });
    }

    const playerSession = await issueGlPlayerSession(player, {
      preferredGameId:
        Number.isFinite(preferredGameId) && preferredGameId > 0 ? preferredGameId : null,
    });
    const claims = {
      ...playerSession.auth,
      impersonating: true,
      actorUserType: 'gl_admin',
      actorUserId: String(actorAdmin.id),
      actorRoleSlug,
      // A21 : époque et compte d'émission repris du jeton de l'acteur, jamais relus sur le
      // lien actuel (qui « blanchirait » un jeton après une reprise de la ligne).
      actorTokenEpoch: Number(actorSession.tokenEpoch || 0),
      ...(actorSession.hasStaffUserId ? { actorStaffUserId: actorSession.staffUserId } : {}),
      // A22 : « Quitter » rend la session d'origine, avec son heure de début.
      ...(actorSession.sessionStartedAt
        ? { actorSessionStartedAt: actorSession.sessionStartedAt }
        : {}),
    };
    const token = await signGlToken(claims, { notAfter: actorExp });
    if (!token) return res.status(401).json({ error: SESSION_ENDING_ERROR });

    await logAudit(
      'gl_auth_impersonate_start',
      'gl_auth',
      String(actorAdmin.id),
      `Prise de contrôle gl_player#${player.id}`,
      {
        req,
        actorUserType: 'gl_admin',
        actorUserId: String(actorAdmin.id),
        payload: {
          target_user_type: 'gl_player',
          target_user_id: String(player.id),
          preferred_game_id:
            Number.isFinite(preferredGameId) && preferredGameId > 0 ? preferredGameId : null,
        },
      },
    );
    await logSecurityEvent('gl.auth.impersonate.start', {
      req,
      actorUserType: 'gl_admin',
      actorUserId: String(actorAdmin.id),
      targetType: 'gl_player',
      targetId: String(player.id),
      payload: {
        actor_role: actorRoleSlug,
      },
    });

    return res.json({
      authToken: token,
      auth: exposeGlAuth(claims),
      profile: {
        id: String(player.id),
        pseudo: player.pseudo || null,
        class_id: player.class_id || null,
        team_id: playerSession.auth?.teamId || null,
      },
    });
  }),
);

router.post(
  '/admin/impersonate/stop',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (!req.glAuth?.impersonating || !req.glAuth?.impersonatedBy) {
      return res.status(400).json({ error: 'Aucune prise de contrôle en cours' });
    }
    const actor = req.glAuth.impersonatedBy;
    const actorRoleSlug = String(actor.roleSlug || '').toLowerCase();
    if (actor.userType !== 'gl_admin' || !GL_STAFF_IMPERSONATE_ROLE_SLUGS.has(actorRoleSlug)) {
      return res.status(403).json({ error: 'Compte de reprise invalide' });
    }

    const actorAdmin = await queryOne(
      `SELECT id, email, display_name, role, is_active, foretmap_user_id
       FROM gl_admins
      WHERE id = ?
      LIMIT 1`,
      [actor.userId],
    );
    if (!actorAdmin || !Number(actorAdmin.is_active) || !isGlStaffDbRole(actorAdmin.role)) {
      return res.status(403).json({ error: 'Compte staff GL introuvable ou inactif' });
    }

    // A22 : le jeton rendu est la session d'origine — même heure de début, même époque, même
    // compte d'émission (absent s'il l'était), et jamais plus long que la prise de contrôle.
    // Le lien de l'acteur a été revérifié par l'hydratation (`actorStillMayImpersonate`).
    const restoreRole = glStaffRoleSlugToDbRole(actorRoleSlug);
    const impSession = req.glAuth.session || {};
    const restoredClaims = {
      ...buildGlAdminClaims(actorAdmin, restoreRole),
      permissions: getGlRolePermissions(restoreRole === 'mj' ? 'mj' : 'admin'),
    };
    if (impSession.hasActorStaffUserId) restoredClaims.staffUserId = impSession.actorStaffUserId;
    else delete restoredClaims.staffUserId;
    const sessionStartedAt = impSession.actorSessionStartedAt || impSession.sessionStartedAt;
    if (sessionStartedAt) restoredClaims.sessionStartedAt = sessionStartedAt;
    const restoredToken = await signGlToken(restoredClaims, {
      notAfter: impSession.exp || Math.floor(Date.now() / 1000),
      tokenEpoch: impSession.actorTokenEpoch || 0,
    });
    if (!restoredToken) {
      return res.status(401).json({ error: 'Session expirée : reconnectez-vous.' });
    }
    const restored = { authToken: restoredToken, auth: exposeGlAuth(restoredClaims) };

    await logAudit(
      'gl_auth_impersonate_stop',
      'gl_auth',
      String(actorAdmin.id),
      'Fin prise de contrôle compte GL',
      {
        req,
        actorUserType: 'gl_admin',
        actorUserId: String(actorAdmin.id),
        payload: {
          target_user_type: req.glAuth.userType,
          target_user_id: req.glAuth.userId,
          restored_role_slug: restored?.auth?.roleSlug || null,
        },
      },
    );
    await logSecurityEvent('gl.auth.impersonate.stop', {
      req,
      actorUserType: 'gl_admin',
      actorUserId: String(actorAdmin.id),
      targetType: req.glAuth.userType,
      targetId: String(req.glAuth.userId),
      payload: {
        actor_role: actorRoleSlug,
      },
    });

    return res.json(restored);
  }),
);

router.patch(
  '/me/profile',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    // Même règle que ForêtMap : le compte ne change pas en prise de contrôle, et le jeton
    // réémis plus bas perdrait la marque de la prise de contrôle.
    if (req.glAuth.impersonating) {
      return res.status(403).json({ error: ACCOUNT_IMPERSONATION_ERROR });
    }
    const currentPassword = readPasswordInput(body.currentPassword);
    if (!currentPassword) {
      return res.status(400).json({ error: 'Mot de passe actuel requis' });
    }

    if (req.glAuth.userType === 'gl_player') {
      const account = await findGlPlayerById(req.glAuth.userId);
      if (!account) return res.status(404).json({ error: 'Joueur introuvable' });
      const verified = await verifyGlPlayerPassword(account, currentPassword);
      if (!verified.ok) return res.status(401).json({ error: 'Mot de passe actuel incorrect' });

      const hasPseudo = Object.prototype.hasOwnProperty.call(body, 'pseudo');
      const hasEmail = Object.prototype.hasOwnProperty.call(body, 'email');
      const hasDescription = Object.prototype.hasOwnProperty.call(body, 'description');
      const hasAvatarData = Object.prototype.hasOwnProperty.call(body, 'avatarData');
      const removeAvatar = !!body.removeAvatar;
      if (!hasPseudo && !hasEmail && !hasDescription && !hasAvatarData && !removeAvatar) {
        return res.status(400).json({ error: 'Aucun champ de profil à mettre à jour' });
      }

      const pseudo = hasPseudo ? normalizeOptionalString(body.pseudo) : account.pseudo;
      // `gl_players.pseudo` est NOT NULL : un pseudo fourni mais vide est une saisie invalide.
      if (hasPseudo && !pseudo) return res.status(400).json({ error: 'Pseudo requis' });
      const email = hasEmail ? normalizeEmail(body.email) : account.email;
      const description = hasDescription
        ? normalizeOptionalString(body.description)
        : account.description;
      const validationError = validatePlayerProfileInput({ pseudo, email, description });
      if (validationError) return res.status(400).json({ error: validationError });

      if (pseudo) {
        const existingPseudo = await queryOne(
          'SELECT id FROM gl_players WHERE LOWER(pseudo)=LOWER(?) AND id <> ? LIMIT 1',
          [pseudo, account.id],
        );
        if (existingPseudo) return res.status(409).json({ error: 'Ce pseudo est déjà utilisé' });
        // A6 (b), audit G&L du 01/12/2026 : pas de pseudo de jeu égal au pseudo ou à l'e-mail
        // d'un autre compte ; seul un pseudo changé est contrôlé (les existants restent).
        const changed =
          pseudo.toLowerCase() !==
          String(account.pseudo || '')
            .trim()
            .toLowerCase();
        if (
          changed &&
          (await isGlPseudoOtherAccountIdentifier(pseudo, { ownUserId: account.user_id }))
        ) {
          return res.status(409).json({ error: 'Ce pseudo est déjà utilisé' });
        }
      }
      if (email) {
        // L'e-mail vit sur le compte `users` : unicité sur l'ensemble des comptes.
        const existingEmail = await queryOne(
          'SELECT id FROM users WHERE LOWER(email)=LOWER(?) AND (? IS NULL OR id <> ?) LIMIT 1',
          [email, account.user_id, account.user_id],
        );
        if (existingEmail) return res.status(409).json({ error: 'Cet email est déjà utilisé' });
      }

      let avatarPath = account.avatar_path || null;
      if (hasAvatarData) {
        const avatarData = normalizeOptionalString(body.avatarData);
        if (!avatarData) return res.status(400).json({ error: 'Image de profil invalide' });
        const ext = detectAvatarExtension(avatarData);
        if (!ext) return res.status(400).json({ error: 'Format image invalide (png/jpg/webp)' });
        const base64Payload = avatarData.includes(',') ? avatarData.split(',')[1] : avatarData;
        const bytes = Buffer.byteLength(base64Payload, 'base64');
        if (bytes > MAX_AVATAR_BYTES) {
          return res.status(400).json({ error: 'Image trop lourde (max 2 Mo)' });
        }
        const relativePath = `gl_players/${account.id}/avatar-${Date.now()}.${ext}`;
        await saveBase64ToDisk(relativePath, avatarData);
        if (account.avatar_path && account.avatar_path !== relativePath) {
          deleteFile(account.avatar_path);
        }
        avatarPath = relativePath;
      } else if (removeAvatar) {
        if (account.avatar_path) deleteFile(account.avatar_path);
        avatarPath = null;
      }

      await execute(
        `UPDATE gl_players
          SET pseudo = ?, description = ?, avatar_path = ?, updated_at = NOW()
        WHERE id = ?`,
        [pseudo, description, avatarPath, account.id],
      );
      if (hasEmail) {
        // Source unique : l'e-mail est écrit sur le compte lié (créé au besoin).
        const sync = await syncForetmapUserForGlPlayer(account.id, { email, forceEmail: true });
        if (!sync.ok) return res.status(500).json({ error: sync.error });
        if (email == null) {
          await execute('UPDATE users SET email = NULL, updated_at = NOW() WHERE id = ?', [
            sync.user.id,
          ]);
        }
        // Règle commune d'un changement d'adresse : sessions révoquées, liens « mot de passe
        // oublié » consommés, ancienne adresse avertie. Avant l'émission du jeton neuf.
        await applyEmailChangeEffects({
          userId: sync.user.id,
          previousEmail: account.email,
          nextEmail: email,
          displayName: pseudo,
          changedBy: 'self',
        });
      } else if (hasPseudo) {
        // Le compte miroir suit le pseudo de jeu.
        await syncForetmapUserForGlPlayer(account.id);
      }
      const updatedRow = await findGlPlayerById(account.id);
      const updated = toGlPlayerProfile(updatedRow);
      const session = await issueGlPlayerSession(updatedRow);
      return res.json({
        ok: true,
        authToken: session.authToken,
        auth: session.auth,
        profile: updated,
      });
    }

    if (!isMj(req)) {
      return res.status(403).json({ error: 'Type de session GL non supporté' });
    }

    const hasDisplayName =
      Object.prototype.hasOwnProperty.call(body, 'displayName') ||
      Object.prototype.hasOwnProperty.call(body, 'display_name');
    const hasDescription = Object.prototype.hasOwnProperty.call(body, 'description');
    const hasAvatarData = Object.prototype.hasOwnProperty.call(body, 'avatarData');
    const removeAvatar = !!body.removeAvatar;
    if (!hasDisplayName && !hasDescription && !hasAvatarData && !removeAvatar) {
      return res.status(400).json({ error: 'Aucun champ de profil à mettre à jour' });
    }

    const admin = await queryOne(
      'SELECT id, email, display_name, role, description, avatar_path, foretmap_user_id FROM gl_admins WHERE id = ? LIMIT 1',
      [req.glAuth.userId],
    );
    if (!admin) return res.status(404).json({ error: 'Compte MJ/Admin introuvable' });
    // A24 bis : une ligne sans lien ne se rattache que par la connexion (plus de repli par
    // l'adresse, aucune écriture du lien ici).
    if (admin.foretmap_user_id == null) {
      return res.status(403).json({ error: staffUnlinkedError() });
    }

    const linkedTeacher = await queryOne(
      'SELECT id, user_type, password_hash, is_active FROM users WHERE id = ? LIMIT 1',
      [admin.foretmap_user_id],
    );
    if (!linkedTeacher || !linkedTeacher.password_hash || !Number(linkedTeacher.is_active || 0)) {
      return res.status(403).json({
        error: brandText(
          'Compte {app} lié introuvable pour valider le mot de passe',
          'Compte enseignant lié introuvable pour valider le mot de passe',
        ),
      });
    }
    const passOk = await passwordMatches(currentPassword, linkedTeacher.password_hash);
    if (!passOk) return res.status(401).json({ error: 'Mot de passe actuel incorrect' });

    const displayNameRaw = body.displayName ?? body.display_name;
    const displayName = hasDisplayName
      ? normalizeOptionalString(displayNameRaw)
      : admin.display_name;
    const description = hasDescription
      ? normalizeOptionalString(body.description)
      : admin.description;
    const validationError = validateStaffProfileInput({ displayName, description });
    if (validationError) return res.status(400).json({ error: validationError });

    let avatarPath = admin.avatar_path || null;
    if (hasAvatarData) {
      const avatarData = normalizeOptionalString(body.avatarData);
      if (!avatarData) return res.status(400).json({ error: 'Image de profil invalide' });
      const ext = detectAvatarExtension(avatarData);
      if (!ext) return res.status(400).json({ error: 'Format image invalide (png/jpg/webp)' });
      const base64Payload = avatarData.includes(',') ? avatarData.split(',')[1] : avatarData;
      const bytes = Buffer.byteLength(base64Payload, 'base64');
      if (bytes > MAX_AVATAR_BYTES) {
        return res.status(400).json({ error: 'Image trop lourde (max 2 Mo)' });
      }
      const relativePath = `gl_admins/${admin.id}/avatar-${Date.now()}.${ext}`;
      await saveBase64ToDisk(relativePath, avatarData);
      if (admin.avatar_path && admin.avatar_path !== relativePath) {
        deleteFile(admin.avatar_path);
      }
      avatarPath = relativePath;
    } else if (removeAvatar) {
      if (admin.avatar_path) deleteFile(admin.avatar_path);
      avatarPath = null;
    }

    await execute(
      `UPDATE gl_admins
        SET display_name = ?, description = ?, avatar_path = ?, updated_at = NOW()
      WHERE id = ?`,
      [displayName, description, avatarPath, admin.id],
    );
    const updated = await queryOne(
      `SELECT id, email, display_name, role, description, avatar_path, foretmap_user_id
       FROM gl_admins
      WHERE id = ?
      LIMIT 1`,
      [admin.id],
    );
    const session = await issueGlStaffSession(updated, String(updated.role || 'mj').toLowerCase());
    return res.json({
      ok: true,
      authToken: session.authToken,
      auth: session.auth,
      profile: updated,
    });
  }),
);

router.post(
  '/staff/change-password',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (!isMj(req)) {
      return res.status(403).json({ error: 'Action réservée aux MJ/Admin GL' });
    }
    const currentPassword = readPasswordInput(req.body?.currentPassword);
    const nextPassword = readPasswordInput(req.body?.newPassword);
    if (!currentPassword || !nextPassword) {
      return res.status(400).json({ error: 'Mot de passe actuel et nouveau requis' });
    }
    // G7 : comptes staff (MJ/Admin) — plancher des comptes à privilèges de ForetMap (le mot
    // de passe écrit est celui du compte enseignant lié).
    const staffMinLen = await getPasswordMinLengthFor('teacher');
    if (nextPassword.length < staffMinLen) {
      return res
        .status(400)
        .json({ error: `Mot de passe trop court (min ${staffMinLen} caractères)` });
    }
    const admin = await queryOne(
      'SELECT id, email, foretmap_user_id FROM gl_admins WHERE id = ? LIMIT 1',
      [req.glAuth.userId],
    );
    if (!admin) return res.status(404).json({ error: 'Compte MJ/Admin introuvable' });
    // A24 : une ligne sans lien ne se rattache que par la connexion (plus de repli par
    // l'adresse, qui changeait le mot de passe d'un compte désactivé et refaisait le lien).
    if (admin.foretmap_user_id == null) {
      return res.status(403).json({ error: staffUnlinkedError() });
    }
    const teacher = await queryOne(
      'SELECT id, password_hash, user_type, is_active FROM users WHERE id = ? LIMIT 1',
      [admin.foretmap_user_id],
    );
    if (
      !teacher ||
      !teacher.password_hash ||
      String(teacher.user_type || '').toLowerCase() !== 'teacher' ||
      !Number(teacher.is_active || 0)
    ) {
      return res.status(403).json({
        error: brandText('Aucun compte enseignant {app} lié', 'Aucun compte enseignant lié'),
      });
    }
    const ok = await passwordMatches(currentPassword, teacher.password_hash);
    if (!ok) return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    const passwordHash = await bcrypt.hash(nextPassword, 10);
    // `password_must_reset` retombe, comme par les autres voies (`/api/auth/me/password`).
    await execute(
      'UPDATE users SET password_hash = ?, password_must_reset = 0, updated_at = NOW() WHERE id = ?',
      [passwordHash, teacher.id],
    );
    // Révoque les autres sessions (ForetMap et GL) ; jeton neuf pour la session courante.
    await bumpUserTokenEpoch(teacher.id);
    await logSecurityEvent('gl.auth.password_change.teacher', {
      req,
      actorUserType: 'teacher',
      actorUserId: String(teacher.id),
      targetType: 'teacher',
      targetId: String(teacher.id),
    });
    const refreshedAdmin = await queryOne('SELECT * FROM gl_admins WHERE id = ? LIMIT 1', [
      admin.id,
    ]);
    const session = await issueGlStaffSession(
      refreshedAdmin,
      String(refreshedAdmin?.role || 'mj').toLowerCase(),
    );
    return res.json({ ok: true, authToken: session.authToken, auth: session.auth });
  }),
);

/**
 * POST /api/gl/auth/link-foretmap — rattacher son VRAI compte élève ForetMap.
 *
 * Depuis l'unification, tout joueur a déjà un compte `users` : soit un compte miroir créé par
 * le jeu (`auth_provider = 'gl_bridge'`), soit un compte élève existant. Rattacher un compte
 * élève, c'est donc FUSIONNER : le joueur bascule sur ce compte (mot de passe, e-mail, groupe
 * de classe) et le miroir devenu inutile est supprimé. Le mot de passe du joueur devient celui
 * du compte ForetMap — il n'y en a plus qu'un.
 */
router.post(
  '/link-foretmap',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (req.glAuth.userType !== 'gl_player') {
      return res.status(403).json({ error: 'Action réservée aux joueurs GL' });
    }
    // Pas de liaison pendant une prise de contrôle (A14, audit G&L 30/11) : le MJ ne change
    // pas le compte du joueur, et le jeton ré-émis perdrait la marque de prise de contrôle.
    if (req.glAuth.impersonating) {
      return res.status(403).json({ error: LINK_IMPERSONATION_ERROR });
    }
    if (!(await isForetmapLinkEnabled())) {
      return res.status(403).json({ error: 'Liaison ForetMap désactivée par la plateforme' });
    }
    const identifier = normalizeOptionalString(req.body?.identifier);
    const password = readPasswordInput(req.body?.password);
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
    }
    // Oracle de mot de passe ForetMap : même protection par compte que les connexions.
    const throttleKey = `${req.glAuth.userId}:${identifier}`;
    const throttled = loginThrottle.check(LINK_THROTTLE_SCOPE, throttleKey);
    if (throttled.blocked) return sendLoginThrottled(res, throttled);

    const player = await findGlPlayerById(req.glAuth.userId);
    if (!player) return res.status(404).json({ error: 'Joueur introuvable' });
    const student = await queryOne(
      `SELECT id, user_type, pseudo, email, password_hash, is_active, auth_provider
       FROM users
      WHERE user_type = 'student'
        AND (LOWER(pseudo) = LOWER(?) OR LOWER(email) = LOWER(?))
      LIMIT 1`,
      [identifier, identifier],
    );
    const passOk =
      !!student &&
      !!student.password_hash &&
      !!Number(student.is_active || 0) &&
      (await passwordMatches(password, student.password_hash));
    if (!passOk) {
      loginThrottle.recordFailure(LINK_THROTTLE_SCOPE, throttleKey);
      await logSecurityEvent('gl.auth.link_foretmap', {
        req,
        actorUserType: 'gl_player',
        actorUserId: String(player.id),
        result: 'failure',
        reason: student ? 'password_invalid' : 'account_not_found',
      });
      return res.status(401).json({ error: 'Compte ForetMap invalide' });
    }
    loginThrottle.clear(LINK_THROTTLE_SCOPE, throttleKey);

    if (String(player.user_id || '') === String(student.id)) {
      return res.json({
        ok: true,
        linkedForetmapStudent: {
          id: String(student.id),
          pseudo: student.pseudo || null,
          email: student.email || null,
        },
      });
    }
    const existingLink = await queryOne(
      'SELECT id, pseudo FROM gl_players WHERE linked_foretmap_user_id = ? AND id <> ? LIMIT 1',
      [student.id, player.id],
    );
    if (existingLink) {
      return res
        .status(409)
        .json({ error: 'Ce compte ForetMap est déjà lié à un autre joueur GL' });
    }
    // Fusion : le joueur bascule sur le compte élève ; le miroir orphelin est supprimé.
    const previousUserId = player.user_id ? String(player.user_id) : null;
    const previousWasBridge = player.user_auth_provider === 'gl_bridge';
    await execute(
      'UPDATE gl_players SET linked_foretmap_user_id = ?, legacy_password_hash = NULL, updated_at = NOW() WHERE id = ?',
      [String(student.id), player.id],
    );
    const sync = await syncForetmapUserForGlPlayer(player.id, { dedupe: false });
    if (!sync.ok) return res.status(500).json({ error: sync.error });
    if (previousUserId && previousWasBridge) {
      await deleteStudentById(previousUserId, { skipLinkedGlPlayer: true });
    }
    await logSecurityEvent('gl.auth.link_foretmap', {
      req,
      actorUserType: 'gl_player',
      actorUserId: String(player.id),
      targetType: 'student',
      targetId: String(student.id),
      payload: { previous_user_id: previousUserId, previous_was_bridge: previousWasBridge },
    });
    // Le joueur change de compte `users` (donc d'époque de jeton) : sans session ré-émise,
    // la requête suivante tombait en 401 (CDG-33).
    const relinked = await issueGlPlayerSession(await findGlPlayerById(player.id));
    return res.json({
      ok: true,
      authToken: relinked.authToken,
      auth: relinked.auth,
      linkedForetmapStudent: {
        id: String(student.id),
        pseudo: student.pseudo || null,
        email: student.email || null,
      },
    });
  }),
);

/**
 * DELETE /api/gl/auth/link-foretmap — détacher son compte élève ForetMap.
 *
 * Le joueur ne peut pas rester sans compte : un nouveau compte miroir est créé pour lui, avec
 * son pseudo de jeu et son mot de passe actuel, et le compte élève reprend son indépendance.
 */
router.delete(
  '/link-foretmap',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (req.glAuth.userType !== 'gl_player') {
      return res.status(403).json({ error: 'Action réservée aux joueurs GL' });
    }
    // Pas de liaison pendant une prise de contrôle (A14, audit G&L 30/11) : le MJ ne change
    // pas le compte du joueur, et le jeton ré-émis perdrait la marque de prise de contrôle.
    if (req.glAuth.impersonating) {
      return res.status(403).json({ error: LINK_IMPERSONATION_ERROR });
    }
    if (!(await isForetmapLinkEnabled())) {
      return res.status(403).json({ error: 'Liaison ForetMap désactivée par la plateforme' });
    }
    const currentPassword = readPasswordInput(req.body?.currentPassword);
    if (!currentPassword) return res.status(400).json({ error: 'Mot de passe actuel requis' });
    const player = await findGlPlayerById(req.glAuth.userId);
    if (!player) return res.status(404).json({ error: 'Joueur introuvable' });
    const verified = await verifyGlPlayerPassword(player, currentPassword);
    if (!verified.ok) return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    if (!player.user_id || player.user_auth_provider === 'gl_bridge') {
      return res.status(400).json({ error: 'Aucun compte ForetMap élève rattaché' });
    }
    const previousUserId = String(player.user_id);
    const previousClassId = player.class_id;
    const passwordHash = await bcrypt.hash(currentPassword, 10);
    // Ordre sans état intermédiaire (A8, audit G&L 30/11) : le compte miroir est créé
    // d'abord, le joueur restant lié à son compte élève ; puis un seul UPDATE bascule le lien ;
    // puis l'appartenance au groupe est retirée. Une panne à la création rend 500 sans rien
    // changer : le joueur garde son compte élève et se reconnecte (avant, le lien passait à
    // NULL d'abord et le joueur restait sans connexion).
    const created = await upsertForetmapUserForGlPlayer({
      classId: player.class_id,
      firstName: player.first_name,
      lastName: player.last_name,
      pseudo: player.pseudo,
      email: null,
      passwordHash,
      passwordMustReset: false,
      existingForetmapUserId: null,
      glPlayerId: player.id,
      dedupe: false,
    });
    if (!created.ok) return res.status(500).json({ error: created.error });
    await execute(
      'UPDATE gl_players SET linked_foretmap_user_id = ?, updated_at = NOW() WHERE id = ?',
      [String(created.user.id), player.id],
    );
    const { removeGlClassGroupMembership } = require('../../lib/glGroupBridge');
    await removeGlClassGroupMembership(previousUserId, previousClassId);
    await logSecurityEvent('gl.auth.unlink_foretmap', {
      req,
      actorUserType: 'gl_player',
      actorUserId: String(player.id),
      targetType: 'student',
      targetId: previousUserId,
    });
    const unlinked = await issueGlPlayerSession(await findGlPlayerById(player.id));
    return res.json({ ok: true, authToken: unlinked.authToken, auth: unlinked.auth });
  }),
);

/**
 * GET /api/gl/auth/me/export — archive ZIP des données personnelles du joueur connecté
 * (RGPD art. 15 et 20). Invités refusés par `requireGlAuth` ; MJ/admin : export ForetMap.
 */
router.get(
  '/me/export',
  exportLimiter,
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (req.glAuth.userType !== 'gl_player') {
      return res.status(403).json({ error: 'Action réservée aux joueurs GL' });
    }
    if (req.glAuth.impersonating) {
      return res.status(403).json({ error: 'Export indisponible pendant une prise de contrôle' });
    }
    const archive = await buildGlPlayerExport(req.glAuth.userId);
    if (!archive) return res.status(404).json({ error: 'Joueur introuvable' });
    await logAudit(
      'gl_personal_data_export',
      'gl_player',
      String(req.glAuth.userId),
      'Export de ses données personnelles',
      {
        req,
        actorUserType: 'gl_player',
        actorUserId: String(req.glAuth.userId),
        payload: { bytes: archive.buffer.length, files: archive.payload.fichiers.joints.length },
      },
    );
    return sendExportArchive(res, archive);
  }),
);

router.post(
  '/change-password',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    if (req.glAuth.userType !== 'gl_player') {
      return res.status(403).json({ error: 'Action réservée aux joueurs GL' });
    }
    if (req.glAuth.impersonating) {
      return res.status(403).json({ error: ACCOUNT_IMPERSONATION_ERROR });
    }
    const currentPassword =
      readPasswordInput(req.body?.currentPassword) || readPasswordInput(req.body?.pin);
    const nextPassword =
      readPasswordInput(req.body?.newPassword) || readPasswordInput(req.body?.password);
    if (!currentPassword || !nextPassword) {
      return res.status(400).json({ error: 'Mot de passe actuel et nouveau requis' });
    }
    const minPasswordLen = await getPasswordMinLength();
    if (nextPassword.length < minPasswordLen) {
      return res
        .status(400)
        .json({ error: `Mot de passe trop court (min ${minPasswordLen} caractères)` });
    }
    const player = await findGlPlayerById(req.glAuth.userId);
    if (!player) {
      return res.status(404).json({ error: 'Joueur introuvable' });
    }
    const verified = await verifyGlPlayerPassword(player, currentPassword);
    if (!verified.ok) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }
    // Source unique `users` + révocation des autres sessions ; la réponse porte un jeton
    // neuf pour que la session courante survive au changement d'époque.
    await setGlPlayerPassword(player.id, { password: nextPassword, mustReset: false });
    await logSecurityEvent('gl.auth.password_change.player', {
      req,
      actorUserType: 'gl_player',
      actorUserId: String(player.id),
      targetType: 'gl_player',
      targetId: String(player.id),
    });
    const refreshed = await findGlPlayerById(player.id);
    const session = await issueGlPlayerSession(refreshed);
    return res.json({ ok: true, authToken: session.authToken, auth: session.auth });
  }),
);

module.exports = router;
