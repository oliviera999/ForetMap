'use strict';

/**
 * Éligibilité au point d'une bonne réponse QCM en partie (jeu classique).
 *
 * Audit sécurité 2026-09-30 (GL2) : avant ce correctif, `POST /api/gl/games/:id/qcm/answer`
 * créditait +1 à chaque bonne réponse portée par N'IMPORTE QUEL jeton de présentation valide ;
 * boucler « présenter → répondre » gonflait le score sans limite.
 *
 * Audit G&L du 01/12/2026 (P5, décision du prof) : un point quand l'équipe répond juste à la
 * question de la case où elle ARRIVE, par son jet ou déplacée par le MJ. Un effet de case ou un
 * sort ne compte pas, ni une question présentée à distance par le MJ. Concrètement :
 *
 * - à la présentation (`present-question`, branche classique), `resolvePresentationArrivalId`
 *   lit l'arrivée de l'équipe sur le repère : son DERNIER `move`, s'il va vers ce repère et
 *   consomme le jet (`moveConsumesDiceRoll` : ni effet de case, ni sort), et seulement si
 *   l'équipe est posée sur le repère. Cet `arrivalId` est gravé dans le jeton ; présentation à
 *   distance par le MJ, pose sans déplacement, effet de case ou sort → pas d'`arrivalId` ;
 * - à la réponse, `resolveGameQcmScoreEligibility` ne rapporte que si :
 *   1. le jeton porte un `arrivalId` (sinon `no_arrival`) ;
 *   2. c'est encore la dernière arrivée de l'équipe — aucun déplacement depuis, de quelque
 *      nature (sinon `arrival_outdated`) ;
 *   3. cette arrivée n'a pas déjà rapporté (sinon `arrival_already_scored`) ;
 *   4. (partie, équipe, question) n'a pas déjà été crédité — sauf réglage de re-déclenchement
 *      `every_arrival`, où une NOUVELLE arrivée réarme la question (sinon
 *      `question_already_scored`).
 *
 * La réponse reste corrigée (feedback, glossaire) ; seul le point est refusé
 * (`scoreDelta: 0`, `scoreSkippedReason`).
 *
 * Les lectures se font dans la transaction du score, après verrouillage de la ligne d'équipe
 * (`SELECT … FOR UPDATE`) : deux réponses simultanées de la même équipe sont sérialisées.
 */

const { normalizeMarkerQuestionRetrigger } = require('./glMarkerEventConfig');

const QCM_SCORE_REASON = 'Bonne réponse QCM';

function parsePayload(json) {
  try {
    return json ? JSON.parse(json) : {};
  } catch (_) {
    return {};
  }
}

/**
 * Arrivée à laquelle lier une présentation de repère (P5) : id du dernier `move` de l'équipe
 * s'il la pose sur ce repère et consomme le jet ; sinon `null`.
 *
 * @param {{ queryOne: Function }} deps
 * @param {{ gameId: number, teamId: number, markerId: number, positionMarkerId: number|null }} args
 * @returns {Promise<number|null>}
 */
async function resolvePresentationArrivalId(deps, { gameId, teamId, markerId, positionMarkerId }) {
  if (positionMarkerId == null || Number(positionMarkerId) !== Number(markerId)) return null;
  const last = await deps.queryOne(
    `SELECT id, payload_json
       FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'move'
      ORDER BY id DESC
      LIMIT 1`,
    [gameId, teamId],
  );
  if (!last) return null;
  const payload = parsePayload(last.payload_json);
  if (payload?.markerId == null || Number(payload.markerId) !== Number(markerId)) return null;
  const { moveConsumesDiceRoll } = require('./gl/gamesRuntime');
  if (!moveConsumesDiceRoll(last.payload_json)) return null;
  return Number(last.id);
}

/**
 * @param {{ queryOne: Function, queryAll: Function }} tx transaction du score
 * @returns {Promise<{ eligible: true } | { eligible: false, reason: 'no_arrival'|'arrival_outdated'|'arrival_already_scored'|'question_already_scored' }>}
 */
async function resolveGameQcmScoreEligibility(
  tx,
  { gameId, teamId, questionCode, arrivalId = null, retriggerMode = 'every_arrival' },
) {
  // Sérialise les réponses concurrentes d'une même équipe (verrou de ligne).
  await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? FOR UPDATE', [
    teamId,
    gameId,
  ]);

  const arrival = Number(arrivalId);
  if (!Number.isInteger(arrival) || arrival <= 0) {
    return { eligible: false, reason: 'no_arrival' };
  }

  const rows = await tx.queryAll(
    `SELECT id, event_type, payload_json
       FROM gl_game_events
      WHERE game_id = ?
        AND team_id = ?
        AND event_type IN ('score', 'qcm_answer', 'move')
      ORDER BY id ASC`,
    [gameId, teamId],
  );

  let lastMoveId = 0;
  let lastQuestionScoreId = 0;
  let arrivalScored = false;
  const code = String(questionCode || '')
    .trim()
    .toUpperCase();
  // Un point QCM est un couple d'événements consécutifs `qcm_answer` (correct) puis `score`.
  let pendingAnswer = null;
  for (const row of rows) {
    const id = Number(row.id);
    const payload = parsePayload(row.payload_json);
    if (row.event_type === 'move') {
      lastMoveId = id;
      pendingAnswer = null;
      continue;
    }
    if (row.event_type === 'qcm_answer') {
      pendingAnswer = payload?.correct ? payload : null;
      continue;
    }
    if (row.event_type === 'score' && payload?.reason === QCM_SCORE_REASON) {
      const scoredCode = String(payload?.questionCode || pendingAnswer?.questionCode || '')
        .trim()
        .toUpperCase();
      if (scoredCode && scoredCode === code) lastQuestionScoreId = id;
      const scoredArrival = Number(payload?.arrivalId ?? pendingAnswer?.arrivalId);
      if (scoredArrival === arrival) arrivalScored = true;
    }
    pendingAnswer = null;
  }

  if (arrival !== lastMoveId) return { eligible: false, reason: 'arrival_outdated' };
  if (arrivalScored) return { eligible: false, reason: 'arrival_already_scored' };
  const mode = normalizeMarkerQuestionRetrigger(retriggerMode);
  if (lastQuestionScoreId > 0) {
    const rearmed = mode === 'every_arrival' && arrival > lastQuestionScoreId;
    if (!rearmed) return { eligible: false, reason: 'question_already_scored' };
  }
  return { eligible: true };
}

module.exports = {
  QCM_SCORE_REASON,
  resolveGameQcmScoreEligibility,
  resolvePresentationArrivalId,
};
