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
 * En « Tenir », tout évènement de page qui porte une clé `vitality` est privé, qu'il y ait eu
 * débit ou non (garde-fou « bourses privées », audit du 01/12/2026, M18) : une autre équipe et
 * la projection voient la page (`publicKeys`), pas la clé `vitality`. Le prof relit le payload
 * complet. Hors « Tenir », ou sans clé `vitality`, le payload est inchangé.
 */
function evenementFeuilletSansSoldesPublics(payload, tenir) {
  if (!tenir || !payload || typeof payload !== 'object' || !('vitality' in payload)) {
    return payload;
  }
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
