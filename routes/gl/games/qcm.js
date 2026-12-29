const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../../database');
const { requireGlAuthOrTeam, hasGlPermission } = require('../../../middleware/requireGlAuth');
const { resolveGameActor, refusSiTeamSessionHorsTour } = require('../../../lib/glActeur');
const { gardeDEquipe } = require('../../../lib/glEquipeEtat');
const { verrouillerTourTx } = require('../../../lib/glVerrouTour');
const { insertGameEvent } = require('../../../lib/glGameEvents');
const { queueGlRewardsForTeam } = require('../../../lib/glRewardsHooks');
const { emitGlGameEvent } = require('../../../lib/realtime');
const { getGameplaySettings } = require('../../../lib/glSettings');
const { verifyPresentationAnswer } = require('../../../lib/qcmChoices');
const { resoudreRetour } = require('../../../lib/glRetourQcm');
const { consumePresentationJti } = require('../../../lib/qcmPresentationUse');
const { combineKeywords } = require('../../../lib/glQcmImport');
const { combineKeywords: combineLoreKeywords } = require('../../../lib/glQcmLoreImport');
const {
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
} = require('../../../lib/glossaryMatch');
const { matchLoreGlossaryTermsForText } = require('../../../lib/glLoreGlossaryMatch');
const { loadLoreGlossaryLookupForReader } = require('../../../lib/gl/loreAudience');
const { loadAnyActiveQuestion, isLoreQuestionCode } = require('../../../lib/glQcmResolve');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { recordGlQcmAttemptForReader } = require('../../../lib/learningGatingRuntime');
const { voyageurGainFor } = require('../../../lib/glVoyageur');
const { parseId } = require('../../../lib/shared/httpHelpers');
const {
  QCM_SCORE_REASON,
  resolveGameQcmScoreEligibility,
} = require('../../../lib/glGameQcmScoring');
const { sendSafeError } = require('../../../lib/safeErrorResponse');
const { isTenirGame } = require('../../../lib/glTenir');
const {
  bonneReponseDeCaseTx,
  prendreQuestionDeCaseTx,
  assertRepondreOuvert,
  REFUS_REPONDRE,
  gesteDEquipeTx,
} = require('../../../lib/glTour');

const coupDeMain = require('../../../lib/glCoupDeMain');

const router = express.Router();

async function getPlayerGameMembership(gameId, playerId) {
  return queryOne(
    `SELECT team_id
       FROM gl_team_members
      WHERE game_id = ?
        AND player_id = ?
      LIMIT 1`,
    [gameId, playerId],
  );
}

const QCM_ANSWER_STAFF_PERMISSIONS = ['gl.event.emit', 'gl.game.manage', 'gl.mascot.position'];

function staffCanAnswerQcmForTeam(auth) {
  if (!auth || auth.userType === 'gl_player') return false;
  return QCM_ANSWER_STAFF_PERMISSIONS.some((key) => hasGlPermission(auth, key));
}

/** Contexte équipe / acteur pour POST /games/:id/qcm/answer (joueur ou MJ sur une équipe). */
async function resolveQcmAnswerContext(req, gameId) {
  const allowed = await canAccessGlGame(req.glAuth, gameId);
  if (!allowed) {
    return { ok: false, status: 403, error: 'Accès partie refusé' };
  }

  // Tablette d'équipe (lien de classe) : droits d'un membre, pour SON équipe, pendant un tour.
  if (req.glAuth.actor?.kind === 'team') {
    const acteur = await resolveGameActor(req, gameId, { teamIdFromBody: req.body?.teamId });
    if (!acteur.ok) return acteur;
    const horsTour = await refusSiTeamSessionHorsTour(req, gameId);
    if (horsTour) return horsTour;
    return {
      ok: true,
      teamId: acteur.teamId,
      actorType: acteur.actorType,
      actorId: acteur.actorId,
      tablette: true,
    };
  }

  if (req.glAuth.userType === 'gl_player') {
    if (!hasGlPermission(req.glAuth, 'gl.action.request')) {
      return { ok: false, status: 403, error: 'Permission insuffisante' };
    }
    const player = await queryOne('SELECT id FROM gl_players WHERE id = ? LIMIT 1', [
      req.glAuth.userId,
    ]);
    if (!player) {
      return { ok: false, status: 403, error: 'Aucune équipe associée à ce joueur' };
    }
    const membership = await getPlayerGameMembership(gameId, player.id);
    if (!membership?.team_id) {
      return { ok: false, status: 403, error: 'Joueur non rattaché à cette partie' };
    }
    return {
      ok: true,
      teamId: Number(membership.team_id),
      actorType: 'team',
      actorId: String(player.id),
    };
  }

  if (!staffCanAnswerQcmForTeam(req.glAuth)) {
    return { ok: false, status: 403, error: 'Permission insuffisante' };
  }

  const teamId = req.body?.teamId != null ? parseId(req.body.teamId) : null;
  if (teamId == null) {
    return { ok: false, status: 400, error: 'teamId requis pour valider une réponse (mode MJ)' };
  }
  const team = await queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
    teamId,
    gameId,
  ]);
  if (!team) {
    return { ok: false, status: 404, error: 'Équipe introuvable dans cette partie' };
  }
  return {
    ok: true,
    teamId,
    actorType: 'mj',
    actorId: String(req.glAuth.userId),
  };
}

/**
 * « Passer la question » (chantier G&L « décisions », lot ecrans-4) : au tableau, le prof passe
 * la question de case due d'une équipe sans qu'elle y réponde — un champ de plus dans le corps de
 * la réponse (`passer: true`, `markerId` facultatif), aucune route nouvelle. La question est
 * soldée (`issue: 'passee'`) : elle n'attend plus l'équipe et ne rapporte plus rien ce tour. Sans
 * effet : ni case, ni sonde, ni ressource, ni score ; l'évènement `question_case_passee` le dit
 * au journal. Réservé au prof : c'est lui qui passe la main (403 `TENIR_PERMISSION` sinon).
 *
 * Verrou d'équipe d'abord, puis les questions dues — même ordre que `prendreQuestionDeCaseTx`.
 */
async function passerQuestionDeCase(req, res, { gameId, answerCtx, settings }) {
  if (answerCtx.actorType !== 'mj') {
    return res
      .status(403)
      .json({ error: REFUS_REPONDRE.TENIR_PERMISSION, code: 'TENIR_PERMISSION' });
  }
  const game = await queryOne(
    'SELECT id, status, tenir_profil, current_round_number FROM gl_games WHERE id = ? LIMIT 1',
    [gameId],
  );
  if (!game) return res.status(404).json({ error: 'Partie introuvable' });
  if (String(game.status || '').toLowerCase() !== 'live') {
    return res.status(409).json({ error: 'La partie doit être en cours' });
  }
  const roundNumber = Number(game.current_round_number) || 0;
  if (!isTenirGame(settings, game) || !roundNumber) {
    return res
      .status(409)
      .json({ error: 'Aucune question de case n’attend cette équipe.', code: 'PAS_DE_QUESTION' });
  }
  const teamId = answerCtx.teamId;
  const markerDemande = req.body?.markerId != null ? parseId(req.body.markerId) : null;
  const events = [];
  let passees = [];
  await withTransaction(async (tx) => {
    await verrouillerTourTx(tx, gameId);
    await tx.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE', [
      teamId,
      gameId,
    ]);
    const rows = await tx.queryAll(
      `SELECT id, payload_json FROM gl_game_tenir_effets
        WHERE game_id = ? AND round_number = ? AND kind = 'question_case' AND team_id = ?
          AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.issue') IS NULL
        ORDER BY id ASC FOR UPDATE`,
      [gameId, roundNumber, teamId],
    );
    const dues = rows
      .map((r) => {
        let payload = {};
        try {
          payload =
            typeof r.payload_json === 'string' ? JSON.parse(r.payload_json) : r.payload_json || {};
        } catch (_) {
          payload = {};
        }
        return { id: Number(r.id), markerId: Number(payload?.markerId) || null };
      })
      .filter((q) => markerDemande == null || q.markerId === markerDemande);
    for (const q of dues) {
      await tx.execute(
        `UPDATE gl_game_tenir_effets
            SET payload_json = JSON_SET(COALESCE(payload_json, '{}'), '$.issue', 'passee')
          WHERE id = ?`,
        [q.id],
      );
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType: answerCtx.actorType,
          actorId: answerCtx.actorId,
          eventType: 'question_case_passee',
          payload: { markerId: q.markerId, roundNumber },
        }),
      );
    }
    passees = dues.map((q) => q.markerId);
    // Passer la question ferme aussi le coup de main proposé pour elle (`DEC-192`).
    events.push(
      ...(await coupDeMain.refuserEnAttenteTx(tx, {
        gameId,
        roundNumber,
        teamId,
        actorType: answerCtx.actorType,
        actorId: answerCtx.actorId,
      })),
    );
  });
  if (!passees.length) {
    return res
      .status(409)
      .json({ error: 'Aucune question de case n’attend cette équipe.', code: 'PAS_DE_QUESTION' });
  }
  for (const evt of events) emitGlGameEvent(gameId, evt);
  return res.json({ passee: true, markerIds: passees });
}

// M13 : répondre à la question de la case rend la main prise à sa présentation.
const gardeReponse = gardeDEquipe({ rend: true, finit: 'repondre' });

router.post('/games/:id/qcm/answer', requireGlAuthOrTeam, gardeReponse, async (req, res) => {
  const gameId = parseId(req.params.id);
  if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });

  const answerCtx = await resolveQcmAnswerContext(req, gameId);
  if (!answerCtx.ok) {
    return res
      .status(answerCtx.status)
      .json({ error: answerCtx.error, ...(answerCtx.code ? { code: answerCtx.code } : {}) });
  }
  const teamIdForGame = answerCtx.teamId;

  // « Passer la question » : aucune réponse n'est donnée, aucun jeton n'est lu ni consommé.
  if (req.body?.passer === true) {
    return passerQuestionDeCase(req, res, {
      gameId,
      answerCtx,
      settings: await getGameplaySettings(),
    });
  }

  const questionCode = String(req.body?.questionCode || '')
    .trim()
    .toUpperCase();
  if (!questionCode) return res.status(400).json({ error: 'questionCode requis' });

  const settings = await getGameplaySettings();

  if (settings.qcmMjOnly && (req.glAuth.userType === 'gl_player' || answerCtx.tablette)) {
    return res.status(403).json({ error: 'Question réservée au prof' });
  }

  // GL2 : on ne marque de points que dans une partie EN COURS (plus en brouillon, en pause
  // ni terminée).
  const game = await queryOne(
    `SELECT id, status, tenir_profil, tenir_surface, tenir_overrides_json, current_round_number
       FROM gl_games WHERE id = ? LIMIT 1`,
    [gameId],
  );
  if (!game) return res.status(404).json({ error: 'Partie introuvable' });
  if (String(game.status || '').toLowerCase() !== 'live') {
    return res.status(409).json({ error: 'La partie doit être en cours' });
  }
  // « Tenir à deux » (règles § 4) : juste → une case de plus (trois sous le voile) et une sonde,
  // sans relance ; « pas encore » → rien ; jamais de score.
  const tenirMode = isTenirGame(settings, game);

  // Mode classique : toutes les équipes jouent simultanément, plus de blocage « pas votre tour ».

  const questionRow = await loadAnyActiveQuestion({ queryOne }, questionCode);
  if (!questionRow) return res.status(404).json({ error: 'Question introuvable' });

  const isLore = isLoreQuestionCode(questionCode);

  let verification;
  try {
    verification = verifyPresentationAnswer(
      req.body?.presentationToken,
      questionCode,
      req.body?.choiceId,
    );
  } catch (err) {
    return sendSafeError(res, err, {
      fallbackMessage: 'Réponse invalide',
      req,
      context: 'gl.games.qcm.answer',
    });
  }

  // GL2 : le jeton doit venir de la présentation d'un repère de CETTE partie, pour CETTE
  // équipe. Un jeton de QCM libre (`/api/gl/qcm/questions/:code/present`) ne porte pas de
  // contexte de partie : il reste utilisable hors partie, mais ne rapporte aucun point ici.
  const tokenGame = verification.game;
  if (!tokenGame || Number(tokenGame.gameId) !== Number(gameId)) {
    return res.status(403).json({
      error: 'Question non présentée par un repère de cette partie',
      code: 'GL_QCM_TOKEN_NOT_FOR_GAME',
    });
  }
  if (Number(tokenGame.teamId) !== Number(teamIdForGame)) {
    return res.status(403).json({
      error: 'Question présentée pour une autre équipe',
      code: 'GL_QCM_TOKEN_OTHER_TEAM',
    });
  }

  const dataset = isLore ? 'qcm_lore' : 'qcm';

  // Un jeton de chasse (`zoneKey`) ne se joue pas ici : `POST /chasse/repondre`.
  if (tokenGame.zoneKey) {
    return res.status(403).json({
      error: 'Question de chasse : répondre depuis la chasse',
      code: 'GL_QCM_TOKEN_CHASSE',
    });
  }

  // Un jeton de coup de main (`DEC-192`) se joue sur sa route : `POST /tenir/coup-de-main`.
  if (tokenGame.coupDeMain) {
    return res.status(403).json({
      error: 'Coup de main : répondre depuis la projection ou la console',
      code: 'GL_QCM_TOKEN_COUP_DE_MAIN',
    });
  }

  let scoreDelta = 0;
  let scoreSkippedReason = null;
  // Repère lu dans le jeton (GL2) ; `req.body.markerId` n'est plus honoré.
  const markerId = tokenGame.markerId != null ? Number(tokenGame.markerId) : null;
  // Jeu classique (P5) : arrivée sur le repère liée à la présentation, lue dans le jeton.
  const arrivalId = tokenGame.arrivalId != null ? Number(tokenGame.arrivalId) : null;

  // « Tenir à deux » : le droit « répondre » est rejoué pour un élève ou une tablette — une
  // question présentée pendant le jeu ne se joue plus une fois la phase fermée, ni depuis une
  // surface où le prof porte ce geste. Avant la transaction : le jeton n'est pas consommé.
  if (tenirMode && markerId != null && answerCtx.actorType !== 'mj') {
    try {
      await assertRepondreOuvert(
        { queryAll, queryOne },
        { gameId, settings, teamId: teamIdForGame, actorKind: 'player' },
      );
    } catch (err) {
      const message = REFUS_REPONDRE[err?.message];
      if (!message || !err.status) throw err;
      return res.status(err.status).json({ error: message, code: err.message });
    }
  }

  // Retour de la réponse, calculé AVANT l'évènement : en partie « Tenir », il voyage aussi dans
  // `qcm_answer` (`payload.retour`) pour que la projection le montre — le même texte que l'écran
  // d'équipe reçoit ici en `feedback` (« Pas encore… » sur une erreur, jamais « Non »). Payload
  // public : si `qcm_answer` devient un jour privé, `retour` doit figurer dans `publicKeys`.
  const feedback = resoudreRetour(questionRow, verification, {
    tenir: tenirMode,
    contexte: 'case',
  });

  let lastEvent = null;
  let tenirBonus = null;
  let propose = null;
  const autresEvents = [];
  try {
    await withTransaction(async (tx) => {
      if (tenirMode) await verrouillerTourTx(tx, gameId);
      // Une présentation ne se joue qu'une fois : sans cette consommation, renvoyer la
      // même requête pendant les 15 min de validité du jeton recréditait l'équipe à
      // chaque appel. Dans la transaction du score — jeton consommé et point compté vont
      // ensemble, ou rien.
      const consumed = await consumePresentationJti(tx, {
        jti: verification.jti,
        gameId,
        teamId: teamIdForGame,
        questionCode,
      });
      if (consumed === 'already_used') {
        const err = new Error('Présentation déjà utilisée');
        err.status = 409;
        throw err;
      }

      // Une bonne réponse notée par (partie, équipe, question) et par arrivée sur le repère
      // (GL2, cf. lib/glGameQcmScoring.js) — lu AVANT d'insérer la réponse courante.
      let eligibility = { eligible: true };
      if (verification.correct && settings.scoringEnabled && !tenirMode) {
        eligibility = await resolveGameQcmScoreEligibility(tx, {
          gameId,
          teamId: teamIdForGame,
          questionCode,
          arrivalId,
          retriggerMode: settings.markerQuestionRetrigger,
        });
        if (!eligibility.eligible) scoreSkippedReason = eligibility.reason;
      }

      if (tenirMode && markerId != null) {
        // Coup de main (`DEC-192`). L'équipe répond de nouveau : cela vaut « Non merci » pour
        // celui qui était proposé. Puis, sur un premier « pas encore » au tableau, on propose.
        autresEvents.push(
          ...(await coupDeMain.refuserEnAttenteTx(tx, {
            gameId,
            roundNumber: Number(game.current_round_number) || 0,
            teamId: teamIdForGame,
            actorType: answerCtx.actorType,
            actorId: answerCtx.actorId,
          })),
        );
        if (!verification.correct) {
          propose = await coupDeMain.proposerTx(tx, {
            game,
            settings,
            teamId: teamIdForGame,
            markerId,
            questionRow,
            lettre: verification.selectedLetter,
          });
        }
      }

      lastEvent = await insertGameEvent(tx, {
        gameId,
        teamId: teamIdForGame,
        actorType: answerCtx.actorType,
        actorId: answerCtx.actorId,
        eventType: 'qcm_answer',
        payload: {
          questionCode,
          correct: verification.correct,
          choiceId: verification.selectedChoiceId,
          markerId: Number.isFinite(markerId) ? markerId : null,
          ...(!tenirMode && arrivalId ? { arrivalId } : {}),
          ...(scoreSkippedReason ? { scoreSkipped: scoreSkippedReason } : {}),
          // Tant que le coup de main est proposé, le retour attend : il donne souvent la réponse,
          // et cet évènement part à tous les écrans.
          ...(tenirMode && !propose ? { retour: feedback || null } : {}),
        },
      });
      if (!verification.correct && tenirMode && markerId != null) {
        // « Pas encore » (règle § 1-4) : rien n'est retiré ; l'évènement nourrit le badge de
        // persévérance (bonne réponse ultérieure sur la même case).
        lastEvent = await insertGameEvent(tx, {
          gameId,
          teamId: teamIdForGame,
          actorType: answerCtx.actorType,
          actorId: answerCtx.actorId,
          eventType: 'pas_encore',
          payload: {
            kind: 'case',
            markerId,
            questionCode,
            roundNumber: Number(game.current_round_number) || 0,
          },
        });
      }
      if (tenirMode && markerId != null) {
        // Lot 2 : répondre est un geste de l'équipe (sa fenêtre « après le jet » se ferme) ;
        // une bonne réponse solde la question due à l'arrivée du tour.
        const roundNumber = Number(game.current_round_number) || 0;
        await gesteDEquipeTx(tx, {
          gameId,
          roundNumber,
          teamId: teamIdForGame,
          settings,
          actorType: answerCtx.actorType,
          actorId: answerCtx.actorId,
        });
      }
      // Une question ne rapporte qu'une fois : relue et soldée sous verrou d'équipe, quel que
      // soit le nombre de jetons présentés pour elle (le prof et un élève, deux appareils).
      const rapporte =
        verification.correct && tenirMode && markerId != null
          ? await prendreQuestionDeCaseTx(tx, {
              gameId,
              roundNumber: Number(game.current_round_number) || 0,
              teamId: teamIdForGame,
              markerId,
              // M12 (audit du 01/12) : sans question due par un jet, seul le prof fait rapporter
              // sa présentation à distance ; un élève ou une tablette, non.
              actorKind: answerCtx.actorType === 'mj' ? 'mj' : 'player',
            })
          : false;
      if (verification.correct && tenirMode && markerId != null && !rapporte) {
        tenirBonus = { applied: false, events: [] };
      }
      if (rapporte) {
        tenirBonus = await bonneReponseDeCaseTx(tx, {
          gameId,
          teamId: teamIdForGame,
          roundNumber: Number(game.current_round_number) || 0,
          actorType: answerCtx.actorType,
          actorId: answerCtx.actorId,
          settings,
        });
        if (tenirBonus?.events?.length) lastEvent = tenirBonus.events[tenirBonus.events.length - 1];
      }
      if (verification.correct && settings.scoringEnabled && eligibility.eligible && !tenirMode) {
        scoreDelta = 1;
        await tx.execute(
          `INSERT INTO gl_team_scores (game_id, team_id, score, last_reason, updated_at)
           VALUES (?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             score = score + VALUES(score),
             last_reason = VALUES(last_reason),
             updated_at = NOW()`,
          [gameId, teamIdForGame, scoreDelta, QCM_SCORE_REASON],
        );
        lastEvent = await insertGameEvent(tx, {
          gameId,
          teamId: teamIdForGame,
          actorType: answerCtx.actorType,
          actorId: answerCtx.actorId,
          eventType: 'score',
          payload: { delta: scoreDelta, reason: QCM_SCORE_REASON, questionCode, arrivalId },
        });
      }
    });
  } catch (err) {
    if (err?.status === 409) return res.status(409).json({ error: err.message });
    throw err;
  }
  if (tenirMode && verification.correct && markerId != null) {
    // Badge « Pas encore » (réussite après un « pas encore » sur la même case) : hors
    // transaction, jamais bloquant, membres présents de l'équipe.
    queueGlRewardsForTeam(gameId, teamIdForGame, {
      roundNumber: Number(game.current_round_number) || 0,
      families: ['perseverance'],
      source: { type: 'qcm_answer', ref: String(markerId) },
    });
  }

  // Après consommation seulement : un rejeu refusé ne doit pas peser sur le gating
  // (tentative comptée, verrou de re-tentative posé) alors qu'il n'a rien joué.
  const attempt = await recordGlQcmAttemptForReader(
    { queryAll, queryOne, execute },
    {
      glAuth: req.glAuth,
      dataset,
      questionCode,
      isCorrect: verification.correct,
      gameId,
      teamId: teamIdForGame,
      choixLettre: verification.selectedLetter,
      questionRow,
    },
  );

  let glossaryTerms = [];
  if (verification.correct && isLore) {
    glossaryTerms = matchLoreGlossaryTermsForText(
      combineLoreKeywords(questionRow),
      await loadLoreGlossaryLookupForReader(req),
    );
  } else if (verification.correct) {
    const glossaryRows = await queryAll(
      `SELECT glossary_code, terme, variantes, categorie, definition_courte
         FROM gl_glossary_terms WHERE statut = 'actif'`,
    );
    glossaryTerms = matchGlossaryTermsForSpecies(
      combineKeywords(questionRow),
      buildGlossaryLookupMap(glossaryRows),
    );
  }

  for (const evt of autresEvents) emitGlGameEvent(gameId, evt);
  if (lastEvent) emitGlGameEvent(gameId, lastEvent);

  return res.json({
    correct: verification.correct,
    // « Pas encore » en partie « Tenir » : l'erreur ne punit pas (règles § 1-4) ; l'amorce
    // « Non » des retours d'auteur est retirée partout (`lib/glRetourQcm.js`).
    // Coup de main proposé (`DEC-192`) : « Pas encore. » seulement, le retour vient à la fin.
    feedback: propose ? coupDeMain.RETOUR_EN_ATTENTE : feedback,
    ...(propose ? { coupDeMain: { equipes: propose.equipes } } : {}),
    tenir: tenirBonus
      ? {
          bonusCase: tenirBonus.applied,
          // `{ cases: 1 | 3, sousVoile, relance: false }` : une case, trois sous le voile ; le dé
          // n'est plus réarmé (`tenir_relances_max_par_tour` ne sert plus ici). L'effet
          // `relance_case` n'est plus écrit : l'effet `sonde` le remplace.
          bonus: tenirBonus.bonus || null,
          // La sonde gagnée avec le bonus : ce que l'équipe peut encore sonder ce tour (absent
          // quand la réponse ne rapporte rien : question déjà soldée).
          ...(tenirBonus.applied
            ? { sondesRestantes: Number(tenirBonus.sondesRestantes) || 0 }
            : {}),
          target: tenirBonus.target || null,
          arrival: tenirBonus.arrival || null,
        }
      : undefined,
    scoreDelta,
    scoreSkippedReason: scoreSkippedReason || undefined,
    qcmSet: isLore ? 'lore' : 'biome',
    glossaryTerms: !isLore && verification.correct ? glossaryTerms : undefined,
    loreGlossaryTerms: isLore && verification.correct ? glossaryTerms : undefined,
    voyageurGain: attempt?.firstCorrect
      ? (await voyageurGainFor(req.glAuth, [isLore ? 'qcm_lore' : 'qcm'])) || undefined
      : undefined,
  });
});

module.exports = router;
