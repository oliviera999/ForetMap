const express = require('express');
const { queryOne, withTransaction } = require('../../../database');
const { requireGlPermission } = require('../../../middleware/requireGlAuth');
const { emitGlGameEvent } = require('../../../lib/realtime');
const { getGameplaySettings } = require('../../../lib/glSettings');
const {
  parseVitalityDelta,
  applyPlayerVitalityDelta,
  applyTeamVitalityDelta,
  resolveVitalityError,
  resolveVitalityCaps,
} = require('../../../lib/glVitality');
const { isTenirGame, resolveTenirSettings, surplusReserveActif } = require('../../../lib/glTenir');
const { normalizeOptionalString } = require('../../../lib/shared/httpHelpers');

/**
 * « Tenir à deux » (spec § 8) : le geste exceptionnel du prof sur une bourse exige un motif
 * (≥ 3 caractères), reste borné à ±3 et respecte le plafond de jeu. Ensemble unifié (M1) : une
 * seule monnaie — le geste ne porte que sur les gemmes ; un delta de cœurs est refusé.
 * `tenir` : partie « Tenir » — l'évènement du geste est alors privé (S13, garde-fou 6).
 * @returns {{ ok: true, caps: object, tenir: boolean, reserve: boolean } | { ok: false, error: string }}
 */
async function resolveTenirVitalityRules(settings, gameRow, { healthDelta, powerDelta, reason }) {
  // Jeu classique : le plafond de jeu vaut aussi pour le geste du prof (0 = pas de plafond).
  const caps = resolveVitalityCaps(settings);
  if (!isTenirGame(settings, gameRow)) return { ok: true, caps, tenir: false, reserve: false };
  const h = parseVitalityDelta(healthDelta);
  const p = parseVitalityDelta(powerDelta);
  if (h !== 0) {
    return {
      ok: false,
      error: 'En mode « Tenir à deux », la bourse ne compte que des gemmes (powerDelta)',
    };
  }
  const motif = normalizeOptionalString(reason);
  if (!motif || motif.length < 3) {
    return {
      ok: false,
      error: 'Un motif (3 caractères au moins) est obligatoire en mode « Tenir à deux »',
    };
  }
  if (Math.abs(p) > 3) {
    return { ok: false, error: 'Delta borné à ±3 gemmes en mode « Tenir à deux »' };
  }
  // Au plafond, le surplus va à la réserve de la caravane, comme tout gain du jeu. Pas après le
  // camp : la réserve y est éteinte, plus aucun sort ne la dépenserait.
  const reserve =
    String(gameRow.status) !== 'ended' &&
    surplusReserveActif(resolveTenirSettings(settings, gameRow));
  return { ok: true, caps, tenir: true, reserve };
}
const asyncHandler = require('../../../lib/asyncHandler');
// O10 — helpers runtime à I/O (DB) partagés via lib/gl/gamesRuntime.js (déplacement pur).
const {
  ensurePlayerInGameClass,
  recordVitalityChangeEvent,
} = require('../../../lib/gl/gamesRuntime');
const { parseId } = require('../../../lib/shared/httpHelpers');
const { verrouillerTourTx } = require('../../../lib/glVerrouTour');

/** Colonnes dont dépendent les règles d'une bourse (mode, réglages de la partie). */
const GAME_RULES_SQL = `SELECT id, status, tenir_profil, tenir_surface, tenir_overrides_json
   FROM gl_games WHERE id = ? LIMIT 1`;

const router = express.Router();

router.post(
  '/games/:id/vitality/player',
  requireGlPermission('gl.event.emit'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const playerId = parseId(req.body?.playerId);
    const healthDelta = req.body?.healthDelta;
    const powerDelta = req.body?.powerDelta;
    const reason = req.body?.reason;
    if (!gameId || !playerId) {
      return res.status(400).json({ error: 'gameId et playerId requis' });
    }
    if (parseVitalityDelta(healthDelta) === 0 && parseVitalityDelta(powerDelta) === 0) {
      return res
        .status(400)
        .json({ error: 'Au moins un delta (healthDelta ou powerDelta) non nul requis' });
    }
    const settings = await getGameplaySettings();
    if (!settings.vitalityEnabled) {
      return res
        .status(409)
        .json({ error: 'Points de vie et de pouvoir désactivés dans les réglages' });
    }
    const game = await queryOne(GAME_RULES_SQL, [gameId]);
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });
    const rules = await resolveTenirVitalityRules(settings, game, {
      healthDelta,
      powerDelta,
      reason,
    });
    if (!rules.ok) return res.status(400).json({ error: rules.error });
    try {
      await ensurePlayerInGameClass(playerId, gameId);
      let result;
      let vitalityEvent;
      await withTransaction(async (tx) => {
        // Même ordre de verrous que les gestes du tour, avant toute lecture.
        if (rules.tenir) await verrouillerTourTx(tx, gameId);
        const equipe = rules.reserve
          ? await tx.queryOne(
              'SELECT team_id FROM gl_team_members WHERE game_id = ? AND player_id = ? LIMIT 1',
              [gameId, playerId],
            )
          : null;
        result = await applyPlayerVitalityDelta(tx, {
          playerId,
          healthDelta,
          powerDelta,
          caps: rules.caps,
          cause: 'geste_prof',
          gameId,
          reserveTeamId: equipe ? Number(equipe.team_id) : null,
        });
        vitalityEvent = await recordVitalityChangeEvent(tx, {
          gameId,
          teamId: null,
          actorId: String(req.glAuth.userId),
          healthDelta,
          powerDelta,
          reason,
          results: [result],
          tenir: rules.tenir,
        });
      });
      // S11 : la ligne émise est celle que la transaction a écrite (jamais relue hors transaction).
      emitGlGameEvent(gameId, vitalityEvent);
      return res.status(200).json({ ok: true, result });
    } catch (err) {
      const mapped = resolveVitalityError(err);
      if (mapped) return res.status(mapped.status).json({ error: mapped.error });
      throw err;
    }
  }),
);

router.post(
  '/games/:id/vitality/team',
  requireGlPermission('gl.event.emit'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const teamId = parseId(req.body?.teamId);
    const healthDelta = req.body?.healthDelta;
    const powerDelta = req.body?.powerDelta;
    const reason = req.body?.reason;
    if (!gameId || !teamId) {
      return res.status(400).json({ error: 'gameId et teamId requis' });
    }
    if (parseVitalityDelta(healthDelta) === 0 && parseVitalityDelta(powerDelta) === 0) {
      return res
        .status(400)
        .json({ error: 'Au moins un delta (healthDelta ou powerDelta) non nul requis' });
    }
    const settings = await getGameplaySettings();
    if (!settings.vitalityEnabled) {
      return res
        .status(409)
        .json({ error: 'Points de vie et de pouvoir désactivés dans les réglages' });
    }
    const team = await queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
      teamId,
      gameId,
    ]);
    if (!team) return res.status(404).json({ error: 'Équipe introuvable' });
    const gameRow = await queryOne(GAME_RULES_SQL, [gameId]);
    const rules = await resolveTenirVitalityRules(settings, gameRow, {
      healthDelta,
      powerDelta,
      reason,
    });
    if (!rules.ok) return res.status(400).json({ error: rules.error });
    try {
      let results;
      let vitalityEvent;
      await withTransaction(async (tx) => {
        // Même ordre de verrous que les gestes du tour, avant toute lecture.
        if (rules.tenir) await verrouillerTourTx(tx, gameId);
        results = await applyTeamVitalityDelta(tx, {
          gameId,
          teamId,
          healthDelta,
          powerDelta,
          caps: rules.caps,
          cause: 'geste_prof',
          reserveTeamId: rules.reserve ? teamId : null,
        });
        vitalityEvent = await recordVitalityChangeEvent(tx, {
          gameId,
          teamId,
          actorId: String(req.glAuth.userId),
          healthDelta,
          powerDelta,
          reason,
          results,
          tenir: rules.tenir,
        });
      });
      // S11 : la ligne émise est celle que la transaction a écrite (jamais relue hors transaction).
      emitGlGameEvent(gameId, vitalityEvent);
      return res.status(200).json({ ok: true, results });
    } catch (err) {
      const mapped = resolveVitalityError(err);
      if (mapped) return res.status(mapped.status).json({ error: mapped.error });
      throw err;
    }
  }),
);

module.exports = router;
