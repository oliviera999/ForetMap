'use strict';

/**
 * « Tenir à deux » v2 — la chasse : `GET /games/:id/chasse` (carnet de la classe, empreintes,
 * voile, oiseau ; lisible en projection), `POST /chasse/fouiller` (fouille, ou sonde avec
 * `sonde: true` : chaud, tiède ou froid, sans question ni page), `POST /chasse/repondre`,
 * `POST /chasse/pages/:zoneKey/ouvrir`, `POST /chasse/pages/:zoneKey/tenir`,
 * `GET /chasse/carnet`. Au tableau, `GET /chasse` porte `indicesProches` (`DEC-191`). Préfixe réel `/api/gl/games/:id/…` (monté par routes/gl/games.js).
 *
 * Les polygones ne sortent que vers le prof ; une mauvaise réponse ne retire rien.
 */

const express = require('express');
const db = require('../../../database');
const { withTransaction } = db;
const {
  requireGlAuthOrTeam,
  requireGlAuthOrProjection,
} = require('../../../middleware/requireGlAuth');
const { resolveGesteActorOrRespond } = require('../../../lib/glActeur');
const equipeEtat = require('../../../lib/glEquipeEtat');
const { canAccessGlGame } = require('../../../lib/glGameAccess');
const { parseId, normalizeOptionalString } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');
const { getPlayerGameMembership } = require('../../../lib/gl/gamesRuntime');
const { viewerFromAuth } = require('../../../lib/glTenirView');
const chasse = require('../../../lib/glChasse');
const { loadIndicesProches } = require('../../../lib/glIndicesProches');
const tour = require('../../../lib/glTour');
const { requireTenirGame } = require('./tenir');
const { resolveGesteContext, sendTourError, emitAll } = require('./tenir-tour');
const { resolveTenirSettings, resolveSurface } = require('../../../lib/glTenir');
const { resolveTenirPermissions } = require('../../../lib/shared/glTenirPermissionsCore');
const { queueGlRewardsForTeam, queueGlRewards } = require('../../../lib/glRewardsHooks');

const router = express.Router();

const CHASSE_ERRORS = {
  POINT_INVALIDE: 'Point de fouille invalide (x, y entre 0 et 1)',
  FOUILLES_EPUISEES: 'Plus de fouille pour ce tour',
  // La sonde : une par bonne réponse à une question de case, à jouer dans le tour.
  PAS_DE_SONDE: 'Pas de sonde ce tour-ci.',
  CHASSE_SANS_QUESTION: 'Aucune question disponible pour cette zone',
  JETON_HORS_CHASSE: 'Ce jeton n’est pas une question de chasse',
  JETON_HORS_LECTURE: 'Ce jeton n’est pas une question de lecture',
  JETON_AUTRE_EQUIPE: 'Ce jeton appartient à une autre équipe',
  JETON_AUTRE_PAGE: 'Le jeton ne porte pas cette page',
  JETON_DEJA_UTILISE: 'Cette présentation a déjà été jouée',
  TENIR_LIRE_SURFACE: 'Sur cette surface, le prof lit pour l’équipe',
  LECTURE_EN_VEILLEE: 'À lire en veillée.',
  TENIR_RETRAIT: 'En retrait jusqu’à nouvel ordre',
  ZONE_INTROUVABLE: 'Page introuvable',
  PAGE_PAS_TROUVEE: 'Cette page dort encore',
  MEME_PEUPLE: 'Une page se tient par une équipe de l’autre peuple',
  VEILLEE_LIMITE: 'Tu as gagné toutes tes pages de la semaine. Cette page t’attendra.',
  // Escalier du chapitre 1 (M8) : « tenir » s'ouvre à la séance 2.
  ESCALIER_FERME: 'Tenir une page s’ouvre à la prochaine séance. Elle t’attendra.',
  TEAM_NOT_FOUND: 'Équipe introuvable dans cette partie',
};

function sendChasseError(res, err) {
  const message = CHASSE_ERRORS[err?.message];
  if (message && err.status) {
    return res.status(err.status).json({
      error: message,
      code: err.message,
      ...(err.fouilles ? { fouilles: err.fouilles, sousVoile: !!err.sousVoile } : {}),
      ...(err.limite != null ? { limite: err.limite } : {}),
    });
  }
  // Erreurs de présentation QCM (`lib/qcmChoices.js` : `statusCode` 400, `expose`).
  if (err?.expose && Number(err.statusCode) === 400) {
    return res.status(400).json({ error: err.message });
  }
  return sendTourError(res, err);
}

/**
 * Lot 2 (hybride, tablette) : fouiller, répondre, lire ou tenir une page PENDANT le tour est un
 * autre geste que le jet — la case en suspens de l'équipe s'applique (elle garde son jet) et sa
 * fenêtre « après le jet » se ferme. Dans la transaction du geste : un geste refusé n'en garde
 * aucune trace. Au tableau et en veillée, rien ne change.
 */
async function avecGesteDEquipe(tx, gameId, ctx, geste) {
  const gardees =
    ctx.via === 'veillee'
      ? []
      : await tour.gesteDEquipeTx(tx, {
          gameId,
          roundNumber: ctx.roundNumber,
          teamId: ctx.teamId,
          settings: ctx.settings,
          actorType: ctx.actorType,
          actorId: ctx.actorId,
        });
  const result = await geste();
  return { ...result, events: [...gardees, ...(result.events || [])] };
}

/**
 * Acteur d'une lecture (tour ou veillée) : joueur → son équipe ; MJ → `teamId`. Les permissions
 * de surface sont rejouées ici (`lire`) : en `tableau`, tour ouvert, seul le prof lit pour
 * l'équipe ; tour clos, l'élève lit et tient comme sur les autres surfaces (DEC-179) ; un élève
 * en retrait lit et tient (C6) ; la partie doit être en cours. Le client ne fait que griser.
 */
async function resolveLectureContext(req, res, gameId, teamIdFromBody) {
  const ctx = await requireTenirGame(req, res, gameId);
  if (!ctx) return null;
  const { game, settings } = ctx;
  // Veillée comprise : une partie en pause entre deux séances se lit ; brouillon et close non.
  if (!['live', 'paused'].includes(String(game.status))) {
    res.status(409).json({ error: 'La partie n’est pas en cours' });
    return null;
  }
  // Acteur unique : prof, élève connecté, ou tablette d'équipe (pendant un tour seulement).
  const acteur = await resolveGesteActorOrRespond(req, res, gameId, { teamIdFromBody });
  if (!acteur) return null;
  const { actorKind, teamId, playerId, enRetrait } = acteur;
  const team = await db.queryOne('SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
    teamId,
    gameId,
  ]);
  if (!team) {
    res.status(404).json({ error: 'Équipe introuvable dans cette partie' });
    return null;
  }
  const roundNumber = Number(game.current_round_number) || 0;
  const round = roundNumber ? await tour.loadRoundView(db, gameId, roundNumber) : null;
  const via = round && round.phase === 'jeu' ? 'tour' : 'veillee';
  if (actorKind === 'player') {
    // Choix C6 (simulation du 7 novembre 2026) : un élève en retrait peut ouvrir et tenir une
    // page et reçoit les gains d'équipe, comme un absent ; il ne voit toujours pas le Marché et
    // ne verse pas au pot (`listPresentMembers`, permissions `marche`).
    const resolved = resolveTenirSettings(settings, game);
    const perms = resolveTenirPermissions({
      surface: resolveSurface(game, settings),
      phase: round ? round.phase : null,
      actorKind,
      isMember: true,
      isActiveTeam: round?.equipeActiveId != null && Number(round.equipeActiveId) === teamId,
      enRetrait,
      settings: resolved,
    });
    if (!perms.lire) {
      // Lot 2 (profil `court`) : pendant le tour, lire et tenir une page attendent la veillée.
      const enVeillee =
        resolved.lecture_pendant_tour === false && !!round?.phase && round.phase !== 'clos';
      const code = enVeillee ? 'LECTURE_EN_VEILLEE' : 'TENIR_LIRE_SURFACE';
      res.status(enVeillee ? 409 : 403).json({ error: CHASSE_ERRORS[code], code });
      return null;
    }
  }
  return {
    game,
    settings,
    teamId,
    playerId,
    roundNumber,
    via,
    actorType: acteur.actorType,
    actorId: acteur.actorId,
  };
}

async function loadCarnet(req, res, gameId) {
  if (!(await canAccessGlGame(req.glAuth, gameId))) {
    res.status(403).json({ error: 'Accès partie refusé' });
    return null;
  }
  const ctx = await requireTenirGame(req, res, gameId);
  if (!ctx) return null;
  const viewer = viewerFromAuth(req.glAuth);
  let viewerTeamId = null;
  if (viewer.kind === 'player') {
    const membership = await getPlayerGameMembership(gameId, viewer.playerId);
    viewerTeamId = membership?.team_id != null ? Number(membership.team_id) : null;
  } else if (viewer.kind === 'team') {
    viewerTeamId = viewer.teamId ?? null;
  }
  const carnet = await chasse.buildCarnetClasse(db, {
    game: ctx.game,
    settings: ctx.settings,
    viewerTeamId,
    // Décision 12 : le pseudo de l'auteur d'une Lettre suit le lecteur (auteur, équipe, prof).
    viewerPlayerId: viewer.kind === 'player' ? viewer.playerId : null,
    viewerStaff: viewer.kind === 'mj',
    includeGeometry: viewer.kind === 'mj',
  });
  let fouilles = null;
  if (viewerTeamId != null) {
    const team = await db.queryOne(
      'SELECT id, type, position_marker_id FROM gl_teams WHERE id = ? LIMIT 1',
      [viewerTeamId],
    );
    if (team) {
      const { resolveTenirSettings } = require('../../../lib/glTenir');
      const resolved = resolveTenirSettings(ctx.settings, ctx.game);
      const sousVoile = await chasse.isSousVoile(db, gameId, team);
      fouilles = {
        ...(await chasse.fouillesRestantes(db, {
          gameId,
          roundNumber: Number(ctx.game.current_round_number) || 0,
          team,
          resolved,
          sousVoile,
        })),
        sousVoile,
      };
    }
  }
  // M8 : où en est l'élève de sa semaine de veillée (« encore N pages cette semaine »). Privé :
  // servi à lui seul, jamais à une tablette d'équipe, au prof ni à la projection.
  let veillee = null;
  if (viewer.kind === 'player' && viewer.playerId != null) {
    const { resolveTenirSettings } = require('../../../lib/glTenir');
    veillee = {
      pages: await chasse.pagesDeLaSemaine(db, {
        playerId: viewer.playerId,
        resolved: resolveTenirSettings(ctx.settings, ctx.game),
      }),
    };
  }
  // DEC-128 : la question d'une fouille dont la réponse s'est perdue, à l'appareil qui a fouillé
  // (il tient la main) ; jamais au prof ni à la projection (`lib/glChasse.js › questionOuverte`).
  let questionOuverte = null;
  if (viewerTeamId != null && (viewer.kind === 'player' || viewer.kind === 'team')) {
    questionOuverte = await chasse.questionOuverte(db, {
      gameId,
      teamId: viewerTeamId,
      porteur: equipeEtat.porteurDeLAuth(req.glAuth),
      roundNumber: Number(ctx.game.current_round_number) || 0,
    });
  }
  // `DEC-191` : au tableau, les pages les plus proches du pion de l'équipe active (des `zoneKey`,
  // jamais une coordonnée ni une distance). Absent partout ailleurs.
  const roundNumber = Number(ctx.game.current_round_number) || 0;
  const indicesProches = roundNumber
    ? await loadIndicesProches(db, {
        game: ctx.game,
        settings: ctx.settings,
        round: await tour.loadRoundView(db, gameId, roundNumber),
      })
    : null;
  return {
    ...carnet,
    viewerTeamId,
    fouilles,
    veillee,
    ...(indicesProches ? { indicesProches } : {}),
    ...(questionOuverte ? { questionOuverte } : {}),
  };
}

router.get(
  '/games/:id/chasse',
  requireGlAuthOrProjection,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    const carnet = await loadCarnet(req, res, gameId);
    if (!carnet) return undefined;
    return res.json(carnet);
  }),
);

router.get(
  '/games/:id/chasse/carnet',
  requireGlAuthOrProjection,
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    const carnet = await loadCarnet(req, res, gameId);
    if (!carnet) return undefined;
    return res.json({
      pages: carnet.pages,
      // L7 : Lettres validées, en marge (hors du compte des pages).
      marge: carnet.marge || [],
      total: carnet.total,
      tenues: carnet.tenues,
      trouvees: carnet.trouvees,
      carnetCompletAt: carnet.carnetCompletAt,
      aReparer: carnet.aReparer || [],
    });
  }),
);

router.post(
  '/games/:id/chasse/fouiller',
  requireGlAuthOrTeam,
  // M13 : fouiller prend la main ; elle se rend aussitôt si aucune question ne s'ouvre.
  equipeEtat.gardeDEquipe({ prend: 'fouiller', rend: true }),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    const ctx = await resolveGesteContext(req, res, gameId, {
      geste: 'fouiller',
      teamIdFromBody: req.body?.teamId,
    });
    if (!ctx) return undefined;
    // La sonde (décision 37, 24/11/2026) : même route, mêmes droits, même garde que la fouille ;
    // elle ne lit que « chaud », « tiède » ou « froid » (409 `PAS_DE_SONDE` sans sonde à jouer).
    const sonde = req.body?.sonde === true;
    const geste = sonde ? chasse.sonderTx : chasse.fouillerTx;
    let result;
    try {
      result = await withTransaction((tx) =>
        avecGesteDEquipe(tx, gameId, ctx, () =>
          geste(tx, {
            gameId,
            teamId: ctx.teamId,
            playerId: ctx.playerId,
            x: req.body?.x,
            y: req.body?.y,
            roundNumber: ctx.roundNumber,
            settings: ctx.settings,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
          }),
        ),
      );
    } catch (err) {
      return sendChasseError(res, err);
    }
    emitAll(gameId, result.events);
    // Badges (hors transaction, jamais bloquant) : membres présents de l'équipe. Une sonde
    // n'est pas une fouille : elle ne fait monter aucun badge de chasse.
    if (!sonde) {
      queueGlRewardsForTeam(gameId, ctx.teamId, {
        roundNumber: ctx.roundNumber,
        families: ['chasse'],
        source: { type: 'fouille', ref: String(gameId) },
      });
    }
    const { events, ...rest } = result; // eslint-disable-line no-unused-vars
    // Une page dort ici : l'appareil qui a fouillé garde la main jusqu'à sa réponse.
    if (rest.question && req.glGarde) req.glGarde.rend = false;
    return res.status(201).json(rest);
  }),
);

router.post(
  '/games/:id/chasse/repondre',
  requireGlAuthOrTeam,
  equipeEtat.gardeDEquipe({ rend: true, finit: 'fouiller' }),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    const presentationToken = normalizeOptionalString(req.body?.presentationToken);
    const questionCode = normalizeOptionalString(req.body?.questionCode);
    if (!presentationToken || !questionCode || req.body?.choiceId == null) {
      return res.status(400).json({ error: 'presentationToken, questionCode et choiceId requis' });
    }
    const ctx = await resolveGesteContext(req, res, gameId, {
      geste: 'fouiller',
      teamIdFromBody: req.body?.teamId,
    });
    if (!ctx) return undefined;
    let result;
    try {
      result = await withTransaction((tx) =>
        avecGesteDEquipe(tx, gameId, ctx, () =>
          chasse.repondreChasseTx(tx, {
            gameId,
            teamId: ctx.teamId,
            roundNumber: ctx.roundNumber,
            presentationToken,
            questionCode,
            choiceId: req.body.choiceId,
            settings: ctx.settings,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
          }),
        ),
      );
    } catch (err) {
      return sendChasseError(res, err);
    }
    emitAll(gameId, result.events);
    if (result.correct) {
      queueGlRewardsForTeam(gameId, ctx.teamId, {
        roundNumber: ctx.roundNumber,
        families: ['chasse', 'cooperation', 'perseverance'],
        source: { type: 'page_trouvee', ref: result.zoneKey || String(gameId) },
      });
    }
    const { events, ...rest } = result; // eslint-disable-line no-unused-vars
    return res.json(rest);
  }),
);

router.post(
  '/games/:id/chasse/pages/:zoneKey/ouvrir',
  requireGlAuthOrTeam,
  // M13 : ouvrir une page pour la faire tenir prend la main (rendue si rien n'est à tenir).
  equipeEtat.gardeDEquipe({ prend: 'tenir', rend: true }),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const zoneKey = normalizeOptionalString(req.params.zoneKey);
    if (!gameId || !zoneKey) return res.status(400).json({ error: 'Paramètres invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    const ctx = await resolveLectureContext(req, res, gameId, req.body?.teamId);
    if (!ctx) return undefined;
    let result;
    try {
      result = await withTransaction((tx) =>
        avecGesteDEquipe(tx, gameId, ctx, () =>
          chasse.ouvrirPageTx(tx, {
            gameId,
            teamId: ctx.teamId,
            playerId: ctx.playerId,
            zoneKey,
            via: ctx.via,
            roundNumber: ctx.roundNumber,
            settings: ctx.settings,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
          }),
        ),
      );
    } catch (err) {
      return sendChasseError(res, err);
    }
    emitAll(gameId, result.events);
    // Lecture : le lecteur lui-même (veillée ou tour).
    if (ctx.playerId != null) {
      queueGlRewards([ctx.playerId], {
        families: ['lecture'],
        source: { type: 'page_lue', ref: zoneKey },
        reason: 'page_lue',
      });
    }
    const { events, ...rest } = result; // eslint-disable-line no-unused-vars
    // La question de lecture est à l'écran : l'appareil garde la main jusqu'à la réponse.
    if (rest.question && req.glGarde) req.glGarde.rend = false;
    return res.json({ ...rest, via: ctx.via });
  }),
);

router.post(
  '/games/:id/chasse/pages/:zoneKey/tenir',
  requireGlAuthOrTeam,
  equipeEtat.gardeDEquipe({ rend: true, finit: 'tenir' }),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const zoneKey = normalizeOptionalString(req.params.zoneKey);
    if (!gameId || !zoneKey) return res.status(400).json({ error: 'Paramètres invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }
    const presentationToken = normalizeOptionalString(req.body?.presentationToken);
    const questionCode = normalizeOptionalString(req.body?.questionCode);
    if (!presentationToken || !questionCode || req.body?.choiceId == null) {
      return res.status(400).json({ error: 'presentationToken, questionCode et choiceId requis' });
    }
    const ctx = await resolveLectureContext(req, res, gameId, req.body?.teamId);
    if (!ctx) return undefined;
    let result;
    try {
      result = await withTransaction((tx) =>
        avecGesteDEquipe(tx, gameId, ctx, () =>
          chasse.tenirPageTx(tx, {
            gameId,
            teamId: ctx.teamId,
            playerId: ctx.playerId,
            roundNumber: ctx.roundNumber,
            presentationToken,
            questionCode,
            choiceId: req.body.choiceId,
            via: ctx.via,
            settings: ctx.settings,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
            expectedZoneKey: zoneKey,
          }),
        ),
      );
    } catch (err) {
      return sendChasseError(res, err);
    }
    emitAll(gameId, result.events);
    if (result.correct) {
      const options = {
        families: ['lecture', 'perseverance', 'veillee'],
        source: { type: 'page_tenue', ref: zoneKey },
      };
      if (ctx.via === 'veillee' && ctx.playerId != null) {
        queueGlRewards([ctx.playerId], { ...options, reason: 'page_tenue_veillee' });
      } else {
        queueGlRewardsForTeam(gameId, ctx.teamId, { roundNumber: ctx.roundNumber, ...options });
      }
    }
    const { events, ...rest } = result; // eslint-disable-line no-unused-vars
    return res.json({ ...rest, via: ctx.via });
  }),
);

module.exports = router;
