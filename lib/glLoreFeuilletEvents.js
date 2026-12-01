'use strict';

const { queryOne, execute } = require('../database');
const { emitGlGameEvent } = require('./realtime');

function normalizeFeuilletEventRow(row) {
  let payload = {};
  try {
    payload = row.payload_json ? JSON.parse(row.payload_json) : {};
  } catch (_) {
    payload = {};
  }
  return {
    id: Number(row.id),
    gameId: Number(row.game_id),
    teamId: row.team_id != null ? Number(row.team_id) : null,
    actorType: row.actor_type,
    actorId: row.actor_id,
    eventType: row.event_type,
    payload,
    createdAt: row.created_at,
  };
}

/**
 * Une page découverte peut porter le débit de gemmes de l'équipe
 * (`vitality.vitalityResults` : identifiant et nouveau solde de chaque membre).
 * En « Tenir », ce solde ne sort pas vers une autre équipe ni la projection (garde-fou
 * « bourses privées », audit du 01/12/2026, M18). Le prof relit le payload complet.
 * Hors débit, ou hors « Tenir », le payload est inchangé. Le débit lui-même n'est pas
 * modifié ici.
 */
function evenementFeuilletSansSoldesPublics(payload, tenir) {
  const results = payload?.vitality?.vitalityResults;
  if (!tenir || !Array.isArray(results) || results.length === 0) return payload;
  const publicKeys = Object.keys(payload).filter((key) => key !== 'vitality');
  return { ...payload, private: true, publicKeys };
}

async function recordFeuilletEvent(
  gameId,
  teamId,
  actorType,
  actorId,
  eventType,
  payload,
  { tenir = false } = {},
) {
  const stored = evenementFeuilletSansSoldesPublics(payload, tenir);
  const result = await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [gameId, teamId, actorType, actorId, eventType, JSON.stringify(stored)],
  );
  // Relecture par insertId : le re-SELECT « dernier de la partie » pouvait, sous
  // concurrence, émettre l'événement d'une autre requête.
  const evt = await queryOne(
    `SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at
       FROM gl_game_events WHERE id = ?`,
    [result.insertId],
  );
  if (evt) emitGlGameEvent(gameId, normalizeFeuilletEventRow(evt));
}

module.exports = {
  evenementFeuilletSansSoldesPublics,
  recordFeuilletEvent,
};
