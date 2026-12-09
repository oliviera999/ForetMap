'use strict';

/**
 * CORS de l'API buildiot (`/api/buildiot/*`), séparé du CORS général de `server.js`.
 *
 * - **Origines admises** : celles de `FRONTEND_ORIGINS` (réglée par l'exploitant) dont l'hôte
 *   commence par un préfixe de site externe (`buildiot.`, `EXTERNAL_RETURN_HOST_PREFIXES` de
 *   `lib/products.js`). Une autre origine de la liste (produit du monorepo) n'ouvre pas cette
 *   API ; et, réciproquement, `server.js` retire ces origines du CORS général : buildiot
 *   n'ouvre que `/api/buildiot`. Hors production, `http://localhost:<port>` et
 *   `http://127.0.0.1:<port>` sont admis en plus (site buildiot servi en local).
 * - **Avec identifiants** (`Access-Control-Allow-Credentials: true`) : le cookie httpOnly de
 *   session buildiot (`lib/buildiot/session.js`) doit accompagner `POST /api/buildiot/session`.
 * - Une requête d'écriture (`POST`, `PUT`, `DELETE`) portant une origine **non admise** est
 *   refusée en 403 : garde explicite contre la falsification de requête, en plus de la
 *   pré-vérification du navigateur.
 */

const { EXTERNAL_RETURN_HOST_PREFIXES } = require('../products');
const { originOfUrl } = require('../oauthPublicUrl');

const METHODES = 'GET, PUT, POST, DELETE, OPTIONS';
const ENTETES = 'Authorization, Content-Type';
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/** Origine d'un site externe connu (`https://buildiot.…`) ? */
function isExternalSiteOrigin(origin) {
  const o = originOfUrl(origin);
  if (!o) return false;
  const host = o.replace(/^https?:\/\//, '').split(':')[0];
  return EXTERNAL_RETURN_HOST_PREFIXES.some((prefix) => host.startsWith(prefix));
}

/** Origines buildiot admises, lues dans `FRONTEND_ORIGINS` (virgules). */
function resolveBuildiotOrigins(raw = process.env.FRONTEND_ORIGINS) {
  return String(raw || '')
    .split(',')
    .map((part) => originOfUrl(part.trim()))
    .filter((o) => o && isExternalSiteOrigin(o));
}

/**
 * L'origine est-elle admise sur `/api/buildiot` ?
 * @param {string} origin en-tête `Origin` de la requête
 * @param {{ origins?: string[], nodeEnv?: string }} [opts]
 */
function isBuildiotOriginAllowed(
  origin,
  { origins = resolveBuildiotOrigins(), nodeEnv = process.env.NODE_ENV } = {},
) {
  const raw = String(origin || '').trim();
  if (!raw) return false;
  if (nodeEnv !== 'production' && LOCAL_RE.test(raw)) return true;
  const o = originOfUrl(raw);
  return !!o && origins.includes(o);
}

/** Middleware CORS de `/api/buildiot` (pré-vérification comprise). */
function buildiotCors(req, res, next) {
  const origin = req.get('origin');
  res.vary('Origin');
  if (!origin) return next();
  const allowed = isBuildiotOriginAllowed(origin);
  if (allowed) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    if (!allowed) return res.status(403).end();
    res.set('Access-Control-Allow-Methods', METHODES);
    res.set('Access-Control-Allow-Headers', ENTETES);
    res.set('Access-Control-Max-Age', '600');
    return res.status(204).end();
  }
  if (!allowed && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(403).json({ error: 'Origine non autorisée' });
  }
  return next();
}

/** Chemin de l'API buildiot (`/api/buildiot` ou `/api/buildiot/…`) ? */
function isBuildiotApiPath(path) {
  const p = String(path || '');
  return p === '/api/buildiot' || p.startsWith('/api/buildiot/');
}

module.exports = {
  isExternalSiteOrigin,
  resolveBuildiotOrigins,
  isBuildiotOriginAllowed,
  buildiotCors,
  isBuildiotApiPath,
};
