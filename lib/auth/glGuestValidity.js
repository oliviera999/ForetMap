'use strict';

/**
 * Validité d'un jeton invité Gnomes & Licornes, vérifiée à chaque requête par l'hydratation
 * (`lib/auth/glHydration.js`) — audit G&L du 30/11, A11, décision du 1er décembre 2026.
 *
 * Avant : tout `gl_guest` recevait `gl.read` du catalogue RBAC (rôle `gl_observateur`), quel
 * que soit l'état de son jeton. Une tablette dont la demande était en attente ou refusée, une
 * projection révoquée ou un jeton de découverte émis avant la coupure du mode lisaient donc
 * encore les 28 routes de contenu.
 *
 * Trois familles de jeton invité :
 * - **session d'équipe** (claim `team_session`) : valable si la ligne `gl_guest_tokens` est
 *   acceptée, non révoquée, non expirée, et la partie non close. Invalide → l'identité est
 *   gardée (pour que `GET /class-link/demande` réponde `en_attente` ou `refusee`), mais aucune
 *   permission ;
 * - **projection** (claim `projection`) : valable si le jeton n'est pas révoqué
 *   (`isProjectionValid`). Invalide → aucune permission ;
 * - **découverte** (ni l'un ni l'autre) : valable tant que le mode découverte est allumé
 *   (`lib/glGuestMode.js`). Coupé → la session ne vaut plus rien (401).
 *
 * Lecture seule : aucune écriture ici (le passage d'une tablette, `last_seen_at`, est noté par
 * le middleware qui la laisse jouer, `validateTeamSession`).
 */

const { hashJti } = require('../glGuestToken');
const { isProjectionValid } = require('../glProjection');
const { isGlGuestModeEnabled } = require('../glGuestMode');

const TEAM_SESSION_KIND = 'team_session';

/**
 * Session d'équipe encore valable, sans rien écrire (même contrôle que
 * `findValidTeamSession`, `lib/glGuestToken.js`).
 * @returns {Promise<{ id: number, gameId: number, teamId: number, classId: number|null,
 *   aNoter: boolean }|null>}
 */
async function readValidTeamSession(db, teamSession) {
  const jti = String(teamSession?.jti || '');
  const gameId = Number(teamSession?.gameId) || 0;
  const teamId = Number(teamSession?.teamId) || 0;
  if (!jti || !gameId || !teamId) return null;
  const row = await db.queryOne(
    `SELECT t.id, t.game_id, t.team_id, t.class_id,
            (t.last_seen_at IS NULL OR t.last_seen_at < DATE_SUB(NOW(), INTERVAL 60 SECOND)) AS a_noter
       FROM gl_guest_tokens t
       INNER JOIN gl_games g ON g.id = t.game_id
       INNER JOIN gl_teams e ON e.id = t.team_id AND e.game_id = t.game_id
      WHERE t.jti_hash = ? AND t.kind = ? AND t.revoked_at IS NULL AND t.expires_at > NOW()
        AND t.accepted_at IS NOT NULL AND g.status <> 'ended'
      LIMIT 1`,
    [hashJti(jti), TEAM_SESSION_KIND],
  );
  if (!row || Number(row.game_id) !== gameId || Number(row.team_id) !== teamId) return null;
  return {
    id: Number(row.id),
    gameId: Number(row.game_id),
    teamId: Number(row.team_id),
    classId: row.class_id != null ? Number(row.class_id) : null,
    aNoter: Number(row.a_noter) === 1,
  };
}

/**
 * Évalue un jeton invité à partir de ses claims vérifiés.
 *
 * @param {object} claims claims JWT vérifiés d'un `gl_guest`
 * @param {{ queryOne: Function }} db accès BDD en lecture
 * @returns {Promise<
 *   | { kind: 'team_session', valid: boolean, session: object|null }
 *   | { kind: 'projection', valid: boolean }
 *   | { kind: 'decouverte', valid: boolean }
 * >} `valid: false` pour une découverte = session à refuser (401) ; pour les deux autres
 *   familles = identité gardée, aucune permission.
 */
async function evaluateGlGuestToken(claims, db) {
  if (claims?.team_session && typeof claims.team_session === 'object') {
    const session = await readValidTeamSession(db, claims.team_session);
    return { kind: 'team_session', valid: !!session, session };
  }
  if (claims?.projection && typeof claims.projection === 'object') {
    const valid = await isProjectionValid(db, claims.projection, Number(claims.projection.gameId));
    return { kind: 'projection', valid: !!valid };
  }
  return { kind: 'decouverte', valid: await isGlGuestModeEnabled(db) };
}

module.exports = {
  readValidTeamSession,
  evaluateGlGuestToken,
};
