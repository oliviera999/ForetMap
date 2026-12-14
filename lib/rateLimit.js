'use strict';

/**
 * Configuration du rate-limiting HTTP (extrait de server.js — déplacement pur).
 *
 * Deux limiteurs express-rate-limit v8 :
 * - `generalLimiter` : plafond global /api/* par utilisateur JWT (sinon IP) ;
 * - `authLimiter`    : plafond strict des endpoints d'authentification (fenêtre 15 min, par IP).
 *
 * Note (audit P4) : les limiteurs n'ont volontairement PAS de propriété `message` —
 * elle serait morte car le `handler` custom (createRateLimitHandler) court-circuite
 * l'envoi de la réponse et sérialise lui-même le corps JSON.
 */

const rateLimit = require('express-rate-limit');
const { mcpContextOfRequest } = require('./mcp/callContext');
const logger = require('./logger');
const logMetrics = require('./logMetrics');
const { parseBearerToken, verifyJwtToken } = require('./auth/jwtPipeline');
const { timingSafeSecretEqual } = require('./shared/secretCompare');
const { isGlDiscoveryGuestClaims } = require('./gl/discoveryGuest');

/** Même résolution que middleware/requireTeacher (évite un require circulaire). */
const JWT_SECRET =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === 'production' ? null : 'dev-secret-change-in-production');

function isTestEnv() {
  return (
    String(process.env.NODE_ENV || '')
      .trim()
      .toLowerCase() === 'test'
  );
}

/** Longueur minimale du secret de test de charge (AC8, audit 2026-09-30). */
const LOAD_TEST_SECRET_MIN_LENGTH = 32;

/**
 * Secret de test de charge (`LOAD_TEST_SECRET`) **utilisable**, ou `null`.
 *
 * Il lève **tous** les limiteurs par IP, `authLimiter` compris : il est donc ignoré en
 * production (un avertissement est journalisé au démarrage par `lib/env.js`), ainsi qu'en
 * dessous de 32 caractères.
 */
function resolveLoadTestSecret() {
  if (process.env.NODE_ENV === 'production') return null;
  const expected = String(process.env.LOAD_TEST_SECRET || '').trim();
  if (expected.length < LOAD_TEST_SECRET_MIN_LENGTH) return null;
  return expected;
}

function isLoadTestBypass(req) {
  const expected = resolveLoadTestSecret();
  if (!expected) return false;
  const provided = String(req.get('x-foretmap-load-test') || '').trim();
  // Comparaison à temps constant : un `===` laissait deviner le secret octet par octet.
  return timingSafeSecretEqual(provided, expected);
}

function shouldSkipRateLimit(req) {
  return (
    isTestEnv() ||
    // Requête interne du pont MCP (marquée par l'injecteur, impossible à forger en HTTP) : le
    // limiteur `/mcp` (`MCP_RATE_LIMIT_PER_MIN`) reste la garde.
    !!mcpContextOfRequest(req) ||
    isLoadTestBypass(req) ||
    String(process.env.E2E_DISABLE_RATE_LIMIT || '').trim() === '1'
  );
}

function parseRateLimitLogSample() {
  const raw = String(process.env.FORETMAP_RATE_LIMIT_LOG_SAMPLE || '0.01').trim();
  const n = parseFloat(raw);
  if (Number.isFinite(n) && n >= 0 && n <= 1) return n;
  return 0.01;
}

/** Préfixe d’IP pour logs (pas d’adresse complète). */
function truncateClientIp(ip) {
  const s = String(ip || '').trim();
  if (!s) return null;
  if (s.includes('.')) {
    const parts = s.split('.');
    if (parts.length >= 2) return `${parts[0]}.${parts[1]}.*`;
    return 'ipv4';
  }
  if (s.includes(':')) {
    const parts = s.split(':').filter(Boolean);
    if (parts.length >= 3) return `${parts.slice(0, 3).join(':')}::`;
    return 'ipv6';
  }
  return '?';
}

function clientIpOf(req) {
  return req?.ip || req?.socket?.remoteAddress || 'unknown';
}

/**
 * Clé du limiteur général : utilisateur JWT si Bearer valide, sinon IP.
 * - `g:ip:<ip>` pour un invité de DÉCOUVERTE Gnomes & Licornes (« Découvrir sans compte » :
 *   `gl_guest` sans session d'équipe ni projection). Son jeton se crée sans compte et à
 *   volonté : compté par jeton, chacun ouvrait un compteur neuf de 1 200 req/min (audit
 *   « Découvrir sans compte » du 14/12/2026, O1). Ses jetons partagent donc un compteur par
 *   adresse, à part de celui des visiteurs anonymes de la même adresse. Une tablette d'équipe
 *   ou une projection garde sa clé par jeton (trente appareils derrière le NAT du lycée).
 * - `u:<canonicalUserId>` si `canonicalUserId` présent
 * - sinon `u:<userType>:<userId>`
 * - sinon `ip:<ip>`
 *
 * @param {import('express').Request} req
 * @param {{ jwtSecret?: string|null }} [opts]
 * @returns {string}
 */
function resolveGeneralRateLimitKey(req, { jwtSecret } = {}) {
  const secret = jwtSecret != null ? jwtSecret : JWT_SECRET;
  try {
    if (secret) {
      const token = parseBearerToken(req);
      if (token) {
        const claims = verifyJwtToken(token, secret);
        if (isGlDiscoveryGuestClaims(claims)) return `g:ip:${clientIpOf(req)}`;
        const canonical = claims?.canonicalUserId;
        if (canonical != null && String(canonical).trim() !== '') {
          return `u:${String(canonical).trim()}`;
        }
        const userType = claims?.userType;
        const userId = claims?.userId;
        if (
          userType != null &&
          userId != null &&
          String(userType) !== '' &&
          String(userId) !== ''
        ) {
          return `u:${String(userType)}:${String(userId)}`;
        }
      }
    }
  } catch (_) {
    /* jeton invalide / expiré → repli IP */
  }
  return `ip:${clientIpOf(req)}`;
}

const rateLimitLogSample = parseRateLimitLogSample();

/**
 * @param {object} messageBody corps JSON de la réponse 429.
 * @param {{ onLimited?: (req: object) => unknown }} [hooks] `onLimited` : appelé à chaque
 *   refus (journal des saisies de code) ; une erreur ou un rejet n'empêche jamais la réponse.
 */
function createRateLimitHandler(messageBody, { onLimited = null } = {}) {
  return (req, res, _next, options) => {
    if (typeof onLimited === 'function') {
      try {
        const pending = onLimited(req);
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch (_) {
        // Le journal ne doit jamais empêcher la réponse 429.
      }
    }
    if (rateLimitLogSample > 0 && Math.random() < rateLimitLogSample) {
      logMetrics.recordRateLimit429Sample();
      logger.warn(
        {
          requestId: req.requestId,
          path: req.path,
          method: req.method,
          clientIpTruncated: truncateClientIp(req.ip),
          msg: 'rate_limit_429_sample',
        },
        '429 rate limit (echantillon)',
      );
    }
    const status = options && typeof options.statusCode === 'number' ? options.statusCode : 429;
    res.status(status);
    res.json(messageBody);
  };
}

/** Plafond /api/* par clé (utilisateur ou IP) et fenêtre 1 min. */
function parseGeneralApiRateLimitMax() {
  const raw = String(process.env.FORETMAP_API_RATE_LIMIT_PER_MIN || '').trim();
  const fallback = 1200;
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 60 || n > 20000) {
    logger.warn({ raw }, 'FORETMAP_API_RATE_LIMIT_PER_MIN invalide — repli 1200');
    return fallback;
  }
  return n;
}

const generalApiRateLimitMax = parseGeneralApiRateLimitMax();
logger.debug(
  { apiRateLimitPerMin: generalApiRateLimitMax },
  'Limiteur général /api/* (fenêtre 1 min / clé utilisateur ou IP)',
);

// Limiteur général : défaut 1200 req/min/clé — express-rate-limit v8 : `limit`
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: generalApiRateLimitMax,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) => resolveGeneralRateLimitKey(req, { jwtSecret: JWT_SECRET }),
  // Clé custom (JWT ou IP préfixée) : pas de repli IP automatique d'express-rate-limit.
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({ error: 'Trop de requêtes, réessayez dans une minute.' }),
});

/** Fenêtre du limiteur strict d'authentification. */
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
/** Défaut du plafond par IP sur cette fenêtre (choix C9, simulation du 7 novembre 2026). */
const AUTH_RATE_LIMIT_DEFAULT = 300;

/**
 * Plafond des endpoints d'authentification par IP et fenêtre de 15 min.
 *
 * Défaut relevé de 20 à 60, puis à 300 (simulation du 7 novembre 2026) : au lycée, toutes les
 * tablettes sortent par le NAT de l'établissement, donc par UNE SEULE adresse publique. Une
 * séance « Tenir à deux » (un prof, vingt élèves, plusieurs reconnexions par tablette) dépassait
 * soixante connexions en un quart d'heure et bloquait toute la classe. La protection par COMPTE
 * (`lib/loginThrottle.js`, verrou progressif dès le 5ᵉ échec sur un identifiant) reste le rempart
 * contre la force brute ; le plafond IP ne fait que borner le volume global.
 * `FORETMAP_AUTH_RATE_LIMIT_PER_15MIN` (10..1000) l'ajuste au réseau.
 */
function parseAuthRateLimitMax(raw = process.env.FORETMAP_AUTH_RATE_LIMIT_PER_15MIN) {
  const value = String(raw || '').trim();
  const fallback = AUTH_RATE_LIMIT_DEFAULT;
  if (!value) return fallback;
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 10 || n > 1000) {
    logger.warn(
      { raw: value },
      `FORETMAP_AUTH_RATE_LIMIT_PER_15MIN invalide — repli ${AUTH_RATE_LIMIT_DEFAULT}`,
    );
    return fallback;
  }
  return n;
}

const authRateLimitMax = parseAuthRateLimitMax();

/**
 * Journal AGRÉGÉ du plafond d'authentification : une ligne `warn` par adresse (préfixe) et par
 * fenêtre, à la première tentative refusée, pour que le connecteur MCP la voie dans les journaux
 * (`auth_rate_limit_reached`) sans qu'une classe bloquée produise des centaines de lignes. La
 * ligne suivante, à la fenêtre d'après, porte le nombre de refus de la fenêtre précédente.
 *
 * @param {{ logger: object, windowMs?: number, limit?: number, now?: () => number }} deps
 * @returns {(req: object) => void}
 */
function createAuthLimitWindowLogger({
  logger: log,
  windowMs = AUTH_RATE_LIMIT_WINDOW_MS,
  limit = authRateLimitMax,
  now = Date.now,
}) {
  const windows = new Map();
  return (req) => {
    const key = truncateClientIp(req?.ip) || '?';
    const at = now();
    const current = windows.get(key);
    if (current && at - current.startedAt < windowMs) {
      current.refusals += 1;
      return;
    }
    windows.set(key, { startedAt: at, refusals: 1 });
    // Nettoyage des fenêtres closes (la carte ne grandit qu'avec le nombre de sous-réseaux).
    for (const [k, w] of windows) if (k !== key && at - w.startedAt >= windowMs) windows.delete(k);
    log.warn(
      {
        msg: 'auth_rate_limit_reached',
        clientIpTruncated: key,
        limit,
        windowMinutes: Math.round(windowMs / 60000),
        path: req?.path,
        ...(current ? { previousWindowRefusals: current.refusals } : {}),
      },
      'Plafond de connexions par IP atteint (classe derrière un même NAT ?)',
    );
  };
}

const logAuthLimitReached = createAuthLimitWindowLogger({ logger });

/**
 * Réponse 429 du limiteur strict. Un refus sur une saisie de code de plan (`/api/plan/access`,
 * `/api/enov/access`, `/api/staff-plan/access`, lecture `?code=`) est inscrit au journal des
 * saisies (`lib/codeAccessJournal.js`, motif `rate_limited`) ; ailleurs (connexions ForetMap
 * et G&L), rien de plus qu'avant. `require` paresseux : le journal tire la base de données.
 */
const authLimiterHandler = createRateLimitHandler(
  { error: 'Trop de tentatives de connexion, réessayez dans 15 minutes.' },
  {
    onLimited: (req) => {
      logAuthLimitReached(req);
      return require('./codeAccessJournal').recordCodeAccessRateLimited(req);
    },
  },
);

// Limiteur strict pour les endpoints d'authentification (défaut 300 tentatives / 15 min / IP)
const authLimiter = rateLimit({
  windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
  limit: authRateLimitMax,
  skip: (req) => shouldSkipRateLimit(req),
  standardHeaders: true,
  legacyHeaders: false,
  handler: authLimiterHandler,
});

/**
 * Émission d'un jeton invité de découverte (`POST /api/gl/auth/guest`, « Découvrir sans
 * compte ») : compteur PAR IP, à part de celui des connexions (audit « Découvrir sans compte »
 * du 14/12/2026, M6). Avant, ce chemin prenait sur le budget `authLimiter` de la classe : une
 * réunion de parents sur le wifi du lycée, pendant une séance, bloquait les connexions des
 * élèves — et le visiteur lisait « Trop de tentatives de connexion » sans avoir rien tenté.
 * Même plafond par défaut (`FORETMAP_AUTH_RATE_LIMIT_PER_15MIN`), même fenêtre.
 */
const glGuestIssueLimiter = rateLimit({
  windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
  limit: authRateLimitMax,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) => `gl-guest:ip:${clientIpOf(req)}`,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({
    error: 'Beaucoup de visites en même temps : réessaie dans quelques minutes.',
  }),
});

/**
 * Export des données personnelles : une archive ZIP est coûteuse à produire (toutes les
 * tables d'une personne + ses fichiers). 10 archives par heure et par compte suffisent
 * largement à l'exercice d'un droit d'accès.
 */
const exportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) => resolveGeneralRateLimitKey(req, { jwtSecret: JWT_SECRET }),
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({
    error: 'Trop d’exports demandés, réessayez dans une heure.',
  }),
});

/**
 * Enregistrement d'une fresque (`PUT /api/fresques/boards/:id`) : le client enregistre au plus
 * toutes les 500 ms (debounce) plus un envoi immédiat à chaque changement d'onglet. 240 par
 * minute et par compte laissent de la marge à l'usage normal et bornent un client emballé.
 */
const fresqueSaveLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) => resolveGeneralRateLimitKey(req, { jwtSecret: JWT_SECRET }),
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({
    error: 'Trop d’enregistrements de fresque, réessaie dans une minute.',
  }),
});

/**
 * Site buildiot (`/api/buildiot`, `routes/buildiot.js`).
 *
 * - `buildiotSessionLimiter` : ouverture / renouvellement de session, appelé à chaque page du
 *   site. Toute une classe partage souvent une seule adresse IP (NAT du lycée) : 600 par
 *   quart d'heure et par IP laissent une vingtaine de pages par élève.
 * - `buildiotSaveLimiter` : enregistrement de l'avancement d'une carte. Le site attend 1,5 s
 *   sans geste avant d'envoyer ; 120 par minute et par compte bornent un client emballé.
 */
const buildiotSessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) => `buildiot:ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({
    error: 'Trop de demandes de connexion, réessaie dans quelques minutes.',
  }),
});

const buildiotSaveLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  skip: (req) => shouldSkipRateLimit(req),
  keyGenerator: (req) =>
    req.auth?.userId != null
      ? `buildiot:u:${String(req.auth.userId)}`
      : `buildiot:ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler({
    error: 'Trop d’enregistrements, réessaie dans une minute.',
  }),
});

module.exports = {
  generalLimiter,
  buildiotSessionLimiter,
  buildiotSaveLimiter,
  generalApiRateLimitMax,
  fresqueSaveLimiter,
  authLimiter,
  authLimiterHandler,
  glGuestIssueLimiter,
  exportLimiter,
  authRateLimitMax,
  AUTH_RATE_LIMIT_DEFAULT,
  AUTH_RATE_LIMIT_WINDOW_MS,
  parseAuthRateLimitMax,
  createAuthLimitWindowLogger,
  shouldSkipRateLimit,
  isLoadTestBypass,
  LOAD_TEST_SECRET_MIN_LENGTH,
  truncateClientIp,
  resolveGeneralRateLimitKey,
};
