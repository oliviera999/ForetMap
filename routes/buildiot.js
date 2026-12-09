'use strict';

/**
 * API du site externe buildiot (`buildiot.olution.info`, guides de soudure n3-universal) :
 * avancement de soudure **par carte** (profil + numéro du QR), synchronisé quand l'équipe est
 * connectée par le rebond Google de ForêtMap. Le site reste utilisable sans connexion.
 *
 * - CORS propre, limité aux origines buildiot (`lib/buildiot/cors.js`, monté dans `server.js`).
 * - Session : cookie httpOnly posé au retour Google, jeton d'accès d'une heure gardé en
 *   mémoire par le site (`lib/buildiot/session.js`).
 * - État validé et plafonné (`lib/buildiot/etat.js`) ; « dernier écrit gagne » sur `maj`.
 * - Aucun nom d'élève par pièce ; seul l'auteur de la dernière mise à jour est gardé (audit).
 * - Servi sur l'hôte de ForêtMap seulement : 404 sur les hôtes G&L et plans (isolement).
 *
 * Doc : `docs/API.md` (« Site buildiot »).
 */

const express = require('express');
const asyncHandler = require('../lib/asyncHandler');
const { queryOne, queryAll, execute } = require('../database');
const { getSettingValue } = require('../lib/settings');
const { normalizeOptionalString } = require('../lib/shared/httpHelpers');
const { resolveSecureProductId } = require('../lib/surfaceAccess');
const { authLimiter, buildiotSessionLimiter, buildiotSaveLimiter } = require('../lib/rateLimit');
const { logSecurityEvent } = require('../lib/auditLog');
const { AuthRevokedError } = require('../middleware/requireTeacher');
const { readMfaPendingToken, consumeMfaPendingToken } = require('../lib/auth/mfaPending');
const totpStore = require('../lib/auth/totpStore');
const { isBuildiotOriginAllowed } = require('../lib/buildiot/cors');
const {
  PROFIL_RE,
  CARTE_RE,
  normaliserEtat,
  lireEtatStocke,
  versDatetimeSql,
} = require('../lib/buildiot/etat');
const session = require('../lib/buildiot/session');

const router = express.Router();

/** Une seule surface : l'hôte de ForêtMap. Ailleurs (G&L, plans), l'API n'existe pas. */
router.use((req, res, next) => {
  if (resolveSecureProductId(req) !== 'foret')
    return res.status(404).json({ error: 'Introuvable' });
  return next();
});

/** Les réponses portent des jetons ou des états propres à un compte : jamais en cache. */
function noStore(res) {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
}

/**
 * Routes à cookie (session) : origine buildiot **exigée**. Sans en-tête `Origin` (appel hors
 * navigateur) comme avec une origine étrangère, refus : le cookie ne sert qu'au site.
 */
function requireBuildiotOrigin(req, res, next) {
  if (!isBuildiotOriginAllowed(req.get('origin'))) {
    return res.status(403).json({ error: 'Origine non autorisée' });
  }
  return next();
}

function paramsCarte(req, res) {
  const profil = String(req.params.profil || '');
  const carte = String(req.params.carte || '');
  if (!PROFIL_RE.test(profil) || !CARTE_RE.test(carte)) {
    res.status(400).json({ error: 'Profil ou numéro de carte invalide' });
    return null;
  }
  return { profil, carte };
}

// ---------------------------------------------------------------- état du service (public)

router.get(
  '/etat',
  asyncHandler(async (req, res) => {
    const googleEnabled = await getSettingValue('integration.google.enabled', true);
    const allowStudent = await getSettingValue('ui.auth.allow_google_student', true);
    const configured = !!(
      normalizeOptionalString(process.env.GOOGLE_OAUTH_CLIENT_ID) &&
      normalizeOptionalString(process.env.GOOGLE_OAUTH_CLIENT_SECRET)
    );
    res.set('Cache-Control', 'no-cache');
    res.json({ ok: true, v: 1, google: !!(googleEnabled && allowStudent && configured) });
  }),
);

// ---------------------------------------------------------------- session

router.post(
  '/session',
  requireBuildiotOrigin,
  buildiotSessionLimiter,
  asyncHandler(async (req, res) => {
    noStore(res);
    const claims = session.lireCookieSession(req);
    if (!claims) return res.json({ connecte: false });
    let auth;
    try {
      auth = await session.hydrater(claims);
    } catch (err) {
      if (err instanceof AuthRevokedError) {
        session.effacerCookies(res);
        return res.json({ connecte: false, raison: err.reason });
      }
      throw err;
    }
    if (!auth) {
      session.effacerCookies(res);
      return res.json({ connecte: false, raison: 'no_role' });
    }
    return res.json(await session.corpsSession(auth, claims));
  }),
);

/**
 * Second facteur (comptes administrateur ou n3boss enrôlés) : le jeton intermédiaire est dans
 * un cookie httpOnly posé au retour Google ; le site n'envoie que le code saisi.
 */
router.post(
  '/session/code',
  requireBuildiotOrigin,
  authLimiter,
  asyncHandler(async (req, res) => {
    noStore(res);
    const raw = session.readCookie(req, session.MFA_COOKIE);
    const claims = readMfaPendingToken(normalizeOptionalString(raw));
    const etapeExpiree = () =>
      res.status(401).json({
        error: 'Étape de connexion expirée ou déjà utilisée : reconnecte-toi.',
        code: 'MFA_TOKEN_INVALID',
      });
    if (!claims || claims.stage !== 'verify') return etapeExpiree();
    const account = await queryOne('SELECT id, is_active, token_epoch FROM users WHERE id = ?', [
      String(claims.userId),
    ]);
    if (!account || !Number(account.is_active)) return etapeExpiree();
    if (Number(account.token_epoch || 0) !== Number(claims.tokenEpoch || 0)) return etapeExpiree();
    const code = normalizeOptionalString(req.body?.code);
    const backupCode = normalizeOptionalString(req.body?.codeSecours);
    if (!code && !backupCode) {
      return res.status(400).json({ error: 'Code requis', code: 'MFA_CODE_REQUIRED' });
    }
    const userId = String(account.id);
    const userType = String(claims.userType);
    const result = await totpStore.verifySecondFactor(userId, { code, backupCode });
    if (!result.ok) {
      await logSecurityEvent('auth.totp.verify', {
        req,
        actorUserType: userType,
        actorUserId: userId,
        targetType: userType,
        targetId: userId,
        result: 'failure',
        reason: result.reason,
        payload: { via: 'buildiot' },
      });
      if (result.reason === 'locked') {
        const retry = Math.max(1, Number(result.retryAfterSeconds || 1));
        res.set('Retry-After', String(retry));
        return res.status(429).json({
          error: `Trop d’essais pour ce compte : réessaie dans ${retry} s.`,
          code: 'MFA_LOCKED',
        });
      }
      return res
        .status(401)
        .json({ error: 'Code incorrect ou déjà utilisé', code: 'MFA_CODE_INVALID' });
    }
    consumeMfaPendingToken(claims);
    await logSecurityEvent('auth.totp.verify', {
      req,
      actorUserType: userType,
      actorUserId: userId,
      targetType: userType,
      targetId: userId,
      payload: { method: result.method, via: 'buildiot' },
    });
    const sessionClaims = {
      userId,
      userType,
      tokenEpoch: claims.tokenEpoch,
      mfa: true,
      mfaMethod: result.method,
    };
    const auth = await session.hydrater(sessionClaims);
    if (!auth) return res.status(403).json({ error: 'Aucun profil attribué' });
    res.clearCookie(session.MFA_COOKIE, { path: session.MFA_COOKIE_PATH });
    session.poserCookieSession(res, sessionClaims);
    await logSecurityEvent('auth.buildiot.session', {
      req,
      actorUserType: userType,
      actorUserId: userId,
      targetType: userType,
      targetId: userId,
      payload: { via: 'google', mfa: result.method },
    });
    return res.json(await session.corpsSession(auth, sessionClaims));
  }),
);

router.delete(
  '/session',
  requireBuildiotOrigin,
  asyncHandler(async (req, res) => {
    noStore(res);
    const claims = session.lireCookieSession(req);
    session.effacerCookies(res);
    if (claims) {
      await logSecurityEvent('auth.buildiot.logout', {
        req,
        actorUserType: claims.userType,
        actorUserId: claims.userId,
        targetType: claims.userType,
        targetId: claims.userId,
      });
    }
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------- avancement d'une carte

router.get(
  '/avancement/:profil/:carte',
  session.requireBuildiotAuth,
  asyncHandler(async (req, res) => {
    const cible = paramsCarte(req, res);
    if (!cible) return;
    noStore(res);
    const row = await queryOne(
      'SELECT etat_json FROM buildiot_avancement WHERE profil = ? AND carte = ? LIMIT 1',
      [cible.profil, cible.carte],
    );
    res.json({ etat: row ? lireEtatStocke(row.etat_json) : null });
  }),
);

router.put(
  '/avancement/:profil/:carte',
  session.requireBuildiotAuth,
  buildiotSaveLimiter,
  asyncHandler(async (req, res) => {
    const cible = paramsCarte(req, res);
    if (!cible) return;
    noStore(res);
    const n = normaliserEtat(req.body?.etat, cible);
    if (!n.ok) return res.status(n.statut).json({ error: n.erreur });
    const json = JSON.stringify(n.etat);
    const maj = versDatetimeSql(n.majMs);
    // Dernier écrit gagne, en une seule requête atomique : l'état et son auteur ne changent
    // que si `maj` est strictement plus récent ; `maj` est mis à jour en dernier (MySQL
    // évalue les affectations de gauche à droite).
    await execute(
      `INSERT INTO buildiot_avancement (profil, carte, etat_json, maj, maj_par, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         etat_json = IF(VALUES(maj) > maj, VALUES(etat_json), etat_json),
         maj_par = IF(VALUES(maj) > maj, VALUES(maj_par), maj_par),
         updated_at = IF(VALUES(maj) > maj, NOW(), updated_at),
         maj = GREATEST(maj, VALUES(maj))`,
      [cible.profil, cible.carte, json, maj, String(req.auth.userId)],
    );
    const row = await queryOne(
      'SELECT etat_json FROM buildiot_avancement WHERE profil = ? AND carte = ? LIMIT 1',
      [cible.profil, cible.carte],
    );
    const etat = row ? lireEtatStocke(row.etat_json) : null;
    const applique = !!row && row.etat_json === json;
    // 409 : un état plus récent existe déjà ; le site le reprend tel quel.
    res.status(applique ? 200 : 409).json({ applique, etat });
  }),
);

// ---------------------------------------------------------------- vue enseignant

router.get(
  '/cartes',
  session.requireBuildiotAuth,
  session.requireBuildiotTeacher,
  asyncHandler(async (req, res) => {
    noStore(res);
    const profil = normalizeOptionalString(req.query?.profil);
    if (profil && !PROFIL_RE.test(profil))
      return res.status(400).json({ error: 'Profil invalide' });
    const rows = profil
      ? await queryAll(
          `SELECT profil, carte, etat_json FROM buildiot_avancement
            WHERE profil = ? ORDER BY maj DESC LIMIT 1000`,
          [profil],
        )
      : await queryAll(
          'SELECT profil, carte, etat_json FROM buildiot_avancement ORDER BY maj DESC LIMIT 1000',
        );
    res.json({
      cartes: rows.map((r) => {
        const etat = lireEtatStocke(r.etat_json);
        return { profil: r.profil, carte: r.carte, maj: etat?.maj || null, etat };
      }),
    });
  }),
);

module.exports = router;
