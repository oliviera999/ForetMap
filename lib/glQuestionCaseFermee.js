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
 *
 * J26 (audit du 02/12/2026) : « Fermer » ne referme que **sa** présentation. Le plateau du prof
 * présente seul la question à l'arrivée, la tablette peut la présenter à nouveau, et le prof
 * peut tirer « Autre question » : sans garde, l'un refermait la présentation de l'autre (le flou
 * de la projection se levait pendant que l'équipe répondait). La dernière présentation doit donc
 * venir du même acteur (`actor_type`, `actor_id` : stables, cf. `lib/glActeur.js`) et, si le
 * client le donne, porter le même `questionCode`.
 */

const { withTransaction } = require('../database');
const { insertGameEvent } = require('./glGameEvents');
const { getGameplaySettings } = require('./glSettings');
const { isTenirGame } = require('./glTenir');
const { questionDeCaseDue } = require('./glTour');
const { verrouillerTourTx } = require('./glVerrouTour');

/** Évènements qui ouvrent ou ferment la présentation d'une question de case (même liste que la projection). */
const TYPES_PRESENTATION = Object.freeze([
  'marker_question_presented',
  'qcm_answer',
  'question_case_passee',
  'question_case_fermee',
]);

const RIEN = Object.freeze({ fermee: false, event: null });

/**
 * Le dernier évènement de présentation de l'équipe sur ce repère, depuis l'ouverture du tour.
 * @returns {Promise<{ event_type: string, actor_type: string, actor_id: string|null,
 *   question_code: string|null }|null>}
 */
async function dernierePresentation(db, { gameId, teamId, markerId, roundNumber }) {
  const ouverture = await db.queryOne(
    `SELECT MAX(id) AS id FROM gl_game_events
      WHERE game_id = ? AND event_type = 'tour_ouvert'
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.roundNumber') = ?`,
    [gameId, roundNumber],
  );
  return db.queryOne(
    `SELECT event_type, actor_type, actor_id,
            JSON_UNQUOTE(JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.questionCode')) AS question_code
       FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND id >= ?
        AND event_type IN (${TYPES_PRESENTATION.map(() => '?').join(', ')})
        AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.markerId') = ?
      ORDER BY id DESC LIMIT 1`,
    [gameId, teamId, Number(ouverture?.id) || 0, ...TYPES_PRESENTATION, markerId],
  );
}

/**
 * « Reprendre la question » (projection rechargée pendant une question) : le code de la question
 * posée à l'équipe et restée ouverte — due, présentée, ni répondue, ni passée, ni fermée. La
 * présenter de nouveau redonne **la même** : recharger l'écran ne change pas de question.
 * @returns {Promise<string|null>} `null` : aucune question ouverte, un tirage ordinaire
 */
async function codeDeLaQuestionOuverte(db, { gameId, teamId, markerId, roundNumber }) {
  if (!Number(roundNumber)) return null;
  const cle = { gameId, teamId, markerId, roundNumber };
  if (!(await questionDeCaseDue(db, cle))) return null;
  const dernier = await dernierePresentation(db, cle);
  if (dernier?.event_type !== 'marker_question_presented') return null;
  return dernier.question_code ? String(dernier.question_code) : null;
}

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
 * @param {string|null} [p.questionCode] code de la question que l'écran ferme (facultatif : un
 *   client en cache ne l'envoie pas ; seul l'acteur est alors comparé)
 * @returns {Promise<{ fermee: boolean, event: object|null }>}
 */
async function fermerQuestionDeCase(
  db,
  { gameId, teamId, markerId, actorType, actorId = null, questionCode = null },
) {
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
    await verrouillerTourTx(tx, gid);
    const team = await tx.queryOne(
      'SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
      [tid, gid],
    );
    if (!team) return;
    if (!(await questionDeCaseDue(tx, { gameId: gid, roundNumber, teamId: tid, markerId: mid }))) {
      return;
    }
    const dernier = await dernierePresentation(tx, {
      gameId: gid,
      teamId: tid,
      markerId: mid,
      roundNumber,
    });
    if (dernier?.event_type !== 'marker_question_presented') return;
    // J26 : seul l'auteur de la dernière présentation la referme, et seulement celle qu'il montre.
    const auteur = actorId != null ? String(actorId) : null;
    if (String(dernier.actor_type || '') !== String(actorType || '')) return;
    if ((dernier.actor_id != null ? String(dernier.actor_id) : null) !== auteur) return;
    if (questionCode && String(dernier.question_code || '') !== String(questionCode)) return;
    event = await insertGameEvent(tx, {
      gameId: gid,
      teamId: tid,
      actorType,
      actorId: auteur,
      eventType: 'question_case_fermee',
      payload: { markerId: mid, roundNumber },
    });
  });
  return event ? { fermee: true, event } : RIEN;
}

module.exports = { fermerQuestionDeCase, codeDeLaQuestionOuverte, TYPES_PRESENTATION };
