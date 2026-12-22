'use strict';

const { queryOne } = require('../database');

function parseGlId(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

async function getPlayerGameMembership(gameId, playerId) {
  return queryOne(
    `SELECT tm.team_id, tm.game_id
       FROM gl_team_members tm
      WHERE tm.game_id = ? AND tm.player_id = ?
      LIMIT 1`,
    [gameId, playerId],
  );
}

/**
 * La partie dont parle un élève hors de l'écran de jeu : `gameId` s'il en est membre, sinon sa
 * partie en cours la plus récente ; `null` s'il n'en a pas. `team_id` : son équipe.
 */
async function partieDeLEleve(db, playerId, gameId = null) {
  return db.queryOne(
    `SELECT g.id, g.tenir_profil, g.current_round_number, tm.team_id
       FROM gl_team_members tm
       JOIN gl_games g ON g.id = tm.game_id
      WHERE tm.player_id = ? AND (g.id = ? OR g.status IN ('live', 'paused'))
      ORDER BY (g.id = ?) DESC, g.id DESC
      LIMIT 1`,
    [playerId, gameId || 0, gameId || 0],
  );
}

async function resolveTeamContext(req, gameId, bodyTeamId) {
  if (req.glAuth.userType === 'gl_player') {
    const membership = await getPlayerGameMembership(gameId, req.glAuth.userId);
    if (!membership?.team_id) {
      return { error: { status: 403, message: 'Joueur non rattaché à une équipe' } };
    }
    return { teamId: Number(membership.team_id) };
  }
  const teamId = parseGlId(bodyTeamId);
  if (!teamId) return { error: { status: 400, message: 'teamId requis pour le MJ' } };
  const team = await queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
    teamId,
    gameId,
  ]);
  if (!team) return { error: { status: 404, message: 'Équipe introuvable' } };
  return { teamId };
}

module.exports = {
  parseGlId,
  getPlayerGameMembership,
  partieDeLEleve,
  resolveTeamContext,
};
