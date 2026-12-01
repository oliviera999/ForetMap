'use strict';

const { applyTeamVitalityDelta, resolveVitalityCaps } = require('./glVitality');

function parseFeuilletDelta(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

function computeEffacementPct(feuillet, currentPct = 0) {
  const effacement = String(feuillet?.effacement || 'non').toLowerCase();
  if (effacement === 'non') return 0;
  if (effacement === 'total' || effacement === 'oui') return 100;
  const vitesse = String(feuillet?.vitesse_effacement || 'normal').toLowerCase();
  const stepMap = {
    lente: 10,
    normal: 25,
    rapide: 40,
    accelere: 60,
    quasi_total: 90,
  };
  const step = stepMap[vitesse] ?? 25;
  if (effacement === 'partiel') return Math.min(100, currentPct + step);
  return Math.min(100, currentPct + step);
}

function canHoldFeuillet(feuillet) {
  const tenir = String(feuillet?.tenir || '').trim();
  return tenir.length > 0 && tenir !== '—' && tenir !== '-';
}

/** La partie joue-t-elle « Tenir à deux » ? (une lecture ; `false` si la partie est inconnue). */
async function partieTenir(tx, gameId, settings) {
  if (!gameId) return false;
  const { isTenirGame } = require('./glTenir');
  const game = await tx.queryOne('SELECT tenir_profil FROM gl_games WHERE id = ? LIMIT 1', [
    gameId,
  ]);
  return !!game && isTenirGame(settings, game);
}

async function applyFeuilletVitalityEffects(
  tx,
  { gameId, teamId, feuillet, settings, loreSettings, actorId, reason },
) {
  const gemmeCostsEnabled = loreSettings.gemmeCostsEnabled;
  const heartRewardsEnabled = loreSettings.heartRewardsEnabled;
  const vitalityEnabled = settings?.vitalityEnabled;
  // Une seule lecture de la partie, et seulement si un réglage peut jouer.
  const tenir =
    heartRewardsEnabled || gemmeCostsEnabled ? await partieTenir(tx, gameId, settings) : false;

  let healthDelta = 0;
  let powerDelta = 0;

  // Ensemble unifié (M1) : une seule monnaie — une partie « Tenir » ne crédite jamais de cœur,
  // quel que soit le réglage des gains par feuillet (réglage du jeu classique).
  if (heartRewardsEnabled && !tenir) {
    healthDelta += parseFeuilletDelta(feuillet.gain_coeur);
  }
  // M18 (audit du 01/12/2026) : en « Tenir », une page ne coûte jamais de gemme, quel que soit
  // le réglage `lore_gemme_costs_enabled` (réglage du jeu classique, éteint par défaut).
  if (gemmeCostsEnabled && !tenir) {
    powerDelta -= parseFeuilletDelta(feuillet.cout_gemme);
  }

  if (!vitalityEnabled || (healthDelta === 0 && powerDelta === 0)) {
    return { healthDelta, powerDelta, vitalityResults: null };
  }

  // M20 (audit du 01/12/2026) : une équipe sans membre n'a personne à débiter. Lever
  // `TEAM_EMPTY` annulait la transaction après l'écriture de l'acquis (étude d'espèce) : la page
  // n'était jamais écrite. Rien n'est appliqué (deltas nuls pour que le journal dise vrai), la
  // page s'écrit. Même traitement que M11 (`lib/glMarkerVitalityEffects.js`).
  const membre = await tx.queryOne(
    'SELECT 1 AS ok FROM gl_team_members WHERE game_id = ? AND team_id = ? LIMIT 1',
    [gameId, teamId],
  );
  if (!membre) {
    return { healthDelta: 0, powerDelta: 0, vitalityResults: null, applied: false };
  }

  const vitalityResults = await applyTeamVitalityDelta(tx, {
    gameId,
    teamId,
    healthDelta,
    powerDelta,
    caps: resolveVitalityCaps(settings),
    cause: 'feuillet',
  });
  return {
    healthDelta,
    powerDelta,
    vitalityResults,
    reason: reason || feuillet.titre || feuillet.feuillet_code,
  };
}

function maskFeuilletText(text, effacementPct) {
  const raw = String(text ?? '');
  if (!raw || effacementPct <= 0) return raw;
  if (effacementPct >= 100) return '';
  const visibleRatio = Math.max(0, 1 - effacementPct / 100);
  const visibleLen = Math.max(0, Math.floor(raw.length * visibleRatio));
  return `${raw.slice(0, visibleLen)}${raw.length > visibleLen ? '…' : ''}`;
}

module.exports = {
  parseFeuilletDelta,
  computeEffacementPct,
  canHoldFeuillet,
  applyFeuilletVitalityEffects,
  maskFeuilletText,
};
