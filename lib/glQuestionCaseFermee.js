'use strict';

/**
 * « Tenir à deux » — question de case refermée sans réponse (audit du 01/12/2026, lot M, J17).
 *
 * « Fermer » sur l'écran d'équipe (tablette, compte d'un élève, poste du prof) ou sur le plateau
 * du prof laisse la question **due** : rien ne se retire, elle reste à jouer. Mais la projection,
 * qui floute son plateau tant qu'une question est posée, n'avait aucun moyen de savoir qu'elle
 * n'était plus à l'écran. L'évènement `question_case_fermee` le lui dit.
 *
 * L'évènement suit l'état de la question (due, et présentée en dernier), jamais la main tenue :
 * une main échue laisserait sinon le flou. Aucune erreur pour l'état de la question : sans
 * question due et présentée, rien n'est écrit (`{ fermee: false }`).
 */

const { withTransaction } = require('../database');
const { insertGameEvent } = require('./glGameEvents');
const { getGameplaySettings } = require('./glSettings');
const { isTenirGame } = require('./glTenir');
const { questionDeCaseDue } = require('./glTour');

/** Évènements qui ouvrent ou ferment la présentation d'une question de case (même liste que la projection). */
const TYPES_PRESENTATION = Object.freeze([
  'marker_question_presented',
  'qcm_answer',
  'question_case_passee',
  'question_case_fermee',
]);

const RIEN = Object.freeze({ fermee: false, event: null });

/**
 * Referme la question de case présentée à une équipe, si elle est encore due et que rien ne l'a
 * suivie depuis sa présentation (ni réponse, ni passage, ni fermeture).
 *
 * Conditions : partie « Tenir » en cours (`live`), tour ouvert en phase `jeu`, question due sur
 * ce repère (`glTour.questionDeCaseDue`, lue seulement), dernier évènement de présentation de
 * l'équipe sur ce repère depuis l'ouverture du tour = `marker_question_presented`. Sous verrou
 * de l'équipe : deux fermetures simultanées n'écrivent qu'un évènement.
 *
 * @param {object} db `{ queryOne }` (lecture de la partie) ; l'écriture passe par `withTransaction`
 * @param {object} p
 * @param {number} p.gameId
 * @param {number} p.teamId
 * @param {number} p.markerId
 * @param {string} p.actorType `mj` | `team`
 * @param {string|null} [p.actorId]
 * @returns {Promise<{ fermee: boolean, event: object|null }>}
 */
async function fermerQuestionDeCase(db, { gameId, teamId, markerId, actorType, actorId = null }) {
  const gid = Number(gameId);
  const tid = Number(teamId);
  const mid = Number(markerId);
  if (!(gid > 0) || !(tid > 0) || !(mid > 0)) return RIEN;
  const game = await db.queryOne(
    `SELECT g.id, g.status, g.tenir_profil, g.current_round_number, r.phase
       FROM gl_games g
       LEFT JOIN gl_game_rounds r ON r.game_id = g.id AND r.round_number = g.current_round_number
      WHERE g.id = ? LIMIT 1`,
    [gid],
  );
  if (!game || String(game.status || '').toLowerCase() !== 'live') return RIEN;
  if (!isTenirGame(await getGameplaySettings(), game)) return RIEN;
  const roundNumber = Number(game.current_round_number) || 0;
  if (!roundNumber || String(game.phase || '') !== 'jeu') return RIEN;

  let event = null;
  await withTransaction(async (tx) => {
    const team = await tx.queryOne(
      'SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
      [tid, gid],
    );
    if (!team) return;
    if (!(await questionDeCaseDue(tx, { gameId: gid, roundNumber, teamId: tid, markerId: mid }))) {
      return;
    }
    const ouverture = await tx.queryOne(
      `SELECT MAX(id) AS id FROM gl_game_events
        WHERE game_id = ? AND event_type = 'tour_ouvert'
          AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.roundNumber') = ?`,
      [gid, roundNumber],
    );
    const depuis = Number(ouverture?.id) || 0;
    const dernier = await tx.queryOne(
      `SELECT event_type FROM gl_game_events
        WHERE game_id = ? AND team_id = ? AND id >= ?
          AND event_type IN (${TYPES_PRESENTATION.map(() => '?').join(', ')})
          AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
        ORDER BY id DESC LIMIT 1`,
      [gid, tid, depuis, ...TYPES_PRESENTATION, mid],
    );
    if (dernier?.event_type !== 'marker_question_presented') return;
    event = await insertGameEvent(tx, {
      gameId: gid,
      teamId: tid,
      actorType,
      actorId: actorId != null ? String(actorId) : null,
      eventType: 'question_case_fermee',
      payload: { markerId: mid, roundNumber },
    });
  });
  return event ? { fermee: true, event } : RIEN;
}

module.exports = { fermerQuestionDeCase, TYPES_PRESENTATION };
