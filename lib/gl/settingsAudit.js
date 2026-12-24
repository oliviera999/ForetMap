'use strict';

const { logAudit } = require('../auditLog');

/** `target_id` des deux journaux : 64 caractères ; la clé complète reste dans la charge. */
const TARGET_ID_MAX = 64;

/**
 * Journalise l'écriture d'un réglage G&L (D8, audit du 20/12/2026). `gl_settings` porte aussi
 * des textes et des listes libres : seule une valeur simple (interrupteur, nombre) est notée,
 * jamais un contenu saisi.
 * @param {object} req requête G&L (`req.glAuth`)
 * @param {string} key clé du réglage
 * @param {unknown} value valeur enregistrée
 */
async function logGlSettingUpdate(req, key, value) {
  const simple = typeof value === 'boolean' || typeof value === 'number';
  await logAudit(
    'gl_settings_update',
    'gl_setting',
    String(key).slice(0, TARGET_ID_MAX),
    'Réglage G&L mis à jour',
    { req, payload: simple ? { key, value } : { key } },
  );
}

module.exports = { logGlSettingUpdate };
