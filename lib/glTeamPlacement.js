'use strict';

/**
 * Placement des équipes d'une partie G&L sur le plateau de son chapitre.
 *
 * - `placeTeamsOnPathStart` : chemin numéroté → toutes les équipes sur la case départ (premier
 *   démarrage, `routes/gl/games/status.js`).
 * - `resetTeamsForNewChapter` : changement de chapitre d'une partie classique en pause (P4, audit
 *   G&L du 01/12/2026) → case départ du nouveau plateau, ou positions remises à `NULL` en
 *   déplacement libre ou sans case départ (état d'avant le premier démarrage).
 *
 * Les deux fonctions s'exécutent dans la transaction de l'appelant (`tx`).
 */

const {
  sortMarkersByPath,
  resolveBoardMovementMode,
  resolveBoardPathStartIndex,
  startMarker,
} = require('./glBoardPath');

/**
 * Pose toutes les équipes de la partie sur la case départ du chemin numéroté.
 * @returns {Promise<boolean>} `true` si les équipes ont été placées
 */
async function placeTeamsOnPathStart(tx, gameId, gameRow) {
  if (!gameRow?.chapter_id) return false;
  if (resolveBoardMovementMode(gameRow) !== 'numbered_path') return false;
  const markerRows = await tx.queryAll(
    `SELECT id, x_pct, y_pct, order_index
       FROM gl_chapter_markers
      WHERE chapter_id = ?
      ORDER BY order_index ASC, id ASC`,
    [gameRow.chapter_id],
  );
  const sorted = sortMarkersByPath(markerRows);
  const start = startMarker(sorted, resolveBoardPathStartIndex(gameRow));
  if (!start?.marker) return false;
  // Mêmes valeurs pour toutes les équipes : un seul UPDATE sur la partie.
  await tx.execute(
    `UPDATE gl_teams
        SET position_marker_id = ?,
            position_x_pct = ?,
            position_y_pct = ?,
            updated_at = NOW()
      WHERE game_id = ?`,
    [start.marker.id, Number(start.marker.x_pct), Number(start.marker.y_pct), gameId],
  );
  return true;
}

/**
 * Nouveau chapitre : les équipes quittent les repères de l'ancien plateau. Case départ du nouveau
 * plateau en chemin numéroté ; sinon positions remises à `NULL`.
 */
async function resetTeamsForNewChapter(tx, gameId, gameRow) {
  if (await placeTeamsOnPathStart(tx, gameId, gameRow)) return;
  await tx.execute(
    `UPDATE gl_teams
        SET position_marker_id = NULL,
            position_x_pct = NULL,
            position_y_pct = NULL,
            updated_at = NOW()
      WHERE game_id = ?`,
    [gameId],
  );
}

module.exports = { placeTeamsOnPathStart, resetTeamsForNewChapter };
