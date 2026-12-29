'use strict';

/**
 * Réponse HTTP d'une image distante servie depuis notre origine : règles d'hôtes lues dans les
 * réglages, en-têtes, erreurs. Commun au relais (`routes/media.js`) et à la photo d'une question
 * de quiz (`routes/quiz.js`).
 */

const { getSettingValue } = require('./settings');
const { RemoteMediaError, normalizeHostList } = require('./remoteMedia');

/** Une image servie depuis notre origine ne doit jamais pouvoir s'y exécuter (SVG). */
function setInertImageHeaders(res, contentType) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  );
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
}

function sendRemoteMediaError(res, err) {
  if (err instanceof RemoteMediaError) return res.status(err.status).json({ error: err.message });
  throw err;
}

async function loadRemoteMediaPolicy() {
  const [hostsMode, allowRaw, blockedRaw] = await Promise.all([
    getSettingValue('privacy.remote_media_hosts_mode', 'any_public'),
    getSettingValue('privacy.remote_media_hosts', ''),
    getSettingValue('privacy.remote_media_blocked_hosts', ''),
  ]);
  return {
    hostsMode: hostsMode === 'allowlist' ? 'allowlist' : 'any_public',
    allowHosts: normalizeHostList(allowRaw),
    blockedHosts: normalizeHostList(blockedRaw),
  };
}

module.exports = { setInertImageHeaders, sendRemoteMediaError, loadRemoteMediaPolicy };
