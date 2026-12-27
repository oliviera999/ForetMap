function safeJsonParse(raw, fallback = null) {
  if (raw == null) return fallback;
  try {
    return JSON.parse(String(raw));
  } catch (_) {
    return fallback;
  }
}

function normalizeEventRow(row) {
  return {
    id: Number(row.id),
    gameId: String(row.game_id),
    teamId: row.team_id ? Number(row.team_id) : null,
    actorType: String(row.actor_type || 'system'),
    actorId: row.actor_id ? String(row.actor_id) : null,
    eventType: String(row.event_type || ''),
    payload: safeJsonParse(row.payload_json, {}),
    createdAt: row.created_at,
  };
}

/**
 * Rejoue les evenements pour reconstituer l'etat de partie (positions, tour courant, scores,
 * fil narratif, actions en attente). N'effectue aucune ecriture : pur replay.
 *
 * Etat de retour :
 *  - gameStatus, currentTeamId
 *  - markersByTeamId  { [teamId]: markerId | null }
 *  - positionsByTeamId { [teamId]: { xp: number | null, yp: number | null, markerId: number | null } }
 *  - scoresByTeamId   { [teamId]: number }
 *  - pendingActions   [{ actionRequestId, teamId, playerId, actionType, payload, createdAt }]
 *  - narrations       [{ id, text, createdAt }]
 *  - timeline         tous les evenements normalises
 */
function replayGameEvents(events, initialState = {}) {
  const state = {
    gameStatus: initialState.gameStatus || 'draft',
    currentTeamId: initialState.currentTeamId != null ? Number(initialState.currentTeamId) : null,
    currentRoundNumber:
      initialState.currentRoundNumber != null ? Number(initialState.currentRoundNumber) : 0,
    teamsById: { ...(initialState.teamsById || {}) },
    markersByTeamId: { ...(initialState.markersByTeamId || {}) },
    positionsByTeamId: { ...(initialState.positionsByTeamId || {}) },
    scoresByTeamId: { ...(initialState.scoresByTeamId || {}) },
    pendingActions: [],
    narrations: [],
    timeline: [],
  };

  const pendingById = new Map();

  for (const evt of events || []) {
    const event = normalizeEventRow(evt);
    state.timeline.push(event);

    switch (event.eventType) {
      case 'move': {
        if (event.teamId == null) break;
        const markerId = event.payload?.markerId != null ? Number(event.payload.markerId) : null;
        const xp = event.payload?.xp != null ? Number(event.payload.xp) : null;
        const yp = event.payload?.yp != null ? Number(event.payload.yp) : null;
        state.markersByTeamId[event.teamId] = markerId;
        state.positionsByTeamId[event.teamId] = {
          markerId,
          xp: Number.isFinite(xp) ? xp : null,
          yp: Number.isFinite(yp) ? yp : null,
        };
        break;
      }
      case 'game_status': {
        if (event.payload?.status) {
          state.gameStatus = String(event.payload.status);
        }
        break;
      }
      case 'turn_change': {
        const nextTeamId = event.payload?.teamId != null ? Number(event.payload.teamId) : null;
        state.currentTeamId = nextTeamId;
        break;
      }
      case 'round_start': {
        const roundNumber =
          event.payload?.roundNumber != null ? Number(event.payload.roundNumber) : null;
        if (Number.isFinite(roundNumber)) state.currentRoundNumber = roundNumber;
        break;
      }
      case 'narration': {
        const text = String(event.payload?.text || '').trim();
        if (text) {
          state.narrations.push({ id: event.id, text, createdAt: event.createdAt });
        }
        break;
      }
      case 'score': {
        if (event.teamId == null) break;
        const delta = Number(event.payload?.delta);
        if (!Number.isFinite(delta)) break;
        const current = Number(state.scoresByTeamId[event.teamId] || 0);
        state.scoresByTeamId[event.teamId] = current + delta;
        break;
      }
      case 'action_request': {
        const actionRequestId =
          event.payload?.actionRequestId != null ? Number(event.payload.actionRequestId) : null;
        if (actionRequestId == null) break;
        const item = {
          actionRequestId,
          teamId: event.teamId,
          playerId: event.payload?.playerId != null ? Number(event.payload.playerId) : null,
          actionType: String(event.payload?.actionType || ''),
          payload: event.payload?.payload || {},
          createdAt: event.createdAt,
        };
        pendingById.set(actionRequestId, item);
        break;
      }
      case 'action_resolved': {
        const actionRequestId =
          event.payload?.actionRequestId != null ? Number(event.payload.actionRequestId) : null;
        if (actionRequestId == null) break;
        pendingById.delete(actionRequestId);
        break;
      }
      default:
        // evenements non typeés : conservés uniquement dans la timeline.
        break;
    }
  }

  state.pendingActions = Array.from(pendingById.values());
  return state;
}

const GAME_EVENT_SELECT_BY_ID =
  'SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at FROM gl_game_events WHERE id = ?';

/**
 * Insère un événement de partie puis relit la ligne par son insertId.
 * Remplace le motif « INSERT puis re-SELECT ORDER BY id DESC LIMIT 1 » qui,
 * sous concurrence, pouvait relire (et émettre) l'événement d'une autre requête.
 * `db` : exécuteur ({ execute, queryOne }) — le module database ou une transaction.
 * Retourne la ligne normalisée (normalizeEventRow), prête pour emitGlGameEvent.
 */
async function insertGameEvent(
  db,
  { gameId, teamId = null, actorType, actorId = null, eventType, payload },
) {
  // Olu « première fois » (ensemble unifié, M8) : la première occurrence d'un geste porte la
  // ligne qui le dit (`payload.olu`). Sans effet hors des types concernés et hors « Tenir ».
  const complet = await require('./glTenirOlu').avecPremieresFois(db, {
    gameId,
    teamId,
    eventType,
    payload,
  });
  const result = await db.execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [gameId, teamId, actorType, actorId, eventType, JSON.stringify(complet ?? {})],
  );
  const row = await db.queryOne(GAME_EVENT_SELECT_BY_ID, [result.insertId]);
  return normalizeEventRow(row);
}

/**
 * « Tenir à deux » : un événement dont le payload porte `private: true` (retrait, chapardeur,
 * nid rendu, note d'un bilan Team Spirit) n'est servi qu'au prof. Pour un joueur ou une
 * projection, le payload est réduit à son type et aux champs publics déclarés (`publicKeys`).
 * Filtre unique, appliqué par `readGameState` et par `GET /api/gl/journal/games/:id`.
 *
 * Un évènement de `EVENEMENTS_DE_L_EQUIPE` n'existe que pour son équipe (`viewer.teamId`) : son
 * seul type, avec l'équipe, dit déjà l'état de ses bourses.
 */
const EVENEMENTS_DE_L_EQUIPE = new Set(['olu_bourse_pleine']);

function redactGameEventsForViewer(events, viewer) {
  if (!viewer || viewer.kind === 'mj') return events;
  const out = [];
  for (const evt of events || []) {
    const payload = evt?.payload && typeof evt.payload === 'object' ? evt.payload : {};
    if (EVENEMENTS_DE_L_EQUIPE.has(String(evt?.eventType || ''))) {
      const equipe = Number(evt.teamId ?? payload.teamId);
      if (viewer.teamId == null || Number(viewer.teamId) !== equipe) continue;
    }
    if (payload.private !== true) {
      out.push(evt);
      continue;
    }
    const publicKeys = Array.isArray(payload.publicKeys) ? payload.publicKeys : [];
    const reduced = {};
    for (const key of publicKeys) if (key in payload) reduced[key] = payload[key];
    out.push({ ...evt, payload: { ...reduced, redacted: true } });
  }
  return out;
}

module.exports = {
  safeJsonParse,
  normalizeEventRow,
  replayGameEvents,
  insertGameEvent,
  redactGameEventsForViewer,
};
