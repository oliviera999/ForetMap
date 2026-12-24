const express = require('express');
const db = require('../../../database');
const { queryAll, queryOne, withTransaction } = db;
const { requireGlAuthOrTeam, requireGlPermission } = require('../../../middleware/requireGlAuth');
const { resolveGesteActorOrRespond } = require('../../../lib/glActeur');
const equipeEtat = require('../../../lib/glEquipeEtat');
const { insertGameEvent } = require('../../../lib/glGameEvents');
const { emitGlGameEvent } = require('../../../lib/realtime');
const { getGameplaySettings } = require('../../../lib/glSettings');
const { resolveVitalityError } = require('../../../lib/glVitality');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { MARKER_SELECT, formatMarkerRow, isQuestionMarker } = require('../../../lib/glMarkerRow');
const {
  buildMarkerArrivalPayload,
  hasApplicableMarkerEffects,
} = require('../../../lib/glMarkerEffects');
const {
  applyMarkerVitalityEffects,
  buildMarkerEffectEventPayload,
  hasMarkerVitalityApplied,
} = require('../../../lib/glMarkerVitalityEffects');
const { applyMarkerEffectAutoMoveTx } = require('../../../lib/glMarkerEffectAutoMove');
const { resolveBoardMovementConfig } = require('../../../lib/shared/glBoardPathCore');
const {
  drawQuestionFromMarker,
  drawTenirCaseQuestion,
} = require('../../../lib/glMarkerQuestionPool');
const { canPresentMarkerQuestion } = require('../../../lib/glMarkerQuestionRetrigger');
const { loadBiomesForChapterIds } = require('../../../lib/glChapterBiomes');
const { combineKeywords } = require('../../../lib/glQcmImport');
const { combineKeywords: combineLoreKeywords } = require('../../../lib/glQcmLoreImport');
const {
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
} = require('../../../lib/glossaryMatch');
const {
  buildLoreGlossaryLookupMap,
  matchLoreGlossaryTermsForText,
} = require('../../../lib/glLoreGlossaryMatch');
const {
  loadAnyPresentableQuestion,
  buildAnyPresentation,
  isLoreQuestionCode,
} = require('../../../lib/glQcmResolve');
// O10 — helpers runtime à I/O (DB) partagés via lib/gl/gamesRuntime.js (déplacement pur).
const { recordVitalityChangeEvent } = require('../../../lib/gl/gamesRuntime');
const { parseId } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');
const { sendSafeError } = require('../../../lib/safeErrorResponse');
const { isTenirGame, resolveTenirSettings } = require('../../../lib/glTenir');
const { resolveMarkerEventConfig } = require('../../../lib/glMarkerEventConfig');
const { resolvePresentationArrivalId } = require('../../../lib/glGameQcmScoring');

const router = express.Router();

/** Présenter une case se fait dans une partie en cours — comme répondre, lancer ou avancer. */
function refusHorsPartieEnCours(res, game) {
  if (String(game?.status || '').toLowerCase() === 'live') return false;
  res.status(409).json({ error: 'La partie doit être en cours' });
  return true;
}

const {
  resolveTenirMarkerContext: resolveSentierContext,
  consumeSentier,
  arriveeDejaAppliquee,
} = require('../../../lib/glTourArrivalHelpers');

/** Contexte « Tenir à deux » d'une case : règles v2 actives ? Sentier posé pour l'équipe ? */
async function resolveTenirMarkerContext(tx, settings, game, teamId) {
  if (!isTenirGame(settings, game)) return { tenir: false, sentierActif: false };
  const ctx = await resolveSentierContext(tx, game.id, teamId);
  const resolved = resolveTenirSettings(settings, game);
  // C4 : cases positives à ressource converties selon `tenir_cases_positives` ; E4 : surplus
  // au plafond vers la réserve de la caravane.
  return {
    ...ctx,
    casesPositives: resolved.cases_positives,
    surplusReserve: resolved.surplus_reserve !== false,
  };
}

async function loadChapterPathMarkers(tx, chapterId) {
  return tx.queryAll(
    `SELECT id, x_pct, y_pct, order_index, label
       FROM gl_chapter_markers
      WHERE chapter_id = ?
      ORDER BY order_index ASC, id ASC`,
    [chapterId],
  );
}

function willAutoMoveMarkerEffect(game, settings, moveDelta) {
  const steps = Number(moveDelta);
  if (!settings?.markerEffectAutoMoveEnabled || !Number.isFinite(steps) || steps === 0) {
    return false;
  }
  return resolveBoardMovementConfig(game).isNumberedPath;
}

async function maybeApplyMarkerEffectAutoMove(
  tx,
  {
    gameId,
    teamId,
    team,
    game,
    chapterId,
    moveDelta,
    settings,
    actorType,
    actorId,
    originMarkerId,
  },
) {
  if (!moveDelta) return null;
  const gameRow =
    game?.board_movement_mode != null
      ? game
      : await tx.queryOne(
          `SELECT id, chapter_id, board_movement_mode, board_path_start_index
             FROM gl_games WHERE id = ? LIMIT 1`,
          [gameId],
        );
  const teamRow =
    team?.position_marker_id != null
      ? team
      : await tx.queryOne(
          `SELECT id, position_marker_id, position_x_pct, position_y_pct
             FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1`,
          [teamId, gameId],
        );
  const chapterMarkers = await loadChapterPathMarkers(tx, chapterId ?? gameRow?.chapter_id);
  return applyMarkerEffectAutoMoveTx(tx, {
    gameId,
    teamId,
    team: teamRow,
    game: gameRow,
    chapterMarkers,
    moveDelta,
    settings,
    actorType,
    actorId,
    originMarkerId,
    roundNumber: null,
  });
}

/**
 * Lot J (audit du 03/12/2026, § 13.4 point 1 ; choix du prof du 02/12) — un geste du prof qui
 * pose une équipe sur le camp (dernière case du chemin) d'une partie « Tenir » : déplacement
 * manuel (`POST …/events`, `move`), case « avance de N » présentée ou appliquée. Le prof choisit
 * (`compterArrivee: true` dans le corps) : arrivée, comme S27 (sorts) et M25 (case) — « un seul
 * dé » effacé, Avant-garde, `arrivee_camp` (`arriveeAuCampTx`), sans jouer la case du camp.
 * Sinon : simple correction de position, comme avant. En jeu classique, rien.
 *
 * À appeler dans la transaction du geste, AVANT le déplacement : verrouille l'équipe et note si
 * elle était déjà au camp ou déjà arrivée (un `arrivee_camp` existe pour elle) — l'arrivée ne
 * se compte jamais deux fois, même sur deux envois simultanés. Rend `null` quand rien ne peut
 * compter (paramètre absent ou faux, partie classique, chemin vide).
 */
async function preparerArriveeParLeProfTx(tx, { gameId, teamId, game, settings, compterArrivee }) {
  if (compterArrivee !== true || teamId == null || !game || !isTenirGame(settings, game)) {
    return null;
  }
  const tour = require('../../../lib/glTour');
  const markers = await tour.loadPathMarkers(tx, game.chapter_id);
  if (!markers.length) return null;
  const team = await tx.queryOne(
    'SELECT id, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [teamId, gameId],
  );
  if (!team) return null;
  const dejaArrivee = await tx.queryOne(
    `SELECT id FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'arrivee_camp' LIMIT 1`,
    [gameId, teamId],
  );
  return {
    markers,
    etaitAuCamp: tour.isAtCamp(team, markers),
    dejaArrivee: Boolean(dejaArrivee),
  };
}

/**
 * Suite de `preparerArriveeParLeProfTx`, APRÈS le déplacement : si le geste a posé l'équipe au
 * camp, compte l'arrivée (une fois). Rend `{ summary, events }` (`summary.camp`,
 * `summary.premiereArrivee`, `summary.dejaArrivee`), ou `null` sans préparation.
 */
async function conclureArriveeParLeProfTx(tx, avant, { gameId, teamId, roundNumber = null }) {
  if (!avant) return null;
  const tour = require('../../../lib/glTour');
  const team = await tx.queryOne(
    'SELECT id, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
    [teamId, gameId],
  );
  if (!team || !tour.isAtCamp(team, avant.markers)) {
    return { summary: { camp: false, premiereArrivee: false }, events: [] };
  }
  if (avant.etaitAuCamp || avant.dejaArrivee) {
    return { summary: { camp: false, premiereArrivee: false, dejaArrivee: true }, events: [] };
  }
  const camp = await tour.arriveeAuCampTx(tx, {
    gameId,
    teamId,
    marker: avant.markers[avant.markers.length - 1],
    roundNumber: Number(roundNumber) || null,
  });
  return { summary: { camp: true, premiereArrivee: camp.premiere === true }, events: camp.events };
}

async function loadGlossaryLookup() {
  const rows = await queryAll(
    `SELECT glossary_code, terme, variantes, categorie, definition_courte
       FROM gl_glossary_terms WHERE statut = 'actif'`,
  );
  return buildGlossaryLookupMap(rows);
}

async function loadLoreGlossaryLookup() {
  const rows = await queryAll(
    `SELECT lore_code, terme, variantes, categorie, definition_courte, niveau
       FROM gl_lore_glossary_terms WHERE statut = 'actif'`,
  );
  return buildLoreGlossaryLookupMap(rows);
}

async function enrichQuestionWithGlossary(questionRow, glossaryByKey) {
  if (!questionRow) return [];
  if (isLoreQuestionCode(questionRow.question_code)) {
    const loreByKey = glossaryByKey.loreByKey || glossaryByKey;
    return matchLoreGlossaryTermsForText(combineLoreKeywords(questionRow), loreByKey);
  }
  return matchGlossaryTermsForSpecies(combineKeywords(questionRow), glossaryByKey);
}

/** POST /api/gl/games/:id/markers/:markerId/present-question — tirage + présentation QCM depuis un repère. */
/**
 * « Tenir à deux » : applique l'arrivée en suspens de l'équipe (jet gardé, cf.
 * `lib/glArriveeSuspendue.js`) avant de présenter la case. Sans arrivée en suspens : rien.
 */
async function garderArriveeEnSuspens({ gameId, game, settings, teamId, acteur }) {
  if (teamId == null || !isTenirGame(settings, game)) return;
  const { listEnSuspens, confirmerArriveesTx } = require('../../../lib/glArriveeSuspendue');
  if (!(await listEnSuspens(db, gameId, { teamId: Number(teamId) })).length) return;
  let result = null;
  await withTransaction(async (tx) => {
    await require('../../../lib/glVerrouTour').verrouillerTourTx(tx, gameId);
    result = await confirmerArriveesTx(tx, {
      gameId,
      teamId: Number(teamId),
      settings,
      actorType: acteur.actorType,
      actorId: acteur.actorId,
      motif: 'presentation',
    });
  });
  for (const evt of result?.events || []) emitGlGameEvent(gameId, evt);
}

router.post(
  '/games/:id/markers/:markerId/present-question',
  requireGlAuthOrTeam,
  // M13 : présenter la question de la case prend la main, jusqu'à la réponse (60 s au plus).
  equipeEtat.gardeDEquipe({ prend: 'repondre' }),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const markerId = parseId(req.params.markerId);
    if (!gameId || !markerId) {
      return res.status(400).json({ error: 'Identifiants invalides' });
    }

    const allowed = await canAccessGlGame(req.glAuth, gameId);
    if (!allowed) return res.status(403).json({ error: 'Accès partie refusé' });

    const game = await queryOne(
      'SELECT id, chapter_id, status, tenir_profil, tenir_overrides_json, current_round_number FROM gl_games WHERE id = ? LIMIT 1',
      [gameId],
    );
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });
    if (refusHorsPartieEnCours(res, game)) return undefined;

    const chapterRow = await queryOne(
      'SELECT id, plateau_number FROM gl_chapters WHERE id = ? LIMIT 1',
      [game.chapter_id],
    );
    const chapterPlateauNumber = chapterRow?.plateau_number ?? null;

    const markerRow = await queryOne(
      `SELECT ${MARKER_SELECT} FROM gl_chapter_markers WHERE id = ? LIMIT 1`,
      [markerId],
    );
    const marker = formatMarkerRow(markerRow);
    if (!marker || !isQuestionMarker(marker)) {
      return res.status(404).json({ error: 'Repère question introuvable' });
    }
    if (Number(marker.chapter_id) !== Number(game.chapter_id)) {
      return res.status(409).json({ error: 'Repère hors chapitre de la partie' });
    }

    const settings = await getGameplaySettings();
    if (settings.qcmMjOnly && req.glAuth.actor?.kind !== 'mj') {
      return res.status(403).json({ error: 'QCM réservé au maître du jeu' });
    }

    // Acteur unique : prof (`teamId`), élève connecté, ou tablette d'équipe pendant un tour.
    const acteur = await resolveGesteActorOrRespond(req, res, gameId, {
      teamIdFromBody: req.body?.teamId,
    });
    if (!acteur) return undefined;
    const teamId = acteur.teamId;

    const team = await queryOne(
      'SELECT id, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
      [teamId, gameId],
    );
    if (!team) return res.status(404).json({ error: 'Équipe introuvable dans cette partie' });

    // « Tenir à deux » : le droit « répondre » est rejoué (phase « jeu », surface, équipe active
    // au tableau) pour un élève ou une tablette. Le prof garde la présentation à distance.
    if (acteur.kind !== 'mj' && isTenirGame(settings, game)) {
      try {
        await require('../../../lib/glTour').assertRepondreOuvert(db, {
          gameId,
          settings,
          teamId,
          actorKind: acteur.actorKind,
          enRetrait: acteur.enRetrait,
        });
      } catch (err) {
        const message = require('../../../lib/glTour').REFUS_REPONDRE[err?.message];
        if (!message || !err.status) throw err;
        return res.status(err.status).json({ error: message, code: err.message });
      }
    }

    // M13 (audit du 01/12) : réglage `questions_de_case` coupé → la case question est une case
    // ordinaire ; elle ne pose de question à personne, prof compris.
    if (isTenirGame(settings, game)) {
      const glTour = require('../../../lib/glTour');
      if (!glTour.questionsDeCaseActives(resolveTenirSettings(settings, game))) {
        return res.status(409).json({
          error: glTour.REFUS_REPONDRE.QUESTION_NON_DUE,
          code: 'QUESTION_NON_DUE',
        });
      }
    }

    // Jamais deux questions de suite (décision 37, 24/11/2026) : une case question où le bonus
    // d'une bonne réponse a posé l'équipe ne pose pas la sienne ce tour — pour personne, prof
    // compris : c'est une règle du jeu, pas un droit. Un nouveau jet qui y ramène l'équipe la
    // rouvre (`glTour.caseSansQuestion`).
    if (isTenirGame(settings, game)) {
      const glTour = require('../../../lib/glTour');
      const sansQuestion = await glTour.caseSansQuestion(db, {
        gameId,
        roundNumber: Number(game.current_round_number) || 0,
        teamId,
        markerId,
      });
      if (sansQuestion) {
        return res.status(409).json({
          error: glTour.REFUS_REPONDRE.CASE_SANS_QUESTION,
          code: 'CASE_SANS_QUESTION',
        });
      }
    }

    // Anti-farm : présenter la question d'un repère suppose d'y être posé. Sans cette garde,
    // un joueur pouvait re-présenter la même question à volonté (retrigger `every_arrival`) et
    // gonfler le score d'équipe sans se déplacer. Le MJ garde la présentation à distance —
    // même règle que `present-arrival`.
    //
    // « Tenir à deux », lot 2 (défaut relevé par le banc le 8 novembre) : la question est due à
    // l'ARRIVÉE du tour, pas à la position. Une équipe qu'une Bourrasque ou un Relais a déplacée
    // avant sa réponse garde sa question.
    //
    // M12 (audit du 01/12, décision A + A′) : en « Tenir », une case question ne se joue
    // qu'après un jet. Un élève ou une tablette ne présente que la question DUE par le jet de
    // son équipe ce tour, posé sur le repère ou non (vent, sort, pose à la main : 409). Le
    // plateau du prof, qui présente seul à l'arrivée, envoie `arrivee: true` : même contrôle.
    // Sans ce champ, le prof garde la présentation manuelle à distance.
    const tenir = isTenirGame(settings, game);
    const surLeRepere = Number(team.position_marker_id) === Number(markerId);
    if (acteur.kind !== 'mj' && !tenir && !surLeRepere) {
      return res.status(409).json({ error: 'Votre équipe n’est pas sur ce repère' });
    }
    // Une arrivée en suspens (Relance) sur ce repère : la présenter, c'est garder son jet, et la
    // question naît à cette confirmation — elle compte comme due.
    let confirmerPuisRelire = false;
    if (tenir && (acteur.kind !== 'mj' || req.body?.arrivee === true)) {
      const glTour = require('../../../lib/glTour');
      const due = await glTour.questionDeCaseDue(db, {
        gameId,
        roundNumber: Number(game.current_round_number) || 0,
        teamId,
        markerId,
      });
      if (!due) {
        const enSuspensIci =
          acteur.kind !== 'mj' &&
          surLeRepere &&
          (
            await require('../../../lib/glArriveeSuspendue').listEnSuspens(db, gameId, {
              teamId: Number(teamId),
            })
          ).some((a) => Number(a.markerId) === Number(markerId));
        if (!enSuspensIci) {
          return res.status(409).json({
            error: glTour.REFUS_REPONDRE.QUESTION_NON_DUE,
            code: 'QUESTION_NON_DUE',
          });
        }
        confirmerPuisRelire = true;
      }
    }
    // « Tenir à deux » : répondre à la question de la case, c'est garder son jet (Relance).
    await garderArriveeEnSuspens({ gameId, game, settings, teamId, acteur });
    if (confirmerPuisRelire) {
      const glTour = require('../../../lib/glTour');
      const dueApres = await glTour.questionDeCaseDue(db, {
        gameId,
        roundNumber: Number(game.current_round_number) || 0,
        teamId,
        markerId,
      });
      if (!dueApres) {
        return res.status(409).json({
          error: glTour.REFUS_REPONDRE.QUESTION_NON_DUE,
          code: 'QUESTION_NON_DUE',
        });
      }
    }
    // Reposer la question à l'équipe qui joue vaut « Non merci » pour le coup de main proposé
    // (`DEC-192`). Une transaction, et ses verrous, seulement s'il y en a un.
    if (tenir) {
      const events = await require('../../../lib/glCoupDeMain').refuserSiProposer(db, {
        gameId,
        roundNumber: Number(game.current_round_number) || 0,
        teamId,
        actorType: acteur.actorType,
        actorId: acteur.actorId,
      });
      for (const evt of events) emitGlGameEvent(gameId, evt);
    }
    // « Reprendre la question » : la question déjà posée et restée ouverte, la même (étape 2).
    const codeRepris =
      tenir && req.body?.reprendre === true
        ? await require('../../../lib/glQuestionCaseFermee').codeDeLaQuestionOuverte(db, {
            gameId,
            teamId,
            markerId,
            roundNumber: Number(game.current_round_number) || 0,
          })
        : null;
    const canPresent = codeRepris
      ? true
      : await canPresentMarkerQuestion(
          { queryAll },
          {
            gameId,
            teamId,
            markerId,
            retriggerMode: settings.markerQuestionRetrigger,
          },
        );
    if (!canPresent) {
      return res
        .status(409)
        .json({ error: 'Question déjà présentée pour ce repère selon les réglages' });
    }

    const biomesMap = await loadBiomesForChapterIds({ queryAll }, [game.chapter_id]);
    const chapterBiomes = biomesMap.get(Number(game.chapter_id)) || [];
    const chapterBiomeSlugs = chapterBiomes.map((b) => b.slug);

    const excludeRaw = req.body?.excludeCodes;
    const excludeCodes = Array.isArray(excludeRaw)
      ? excludeRaw
      : typeof excludeRaw === 'string'
        ? excludeRaw.split(',')
        : [];

    // « Tenir à deux » : le tirage de la case se limite aux niveaux admis (6ᵉ / cycle 3),
    // quels que soient les filtres de la case (règle § 4) ; hors mode tenir, rien ne change.
    // Ensemble unifié (M9) : une case « au hasard » tire d'abord une question vive pas encore
    // posée, puis sous le plafond de difficulté du plateau, avec la spirale à partir du plateau 2.
    const tenirPartie = isTenirGame(settings, game);
    const questionCfg = resolveMarkerEventConfig(markerRow)?.question || null;
    const tirageTenir =
      tenirPartie &&
      questionCfg &&
      questionCfg.mode !== 'fixed' &&
      String(questionCfg.set || 'biome') !== 'lore';
    const draw = codeRepris
      ? { questionCode: codeRepris }
      : tirageTenir
        ? await drawTenirCaseQuestion(
            { queryAll, queryOne },
            {
              gameId,
              teamId,
              marker: markerRow,
              chapterBiomeSlugs,
              plateau: chapterPlateauNumber,
              resolved: resolveTenirSettings(settings, game),
              excludeCodes,
            },
          )
        : await drawQuestionFromMarker(
            { queryAll, queryOne },
            markerRow,
            chapterBiomeSlugs,
            excludeCodes,
            chapterPlateauNumber,
            { tenir: tenirPartie },
          );
    if (draw.error || !draw.questionCode) {
      return res.status(404).json({ error: draw.error || 'Aucune question disponible' });
    }

    const questionRow = await loadAnyPresentableQuestion({ queryOne }, draw.questionCode);
    if (!questionRow) {
      return res
        .status(404)
        .json({ error: draw.error || `Question ${draw.questionCode} non présentable` });
    }

    const isLore = isLoreQuestionCode(draw.questionCode);
    const glossaryByKey = isLore ? await loadLoreGlossaryLookup() : await loadGlossaryLookup();
    const glossaryTerms = await enrichQuestionWithGlossary(questionRow, glossaryByKey);
    // Jeu classique (audit du 01/12, P5) : la présentation est liée à l'arrivée de l'équipe
    // sur ce repère (son jet ou un déplacement du MJ, ni effet de case ni sort). Équipe ailleurs
    // (présentation à distance par le MJ) → aucune arrivée : la réponse ne rapportera pas.
    const arrivalId = tenir
      ? null
      : await resolvePresentationArrivalId(
          { queryOne },
          { gameId, teamId, markerId, positionMarkerId: team.position_marker_id },
        );
    let presentation;
    try {
      // GL2 : partie, équipe et repère (et arrivée, P5) gravés dans le jeton — seule source lue
      // par `POST /games/:id/qcm/answer` (jamais le corps de la requête).
      presentation = buildAnyPresentation(questionRow, glossaryTerms, {
        game: { gameId, teamId, markerId, ...(arrivalId ? { arrivalId } : {}) },
      });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Présentation impossible',
        req,
        context: 'gl.games.markers.present-question',
      });
    }

    const presentedEvent = await insertGameEvent(db, {
      gameId,
      teamId,
      actorType: acteur.actorType,
      actorId: acteur.actorId,
      eventType: 'marker_question_presented',
      payload: {
        markerId,
        questionCode: draw.questionCode,
        qcmSet: draw.qcmSet || (isLore ? 'lore' : 'biome'),
        markerLabel: marker.label,
        // La question telle qu'elle est posée à l'équipe — énoncé et choix dans l'ordre montré,
        // jamais la bonne réponse : la projection la lit avec la classe (lot ecrans-4, décision 27).
        question: String(presentation.question || ''),
        choices: (presentation.choices || []).map((c) => String(c?.text ?? '')),
      },
    });
    emitGlGameEvent(gameId, presentedEvent);

    return res.json({
      questionCode: draw.questionCode,
      qcmSet: draw.qcmSet || (isLore ? 'lore' : 'biome'),
      presentation,
      markerId,
      teamId,
    });
  }),
);

/** POST /api/gl/games/:id/markers/:markerId/present-arrival — résumé d'arrivée sur repère (effets plateau). */
router.post(
  '/games/:id/markers/:markerId/present-arrival',
  requireGlAuthOrTeam,
  equipeEtat.gardeDEquipe(),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const markerId = parseId(req.params.markerId);
    if (!gameId || !markerId) {
      return res.status(400).json({ error: 'Identifiants invalides' });
    }

    const allowed = await canAccessGlGame(req.glAuth, gameId);
    if (!allowed) return res.status(403).json({ error: 'Accès partie refusé' });

    const game = await queryOne(
      'SELECT id, chapter_id, status, board_movement_mode, board_path_start_index, tenir_profil, tenir_overrides_json, current_round_number FROM gl_games WHERE id = ? LIMIT 1',
      [gameId],
    );
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });
    if (refusHorsPartieEnCours(res, game)) return undefined;

    const markerRow = await queryOne(
      `SELECT ${MARKER_SELECT} FROM gl_chapter_markers WHERE id = ? LIMIT 1`,
      [markerId],
    );
    const marker = formatMarkerRow(markerRow);
    if (!marker || Number(marker.chapter_id) !== Number(game.chapter_id)) {
      return res.status(404).json({ error: 'Repère introuvable' });
    }
    if (isQuestionMarker(marker)) {
      return res.status(409).json({ error: 'Repère question : utiliser present-question' });
    }
    if (!hasApplicableMarkerEffects(marker)) {
      return res.status(404).json({ error: 'Repère sans effet à présenter' });
    }

    const settings = await getGameplaySettings();
    if (settings.qcmMjOnly && req.glAuth.actor?.kind !== 'mj') {
      return res.status(403).json({ error: 'Présentation réservée au maître du jeu' });
    }

    // Acteur unique : prof (`teamId`), élève connecté, ou tablette d'équipe pendant un tour.
    const acteur = await resolveGesteActorOrRespond(req, res, gameId, {
      teamIdFromBody: req.body?.teamId,
    });
    if (!acteur) return undefined;
    const teamId = acteur.teamId;

    const team = await queryOne(
      'SELECT id, type, name, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
      [teamId, gameId],
    );
    if (!team) return res.status(404).json({ error: 'Équipe introuvable dans cette partie' });

    // Anti-farm : « présenter une arrivée » suppose d'être arrivé. Sans cette garde, un
    // joueur déclenchait les bonus (cœurs, gemmes, déplacement automatique) de tous les
    // repères à effet du plateau sans s'y rendre. Le MJ garde la présentation à distance.
    if (acteur.kind !== 'mj' && Number(team.position_marker_id) !== Number(markerId)) {
      return res.status(409).json({ error: 'Votre équipe n’est pas sur ce repère' });
    }
    // Une case en suspens (Relance encore possible) s'applique avant d'être présentée : sa
    // présentation vaut « garder le jet », et l'effet n'est jamais appliqué deux fois.
    await garderArriveeEnSuspens({ gameId, game, settings, teamId, acteur });

    // Mode « Tenir à deux » : le texte lu par l'élève est calculé depuis l'effet appliqué
    // (Sentier compris), jamais depuis le champ d'auteur `effet_mecanique`.
    const arrivalCtx = await resolveTenirMarkerContext(db, settings, game, teamId);
    // Arrêt déjà joué par le moteur du tour (jet, relance, +1 d'une question juste) : l'écran
    // le présente après coup. Un Sentier consommé à l'arrêt reste vrai pour le texte, et
    // cette présentation ne pose plus « un seul dé » (ensemble unifié, M3).
    const dejaAppliquee = arrivalCtx.tenir
      ? await arriveeDejaAppliquee(db, { gameId, teamId, markerId })
      : null;
    if (dejaAppliquee?.sentier) arrivalCtx.sentierActif = true;
    // Équipe posée ici sans que la case se joue (Progression « sans appliquer la case »,
    // Bourrasque, Relais, vent de la caravane) : la présentation montre le texte et n'applique
    // rien — sinon elle défaisait la règle. Le prof garde `apply-effects` pour décider autrement.
    const sansEffet =
      arrivalCtx.tenir &&
      !dejaAppliquee &&
      (await require('../../../lib/glTour').poseeSansJouerLaCase(db, {
        gameId,
        teamId,
        markerId,
      }));
    const arrivalJouee = buildMarkerArrivalPayload(marker, team, arrivalCtx);
    // Sans effet : le texte de la case, jamais l'annonce d'un gain, d'un recul ou d'« un seul
    // dé » qui ne s'applique pas.
    const arrival = sansEffet
      ? {
          ...arrivalJouee,
          effectSummary: null,
          resolvedEffect: null,
          hasEffects: false,
          passTurn: false,
          ...('unDe' in arrivalJouee ? { unDe: false } : {}),
        }
      : arrivalJouee;
    const actorType = acteur.actorType;
    const actorId = acteur.actorId;
    const reason = String(marker.label || 'Repère').trim();

    // `playerIds` cible un sous-ensemble de l'équipe : c'est un geste d'animation, réservé
    // au MJ. Laissé au joueur, il permettait de choisir qui encaisse un gain ou subit une
    // perte — y compris, avant la validation de roster ci-dessous, hors de son équipe.
    let playerIds = null;
    if (acteur.kind === 'mj') {
      const playerIdsRaw = req.body?.playerIds;
      playerIds = Array.isArray(playerIdsRaw)
        ? playerIdsRaw
        : playerIdsRaw != null
          ? [playerIdsRaw]
          : null;
    }

    let vitalityPayload = null;
    let autoMove = null;
    let lastEvent = null;
    // Lot J : arrivée au camp au choix du prof seul (jamais d'un élève ni d'une tablette).
    let arriveeCamp = null;
    try {
      await withTransaction(async (tx) => {
        const avantCamp = await preparerArriveeParLeProfTx(tx, {
          gameId,
          teamId,
          game,
          settings,
          compterArrivee: acteur.kind === 'mj' && req.body?.compterArrivee === true,
        });
        const tenirCtx = await resolveTenirMarkerContext(tx, settings, game, teamId);
        if (sansEffet) {
          lastEvent = await insertGameEvent(tx, {
            gameId,
            teamId,
            actorType,
            actorId,
            eventType: 'marker_arrival',
            payload: {
              markerId,
              markerLabel: marker.label,
              eventType: marker.event_type,
              effectSummary: arrival.effectSummary,
              sansEffet: true,
            },
          });
          return;
        }
        vitalityPayload = await applyMarkerVitalityEffects(tx, {
          gameId,
          teamId,
          marker,
          teamType: team.type,
          settings,
          playerIds,
          skipIfAlreadyApplied: true,
          tenir: tenirCtx.tenir,
          sentierActif: tenirCtx.sentierActif || dejaAppliquee?.sentier === true,
          casesPositives: tenirCtx.tenir ? tenirCtx.casesPositives : undefined,
          reserveTeamId: tenirCtx.tenir && tenirCtx.surplusReserve ? Number(teamId) : null,
        });
        if (vitalityPayload?.sentier && !dejaAppliquee) await consumeSentier(tx, gameId, teamId);
        // Ensemble unifié (M3) : une case Souffle pose « un seul dé au prochain tour » — sauf
        // si le moteur du tour a déjà joué cet arrêt (il l'a posé, ou un Sentier l'a empêché).
        if (
          tenirCtx.tenir &&
          vitalityPayload?.unDe &&
          !vitalityPayload?.sentier &&
          !dejaAppliquee
        ) {
          const poses = await require('../../../lib/glTour').poserUnDeTx(tx, {
            gameId,
            teamId,
            roundNumber: Number(game.current_round_number) || 0,
            marker,
          });
          if (poses.length) lastEvent = poses[poses.length - 1];
        }

        if (vitalityPayload?.applied) {
          await recordVitalityChangeEvent(tx, {
            gameId,
            teamId,
            actorId,
            healthDelta: vitalityPayload.healthDelta,
            powerDelta: vitalityPayload.powerDelta,
            reason,
            results: vitalityPayload.vitalityResults,
            // Bourses privées (garde-fou 6, S13) : en « Tenir », soldes et motif réservés au prof.
            tenir: tenirCtx.tenir,
          });
          lastEvent = await insertGameEvent(tx, {
            gameId,
            teamId,
            actorType,
            actorId,
            eventType: 'marker_effect',
            payload: buildMarkerEffectEventPayload({
              marker,
              resolved: vitalityPayload.resolvedEffect,
              healthDelta: vitalityPayload.healthDelta,
              powerDelta: vitalityPayload.powerDelta,
              moveDelta: vitalityPayload.moveDelta,
              passTurn: vitalityPayload.passTurn,
              reason,
              vitalityTarget: vitalityPayload.vitalityTarget,
              vitalityPlayerIds: vitalityPayload.vitalityPlayerIds,
              autoMoveApplied: willAutoMoveMarkerEffect(game, settings, vitalityPayload.moveDelta),
            }),
          });
        }

        lastEvent = await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType,
          actorId,
          eventType: 'marker_arrival',
          payload: {
            markerId,
            markerLabel: marker.label,
            eventType: marker.event_type,
            effectSummary: arrival.effectSummary,
          },
        });

        autoMove = await maybeApplyMarkerEffectAutoMove(tx, {
          gameId,
          teamId,
          team,
          game,
          chapterId: game.chapter_id,
          moveDelta: vitalityPayload?.moveDelta,
          settings,
          actorType,
          actorId,
          originMarkerId: markerId,
        });
        if (autoMove?.moveEvent) lastEvent = autoMove.moveEvent;
        arriveeCamp = await conclureArriveeParLeProfTx(tx, avantCamp, {
          gameId,
          teamId,
          roundNumber: game.current_round_number,
        });
      });
    } catch (err) {
      const mapped = resolveVitalityError(err);
      if (mapped) return res.status(mapped.status).json({ error: mapped.error });
      throw err;
    }

    // Dernier événement inséré par CETTE requête (insertId), plus de re-SELECT
    // « dernier de la partie », sensible à la concurrence.
    if (lastEvent) emitGlGameEvent(gameId, lastEvent);
    for (const evt of arriveeCamp?.events || []) emitGlGameEvent(gameId, evt);

    return res.json({
      ...arrival,
      teamId: Number(teamId),
      teamType: team.type,
      // Case présentée sans s'appliquer (l'équipe y a été posée par un sort ou par le vent).
      ...(sansEffet ? { sansEffet: true } : {}),
      // Le prof seul lit ce que la case ferait : il choisit de l'appliquer ou non.
      ...(sansEffet && acteur.kind === 'mj' && arrivalJouee.hasEffects
        ? { effetPossible: arrivalJouee.effectSummary || null }
        : {}),
      vitality: vitalityPayload
        ? {
            applied: vitalityPayload.applied === true,
            alreadyApplied: vitalityPayload.alreadyApplied === true,
            healthDelta: vitalityPayload.healthDelta,
            powerDelta: vitalityPayload.powerDelta,
            results: vitalityPayload.vitalityResults,
            target: vitalityPayload.vitalityTarget || 'team',
          }
        : null,
      autoMove: autoMove?.applied ? autoMove : null,
      // Lot J : présent seulement quand le prof a demandé `compterArrivee` en « Tenir ».
      ...(arriveeCamp ? { summary: arriveeCamp.summary, events: arriveeCamp.events } : {}),
    });
  }),
);

/** POST /api/gl/games/:id/markers/:markerId/apply-effects — applique les effets vitalité du repère (MJ). */
router.post(
  '/games/:id/markers/:markerId/apply-effects',
  requireGlPermission('gl.event.emit'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const markerId = parseId(req.params.markerId);
    const teamId = parseId(req.body?.teamId);
    if (!gameId || !markerId || !teamId) {
      return res.status(400).json({ error: 'gameId, markerId et teamId requis' });
    }

    const game = await queryOne(
      'SELECT id, chapter_id, board_movement_mode, board_path_start_index, tenir_profil, tenir_overrides_json, current_round_number FROM gl_games WHERE id = ? LIMIT 1',
      [gameId],
    );
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });

    const markerRow = await queryOne(
      `SELECT ${MARKER_SELECT} FROM gl_chapter_markers WHERE id = ? LIMIT 1`,
      [markerId],
    );
    const marker = formatMarkerRow(markerRow);
    if (!marker || Number(marker.chapter_id) !== Number(game.chapter_id)) {
      return res.status(404).json({ error: 'Repère introuvable' });
    }

    const team = await queryOne(
      'SELECT id, type, name FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
      [teamId, gameId],
    );
    if (!team) return res.status(404).json({ error: 'Équipe introuvable' });

    const settings = await getGameplaySettings();
    const reason = String(req.body?.reason || marker.label || 'Repère').trim();
    const actorId = String(req.glAuth.userId);

    const playerIdsRaw = req.body?.playerIds;
    const playerIds = Array.isArray(playerIdsRaw)
      ? playerIdsRaw
      : playerIdsRaw != null
        ? [playerIdsRaw]
        : null;

    // Contrôle rapide, hors transaction : il évite d'ouvrir une transaction pour rien dans
    // le cas courant. Il ne suffit pas — deux requêtes simultanées le passent toutes deux —,
    // d'où le second contrôle sous verrou d'équipe dans la transaction ci-dessous.
    const alreadyApplied = await hasMarkerVitalityApplied(
      { queryAll },
      { gameId, teamId, markerId },
    );
    if (alreadyApplied) {
      return res
        .status(409)
        .json({ error: 'Effets vitalité déjà appliqués pour ce repère et cette équipe' });
    }

    let vitalityPayload = null;
    let lastEvent = null;
    let autoMove = null;
    let arriveeCamp = null;
    try {
      await withTransaction(async (tx) => {
        // Lot J : la case qui mène au camp vaut arrivée si le prof le choisit.
        const avantCamp = await preparerArriveeParLeProfTx(tx, {
          gameId,
          teamId,
          game,
          settings,
          compterArrivee: req.body?.compterArrivee === true,
        });
        const tenirCtx = await resolveTenirMarkerContext(tx, settings, game, teamId);
        vitalityPayload = await applyMarkerVitalityEffects(tx, {
          gameId,
          teamId,
          marker,
          teamType: team.type,
          settings,
          playerIds,
          // Re-contrôle sous verrou : c'est lui qui bloque réellement la double application.
          skipIfAlreadyApplied: true,
          tenir: tenirCtx.tenir,
          sentierActif: tenirCtx.sentierActif,
          casesPositives: tenirCtx.tenir ? tenirCtx.casesPositives : undefined,
          reserveTeamId: tenirCtx.tenir && tenirCtx.surplusReserve ? Number(teamId) : null,
        });
        if (vitalityPayload?.sentier) await consumeSentier(tx, gameId, teamId);

        if (vitalityPayload?.alreadyApplied) {
          const err = new Error('MARKER_EFFECT_ALREADY_APPLIED');
          err.status = 409;
          throw err;
        }

        // M19 (audit du 01/12) : une équipe sans membre n'a personne à créditer — 400 « Aucun
        // joueur dans cette équipe pour cette partie », rien n'est écrit (`resolveVitalityError`).
        if (vitalityPayload?.reason === 'TEAM_EMPTY') {
          const err = new Error('TEAM_EMPTY');
          err.status = 400;
          throw err;
        }

        // « Tenir à deux » : appliquer une case Souffle, c'est poser « un seul dé au prochain
        // tour » — comme l'arrêt joué par le moteur. Sans cela, le prof qui choisit
        // « Appliquer les effets (MJ) » sur une case non jouée n'appliquait rien.
        let unDePose = false;
        if (tenirCtx.tenir && vitalityPayload?.unDe && !vitalityPayload?.sentier) {
          const poses = await require('../../../lib/glTour').poserUnDeTx(tx, {
            gameId,
            teamId,
            roundNumber: Number(game.current_round_number) || 0,
            marker,
          });
          if (poses.length) lastEvent = poses[poses.length - 1];
          unDePose = true;
        }

        if (!vitalityPayload?.resolvedEffect && !unDePose) {
          const err = new Error('NO_MARKER_EFFECT');
          err.status = 409;
          throw err;
        }

        if (vitalityPayload.vitalityRequired && !vitalityPayload.applied && !unDePose) {
          const hasMove =
            Number.isFinite(Number(vitalityPayload.moveDelta)) &&
            Number(vitalityPayload.moveDelta) !== 0;
          if (!hasMove) {
            const err = new Error('NO_VITALITY_TO_APPLY');
            err.status = 409;
            throw err;
          }
        }

        if (vitalityPayload.applied) {
          await recordVitalityChangeEvent(tx, {
            gameId,
            teamId,
            actorId,
            healthDelta: vitalityPayload.healthDelta,
            powerDelta: vitalityPayload.powerDelta,
            reason,
            results: vitalityPayload.vitalityResults,
            // Bourses privées (garde-fou 6, S13) : en « Tenir », soldes et motif réservés au prof.
            tenir: tenirCtx.tenir,
          });
        }

        lastEvent = await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType: 'mj',
          actorId,
          eventType: 'marker_effect',
          payload: buildMarkerEffectEventPayload({
            marker,
            resolved: vitalityPayload.resolvedEffect,
            healthDelta: vitalityPayload.healthDelta,
            powerDelta: vitalityPayload.powerDelta,
            moveDelta: vitalityPayload.moveDelta,
            passTurn: vitalityPayload.passTurn,
            reason,
            vitalityTarget: vitalityPayload.vitalityTarget,
            vitalityPlayerIds: vitalityPayload.vitalityPlayerIds,
            autoMoveApplied: willAutoMoveMarkerEffect(game, settings, vitalityPayload.moveDelta),
          }),
        });

        autoMove = await maybeApplyMarkerEffectAutoMove(tx, {
          gameId,
          teamId,
          team,
          game,
          chapterId: game.chapter_id,
          moveDelta: vitalityPayload.moveDelta,
          settings,
          actorType: 'mj',
          actorId,
          originMarkerId: markerId,
        });
        if (autoMove?.moveEvent) lastEvent = autoMove.moveEvent;
        arriveeCamp = await conclureArriveeParLeProfTx(tx, avantCamp, {
          gameId,
          teamId,
          roundNumber: game.current_round_number,
        });
      });
    } catch (err) {
      if (err?.message === 'MARKER_EFFECT_ALREADY_APPLIED') {
        return res
          .status(409)
          .json({ error: 'Effets vitalité déjà appliqués pour ce repère et cette équipe' });
      }
      if (err?.message === 'NO_MARKER_EFFECT') {
        return res.status(409).json({ error: 'Aucun effet applicable sur ce repère' });
      }
      if (err?.message === 'NO_VITALITY_TO_APPLY') {
        return res
          .status(409)
          .json({ error: 'Aucun delta cœur ou gemme à appliquer sur ce repère' });
      }
      const mapped = resolveVitalityError(err);
      if (mapped) return res.status(mapped.status).json({ error: mapped.error });
      throw err;
    }

    if (lastEvent) emitGlGameEvent(gameId, lastEvent);
    for (const evt of arriveeCamp?.events || []) emitGlGameEvent(gameId, evt);

    return res.json({
      ok: true,
      markerId,
      teamId,
      resolvedEffect: vitalityPayload.resolvedEffect,
      moveDelta: vitalityPayload.moveDelta,
      passTurn: vitalityPayload.passTurn,
      vitalityResults: vitalityPayload.vitalityResults,
      vitalityRequired: vitalityPayload.vitalityRequired,
      vitalityTarget: vitalityPayload.vitalityTarget,
      autoMove: autoMove?.applied ? autoMove : null,
      // Lot J : présent seulement quand le prof a demandé `compterArrivee` en « Tenir ».
      ...(arriveeCamp ? { summary: arriveeCamp.summary, events: arriveeCamp.events } : {}),
    });
  }),
);

module.exports = router;
// Lot J : partagés avec le déplacement manuel du prof (`routes/gl/games.js`, `POST …/events`).
module.exports.preparerArriveeParLeProfTx = preparerArriveeParLeProfTx;
module.exports.conclureArriveeParLeProfTx = conclureArriveeParLeProfTx;
