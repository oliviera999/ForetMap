'use strict';

/**
 * Rattachement d'un lancement LTI à un compte `users` déjà connu (I-L2, I-L9, L6, L20).
 * Aucun INSERT dans `users`. Une ligne `external_identities` `provider = 'lti'` est posée
 * (ou rafraîchie) une fois le compte trouvé.
 */

const { queryOne, queryAll, execute } = require('../../database');
const { normalizeEmail } = require('../moodle/matching');
const { PROVIDER } = require('./config');
const { httpError } = require('../shared/httpError');
const { brandText } = require('../brand');
const { isN3beurRole } = require('../shared/n3beurRolesCore');

async function findUserByEmail(email) {
  if (!email) return null;
  const rows = await queryAll(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 3',
    [email],
  );
  if (!rows.length) return null;
  if (rows.length > 1) {
    throw httpError(
      409,
      'Plusieurs comptes portent cette adresse e-mail : l’entrée depuis le cours est refusée',
      {
        code: 'LTI_EMAIL_AMBIGUOUS',
      },
    );
  }
  return rows[0];
}

/**
 * @param {{ sub: string, email?: string|null, issuer: string }} identity
 * @returns {Promise<{ user: object, linked: boolean, via: 'lti'|'email'|'moodle_id' }>}
 */
async function resolveLtiUser({ sub, email, issuer }) {
  const externalId = String(sub || '').trim();
  if (!externalId) throw httpError(400, 'Identifiant LTI manquant');

  const known = await queryOne(
    `SELECT u.* FROM external_identities ei
       INNER JOIN users u ON u.id = ei.user_id
      WHERE ei.provider = ? AND ei.issuer = ? AND ei.external_id = ?
      LIMIT 1`,
    [PROVIDER, issuer, externalId],
  );
  if (known) {
    if (!Number(known.is_active)) throw httpError(403, 'Compte désactivé');
    await execute(
      'UPDATE external_identities SET last_seen_at = NOW() WHERE provider = ? AND issuer = ? AND external_id = ?',
      [PROVIDER, issuer, externalId],
    );
    return { user: known, linked: false, via: 'lti' };
  }

  // Premier rattachement (AC7, audit 2026-09-30) : l'identifiant Moodle synchronisé
  // (`external_identities` provider='moodle', posé par l'annuaire) fait foi en priorité ;
  // l'e-mail déclaré par la plateforme n'est qu'un repli. Sans cet ordre, un élève Moodle qui
  // change son e-mail sans confirmation (`emailchangeconfirmation` désactivé) entrait dans le
  // compte ForetMap non encore lié d'un autre élève.
  let user = null;
  let via = 'email';
  if (/^\d+$/.test(externalId)) {
    const moodle = await queryOne(
      `SELECT u.* FROM external_identities ei
         INNER JOIN users u ON u.id = ei.user_id
        WHERE ei.provider = 'moodle' AND ei.external_id = ? AND u.is_active = 1
        LIMIT 1`,
      [externalId],
    );
    if (moodle) {
      user = moodle;
      via = 'moodle_id';
    }
  }

  if (!user) user = await findUserByEmail(normalizeEmail(email));

  if (!user) {
    throw httpError(
      403,
      brandText(
        'Aucun compte {app} ne correspond : l’entrée depuis le cours est refusée',
        'Aucun compte ne correspond : l’entrée depuis le cours est refusée',
      ),
      {
        code: 'LTI_UNKNOWN_USER',
      },
    );
  }

  await execute(
    `INSERT INTO external_identities
       (user_id, provider, issuer, external_id, external_username, origin, linked_at, last_seen_at)
     VALUES (?, ?, ?, ?, NULL, 'linked', NOW(), NOW())
     ON DUPLICATE KEY UPDATE last_seen_at = NOW(), user_id = VALUES(user_id)`,
    [user.id, PROVIDER, issuer, externalId],
  );
  return { user, linked: true, via };
}

/** Vrai si le profil effectif du compte est un palier n3beur (profil attribué ⊕ groupes). */
async function isN3beurUser(userId) {
  const row = await queryOne(
    `SELECT r.slug, r.\`rank\`
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = ? AND ur.is_primary = 1
      LIMIT 1`,
    [userId],
  );
  return isN3beurRole(row);
}

module.exports = { resolveLtiUser, isN3beurUser };
