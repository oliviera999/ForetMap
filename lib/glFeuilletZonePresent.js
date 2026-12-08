'use strict';

const { insertGameEvent } = require('./glGameEvents');

const { applyFeuilletVitalityEffects } = require('./glLoreFeuilletEffects');
const { lockGlTeamRow } = require('./glVitality');
const { getGameplaySettings } = require('./glSettings');
const {
  resolveLoreFeuilletRetrigger,
  resolveLoreBoolSetting,
} = require('./glLoreFeuilletRetrigger');

function resolveLoreSettings(gameRow, gameplaySettings) {
  return {
    retrigger: resolveLoreFeuilletRetrigger(gameRow, gameplaySettings),
    effacementEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_effacement_enabled',
      gameplaySettings,
      'loreEffacementEnabled',
      true,
    ),
    gemmeCostsEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_gemme_costs_enabled',
      gameplaySettings,
      'loreGemmeCostsEnabled',
      false,
    ),
    heartRewardsEnabled: resolveLoreBoolSetting(
      gameRow,
      'lore_heart_rewards_enabled',
      gameplaySettings,
      'loreHeartRewardsEnabled',
      true,
    ),
  };
}

const PRESENT_EVENT_TYPE = 'feuillet_zone_presented';

async function hasFeuilletZoneEvent(deps, { gameId, teamId, zoneId }) {
  const events = await deps.queryAll(
    `SELECT team_id, payload_json
       FROM gl_game_events
      WHERE game_id = ?
        AND event_type = ?
      ORDER BY id ASC`,
    [gameId, PRESENT_EVENT_TYPE],
  );

  for (const evt of events) {
    let payload = {};
    try {
      payload = evt.payload_json ? JSON.parse(evt.payload_json) : {};
    } catch (_) {
      payload = {};
    }
    const evtZoneId = String(payload.zoneId || '').trim();
    if (evtZoneId !== String(zoneId).trim()) continue;
    if (Number(evt.team_id) === Number(teamId)) return true;
  }
  return false;
}

async function canPresentFeuilletZone(deps, { gameId, teamId, zoneId }) {
  const already = await hasFeuilletZoneEvent(deps, { gameId, teamId, zoneId });
  return !already;
}

async function listPresentedFeuilletZones(deps, { gameId, teamId }) {
  const events = await deps.queryAll(
    `SELECT payload_json
       FROM gl_game_events
      WHERE game_id = ?
        AND team_id = ?
        AND event_type = ?
      ORDER BY id ASC`,
    [gameId, teamId, PRESENT_EVENT_TYPE],
  );
  const zoneIds = [];
  for (const evt of events) {
    try {
      const payload = evt.payload_json ? JSON.parse(evt.payload_json) : {};
      const zoneId = String(payload.zoneId || '').trim();
      if (zoneId) zoneIds.push(zoneId);
    } catch (_) {
      /* ignore */
    }
  }
  return zoneIds;
}

async function presentFeuilletZone(
  deps,
  {
    gameId,
    teamId,
    zoneId,
    feuilletCode,
    plateau,
    titre,
    coutGemme,
    gainCoeur,
    actorType,
    actorId,
    gameRow,
  },
) {
  // Contrôle rapide, hors transaction : il évite d'ouvrir une transaction pour rien dans le
  // cas courant. Il ne suffit pas — voir le re-contrôle sous verrou plus bas.
  const canPresent = await canPresentFeuilletZone(deps, { gameId, teamId, zoneId });
  if (!canPresent) {
    return { error: { status: 409, message: 'Zone feuillet déjà présentée pour cette équipe' } };
  }

  const gameplaySettings = await getGameplaySettings();
  const loreSettings = resolveLoreSettings(gameRow, gameplaySettings);
  const tenir = require('./glTenir').isTenirGame(gameplaySettings, gameRow);

  // Double application corrigée (« Tenir à deux », § 7.3) : la zone ne débite plus le
  // `cout_gemme` ni ne crédite le `gain_coeur` du JSON — la présentation du feuillet
  // (`POST /api/gl/lore/games/:id/feuillets/:code/present`) applique déjà ceux du feuillet.
  // Les valeurs restent renvoyées pour l'affichage.
  const feuilletPayload = {
    cout_gemme: 0,
    gain_coeur: 0,
    titre: titre || feuilletCode || zoneId,
    feuillet_code: feuilletCode || null,
  };

  let vitalityPayload = null;
  const runTx = deps.withTransaction;
  if (typeof runTx !== 'function') {
    return { error: { status: 500, message: 'Transaction indisponible' } };
  }
  let presentEvent = null;
  let alreadyPresented = false;
  await runTx(async (tx) => {
    // Le contrôle « déjà présentée » lit `gl_game_events` : deux requêtes simultanées le
    // passaient toutes deux, et l'équipe encaissait deux fois le gain de cœurs. Le verrou
    // sur la ligne d'équipe les sérialise ; la seconde relit alors un journal complet.
    await lockGlTeamRow(tx, teamId);
    const stillAvailable = await canPresentFeuilletZone(
      { queryAll: tx.queryAll.bind(tx) },
      { gameId, teamId, zoneId },
    );
    if (!stillAvailable) {
      alreadyPresented = true;
      return;
    }

    vitalityPayload = await applyFeuilletVitalityEffects(tx, {
      gameId,
      teamId,
      feuillet: feuilletPayload,
      settings: gameplaySettings,
      loreSettings,
      actorId: String(actorId),
      reason: feuilletPayload.titre,
    });
    presentEvent = await insertGameEvent(tx, {
      gameId,
      teamId,
      actorType,
      actorId: String(actorId),
      eventType: PRESENT_EVENT_TYPE,
      payload: {
        zoneId: String(zoneId),
        feuilletCode: feuilletCode || null,
        plateau: plateau != null ? Number(plateau) : null,
      },
    });
  });

  if (alreadyPresented) {
    return { error: { status: 409, message: 'Zone feuillet déjà présentée pour cette équipe' } };
  }

  return {
    presentEvent,
    zoneId: String(zoneId),
    feuilletCode: feuilletCode || null,
    titre: feuilletPayload.titre,
    // M18 (audit du 01/12/2026) : en « Tenir », une page ne coûte jamais de gemme.
    coutGemme: tenir ? 0 : Number(coutGemme) || 0,
    // Ensemble unifié (M1) : une partie « Tenir » n'affiche ni ne crédite aucun cœur.
    gainCoeur: tenir ? 0 : Number(gainCoeur) || 0,
    vitality: vitalityPayload,
  };
}

module.exports = {
  PRESENT_EVENT_TYPE,
  canPresentFeuilletZone,
  hasFeuilletZoneEvent,
  listPresentedFeuilletZones,
  presentFeuilletZone,
};
