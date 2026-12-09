'use strict';

/**
 * Session du site externe buildiot (`buildiot.olution.info`) : retour de la connexion Google,
 * cookie de session httpOnly, jeton d'accès court.
 *
 * **Pourquoi pas le retour habituel ?** Le rappel Google de ForêtMap remet d'ordinaire la
 * session dans le fragment d'URL (`#oauth=…`, `buildOAuthFrontendRedirect`). Pour un site
 * externe, le jeton ne doit jamais apparaître dans une URL (historique, captures, extensions).
 * Le rappel pose donc à la place un cookie **httpOnly** sur l'hôte de ForêtMap, limité au
 * chemin `/api/buildiot/session`, puis renvoie vers `https://buildiot…/#foretmap=connecte`
 * (aucun secret dans l'URL). buildiot appelle ensuite `POST /api/buildiot/session` avec
 * `credentials: 'include'` (même site : `buildiot.` et l'hôte de ForêtMap partagent le domaine
 * parent, condition déjà exigée par `resolveProductReturnOrigin`) et reçoit dans le corps un
 * **jeton d'accès d'une heure**, qu'il garde en mémoire seulement.
 *
 * **Isolement** : les deux jetons sont signés avec des clés **dérivées** de `JWT_SECRET`
 * (HMAC, libellés propres, comme `lib/auth/mfaPending.js`). Un jeton buildiot n'ouvre donc
 * aucune autre route `/api/*` (ForêtMap comme G&L), et un jeton ForêtMap ou G&L n'ouvre pas
 * `/api/buildiot`. Le jeton ForêtMap émis par la connexion Google n'est jamais transmis.
 *
 * **Révocation** : chaque requête relit le compte (`hydrateAuthFromTokenClaims`) : compte
 * désactivé, mot de passe changé (`token_epoch`) ou double authentification exigée et non
 * validée → 401.
 */

const crypto = require('node:crypto');
const { signJwtToken, verifyJwtToken, parseBearerToken } = require('../auth/jwtPipeline');
const {
  JWT_SECRET,
  AuthRevokedError,
  hydrateAuthFromTokenClaims,
  hasPermission,
} = require('../../middleware/requireTeacher');
const { queryOne } = require('../../database');
const { logSecurityEvent } = require('../auditLog');
const logger = require('../logger');

const SESSION_COOKIE = 'foretmap_buildiot';
const SESSION_COOKIE_PATH = '/api/buildiot/session';
const MFA_COOKIE = 'foretmap_buildiot_mfa';
const MFA_COOKIE_PATH = '/api/buildiot/session/code';
/**
 * Durée de la session buildiot : une journée de cours. Postes et téléphones d'atelier sont
 * partagés : au-delà, il faut repasser par Google (et « Se déconnecter » ferme tout de suite).
 */
const SESSION_TTL_SECONDS = 12 * 60 * 60;
/** Durée du jeton d'accès remis à buildiot (gardé en mémoire, renouvelé par la session). */
const ACCESS_TTL_SECONDS = 60 * 60;

const SESSION_PURPOSE = 'buildiot_session';
const ACCESS_PURPOSE = 'buildiot_acces';
const SESSION_LABEL = 'foretmap:buildiot:session:v1';
const ACCESS_LABEL = 'foretmap:buildiot:acces:v1';

function cleDerivee(label) {
  if (!JWT_SECRET) return null;
  return crypto.createHmac('sha256', JWT_SECRET).update(label).digest('hex');
}

function cookieSecure() {
  return process.env.NODE_ENV === 'production';
}

function readCookie(req, name) {
  const header = req?.headers?.cookie;
  if (!header) return null;
  for (const part of String(header).split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      try {
        return decodeURIComponent(rest.join('=') || '');
      } catch (_) {
        return null;
      }
    }
  }
  return null;
}

/** Claims d'identité gardés dans les jetons buildiot (rien d'autre). */
function identite({ userId, userType, tokenEpoch, mfa, mfaMethod }) {
  return {
    userId: String(userId),
    userType: String(userType),
    tokenEpoch: Number(tokenEpoch || 0),
    ...(mfa ? { mfa: true, mfaMethod: mfaMethod || 'totp' } : {}),
  };
}

function signer(purpose, label, claims, ttl) {
  const key = cleDerivee(label);
  if (!key) throw new Error('JWT non configuré');
  return signJwtToken({ purpose, ...identite(claims) }, key, { expiresIn: ttl });
}

function lire(purpose, label, token) {
  const key = cleDerivee(label);
  if (!key || !token) return null;
  try {
    const claims = verifyJwtToken(String(token), key);
    if (claims?.purpose !== purpose || !claims.userId || !claims.userType) return null;
    return claims;
  } catch (_) {
    return null;
  }
}

/** Pose le cookie de session buildiot (httpOnly, même site, chemin de la session seulement). */
function poserCookieSession(res, claims) {
  res.cookie(SESSION_COOKIE, signer(SESSION_PURPOSE, SESSION_LABEL, claims, SESSION_TTL_SECONDS), {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'strict',
    path: SESSION_COOKIE_PATH,
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

function effacerCookies(res) {
  res.clearCookie(SESSION_COOKIE, { path: SESSION_COOKIE_PATH });
  res.clearCookie(MFA_COOKIE, { path: MFA_COOKIE_PATH });
}

function lireCookieSession(req) {
  return lire(SESSION_PURPOSE, SESSION_LABEL, readCookie(req, SESSION_COOKIE));
}

function signerJetonAcces(claims) {
  return signer(ACCESS_PURPOSE, ACCESS_LABEL, claims, ACCESS_TTL_SECONDS);
}

function lireJetonAcces(token) {
  return lire(ACCESS_PURPOSE, ACCESS_LABEL, token);
}

/** Session hydratée (droits, révocation) depuis des claims buildiot ; lève `AuthRevokedError`. */
async function hydrater(claims) {
  return hydrateAuthFromTokenClaims(identite(claims));
}

/** Ce que buildiot affiche du compte connecté : un prénom et le droit enseignant. */
async function decrireUtilisateur(auth) {
  const row = await queryOne(
    'SELECT first_name, pseudo, display_name FROM users WHERE id = ? LIMIT 1',
    [String(auth.userId)],
  );
  const prenom =
    String(row?.first_name || '').trim() ||
    String(row?.pseudo || '').trim() ||
    String(row?.display_name || '').trim() ||
    '';
  return { prenom: prenom.slice(0, 60), enseignant: hasPermission(auth, 'teacher.access') };
}

/** Corps de réponse d'une session ouverte : jeton d'accès (à garder en mémoire) et compte. */
async function corpsSession(auth, claims) {
  return {
    connecte: true,
    jeton: signerJetonAcces(claims),
    expireDans: ACCESS_TTL_SECONDS,
    utilisateur: await decrireUtilisateur(auth),
  };
}

function redirectionRetour(origin, fragment) {
  return `${String(origin || '').replace(/\/+$/, '')}/#${fragment}`;
}

/**
 * Fin du rappel Google quand l'origine de retour est un site externe (buildiot).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {{ origin: string, payload: object, jwtVerify?: (token: string) => object }} params
 *   `payload` : charge que le rappel aurait mise dans `#oauth=` (session, ou étape du second
 *   facteur). Le jeton ForêtMap qu'elle contient sert à lire l'identité, puis est abandonné.
 */
async function terminerRetourOAuth(req, res, { origin, payload }) {
  const erreur = (code) =>
    res.redirect(redirectionRetour(origin, `oauth_error=${encodeURIComponent(code)}`));
  if (payload?.type === 'mfa') {
    // Étape du second facteur : le jeton intermédiaire va dans un cookie httpOnly, jamais
    // dans l'URL ; buildiot demande le code et l'envoie à `POST /api/buildiot/session/code`.
    if (payload.stage !== 'verify' || !payload.mfaToken) {
      return erreur('oauth_mfa_enroll_required');
    }
    res.cookie(MFA_COOKIE, String(payload.mfaToken), {
      httpOnly: true,
      secure: cookieSecure(),
      sameSite: 'strict',
      path: MFA_COOKIE_PATH,
      maxAge: Math.max(60, Number(payload.expiresInSeconds) || 300) * 1000,
    });
    return res.redirect(redirectionRetour(origin, 'foretmap=code'));
  }
  const token = payload?.token || payload?.student?.authToken || null;
  if (!token || !JWT_SECRET) return erreur('oauth_no_role');
  let claims;
  try {
    claims = verifyJwtToken(String(token), JWT_SECRET);
  } catch (err) {
    logger.warn({ err }, 'buildiot : jeton de connexion illisible au retour Google');
    return erreur('oauth_server_error');
  }
  if (!claims?.userId || !claims?.userType) return erreur('oauth_no_role');
  poserCookieSession(res, claims);
  await logSecurityEvent('auth.buildiot.session', {
    req,
    actorUserType: claims.userType,
    actorUserId: claims.userId,
    targetType: claims.userType,
    targetId: claims.userId,
    payload: { via: 'google', origin },
  });
  return res.redirect(redirectionRetour(origin, 'foretmap=connecte'));
}

/**
 * Middleware : jeton d'accès buildiot requis (`Authorization: Bearer …`). Renseigne `req.auth`
 * (droits RBAC à jour) ; 401 si absent, expiré ou révoqué.
 */
async function requireBuildiotAuth(req, res, next) {
  const claims = lireJetonAcces(parseBearerToken(req));
  if (!claims) return res.status(401).json({ error: 'Connexion requise', code: 'BUILDIOT_AUTH' });
  try {
    req.auth = await hydrater(claims);
  } catch (err) {
    if (err instanceof AuthRevokedError) {
      return res
        .status(401)
        .json({ error: 'Session expirée', code: 'SESSION_REVOKED', reason: err.reason });
    }
    return next(err);
  }
  if (!req.auth) return res.status(403).json({ error: 'Aucun profil attribué' });
  return next();
}

/** Middleware : droit enseignant (`teacher.access`, même règle que `requireTeacher`). */
function requireBuildiotTeacher(req, res, next) {
  if (!hasPermission(req.auth, 'teacher.access')) {
    return res.status(403).json({ error: 'Permission insuffisante' });
  }
  return next();
}

module.exports = {
  SESSION_COOKIE,
  SESSION_COOKIE_PATH,
  MFA_COOKIE,
  MFA_COOKIE_PATH,
  SESSION_TTL_SECONDS,
  ACCESS_TTL_SECONDS,
  readCookie,
  poserCookieSession,
  effacerCookies,
  lireCookieSession,
  signerJetonAcces,
  lireJetonAcces,
  hydrater,
  corpsSession,
  terminerRetourOAuth,
  requireBuildiotAuth,
  requireBuildiotTeacher,
};
