'use strict';

/**
 * « Tenir à deux » — le coup de main (`DEC-192`, règles § 4) : `POST /games/:id/tenir/coup-de-main`,
 * prof seulement (la projection pilotée et le bloc « Équipe active » de la console).
 *
 * - `{ teamId }` : l'équipe choisie retrouve la question, sans la réponse déjà essayée ;
 * - `{ teamId, choiceId, presentationToken }` : elle répond, une fois ;
 * - `{ refuser: true }` : « Non merci ».
 *
 * Règles et états : `lib/glCoupDeMain.js`.
 */

const express = require('express');
const { queryOne, withTransaction } = require('../../../database');
const { requireGlPermission } = require('../../../middleware/requireGlAuth');
const { getGameplaySettings } = require('../../../lib/glSettings');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { parseId } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');
const { verifyPresentationAnswer, readPresentationLayout } = require('../../../lib/qcmChoices');
const { consumePresentationJti } = require('../../../lib/qcmPresentationUse');
const { loadAnyActiveQuestion } = require('../../../lib/glQcmResolve');
const { sendSafeError } = require('../../../lib/safeErrorResponse');
const coupDeMain = require('../../../lib/glCoupDeMain');
const { sendTourError, emitAll } = require('./tenir-tour');

const router = express.Router();

router.post(
  '/games/:id/tenir/coup-de-main',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    const settings = await getGameplaySettings();
    const base = {
      gameId,
      settings,
      actorType: 'mj',
      actorId: String(req.glAuth.userId),
    };
    try {
      if (req.body?.refuser === true) {
        const fin = await withTransaction((tx) => coupDeMain.refuserTx(tx, base));
        emitAll(gameId, fin.events);
        return res.json({ refuse: true, feedback: fin.retour });
      }

      const aideId = parseId(req.body?.teamId);
      if (!aideId) return res.status(400).json({ error: 'Équipe requise' });

      const jeton = req.body?.presentationToken;
      if (!jeton) {
        const pose = await withTransaction((tx) => coupDeMain.poserTx(tx, { ...base, aideId }));
        emitAll(gameId, pose.events);
        return res.json({
          equipe: pose.equipe,
          questionCode: pose.presentation.questionCode,
          presentation: pose.presentation,
        });
      }

      let verification;
      let questionRow;
      let questionCode;
      try {
        questionCode = readPresentationLayout(jeton).questionCode;
        questionRow = await loadAnyActiveQuestion({ queryOne }, questionCode);
        verification = verifyPresentationAnswer(jeton, questionCode, req.body?.choiceId);
      } catch (err) {
        return sendSafeError(res, err, {
          fallbackMessage: 'Réponse invalide',
          req,
          context: 'gl.games.coup-de-main',
        });
      }
      const fin = await withTransaction((tx) =>
        coupDeMain.repondreTx(tx, {
          ...base,
          aideId,
          verification,
          questionRow,
          consommer: async (t) => {
            const usage = await consumePresentationJti(t, {
              jti: verification.jti,
              gameId,
              teamId: aideId,
              questionCode,
            });
            if (usage === 'already_used') {
              const err = new Error('COUP_DE_MAIN_CLOS');
              err.status = 409;
              throw err;
            }
          },
        }),
      );
      emitAll(gameId, fin.events);
      return res.json({
        correct: fin.correct,
        feedback: fin.retour,
        teamId: fin.teamId,
        // Une case, même sous le voile ; jamais de sonde.
        bonus: fin.bonus?.applied ? fin.bonus.bonus : null,
        target: fin.bonus?.target || null,
        arrival: fin.bonus?.arrival || null,
      });
    } catch (err) {
      return sendTourError(res, err);
    }
  }),
);

module.exports = router;
