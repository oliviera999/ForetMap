'use strict';

/**
 * « Mode découverte » de Gnomes & Licornes : un visiteur sans compte reçoit un jeton invité
 * (`POST /api/gl/auth/guest`) qui lit les contenus publics.
 *
 * Coupé par la variable d'environnement `GL_GUEST_MODE_DISABLED=1` ou par le réglage
 * `platform.guest_mode_enabled = false` ; allumé par défaut (réglage absent).
 *
 * Lu à l'émission du jeton (`routes/gl/auth.js`) ET à chaque requête d'un jeton de découverte
 * (`lib/auth/glGuestValidity.js`, audit G&L du 30/11, A11) : couper le mode invalide aussi les
 * jetons déjà émis.
 */

function parseBoolJson(rawValue, fallback) {
  try {
    if (rawValue == null) return fallback;
    return JSON.parse(String(rawValue)) === true;
  } catch (_) {
    return fallback;
  }
}

/**
 * @param {{ queryOne: Function }} [db] accès BDD (injection : hydratation, tests)
 * @returns {Promise<boolean>}
 */
async function isGlGuestModeEnabled(db) {
  if (String(process.env.GL_GUEST_MODE_DISABLED || '').trim() === '1') {
    return false;
  }
  const { queryOne } = db || require('../database');
  const row = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'platform.guest_mode_enabled' LIMIT 1",
  );
  return parseBoolJson(row?.value_json, true);
}

module.exports = { isGlGuestModeEnabled };
