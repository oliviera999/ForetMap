'use strict';

const {
  parseVitalityDelta,
  lockGlTeamRow,
  applyTeamVitalityDelta,
  applyPlayerVitalityDelta,
  resolveVitalityCaps,
} = require('./glVitality');
const { resolveMarkerEffects } = require('./glMarkerEffects');
const { markerTonaliteCore, resolveTenirCaseEffet } = require('./shared/glTenirCaseEffetCore');

/** Tonalité d'une case (`eventMeta.tonalite`) : `trame`, `souffle`, ou autre. */
function markerTonalite(marker) {
  return markerTonaliteCore(marker);
}

/**
 * « Tenir à deux » (spec § 4, ensemble unifié M3) : deltas réellement appliqués à l'arrivée sur
 * une case — Trame = +1 gemme, Souffle = un seul dé au tour suivant (sauf Sentier), cases
 * positives sans ressource, pertes et reculs neutralisés. Délègue au noyau partagé `glTenirCaseEffetCore`, le même que
 * celui qui met l'effet en mots pour l'élève : affichage et moteur ne peuvent pas diverger.
 */
function resolveTenirMarkerDeltas(
  marker,
  teamType,
  resolved,
  { sentierActif = false, casesPositives = 'neutre' } = {},
) {
  const effet = resolveTenirCaseEffet(marker, teamType, {
    resolved: resolved ?? null,
    sentierActif,
    casesPositives,
  });
  const out = {
    healthDelta: effet.healthDelta,
    powerDelta: effet.powerDelta,
    moveDelta: effet.moveDelta,
    tonalite: effet.tonalite,
    unDe: effet.unDe === true,
  };
  if (effet.sentier) out.sentier = true;
  return out;
}

/** Cause du grand livre selon la tonalité de la case (Trame, Souffle, positive, autre). */
function ledgerCauseForTonalite(tonalite) {
  const t = String(tonalite || '').toLowerCase();
  if (t === 'trame') return 'trame';
  if (t === 'souffle') return 'case_souffle';
  if (t === 'positif') return 'case_positive';
  return 'case_plateau';
}

function parseMarkerIdFromPayload(payloadJson) {
  try {
    const payload = payloadJson ? JSON.parse(payloadJson) : {};
    const markerId = Number(payload.markerId);
    return Number.isFinite(markerId) ? markerId : null;
  } catch (_) {
    return null;
  }
}

async function hasMarkerVitalityApplied(deps, { gameId, teamId, markerId }) {
  const events = await deps.queryAll(
    `SELECT payload_json
       FROM gl_game_events
      WHERE game_id = ?
        AND team_id = ?
        AND event_type = 'marker_effect'
      ORDER BY id ASC`,
    [gameId, teamId],
  );
  const targetId = Number(markerId);
  for (const evt of events) {
    if (parseMarkerIdFromPayload(evt.payload_json) === targetId) {
      return true;
    }
  }
  return false;
}

function resolveMarkerVitalityDeltas(resolved) {
  return {
    healthDelta: parseVitalityDelta(resolved?.deltaPv),
    powerDelta: parseVitalityDelta(resolved?.deltaGems),
    moveDelta: parseVitalityDelta(resolved?.deltaMove),
  };
}

function hasNonZeroVitalityDeltas(healthDelta, powerDelta) {
  return healthDelta !== 0 || powerDelta !== 0;
}

/**
 * Chaque joueur ciblé appartient-il bien à l'équipe de cette partie ?
 *
 * `playerIds` désigne des lignes de `gl_players`, pas des membres de l'équipe : rien
 * n'obligeait l'identifiant reçu à faire partie du roster. Un appelant pouvait donc
 * créditer ou débiter le joueur d'une autre équipe, d'une autre classe, ou un compte
 * ne participant à aucune partie. On refuse en bloc plutôt que d'appliquer partiellement.
 *
 * @throws {Error} `PLAYER_NOT_ON_TEAM` (status 400) au premier joueur hors roster
 */
async function assertPlayersOnTeam(tx, { gameId, teamId, playerIds }) {
  for (const playerId of playerIds) {
    const row = await tx.queryOne(
      `SELECT 1 AS ok
         FROM gl_team_members
        WHERE game_id = ? AND team_id = ? AND player_id = ?
        LIMIT 1`,
      [gameId, teamId, playerId],
    );
    if (!row) {
      const err = new Error('PLAYER_NOT_ON_TEAM');
      err.status = 400;
      throw err;
    }
  }
}

/**
 * Applique les deltas cœurs/gemmes d'un repère à l'équipe (chaque membre) ou à des joueurs ciblés.
 * Même mécanique que les sortilèges (solde par joueur) et les zones feuillets (équipe entière).
 */
async function applyMarkerVitalityEffects(
  tx,
  {
    gameId,
    teamId,
    marker,
    teamType,
    settings,
    playerIds = null,
    skipIfAlreadyApplied = true,
    checkAlreadyApplied = null,
    tenir = false,
    sentierActif = false,
    casesPositives = 'neutre',
    // E4 : équipe dont la réserve reçoit le surplus d'un gain au plafond (mode tenir).
    reserveTeamId = null,
  },
) {
  const resolved = resolveMarkerEffects(marker, teamType);
  // « Tenir à deux » : une case Trame (+1 gemme) ou Souffle (un seul dé) agit même sans bloc
  // `effects`.
  if (!resolved && !(tenir && ['trame', 'souffle'].includes(markerTonalite(marker)))) {
    return { applied: false, reason: 'NO_EFFECT', resolvedEffect: null };
  }

  const deltas = tenir
    ? resolveTenirMarkerDeltas(marker, teamType, resolved, { sentierActif, casesPositives })
    : resolveMarkerVitalityDeltas(resolved);
  const { healthDelta, powerDelta, moveDelta } = deltas;
  const vitalityEnabled = settings?.vitalityEnabled === true;
  const caps = resolveVitalityCaps(settings);
  const vitalityRequired = vitalityEnabled && hasNonZeroVitalityDeltas(healthDelta, powerDelta);

  const base = {
    resolvedEffect: resolved,
    healthDelta,
    powerDelta,
    moveDelta,
    // M3 : plus de tour passé en mode tenir.
    passTurn: tenir || deltas.sentier ? false : Boolean(resolved?.passTurn),
    unDe: deltas.unDe === true,
    tonalite: deltas.tonalite || null,
    sentier: deltas.sentier === true,
    vitalityRequired,
    vitalityResults: null,
    vitalityTarget: 'team',
    alreadyApplied: false,
  };

  if (!vitalityRequired) {
    return { ...base, applied: false, reason: 'NO_VITALITY_DELTA' };
  }

  // Verrou AVANT le contrôle d'idempotence : c'est ce contrôle que la concurrence
  // prenait en défaut, pas l'écriture qui le suit.
  await lockGlTeamRow(tx, teamId);

  const alreadyApplied =
    typeof checkAlreadyApplied === 'function'
      ? await checkAlreadyApplied()
      : skipIfAlreadyApplied
        ? await hasMarkerVitalityApplied(
            { queryAll: tx.queryAll.bind(tx) },
            { gameId, teamId, markerId: marker.id },
          )
        : false;

  if (alreadyApplied) {
    return { ...base, applied: false, alreadyApplied: true, reason: 'ALREADY_APPLIED' };
  }

  // Dédoublonné : le même identifiant listé deux fois appliquerait le delta deux fois.
  const normalizedPlayerIds = Array.isArray(playerIds)
    ? [...new Set(playerIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))]
    : [];

  let vitalityResults;
  let vitalityTarget = 'team';

  if (normalizedPlayerIds.length > 0) {
    await assertPlayersOnTeam(tx, { gameId, teamId, playerIds: normalizedPlayerIds });
    vitalityTarget = 'players';
    vitalityResults = [];
    for (const playerId of normalizedPlayerIds) {
      const updated = await applyPlayerVitalityDelta(tx, {
        playerId,
        healthDelta,
        powerDelta,
        caps,
        cause: ledgerCauseForTonalite(deltas.tonalite),
        gameId,
        reserveTeamId,
      });
      vitalityResults.push(updated);
    }
  } else {
    // M11 (audit du 30 novembre 2026) : une équipe sans membre n'a personne à créditer. Lever
    // `TEAM_EMPTY` ici annulait toute l'arrivée — et le jet avec elle : l'équipe ne pouvait
    // jamais s'arrêter sur une Trame. Rien n'est appliqué (deltas remis à zéro pour que le
    // journal dise vrai), l'arrivée continue. Rien n'a été écrit plus haut : verrou et
    // contrôle d'idempotence ne font que lire. La route `vitality.js`, elle, garde l'erreur.
    const membre = await tx.queryOne(
      'SELECT 1 AS ok FROM gl_team_members WHERE game_id = ? AND team_id = ? LIMIT 1',
      [gameId, teamId],
    );
    if (!membre) {
      return { ...base, healthDelta: 0, powerDelta: 0, applied: false, reason: 'TEAM_EMPTY' };
    }
    vitalityResults = await applyTeamVitalityDelta(tx, {
      gameId,
      teamId,
      healthDelta,
      powerDelta,
      caps,
      cause: ledgerCauseForTonalite(deltas.tonalite),
      reserveTeamId,
    });
  }

  return {
    ...base,
    applied: true,
    vitalityResults,
    vitalityTarget,
    vitalityPlayerIds: normalizedPlayerIds.length > 0 ? normalizedPlayerIds : null,
  };
}

function buildMarkerEffectEventPayload({
  marker,
  resolved,
  healthDelta,
  powerDelta,
  moveDelta,
  passTurn,
  reason,
  vitalityTarget,
  vitalityPlayerIds,
  autoMoveApplied = false,
}) {
  return {
    markerId: Number(marker.id),
    markerLabel: marker.label,
    eventType: marker.event_type,
    branch: resolved?.branch ?? null,
    healthDelta,
    powerDelta,
    moveDelta,
    passTurn: Boolean(passTurn),
    reason,
    vitalityTarget: vitalityTarget || 'team',
    autoMoveApplied: Boolean(autoMoveApplied),
    ...(vitalityPlayerIds?.length ? { playerIds: vitalityPlayerIds } : {}),
  };
}

module.exports = {
  parseMarkerIdFromPayload,
  hasMarkerVitalityApplied,
  markerTonalite,
  ledgerCauseForTonalite,
  resolveTenirMarkerDeltas,
  resolveMarkerVitalityDeltas,
  hasNonZeroVitalityDeltas,
  assertPlayersOnTeam,
  applyMarkerVitalityEffects,
  buildMarkerEffectEventPayload,
};
