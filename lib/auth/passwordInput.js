'use strict';

/**
 * Mot de passe saisi : lu **tel quel**, dans les deux produits.
 *
 * G&L retirait les espaces en bord de saisie, ForetMap les gardait : un même compte (`users`)
 * entrait alors dans l'un et jamais dans l'autre. On écrit désormais ce que la personne a tapé.
 * À la vérification, la forme sans espaces de bord est essayée en second : elle vaut pour les mots
 * de passe que G&L a enregistrés rognés, et pour une espace ajoutée par un clavier de téléphone.
 */

const bcrypt = require('bcryptjs');

/**
 * @param {unknown} value champ reçu
 * @returns {string|null} la saisie intacte, ou `null` si elle est absente ou faite d'espaces
 */
function readPasswordInput(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw = String(value);
  return raw.trim() ? raw : null;
}

/**
 * Compare une saisie à un hachage : telle quelle, puis sans ses espaces de bord s'il y en a.
 * @param {unknown} password
 * @param {string|null|undefined} passwordHash
 * @returns {Promise<boolean>}
 */
async function passwordMatches(password, passwordHash) {
  if (typeof passwordHash !== 'string' || !passwordHash) return false;
  const raw = String(password ?? '');
  if (await bcrypt.compare(raw, passwordHash)) return true;
  const trimmed = raw.trim();
  return !!trimmed && trimmed !== raw && bcrypt.compare(trimmed, passwordHash);
}

module.exports = { readPasswordInput, passwordMatches };
