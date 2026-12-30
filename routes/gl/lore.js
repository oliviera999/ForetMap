'use strict';

const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const {
  recordGlQcmAttemptForReader,
  registerGlCooldownOnWrongIfGating,
} = require('../../lib/learningGatingRuntime');
const { voyageurGainFor } = require('../../lib/glVoyageur');
const {
  requireGlAuth,
  requireGlAuthOrTeam,
  requireGlPermission,
  hasGlPermission,
  isMj,
  actorTypeOf,
} = require('../../middleware/requireGlAuth');
const { canAccessGlGame } = require('../../lib/glGameAccess');
const {
  getGameplaySettings,
  getGlModulesSettings,
  LORE_SPOILER_LEVELS,
} = require('../../lib/glSettings');
const { parseBiomeSlugsFromQuery, normalizeBiomeSlugList } = require('../../lib/glChapterBiomes');
const { sendXlsxAttachment, wrapXlsxRoute } = require('../../lib/glXlsxAttachment');
const { isFeuilletInChapterPool } = require('../../lib/glFeuilletChapterPool');
const { FEUILLET_BUNDLES, grantFeuilletBundleForGame } = require('../../lib/glFeuilletBundleGrant');
const { resolveTeamContext } = require('../../lib/glTeamContext');
const {
  recordFeuilletEvent,
  evenementFeuilletSansSoldesPublics,
} = require('../../lib/glLoreFeuilletEvents');
const { isTenirGame, listPresentMembers } = require('../../lib/glTenir');
const { insertGameEvent } = require('../../lib/glGameEvents');
const { emitGlGameEvent } = require('../../lib/realtime');
const {
  FEUILLET_SELECT,
  FEUILLET_ZONE_ORDER_SQL,
  formatFeuilletRow,
  pagesSansTitre,
  loadFeuilletStates,
  resolveAccessiblePlayerBiomes,
  loadPlayerFeuilletStates,
  isFeuilletFound,
  findFeuilletsForZone,
  upsertFeuilletState,
  updateFeuilletFields,
} = require('../../lib/glLoreFeuillets');
const pageOfferte = require('../../lib/glPageOfferte');
const { annoncerPageOfferte, fireAndForget } = require('../../lib/glNotifications');
const pagePhrases = require('../../lib/glPagePhrases');
const { maskLockedFeuillet } = require('../../lib/glLoreFeuilletPreview');
const { getZoneFeuilletCodes } = require('../../lib/glFeuilletZonesCatalog');
const { assembleFeuilletOverview } = require('../../lib/glFeuilletAdminOverview');
const { buildBulkPatch, buildBulkUpdateSql } = require('../../lib/glFeuilletBulkPatch');
const { GL_DEMO_FEUILLET_CODES } = require('../../lib/gl/demoFeuillets');
const { canPresentFeuillet, resolveLoreSettings } = require('../../lib/glLoreFeuilletRetrigger');
const {
  applyFeuilletVitalityEffects,
  computeEffacementPct,
  canHoldFeuillet,
} = require('../../lib/glLoreFeuilletEffects');
const { lockGlTeamRow, resolveVitalityError } = require('../../lib/glVitality');
const {
  parseFeuilletsWorkbook,
  resolveFeuilletsImportBody,
  applyFeuilletsImport,
  buildFeuilletsTemplateWorkbook,
  buildFeuilletsExportWorkbook,
  loadFeuilletsExportRows,
  buildFeuilletPayload,
} = require('../../lib/glLoreFeuilletsImport');
const {
  parseLoreGlossaryWorkbook,
  resolveLoreGlossaryImportBody,
  applyLoreGlossaryImport,
  buildLoreGlossaryTemplateWorkbook,
  buildLoreGlossaryExportWorkbook,
  loadLoreGlossaryExportRows,
  upsertLoreGlossaryTerm,
  allocateNextLoreCode,
  LORE_GLOSSARY_CATEGORIES,
} = require('../../lib/glLoreGlossaryImport');
const {
  LORE_GLOSSARY_CATEGORY_LABELS,
  LORE_NIVEAU_LABELS,
  filterLoreGlossaryList,
  filterLoreGlossaryRowsForAudience,
  isLoreTermVisibleToAudience,
} = require('../../lib/glLoreGlossaryMatch');
const {
  resolveImportRows: resolveQcmLoreImportRows,
  applyQcmLoreImport,
  buildQcmLoreTemplateWorkbook,
  buildQcmLoreExportWorkbook,
  loadQcmLoreExportRows,
  MAX_IMPORT_ROWS: QCM_LORE_MAX_IMPORT_ROWS,
} = require('../../lib/glQcmLoreImport');
const {
  loadAdminQuestionDetail: loadAdminLoreQuestionDetail,
  allocateNextGlQcmLoreQuestionCode,
  listAdminQuestions: listAdminLoreQuestions,
  upsertGlQcmLoreQuestion,
} = require('../../lib/glQcmLoreCrud');
const { verifyPresentationAnswer } = require('../../lib/qcmChoices');
const { listGlQuestionStats } = require('../../lib/gl/qcmQuestionStats');
const { resoudreRetour } = require('../../lib/glRetourQcm');
const { consumeFreePresentationJti } = require('../../lib/qcmPresentationUse');
const { sendSafeError, looksInternal, isBusinessError } = require('../../lib/safeErrorResponse');
const {
  glEditRevision,
  withGlEditRevision,
  withOpenGlEditRevision,
} = require('../../lib/glEditRevision');
const {
  resolvePresentContext,
  assertPresentAllowed,
  resolveAnswerContext,
  assertQuestionOpen,
  listStrictGatingQuestionCodes,
} = require('../../lib/learningGatingLockMode');
const { buildLorePresentation } = require('../../lib/glQcmLoreQuestionQuery');
const { previewLoreQuestionPool } = require('../../lib/glMarkerLoreQuestionPool');
const { normalizeLoreQuestionPool } = require('../../lib/glMarkerEventConfig');
const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');
const {
  isGlDiscoveryGuest,
  bodyHasResourceContext,
  GL_LOGIN_REQUIRED_BODY,
} = require('../../lib/gl/discoveryGuest');
const { GUEST_BLOCKED_BODY } = require('../../lib/gl/guestShowcase');
const { glQcmPoolPreviewQuerySchema } = require('../../lib/glQuerySchemas');
const {
  parseId,
  normalizeLoreQuestionCode,
  normalizeChapitreSlug,
  parseCsvQuery,
  LORE_QUESTION_SELECT,
  enrichLoreQuestionWithGlossary,
} = require('../../lib/gl/loreRouteHelpers');
const {
  resolveLoreAudience,
  loadLoreGlossaryLookupForReader,
} = require('../../lib/gl/loreAudience');
const { handleQuestionDraw } = require('../../lib/gl/questionDrawShared');

const router = express.Router();
const db = { queryAll, queryOne, execute };

// O7 — `gameId`/`teamId` de GET /feuillets et GET /feuillets/:code : coercition permissive
// (jamais de 400 issu du schéma) reproduisant exactement l'ancien `parseId` (Number fini
// strictement positif → entier tronqué — y compris '0.5' → 0 —, sinon null ; absent → null).
// Le préprocesseur EST parseId : l'enveloppe zod ne restreint rien de plus (le catch est une
// ceinture de sécurité). Les filtres texte/CSV (`biomeSlugs`, `liasse`) restent lus
// manuellement sur req.query, inchangés.
const glLoreFeuilletIdQueryValue = z.preprocess(
  (v) => parseId(v),
  z.number().nullable().catch(null),
);
const glLoreFeuilletQuerySchema = z.object({
  gameId: glLoreFeuilletIdQueryValue,
  teamId: glLoreFeuilletIdQueryValue,
});

/**
 * Décision 12 (chantier G&L « décisions », 19/11/2026) : le pseudo de l'autrice ou de l'auteur
 * d'une Lettre validée (page `plume-<id>`, source `lettre`) n'est servi qu'à elle ou lui et aux
 * membres de son équipe dans la partie de la Lettre. Renvoie, parmi `codes`, les pages dont
 * `discoveredBy` / `discoveredByPlayerId` sont masqués pour ce joueur. (Le prof passe par la vue
 * MJ, qui ne sert pas ces champs ; la projection n'a pas accès à ces routes.)
 */
async function lettresAuteurMasque(playerId, codes) {
  const ids = [
    ...new Set(
      (codes || [])
        .map((c) => /^plume-(\d+)$/.exec(String(c)))
        .filter(Boolean)
        .map((m) => Number(m[1])),
    ),
  ];
  if (!ids.length) return new Set();
  try {
    const rows = await queryAll(
      `SELECT p.id, p.player_id,
              EXISTS (SELECT 1 FROM gl_team_members a
                        INNER JOIN gl_team_members b
                                ON b.game_id = a.game_id AND b.team_id = a.team_id
                       WHERE a.game_id = p.game_id AND a.player_id = p.player_id
                         AND b.player_id = ?) AS coequipier
         FROM gl_voyageur_plumes p
        WHERE p.source = 'lettre' AND p.id IN (${ids.map(() => '?').join(', ')})`,
      [playerId, ...ids],
    );
    return new Set(
      rows
        .filter((r) => Number(r.player_id) !== Number(playerId) && !Number(r.coequipier))
        .map((r) => `plume-${Number(r.id)}`),
    );
  } catch (err) {
    if (err?.errno === 1146) return new Set();
    throw err;
  }
}

/**
 * Les notes du copiste (`type = 'copiste'`) vivent dans `gl_lore_feuillets`, mais aucune route du
 * carnet ne les sert à un élève ni n'écrit d'état d'équipe pour elles : elles ne se lisent que
 * par leur propre route (lot contenu-6). Le prof continue de tout lire (liste, page, éditeur).
 */
function isCopisteFeuillet(row) {
  return String(row?.type || '') === 'copiste';
}

/** `luParMoi` et `maPhrase` d'une page trouvée. Le Passeur l'a lue pour toute la classe. */
function lecturePourLEleve({ lues, phrases }, state, code) {
  return {
    luParMoi: lues.has(code) || state.discovered_source === 'passeur',
    maPhrase: phrases.get(code) || null,
  };
}

/** GET /api/gl/lore/demo-feuillets — arc découverte visiteur (allowlist curée, indépendant du module carnet). */
router.get(
  '/demo-feuillets',
  requireGlPermission('gl.read'),
  asyncHandler(async (_req, res) => {
    if (!GL_DEMO_FEUILLET_CODES.length) {
      return res.json({ items: [] });
    }
    const placeholders = GL_DEMO_FEUILLET_CODES.map(() => '?').join(', ');
    const rows = await queryAll(
      `SELECT ${FEUILLET_SELECT}
         FROM gl_lore_feuillets f
        WHERE f.statut = 'actif'
          AND f.feuillet_code IN (${placeholders})
        ORDER BY f.ordre_liasse ASC, f.feuillet_code ASC`,
      [...GL_DEMO_FEUILLET_CODES],
    );
    // Coût et gain sont des champs du jeu classique : la vitrine n'en montre rien (D6).
    const items = rows.map((row) => {
      const page = formatFeuilletRow(row, {
        isMj: false,
        progressStatus: 'revealed',
        effacementPct: 0,
      });
      delete page.coutGemme;
      delete page.gainCoeur;
      return page;
    });
    return res.json({ items });
  }),
);

/** GET /api/gl/lore/feuillets */
router.get(
  '/feuillets',
  requireGlAuth,
  validate({ query: glLoreFeuilletQuerySchema }),
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = req.validatedQuery?.gameId;
    const teamId = req.validatedQuery?.teamId;
    const liasse = String(req.query?.liasse || '').trim();
    const mj = isMj(req);

    // --- MJ / Admin : accès intégral, filtres libres (comportement historique). ---
    if (mj) {
      const biomeSlugs = parseBiomeSlugsFromQuery(req.query?.biomeSlugs);
      let progressMap = new Map();
      if (gameId && teamId) {
        progressMap = await loadFeuilletStates(db, gameId, teamId);
      }
      const params = [];
      let sql = `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.statut = 'actif'`;
      if (biomeSlugs.length) {
        sql += ` AND (f.biome_slug IS NULL OR f.biome_slug IN (${biomeSlugs.map(() => '?').join(', ')}))`;
        params.push(...biomeSlugs);
      }
      if (liasse) {
        sql += ' AND f.liasse = ?';
        params.push(liasse);
      }
      sql += ' ORDER BY f.ordre_voyage ASC, f.ordre_liasse ASC, f.feuillet_code ASC LIMIT 500';
      const rows = await queryAll(sql, params);
      const items = rows.map((row) => {
        const progress = progressMap.get(String(row.feuillet_code));
        return formatFeuilletRow(row, {
          isMj: true,
          progressStatus: progress?.status || (gameId ? 'locked' : null),
          effacementPct: progress?.effacement_pct || 0,
        });
      });
      return res.json({ items });
    }

    // --- Joueur : les pages de son carnet, et elles seules (`DEC-180`). Une page pas encore
    // trouvée n'est ni servie ni comptée : l'écran dit seulement que d'autres dorment. ---
    const playerId = req.glAuth.userId;
    const [playerStates, gameplay] = await Promise.all([
      loadPlayerFeuilletStates(db, playerId),
      getGameplaySettings(),
    ]);
    const foundCodes = [...playerStates.keys()];
    if (!foundCodes.length) return res.json({ items: [], offreGameId: null });

    // Une note du copiste n'est jamais servie par le carnet à un élève, même trouvée.
    const params = [...foundCodes];
    let sql = `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f
               WHERE f.statut = 'actif' AND f.type <> 'copiste'
                 AND f.feuillet_code IN (${foundCodes.map(() => '?').join(', ')})`;
    if (liasse) {
      sql += ' AND f.liasse = ?';
      params.push(liasse);
    }
    sql += ' ORDER BY f.ordre_voyage ASC, f.ordre_liasse ASC, f.feuillet_code ASC LIMIT 500';

    const rows = await queryAll(sql, params);
    const auteurMasque = await lettresAuteurMasque(playerId, foundCodes);
    const sansTitre = await pagesSansTitre(db);
    const offre = await pageOfferte.pagesOffrables(db, { playerId, gameId, settings: gameplay });
    const lectures = await pagePhrases.lecturesDeLEleve(db, playerId);
    const items = rows.map((row) => {
      const code = String(row.feuillet_code);
      const state = playerStates.get(code);
      const auteurVisible = !auteurMasque.has(code);
      return formatFeuilletRow(row, {
        isMj: false,
        sansTitre: sansTitre.has(code),
        progressStatus: state.status,
        effacementPct: state.effacement_pct,
        discoveredBy: auteurVisible ? state.discovered_by_name : null,
        discoveredByPlayerId: auteurVisible ? state.discovered_by_player_id : null,
        discoveredSource: state.discovered_source,
        equipeOrigine: auteurVisible ? state.equipe_origine : null,
        apporteePar: state.apportee_par,
        arriveeLe: state.arrivee_at,
        offrable: offre.codes.has(code),
        ...lecturePourLEleve(lectures, state, code),
      });
    });
    return res.json({ items, offreGameId: offre.gameId });
  }),
);

/** GET /api/gl/lore/feuillets/:code */
router.get(
  '/feuillets/:code',
  requireGlAuthOrTeam,
  validate({ query: glLoreFeuilletQuerySchema }),
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const code = String(req.params.code || '').trim();
    const gameId = req.validatedQuery?.gameId;
    const teamId = req.validatedQuery?.teamId;
    const mj = isMj(req);
    const row = await queryOne(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.feuillet_code = ? LIMIT 1`,
      [code],
    );
    if (!row || row.statut !== 'actif') return res.status(404).json({ error: 'Page introuvable' });

    // --- MJ / Admin : accès intégral (comportement historique). ---
    if (mj) {
      let progress = null;
      if (gameId && teamId) {
        progress = await queryOne(
          `SELECT status, effacement_pct FROM gl_game_feuillet_states
          WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
          [gameId, teamId, code],
        );
      }
      return res.json({
        feuillet: formatFeuilletRow(row, {
          isMj: true,
          progressStatus: progress?.status || null,
          effacementPct: progress?.effacement_pct || 0,
        }),
      });
    }

    // --- Joueur : accès conditionné à la découverte. ---
    // Une note du copiste ne se lit pas par le carnet : pour un élève, elle n'existe pas ici.
    if (isCopisteFeuillet(row)) return res.status(404).json({ error: 'Page introuvable' });

    // Tablette d'équipe : les pages de son équipe dans sa partie, et rien d'autre (`DEC-183`,
    // « Lire la page » d'un défi réussi). Aucun prénom, aucun état personnel.
    if (req.glAuth.actor?.kind === 'team') {
      const equipe = await queryOne(
        `SELECT status, effacement_pct, discovered_source FROM gl_game_feuillet_states
          WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
        [req.glAuth.gameId, req.glAuth.teamId, code],
      );
      if (!equipe || !isFeuilletFound(equipe.status)) {
        return res.status(404).json({ error: 'Page introuvable' });
      }
      return res.json({
        offreGameId: null,
        feuillet: formatFeuilletRow(row, {
          isMj: false,
          sansTitre: (await pagesSansTitre(db)).has(code),
          progressStatus: equipe.status,
          effacementPct: equipe.effacement_pct,
          discoveredSource: equipe.discovered_source,
        }),
      });
    }
    const playerId = req.glAuth.userId;
    const [accessibleBiomes, playerStates, gameplay] = await Promise.all([
      resolveAccessiblePlayerBiomes(db, playerId),
      loadPlayerFeuilletStates(db, playerId),
      getGameplaySettings(),
    ]);
    const state = playerStates.get(code);
    const found = !!state && isFeuilletFound(state.status);
    const sansTitre = (await pagesSansTitre(db)).has(code);

    if (found) {
      const auteurVisible = !(await lettresAuteurMasque(playerId, [code])).has(code);
      const offre = await pageOfferte.pagesOffrables(db, { playerId, gameId, settings: gameplay });
      return res.json({
        offreGameId: offre.gameId,
        feuillet: formatFeuilletRow(row, {
          isMj: false,
          sansTitre,
          progressStatus: state.status,
          effacementPct: state.effacement_pct,
          discoveredBy: auteurVisible ? state.discovered_by_name : null,
          discoveredByPlayerId: auteurVisible ? state.discovered_by_player_id : null,
          discoveredSource: state.discovered_source,
          equipeOrigine: auteurVisible ? state.equipe_origine : null,
          apporteePar: state.apportee_par,
          arriveeLe: state.arrivee_at,
          offrable: offre.codes.has(code),
          ...lecturePourLEleve(await pagePhrases.lecturesDeLEleve(db, playerId), state, code),
        }),
      });
    }

    // Non trouvé : ne révéler l'aperçu que si le feuillet relève d'un biome joué,
    // sinon masquer jusqu'à son existence (404).
    const biome = row.biome_slug ? String(row.biome_slug) : null;
    if (!biome || !accessibleBiomes.includes(biome)) {
      return res.status(404).json({ error: 'Page introuvable' });
    }
    const formatted = formatFeuilletRow(row, {
      isMj: false,
      sansTitre,
      progressStatus: 'locked',
      effacementPct: 0,
    });
    return res.json({
      feuillet: maskLockedFeuillet(formatted, gameplay.loreFeuilletPreviewFields),
    });
  }),
);

const phraseBodySchema = z.object({
  variante: z.enum(pagePhrases.VARIANTES).default('selene'),
  index: z.number().int().min(0).max(65535),
  gameId: glLoreFeuilletIdQueryValue.optional(),
});

/**
 * PUT /api/gl/lore/feuillets/:code/phrase — un élève garde une phrase d'une page qu'il a
 * (`lib/glPagePhrases.js`). En garder une autre remplace la première.
 */
router.put(
  '/feuillets/:code/phrase',
  requireGlAuth,
  validate({ body: phraseBodySchema }),
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });
    if (req.glAuth.userType !== 'gl_player') {
      return res.status(403).json({ error: 'Une phrase se garde depuis le compte d’un élève' });
    }

    const code = String(req.params.code || '').trim();
    const playerId = req.glAuth.userId;
    const page = await queryOne(
      `SELECT feuillet_code, type, texte, texte_accessible FROM gl_lore_feuillets
        WHERE feuillet_code = ? AND statut = 'actif' LIMIT 1`,
      [code],
    );
    // Une page que l'élève n'a pas ne se distingue pas d'une page qui n'existe pas.
    const possedee =
      page &&
      !isCopisteFeuillet(page) &&
      (await loadPlayerFeuilletStates(db, playerId)).has(String(page.feuillet_code));
    if (!possedee) return res.status(404).json({ error: 'Page introuvable' });

    const { variante, index, gameId } = req.body;
    const gardee = await pagePhrases.garderPhrase(db, {
      glAuth: req.glAuth,
      page,
      variante,
      index,
      gameId,
    });
    if (!gardee) return res.status(400).json({ error: 'Cette phrase n’est pas dans la page' });
    const reponse = {
      ok: true,
      feuilletCode: String(page.feuillet_code),
      luParMoi: true,
      maPhrase: gardee.maPhrase,
    };
    if (gardee.premiereLecture) {
      const gain = await voyageurGainFor(req.glAuth, ['feuillet']);
      if (gain) reponse.voyageurGain = gain;
    }
    return res.json(reponse);
  }),
);

/**
 * POST /api/gl/lore/games/:id/liasses/:bundle — remise manuelle d'une liasse (MJ).
 *
 * La liasse d'ouverture part au démarrage et la liasse du copiste à la clôture d'une
 * partie du dernier plateau. Cette route est le filet : une classe qui s'arrête avant
 * le chapitre 5, ou une dernière séance dédiée, doit pouvoir recevoir la liasse sur
 * décision du MJ. Idempotente — un feuillet déjà trouvé n'est pas réattribué.
 */
router.post(
  '/games/:id/liasses/:bundle',
  requireGlPermission('gl.game.manage'),
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const bundle = String(req.params.bundle || '').trim();
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!Object.prototype.hasOwnProperty.call(FEUILLET_BUNDLES, bundle)) {
      return res.status(400).json({
        error: `Liasse inconnue : ${bundle}`,
        liasses: Object.keys(FEUILLET_BUNDLES),
      });
    }

    const game = await queryOne('SELECT id FROM gl_games WHERE id = ? LIMIT 1', [gameId]);
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });

    const result = await grantFeuilletBundleForGame(db, {
      gameId,
      bundle,
      actorType: actorTypeOf(req),
      actorId: req.glAuth.userId,
    });
    return res.json({ ok: true, liasse: bundle, ...result });
  }),
);

/** POST /api/gl/lore/games/:id/feuillets/:code/present */
router.post(
  '/games/:id/feuillets/:code/present',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const code = String(req.params.code || '').trim();
    if (!gameId || !code) return res.status(400).json({ error: 'Identifiants invalides' });

    if (!(await canAccessGlGame(req.glAuth, gameId))) {
      return res.status(403).json({ error: 'Accès partie refusé' });
    }

    const game = await queryOne(
      `SELECT id, chapter_id, status, tenir_profil, lore_feuillet_retrigger, lore_effacement_enabled,
            lore_gemme_costs_enabled, lore_heart_rewards_enabled
       FROM gl_games WHERE id = ? LIMIT 1`,
      [gameId],
    );
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });
    // Hors MJ, une page n'apparaît que dans une partie en cours ou en pause, comme sur la
    // route jumelle des zones feuillets : sur une partie terminée, un joueur déroulait tout
    // le chapitre en quelques requêtes, effets de bourse compris.
    if (!isMj(req) && !['live', 'paused'].includes(String(game.status || '').toLowerCase())) {
      return res.status(409).json({ error: 'Partie non active' });
    }

    const feuillet = await queryOne(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.feuillet_code = ? LIMIT 1`,
      [code],
    );
    if (!feuillet || feuillet.statut !== 'actif')
      return res.status(404).json({ error: 'Feuillet introuvable' });
    // Une note du copiste ne se présente à aucune équipe, prof compris : la présenter écrirait
    // un état d'équipe et pousserait son titre aux tablettes par le journal.
    if (isCopisteFeuillet(feuillet)) {
      return isMj(req)
        ? res.status(409).json({ error: 'Une note du copiste ne se présente pas à une équipe' })
        : res.status(404).json({ error: 'Feuillet introuvable' });
    }

    // Garde de portée : hors MJ, on ne peut faire apparaître qu'un feuillet que le
    // chapitre est censé proposer (pool biome / plateau / pays, ou lot d'ouverture).
    // Sans elle, n'importe quel joueur de la partie pouvait débloquer n'importe quel
    // code de feuillet actif — y compris ceux des autres chapitres.
    if (!isMj(req)) {
      const inScope = await isFeuilletInChapterPool(db, {
        chapterId: game.chapter_id,
        feuilletCode: code,
      });
      if (!inScope) {
        return res.status(404).json({ error: 'Feuillet hors du chapitre de cette partie' });
      }
    }

    const gameplaySettings = await getGameplaySettings();
    const loreSettings = resolveLoreSettings(game, gameplaySettings);
    const tenir = isTenirGame(gameplaySettings, game);
    // « Une page, une voie » (`DEC-175`) : en « Tenir », cette route du jeu classique donnait à
    // un élève la page de n'importe quelle voie, texte compris, sans rien chercher.
    if (tenir && !isMj(req)) {
      return res
        .status(409)
        .json({ error: 'Cette page ne s’ouvre pas d’ici.', code: 'TENIR_UNE_VOIE' });
    }

    const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
    if (teamCtx.error)
      return res.status(teamCtx.error.status).json({ error: teamCtx.error.message });
    const { teamId } = teamCtx;

    const kingdomZoneId = parseId(req.body?.kingdomZoneId ?? req.body?.zoneId);
    // Contrôle rapide hors transaction : évite d'ouvrir une tx pour un doublon
    // évident. Il ne suffit pas — voir le re-contrôle sous verrou plus bas.
    const canPresent = await canPresentFeuillet(db, {
      gameId,
      teamId,
      feuilletCode: code,
      retriggerMode: loreSettings.retrigger,
    });
    if (!canPresent)
      return res
        .status(409)
        .json({ error: 'Feuillet déjà présenté selon les règles de re-déclenchement' });

    let effacementPct = 0;
    if (loreSettings.effacementEnabled) {
      const existing = await queryOne(
        `SELECT effacement_pct FROM gl_game_feuillet_states
        WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
        [gameId, teamId, code],
      );
      effacementPct = computeEffacementPct(feuillet, existing?.effacement_pct || 0);
    }

    // Même classe de course que `presentFeuilletZone` : `canPresentFeuillet` lit
    // `gl_game_events` sans verrou. Deux clics simultanés (deux onglets, deux
    // membres) passaient tous deux, appliquaient deux fois les cœurs/gemmes, puis
    // journalisaient *après* le commit — trop tard pour que la seconde tx voie
    // l'événement. On verrouille l'équipe, on relit, et on écrit l'événement
    // dans la même transaction.
    const actorType = actorTypeOf(req);
    let vitalityPayload = null;
    let discoveredEvent = null;
    let alreadyPresented = false;
    try {
      await withTransaction(async (tx) => {
        await lockGlTeamRow(tx, teamId);
        const stillAvailable = await canPresentFeuillet(
          { queryAll: tx.queryAll.bind(tx) },
          {
            gameId,
            teamId,
            feuilletCode: code,
            retriggerMode: loreSettings.retrigger,
          },
        );
        if (!stillAvailable) {
          alreadyPresented = true;
          return;
        }

        vitalityPayload = await applyFeuilletVitalityEffects(tx, {
          gameId,
          teamId,
          feuillet,
          settings: gameplaySettings,
          loreSettings,
          actorId: String(req.glAuth.userId),
          reason: feuillet.titre || code,
        });
        await upsertFeuilletState(tx, {
          gameId,
          teamId,
          feuilletCode: code,
          status: effacementPct >= 100 ? 'effaced' : 'discovered',
          effacementPct,
          unlockedVia: kingdomZoneId ? 'zone' : 'story',
          kingdomZoneId,
        });
        discoveredEvent = await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType,
          actorId: String(req.glAuth.userId),
          eventType: 'feuillet_discovered',
          payload: evenementFeuilletSansSoldesPublics(
            {
              feuilletCode: code,
              titre: feuillet.titre,
              kingdomZoneId,
              effacementPct,
              vitality: vitalityPayload,
            },
            tenir,
          ),
        });
      });
    } catch (err) {
      const mapped = resolveVitalityError(err);
      if (mapped) return res.status(mapped.status).json({ error: mapped.error });
      throw err;
    }

    if (alreadyPresented) {
      return res
        .status(409)
        .json({ error: 'Feuillet déjà présenté selon les règles de re-déclenchement' });
    }

    if (discoveredEvent) emitGlGameEvent(gameId, discoveredEvent);

    return res.json({
      feuillet: formatFeuilletRow(feuillet, {
        isMj: isMj(req),
        progressStatus: 'discovered',
        effacementPct,
      }),
      vitality: vitalityPayload,
    });
  }),
);

/**
 * L'équipe possède-t-elle déjà ce feuillet ? Garde des transitions d'état.
 *
 * `read` et `hold` écrivent directement dans `gl_game_feuillet_states` via
 * `upsertFeuilletState`, et `read` / `held` comptent parmi les statuts « trouvés » : sans
 * ce contrôle, un joueur marquait n'importe quel code comme lu et en obtenait la
 * possession pour toute son équipe — sans QCM, sans coût en gemmes, sans passer par un
 * canal de découverte, et en contournant la garde de portée posée sur `present`. Les codes
 * sont visibles dans l'aperçu verrouillé du carnet : il n'y avait rien à deviner.
 *
 * Le MJ n'est pas soumis à la garde : marquer l'avancée d'une équipe est un geste
 * d'animation.
 */
async function teamOwnsFeuillet(gameId, teamId, feuilletCode) {
  const state = await queryOne(
    `SELECT status FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
    [gameId, teamId, feuilletCode],
  );
  return !!state && isFeuilletFound(state.status);
}

/** Qui lit : l'élève sur son compte ; par le prof, les membres présents de l'équipe. */
async function lecteursDe(req, gameId, teamId) {
  if (req.glAuth.userType === 'gl_player') return [Number(req.glAuth.userId)];
  const game = await queryOne('SELECT current_round_number FROM gl_games WHERE id = ? LIMIT 1', [
    gameId,
  ]);
  return listPresentMembers(db, gameId, teamId, game?.current_round_number);
}

/** POST /api/gl/lore/games/:id/feuillets/:code/read */
router.post(
  '/games/:id/feuillets/:code/read',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const code = String(req.params.code || '').trim();
    if (!gameId || !code) return res.status(400).json({ error: 'Identifiants invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId)))
      return res.status(403).json({ error: 'Accès partie refusé' });

    const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
    if (teamCtx.error)
      return res.status(teamCtx.error.status).json({ error: teamCtx.error.message });

    if (!isMj(req) && !(await teamOwnsFeuillet(gameId, teamCtx.teamId, code))) {
      return res.status(409).json({ error: 'Feuillet non trouvé par cette équipe' });
    }
    // Le prof n'est pas soumis à la garde de possession : sans ce contrôle, il créait un état
    // d'équipe pour une note du copiste (un élève, lui, ne peut pas en posséder).
    if (isMj(req)) {
      const page = await queryOne(
        'SELECT type FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
        [code],
      );
      if (isCopisteFeuillet(page)) {
        return res.status(409).json({ error: 'Une note du copiste ne se lit pas par le carnet' });
      }
    }

    await upsertFeuilletState(db, {
      gameId,
      teamId: teamCtx.teamId,
      feuilletCode: code,
      status: 'read',
      // Sans la page à son carnet (trouvée sans lui), le lecteur la reçoit : il ne la trouve pas.
      acquiredVia: 'caravane',
      membres: await lecteursDe(req, gameId, teamCtx.teamId),
    });

    const actorType = actorTypeOf(req);
    await recordFeuilletEvent(
      gameId,
      teamCtx.teamId,
      actorType,
      String(req.glAuth.userId),
      'feuillet_read',
      {
        feuilletCode: code,
      },
    );
    return res.json({ ok: true });
  }),
);

/** POST /api/gl/lore/games/:id/feuillets/:code/hold */
router.post(
  '/games/:id/feuillets/:code/hold',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const code = String(req.params.code || '').trim();
    if (!gameId || !code) return res.status(400).json({ error: 'Identifiants invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId)))
      return res.status(403).json({ error: 'Accès partie refusé' });

    const feuillet = await queryOne(
      'SELECT tenir, type FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
      [code],
    );
    if (!feuillet || isCopisteFeuillet(feuillet) || !canHoldFeuillet(feuillet)) {
      return res.status(409).json({ error: 'Ce feuillet ne peut pas être tenu' });
    }

    const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
    if (teamCtx.error)
      return res.status(teamCtx.error.status).json({ error: teamCtx.error.message });

    if (!isMj(req) && !(await teamOwnsFeuillet(gameId, teamCtx.teamId, code))) {
      return res.status(409).json({ error: 'Feuillet non trouvé par cette équipe' });
    }

    await upsertFeuilletState(db, {
      gameId,
      teamId: teamCtx.teamId,
      feuilletCode: code,
      status: 'held',
      // Sans la page à son carnet (trouvée sans lui), le lecteur la reçoit : il ne la trouve pas.
      acquiredVia: 'caravane',
      membres: await lecteursDe(req, gameId, teamCtx.teamId),
    });

    const actorType = actorTypeOf(req);
    await recordFeuilletEvent(
      gameId,
      teamCtx.teamId,
      actorType,
      String(req.glAuth.userId),
      'feuillet_held',
      {
        feuilletCode: code,
        tenir: feuillet.tenir,
      },
    );
    return res.json({ ok: true, tenir: feuillet.tenir });
  }),
);

/**
 * POST /api/gl/lore/games/:id/feuillets/:code/offrir — l'équipe offre une page à la caravane
 * (`lib/glPageOfferte.js`). Un membre de l'équipe depuis son compte, ou le prof (`teamId`).
 * Un second appel ne change rien : `dejaOfferte: true`.
 */
router.post(
  '/games/:id/feuillets/:code/offrir',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const code = String(req.params.code || '').trim();
    if (!gameId || !code) return res.status(400).json({ error: 'Identifiants invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId)))
      return res.status(403).json({ error: 'Accès partie refusé' });
    const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
    if (teamCtx.error)
      return res.status(teamCtx.error.status).json({ error: teamCtx.error.message });

    const settings = await getGameplaySettings();
    let resultat;
    try {
      resultat = await withTransaction((tx) =>
        pageOfferte.offrirPageTx(tx, {
          gameId,
          teamId: teamCtx.teamId,
          feuilletCode: code,
          settings,
          actorType: actorTypeOf(req),
          actorId: String(req.glAuth.userId),
        }),
      );
    } catch (err) {
      const message = pageOfferte.MESSAGES[err?.message];
      if (!message) throw err;
      return res.status(err.status).json({ error: message, code: err.message });
    }
    const { events, ...reponse } = resultat;
    for (const evt of events) emitGlGameEvent(gameId, evt);
    if (!reponse.dejaOfferte) {
      fireAndForget(
        () =>
          annoncerPageOfferte(gameId, {
            feuilletCode: reponse.feuilletCode,
            titre: reponse.titre,
            equipe: reponse.apporteePar?.nom,
          }),
        { kind: 'page_offerte' },
      );
    }
    return res.json({ ok: true, offrable: false, ...reponse });
  }),
);

/** GET /api/gl/lore/games/:id/zones/:zoneId/feuillets — candidats à la découverte */
router.get(
  '/games/:id/zones/:zoneId/feuillets',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled)
      return res.status(404).json({ error: 'Module carnet désactivé' });

    const gameId = parseId(req.params.id);
    const zoneId = parseId(req.params.zoneId);
    if (!gameId || !zoneId) return res.status(400).json({ error: 'Identifiants invalides' });
    if (!(await canAccessGlGame(req.glAuth, gameId)))
      return res.status(403).json({ error: 'Accès partie refusé' });

    const game = await queryOne('SELECT id, chapter_id FROM gl_games WHERE id = ? LIMIT 1', [
      gameId,
    ]);
    if (!game) return res.status(404).json({ error: 'Partie introuvable' });

    const zone = await queryOne(
      'SELECT id, chapter_id, label FROM gl_kingdom_zones WHERE id = ? LIMIT 1',
      [zoneId],
    );
    if (!zone || Number(zone.chapter_id) !== Number(game.chapter_id)) {
      return res.status(404).json({ error: 'Zone introuvable' });
    }

    const biomeRows = await queryAll(
      'SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ? ORDER BY order_index ASC',
      [game.chapter_id],
    );
    const biomeSlugs = biomeRows.map((r) => String(r.biome_slug));

    const linked = await queryAll(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f
      WHERE f.statut = 'actif' AND f.kingdom_zone_id = ?
      ${FEUILLET_ZONE_ORDER_SQL}`,
      [zoneId],
    );
    const candidates = linked.length
      ? linked
      : await findFeuilletsForZone(db, {
          zoneId,
          zoneLabel: zone.label,
          biomeSlugs,
        });

    if (isMj(req)) {
      return res.json({
        items: candidates.map((row) => formatFeuilletRow(row, { isMj: true })),
      });
    }

    // Hors MJ : même masque que le carnet (`GET /feuillets`). Une page que le joueur n'a pas
    // trouvée ne part qu'en aperçu ; son texte complet vient de `present`, au moment où elle
    // apparaît. Sans ce masque, entrer dans une zone suffisait à lire tous ses candidats —
    // et, par le repli, toutes les pages actives des biomes du chapitre.
    const [playerStates, gameplay] = await Promise.all([
      req.glAuth.userType === 'gl_player'
        ? loadPlayerFeuilletStates(db, req.glAuth.userId)
        : Promise.resolve(new Map()),
      getGameplaySettings(),
    ]);
    const previewFields = gameplay.loreFeuilletPreviewFields;
    const sansTitre = await pagesSansTitre(db);
    return res.json({
      // Une note du copiste n'est candidate d'aucune zone pour un élève, même liée à la zone.
      items: candidates
        .filter((row) => !isCopisteFeuillet(row))
        .map((row) => {
          const state = playerStates.get(String(row.feuillet_code));
          const found = !!state && isFeuilletFound(state.status);
          const formatted = formatFeuilletRow(row, {
            isMj: false,
            sansTitre: sansTitre.has(String(row.feuillet_code)),
            progressStatus: found ? state.status : 'locked',
            effacementPct: found ? state.effacement_pct : 0,
          });
          return found ? formatted : maskLockedFeuillet(formatted, previewFields);
        }),
    });
  }),
);

/** Colonnes de la fiche réservées au prof (notes d'auteur du lexique). */
const LORE_AUTHOR_NOTE_FIELDS = Object.freeze(['role_recit', 'correspondance_reelle', 'source']);

/** GET /api/gl/lore/glossary */
router.get(
  '/glossary',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreGlossaryEnabled)
      return res.status(404).json({ error: 'Module glossaire lore désactivé' });

    const gameplay = await getGameplaySettings();
    const audience = await resolveLoreAudience(req, gameplay);
    const rows = await queryAll(
      `SELECT lore_code, terme, variantes, categorie, niveau, definition_courte, chapitre_scope, statut
       FROM gl_lore_glossary_terms
      WHERE statut = 'actif'
      ORDER BY categorie ASC, terme ASC`,
    );
    const items = filterLoreGlossaryList(rows, {
      categorie: String(req.query?.categorie || '').trim() || null,
      niveau: String(req.query?.niveau || '').trim() || null,
      q: String(req.query?.q || '').trim(),
      chapitreScope: String(req.query?.chapitreScope || '').trim() || null,
      ...audience,
    }).map((row) => ({
      lore_code: row.lore_code,
      terme: row.terme,
      variantes: row.variantes,
      categorie: row.categorie,
      categorie_label: LORE_GLOSSARY_CATEGORY_LABELS[row.categorie] || row.categorie,
      niveau: row.niveau,
      niveau_label: LORE_NIVEAU_LABELS[row.niveau] || row.niveau,
      definition_courte: row.definition_courte,
      chapitre_scope: row.chapitre_scope,
    }));
    return res.json({ items });
  }),
);

/** GET /api/gl/lore/glossary/link-index — auto-liens front (avant /glossary/:code) */
router.get(
  '/glossary/link-index',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    // Module éteint : liste vide, sans erreur (les écrans la relisent d'eux-mêmes).
    const modules = await getGlModulesSettings();
    if (!modules.loreGlossaryEnabled) return res.json({ items: [] });

    const gameplay = await getGameplaySettings();
    const rows = filterLoreGlossaryRowsForAudience(
      await queryAll(
        `SELECT lore_code, terme, variantes, niveau, chapitre_scope
           FROM gl_lore_glossary_terms WHERE statut = 'actif'`,
      ),
      await resolveLoreAudience(req, gameplay),
    );
    return res.json({
      items: rows.map((row) => ({
        lore_code: row.lore_code,
        terme: row.terme,
        variantes: row.variantes,
      })),
    });
  }),
);

/** GET /api/gl/lore/glossary/:code */
router.get(
  '/glossary/:code',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const modules = await getGlModulesSettings();
    if (!modules.loreGlossaryEnabled)
      return res.status(404).json({ error: 'Module glossaire lore désactivé' });

    const code = String(req.params.code || '').trim();
    const gameplay = await getGameplaySettings();
    const mj = isMj(req);
    const term = await queryOne(
      `SELECT lore_code, terme, variantes, categorie, niveau, definition_courte, definition_complete,
            role_recit, correspondance_reelle, chapitre_scope, source, statut
       FROM gl_lore_glossary_terms WHERE lore_code = ? LIMIT 1`,
      [code],
    );
    if (!term || term.statut !== 'actif')
      return res.status(404).json({ error: 'Terme introuvable' });
    if (!mj && term.niveau === 'secret')
      return res.status(403).json({ error: 'Terme secret — accès MJ' });
    // Le plafond de divulgâchage et la portée de monde valent pour la fiche comme pour la liste.
    const audience = await resolveLoreAudience(req, gameplay);
    if (!isLoreTermVisibleToAudience(term, audience))
      return res.status(403).json({ error: 'Terme non disponible pour l’instant' });

    const relatedRows = await queryAll(
      `SELECT t.lore_code, t.terme, t.niveau, t.chapitre_scope, t.statut
       FROM gl_lore_glossary_relations r
       JOIN gl_lore_glossary_terms t ON t.lore_code = r.to_code
      WHERE r.from_code = ?
      ORDER BY t.terme ASC`,
      [code],
    );
    // Termes liés : ni désactivés, ni secrets, ni au-dessus du plafond, ni d'un monde à venir
    // hors MJ.
    const related = (
      mj
        ? relatedRows
        : filterLoreGlossaryRowsForAudience(
            relatedRows.filter((row) => row.statut === 'actif'),
            audience,
          )
    ).map((row) => ({ lore_code: row.lore_code, terme: row.terme, niveau: row.niveau }));

    // Notes d'auteur (décision QV5 du 24/11/2026) : `role_recit`, `correspondance_reelle` et
    // `source` disent ce que le jeu tait ; elles restent en base pour le prof et ne partent
    // jamais vers un élève.
    const servedTerm = mj
      ? term
      : Object.fromEntries(
          Object.entries(term).filter(([key]) => !LORE_AUTHOR_NOTE_FIELDS.includes(key)),
        );

    return res.json({
      term: {
        ...servedTerm,
        categorie_label: LORE_GLOSSARY_CATEGORY_LABELS[term.categorie] || term.categorie,
        niveau_label: LORE_NIVEAU_LABELS[term.niveau] || term.niveau,
      },
      relatedTerms: related,
      spoilerMaxLevel: gameplay.loreSpoilerMaxLevel,
    });
  }),
);

// --- Admin ---

router.get(
  '/admin/feuillets',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const q = String(req.query?.q || '').trim();
    const params = [];
    let sql = `SELECT feuillet_code, titre, type, liasse, biome_slug, zone_label, kingdom_zone_id,
                     plateau_number, lien_canal, lien_ref, lien_pays, cout_gemme, gain_coeur,
                     mode_apparition, ordre_voyage, statut
               FROM gl_lore_feuillets WHERE 1=1`;
    if (q) {
      sql += ' AND (feuillet_code LIKE ? OR titre LIKE ? OR liasse LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY ordre_voyage ASC, ordre_liasse ASC LIMIT 500';
    const items = await queryAll(sql, params);
    return res.json({ items });
  }),
);

// GET /admin/feuillets/overview — vue d'ensemble : couverture par canal, orphelins,
// répartition par chapitre, liens résolus en noms et stats de découverte.
// NB : déclarée AVANT `/admin/feuillets/:code` pour ne pas être capturée par le param.
router.get(
  '/admin/feuillets/overview',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const feuillets = await queryAll(
      `SELECT feuillet_code, titre, type, statut, biome_slug, plateau_number,
              lien_canal, lien_ref, lien_pays, kingdom_zone_id, cout_gemme, gain_coeur
         FROM gl_lore_feuillets
        ORDER BY ordre_voyage ASC, ordre_liasse ASC, feuillet_code ASC`,
    );

    // Chapitres + biomes (pour le rattachement déduit).
    const chapterRows = await queryAll(
      'SELECT id, title, plateau_number FROM gl_chapters ORDER BY order_index ASC, id ASC',
    );
    const biomeRows = await queryAll('SELECT chapter_id, biome_slug FROM gl_chapter_biomes');
    const biomesByChapter = new Map();
    for (const r of biomeRows) {
      const list = biomesByChapter.get(r.chapter_id) || [];
      if (r.biome_slug) list.push(String(r.biome_slug));
      biomesByChapter.set(r.chapter_id, list);
    }
    const chapters = chapterRows.map((c) => ({
      id: c.id,
      name: c.title || `Chapitre ${c.id}`,
      plateauNumber: c.plateau_number != null ? Number(c.plateau_number) : null,
      biomeSlugs: biomesByChapter.get(c.id) || [],
    }));

    // Noms d'espèces pour résoudre les liens espèce.
    const refCodes = [
      ...new Set(
        feuillets
          .filter((f) => ['espece', 'espece_pays'].includes(String(f.lien_canal || '')))
          .map((f) => String(f.lien_ref || '').trim())
          .filter(Boolean),
      ),
    ];
    const speciesNames = new Map();
    if (refCodes.length) {
      const rows = await queryAll(
        `SELECT species_code, nom_commun FROM gl_species WHERE species_code IN (${refCodes
          .map(() => '?')
          .join(', ')})`,
        refCodes,
      );
      for (const r of rows) speciesNames.set(String(r.species_code), r.nom_commun);
    }

    // Stats de découverte par feuillet (nombre de parties / équipes).
    const statRows = await queryAll(
      `SELECT feuillet_code,
              COUNT(DISTINCT game_id) AS games,
              COUNT(DISTINCT CONCAT(game_id, '-', team_id)) AS teams
         FROM gl_game_feuillet_states
        GROUP BY feuillet_code`,
    );
    const discoveryStats = new Map();
    for (const r of statRows) {
      discoveryStats.set(String(r.feuillet_code), {
        games: Number(r.games) || 0,
        teams: Number(r.teams) || 0,
      });
    }

    const overview = assembleFeuilletOverview({
      feuillets,
      chapters,
      zoneCodes: getZoneFeuilletCodes(),
      speciesNames,
      discoveryStats,
    });
    return res.json(overview);
  }),
);

// POST /admin/feuillets/bulk — édition en masse d'une sélection de feuillets.
// Body : { codes: string[], patch: { lien_canal?, lien_ref?, lien_pays?, biome_slug?,
//          plateau_number?, statut?, cout_gemme?, gain_coeur? } }.
router.post(
  '/admin/feuillets/bulk',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const codes = [
      ...new Set(
        (Array.isArray(req.body?.codes) ? req.body.codes : [])
          .map((c) => String(c || '').trim())
          .filter(Boolean),
      ),
    ];
    if (!codes.length) return res.status(400).json({ error: 'Aucun feuillet sélectionné' });

    const { patch, errors } = buildBulkPatch(req.body?.patch || {});
    if (errors.length) return res.status(400).json({ error: errors[0].error, errors });
    if (!Object.keys(patch).length) {
      return res.status(400).json({ error: 'Aucun champ à modifier' });
    }

    // Cohérent avec l'édition unitaire : biome hors référentiel refusé en masse.
    if (patch.biome_slug) {
      const known = new Set(
        (await queryAll('SELECT slug FROM gl_biomes')).map((r) => String(r.slug)),
      );
      if (!known.has(patch.biome_slug)) {
        return res.status(400).json({ error: `Biome inconnu « ${patch.biome_slug} »` });
      }
    }

    const { setSql, params } = buildBulkUpdateSql(patch);
    const placeholders = codes.map(() => '?').join(', ');
    const result = await execute(
      `UPDATE gl_lore_feuillets SET ${setSql}, updated_at = NOW()
        WHERE feuillet_code IN (${placeholders})`,
      [...params, ...codes],
    );
    return res.json({
      ok: true,
      requested: codes.length,
      updated: result?.affectedRows ?? 0,
      patch,
    });
  }),
);

// PUT /admin/feuillets/reorder — réordonne une liasse (mise à jour groupée de
// `ordre_liasse`, champ déjà éditable unitairement). N'altère que l'ordre
// d'affichage, pas le comportement de jeu. Déclarée AVANT `/admin/feuillets/:code`
// pour ne pas être capturée par le paramètre. `open_code` + `expected_revision` : feuillet
// ouvert dans l'éditeur, dont la révision est contrôlée et rendue à jour.
router.put(
  '/admin/feuillets/reorder',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : null;
    if (!updates || !updates.length) {
      return res.status(400).json({ error: 'updates requis (liste non vide)' });
    }
    const clean = [];
    for (const u of updates) {
      const code = String(u?.code || '').trim();
      const ordre = Number(u?.ordreLiasse);
      if (!code || !Number.isFinite(ordre)) {
        return res.status(400).json({ error: 'Chaque entrée exige { code, ordreLiasse } valides' });
      }
      clean.push({ code, ordre });
    }
    let updated = 0;
    const saved = await withOpenGlEditRevision(
      'gl_lore_feuillets',
      req.body,
      { execute },
      async (dbx) => {
        updated = 0;
        for (const { code, ordre } of clean) {
          const result = await dbx.execute(
            'UPDATE gl_lore_feuillets SET ordre_liasse = ?, updated_at = NOW() WHERE feuillet_code = ?',
            [ordre, code],
          );
          updated += result?.affectedRows ?? 0;
        }
      },
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    return res.json({
      ok: true,
      requested: clean.length,
      updated,
      edit_revision: saved.edit_revision,
    });
  }),
);

// PUT /admin/feuillets/kingdom-zone/bulk — (dé)ancrage carte en masse d'une sélection.
// Body : { codes: string[], kingdomZoneId: number|null } (null => détache tous les feuillets).
// NB : déclarée AVANT `/admin/feuillets/:code` pour ne pas être capturée par le param.
router.put(
  '/admin/feuillets/kingdom-zone/bulk',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const codes = [
      ...new Set(
        (Array.isArray(req.body?.codes) ? req.body.codes : [])
          .map((c) => String(c || '').trim())
          .filter(Boolean),
      ),
    ];
    if (!codes.length) return res.status(400).json({ error: 'Aucun feuillet sélectionné' });

    const kingdomZoneId = req.body?.kingdomZoneId == null ? null : parseId(req.body.kingdomZoneId);
    if (req.body?.kingdomZoneId != null && !kingdomZoneId) {
      return res.status(400).json({ error: 'Zone royaume invalide' });
    }
    if (kingdomZoneId) {
      const zone = await queryOne('SELECT id FROM gl_kingdom_zones WHERE id = ? LIMIT 1', [
        kingdomZoneId,
      ]);
      if (!zone) return res.status(404).json({ error: 'Zone royaume introuvable' });
    }

    const placeholders = codes.map(() => '?').join(', ');
    const result = await execute(
      `UPDATE gl_lore_feuillets SET kingdom_zone_id = ?, updated_at = NOW()
        WHERE feuillet_code IN (${placeholders})`,
      [kingdomZoneId, ...codes],
    );
    return res.json({
      ok: true,
      requested: codes.length,
      updated: result?.affectedRows ?? 0,
      kingdomZoneId,
    });
  }),
);

// Déclarée AVANT `/admin/feuillets/:code` : « export » est un segment unique, il serait
// sinon capturé comme un code de feuillet (404 « Feuillet introuvable »).
router.get(
  '/admin/feuillets/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async () => ({
    buffer: await buildFeuilletsExportWorkbook(await loadFeuilletsExportRows(db)),
    filename: 'export-feuillets-selene.xlsx',
  })),
);

router.get(
  '/admin/feuillets/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const edit_revision = await glEditRevision('gl_lore_feuillets', req.params.code);
    const row = await queryOne(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.feuillet_code = ? LIMIT 1`,
      [req.params.code],
    );
    if (!row) return res.status(404).json({ error: 'Feuillet introuvable' });
    return res.json({ feuillet: formatFeuilletRow(row, { isMj: true }), edit_revision });
  }),
);

router.put(
  '/admin/feuillets/:code/kingdom-zone',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    const kingdomZoneId = req.body?.kingdomZoneId == null ? null : parseId(req.body.kingdomZoneId);
    const existing = await queryOne(
      'SELECT feuillet_code FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
      [code],
    );
    if (!existing) return res.status(404).json({ error: 'Feuillet introuvable' });
    if (kingdomZoneId) {
      const zone = await queryOne('SELECT id FROM gl_kingdom_zones WHERE id = ? LIMIT 1', [
        kingdomZoneId,
      ]);
      if (!zone) return res.status(404).json({ error: 'Zone royaume introuvable' });
    }
    await execute(
      'UPDATE gl_lore_feuillets SET kingdom_zone_id = ?, updated_at = NOW() WHERE feuillet_code = ?',
      [kingdomZoneId, code],
    );
    return res.json({ ok: true, feuilletCode: code, kingdomZoneId });
  }),
);

// PUT /admin/feuillets/:code — édition unitaire d'un feuillet (carnet de Sélène).
router.put(
  '/admin/feuillets/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const existing = await queryOne(
      'SELECT feuillet_code, legacy_id FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
      [code],
    );
    if (!existing) return res.status(404).json({ error: 'Feuillet introuvable' });

    // Réutilise la normalisation de l'import (type/mode/url/biome alias, etc.).
    const { payload, errors } = buildFeuilletPayload({ ...(req.body || {}), feuillet_code: code });
    if (errors.length) {
      return res.status(400).json({ error: errors[0].error, errors });
    }
    // E9 (audit 30/11) : l'éditeur n'envoie pas `legacy_id` ; absent du corps, il garde la valeur
    // en base au lieu de repasser à `NULL`.
    if (!Object.prototype.hasOwnProperty.call(req.body || {}, 'legacy_id')) {
      payload.legacy_id = existing.legacy_id ?? null;
    }
    // buildFeuilletPayload force statut='actif' : on autorise actif/inactif côté éditeur.
    payload.statut =
      String(req.body?.statut || '').toLowerCase() === 'inactif' ? 'inactif' : 'actif';

    // Tolérance biome cohérente avec l'import : hors-référentiel → enregistré sans biome.
    let warning = null;
    if (payload.biome_slug) {
      const biomeRows = await queryAll('SELECT slug FROM gl_biomes');
      const knownBiomes = new Set(biomeRows.map((r) => String(r.slug)));
      if (!knownBiomes.has(payload.biome_slug)) {
        warning = {
          field: 'biome_slug',
          warning: `Biome inconnu « ${payload.biome_slug} » ignoré (enregistré sans biome)`,
        };
        payload.biome_slug = null;
      }
    }

    const saved = await withGlEditRevision('gl_lore_feuillets', code, req.body, (_body, tx) =>
      updateFeuilletFields(tx, code, payload),
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    const row = await queryOne(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.feuillet_code = ? LIMIT 1`,
      [code],
    );
    return res.json({
      ok: true,
      feuillet: formatFeuilletRow(row, { isMj: true }),
      edit_revision: saved.edit_revision,
      warning,
    });
  }),
);

// PATCH /admin/feuillets/:code — archivage / réactivation (statut).
router.patch(
  '/admin/feuillets/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const existing = await queryOne(
      'SELECT feuillet_code FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
      [code],
    );
    if (!existing) return res.status(404).json({ error: 'Feuillet introuvable' });
    const statut = String(req.body?.statut || '').toLowerCase() === 'actif' ? 'actif' : 'inactif';
    const saved = await withGlEditRevision('gl_lore_feuillets', code, req.body, (_body, tx) =>
      tx.execute(
        'UPDATE gl_lore_feuillets SET statut = ?, updated_at = NOW() WHERE feuillet_code = ?',
        [statut, code],
      ),
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    const row = await queryOne(
      `SELECT ${FEUILLET_SELECT} FROM gl_lore_feuillets f WHERE f.feuillet_code = ? LIMIT 1`,
      [code],
    );
    return res.json({
      ok: true,
      feuillet: formatFeuilletRow(row, { isMj: true }),
      edit_revision: saved.edit_revision,
    });
  }),
);

router.get(
  '/admin/feuillets/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async () => ({
    buffer: await buildFeuilletsTemplateWorkbook(),
    filename: 'modele-feuillets-selene.xlsx',
  })),
);

router.post(
  '/admin/feuillets/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    try {
      const parsed = await resolveFeuilletsImportBody(req.body || {});
      // Audit du 19/11/2026 (C11) : écriture en transaction, comme l'import des QCM.
      const report = await withTransaction((tx) => applyFeuilletsImport(tx, parsed, { dryRun }));
      return res.json({ report });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Import impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

router.get(
  '/admin/glossary/meta',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    return res.json({
      categories: LORE_GLOSSARY_CATEGORIES.map((id) => ({
        id,
        label: LORE_GLOSSARY_CATEGORY_LABELS[id] || id,
      })),
      niveaux: Object.entries(LORE_NIVEAU_LABELS).map(([id, label]) => ({ id, label })),
      spoilerLevels: [...LORE_SPOILER_LEVELS],
    });
  }),
);

router.get(
  '/admin/glossary/terms/next-code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const lore_code = await allocateNextLoreCode(queryAll);
    return res.json({ lore_code });
  }),
);

router.get(
  '/admin/glossary/terms',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `SELECT lore_code, terme, variantes, categorie, niveau, definition_courte, chapitre_scope, statut
       FROM gl_lore_glossary_terms
     ORDER BY categorie ASC, terme ASC LIMIT 500`,
    );
    return res.json({ items: rows });
  }),
);

router.post(
  '/admin/glossary/terms',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const result = await upsertLoreGlossaryTerm(db, req.body || {}, { requireNew: false });
      return res.status(result.created ? 201 : 200).json(result);
    } catch (err) {
      if (looksInternal(err) && !isBusinessError(err)) return sendSafeError(res, err, { req });
      return res.status(err.statusCode || 400).json({ error: err.message, details: err.details });
    }
  }),
);

router.put(
  '/admin/glossary/terms/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const result = await upsertLoreGlossaryTerm(db, { ...req.body, lore_code: req.params.code });
      return res.json(result);
    } catch (err) {
      if (looksInternal(err) && !isBusinessError(err)) return sendSafeError(res, err, { req });
      return res.status(err.statusCode || 400).json({ error: err.message, details: err.details });
    }
  }),
);

router.get(
  '/admin/glossary/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async () => ({
    buffer: await buildLoreGlossaryTemplateWorkbook(),
    filename: 'modele-glossaire-lore.xlsx',
  })),
);

router.get(
  '/admin/glossary/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (req) => {
    const statut = String(req.query?.statut || 'actif').toLowerCase();
    return {
      buffer: await buildLoreGlossaryExportWorkbook(await loadLoreGlossaryExportRows(db, statut)),
      filename: 'export-glossaire-lore.xlsx',
    };
  }),
);

router.post(
  '/admin/glossary/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    try {
      const { glossaryRows } = await resolveLoreGlossaryImportBody(req.body || {});
      // Audit du 19/11/2026 (C11) : écriture en transaction, comme l'import des QCM.
      const report = await withTransaction((tx) =>
        applyLoreGlossaryImport(tx, glossaryRows, { dryRun }),
      );
      return res.json({ report });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Import impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

async function loadActiveLoreQuestionRow(code) {
  return queryOne(`${LORE_QUESTION_SELECT} WHERE question_code = ? AND statut = 'actif' LIMIT 1`, [
    code,
  ]);
}

/**
 * D3 et D6 (audit « Découvrir sans compte », 28/12/2026) : le quiz du récit est fermé au visiteur.
 * Ses énoncés racontent l'histoire, et la vitrine ne s'en sert pas (son lexique est déjà fermé).
 * À poser après `requireGlPermission` sur les lectures ; `answer` rejoue le même refus une fois le
 * jeton lu. Un contexte de ressource garde le 401 `LOGIN_REQUIRED` (O2).
 */
function refuserQuizDuRecitAuVisiteur(req, res, next) {
  if (!isGlDiscoveryGuest(req.glAuth)) return next();
  if (bodyHasResourceContext(req.query) || bodyHasResourceContext(req.body)) {
    return res.status(401).json({ ...GL_LOGIN_REQUIRED_BODY });
  }
  return res.status(403).json({ ...GUEST_BLOCKED_BODY });
}

/** GET /api/gl/lore/qcm/categories */
router.get(
  '/qcm/categories',
  requireGlPermission('gl.read'),
  refuserQuizDuRecitAuVisiteur,
  asyncHandler(async (_req, res) => {
    const items = await queryAll(
      `SELECT slug, nom, emoji, description, order_index
       FROM gl_qcm_lore_categories
      ORDER BY order_index ASC, nom ASC`,
    );
    return res.json(items);
  }),
);

/** GET /api/gl/lore/qcm/scopes */
router.get(
  '/qcm/scopes',
  requireGlPermission('gl.read'),
  refuserQuizDuRecitAuVisiteur,
  asyncHandler(async (_req, res) => {
    const items = await queryAll(
      `SELECT slug, nom, plateau, description, order_index
       FROM gl_qcm_lore_scopes
      ORDER BY order_index ASC, nom ASC`,
    );
    return res.json(items);
  }),
);

/** GET /api/gl/lore/qcm/questions */
router.get(
  '/qcm/questions',
  requireGlPermission('gl.read'),
  refuserQuizDuRecitAuVisiteur,
  asyncHandler(async (req, res) => {
    const chapitreSlug = normalizeChapitreSlug(req.query?.chapitreSlug);
    const categorieSlug = normalizeOptionalString(req.query?.categorieSlug);
    const q = normalizeOptionalString(req.query?.q);

    const params = [];
    let sql = `${LORE_QUESTION_SELECT} WHERE statut = 'actif'`;
    // Les questions de catégorie `histoire` ne servent qu'au contrôle de la page Histoire
    // (présentées par code) : jamais dans la liste où un élève pioche (lot contenu-3).
    if (!hasGlPermission(req.glAuth, 'gl.content.manage')) {
      sql += " AND categorie_slug <> 'histoire'";
    }
    if (chapitreSlug) {
      sql += ' AND chapitre_slug = ?';
      params.push(chapitreSlug);
    }
    if (categorieSlug) {
      sql += ' AND categorie_slug = ?';
      params.push(categorieSlug);
    }
    sql += ' ORDER BY chapitre_slug ASC, categorie_slug ASC, numero_dans_categorie ASC';

    let rows = await queryAll(sql, params);
    if (q) {
      const needle = q.toLowerCase();
      rows = rows.filter((row) => {
        const hay = `${row.question} ${row.tags || ''} ${row.mots_cles || ''}`.toLowerCase();
        return hay.includes(needle);
      });
    }

    const glossaryByKey = await loadLoreGlossaryLookupForReader(req);
    // La bonne réponse n'est exposée qu'au staff (gestion de contenu) : sinon un joueur
    // (gl.read) récupère la solution de toutes les questions lore et triche.
    const canSeeAnswers = hasGlPermission(req.glAuth, 'gl.content.manage');
    const items = await Promise.all(
      rows.map(async (row) => {
        const item = {
          question_code: row.question_code,
          chapitre_slug: row.chapitre_slug,
          categorie_slug: row.categorie_slug,
          numero_dans_categorie: row.numero_dans_categorie,
          tier_lore: row.tier_lore,
          question: row.question,
          niveau: row.niveau,
          difficulte: row.difficulte,
          difficulte_label: row.difficulte_label,
          source_lore: row.source_lore,
          loreGlossaryTerms: await enrichLoreQuestionWithGlossary(row, glossaryByKey),
        };
        if (canSeeAnswers) item.reponse_correcte = row.reponse_correcte;
        return item;
      }),
    );

    return res.json({ items });
  }),
);

/** GET /api/gl/lore/qcm/pool-preview */
// O7 — chapterId/difficulteMin/difficulteMax via le schéma partagé glQcmPoolPreviewQuerySchema
// (coercition permissive, jamais de 400 issu du schéma, même contrat que qcm/pool-preview) ;
// les nombreux filtres texte/CSV restent lus manuellement sur req.query, inchangés.
router.get(
  '/qcm/pool-preview',
  requireGlPermission('gl.content.manage'),
  validate({ query: glQcmPoolPreviewQuerySchema }),
  asyncHandler(async (req, res) => {
    const chapterId = req.validatedQuery?.chapterId;
    let chapterPlateauNumber = null;
    if (chapterId != null && Number.isFinite(chapterId)) {
      const chapter = await queryOne(
        'SELECT plateau_number FROM gl_chapters WHERE id = ? LIMIT 1',
        [chapterId],
      );
      chapterPlateauNumber = chapter?.plateau_number ?? null;
    }

    const pool = normalizeLoreQuestionPool({
      chapitreMode: req.query?.chapitreMode || 'chapter',
      chapitreSlugs: parseCsvQuery(req.query?.chapitreSlugs || req.query?.chapitreSlug),
      categorieSlugs: parseCsvQuery(req.query?.categorieSlugs || req.query?.categorieSlug),
      tierLore: parseCsvQuery(req.query?.tierLore),
      niveaux: parseCsvQuery(req.query?.niveaux || req.query?.niveau),
      difficulteMin: req.validatedQuery?.difficulteMin,
      difficulteMax: req.validatedQuery?.difficulteMax,
      searchQuery: normalizeOptionalString(req.query?.q) || '',
      selectedQuestionCodes: parseCsvQuery(req.query?.selectedQuestionCodes),
    });

    const items = await previewLoreQuestionPool({ queryAll }, { pool, chapterPlateauNumber });
    return res.json({ items, total: items.length });
  }),
);

/** GET /api/gl/lore/qcm/draw */
router.get(
  '/qcm/draw',
  requireGlPermission('gl.read'),
  refuserQuizDuRecitAuVisiteur,
  asyncHandler(async (req, res) => {
    const chapitreSlugs = parseCsvQuery(req.query?.chapitreSlug || req.query?.chapitreSlugs);
    return handleQuestionDraw({ queryAll }, req, res, {
      table: 'gl_qcm_lore_questions',
      scopeColumn: 'chapitre_slug',
      scopeSlugs: chapitreSlugs,
      emptyScopeError: 'chapitreSlug ou chapitreSlugs requis',
      excludeCodes: await listStrictGatingQuestionCodes({ queryAll, queryOne }, 'gl'),
      // C16 (audit 30/11) : les questions « histoire » (contrôle de lecture, délai d'une heure)
      // ne se tirent pas en entraînement libre, comme dans la liste et le tirage des cases.
      excludeCategorySlugs: hasGlPermission(req.glAuth, 'gl.content.manage') ? [] : ['histoire'],
    });
  }),
);

/** GET /api/gl/lore/qcm/questions/:code/present */
router.get(
  '/qcm/questions/:code/present',
  requireGlPermission('gl.read'),
  refuserQuizDuRecitAuVisiteur,
  asyncHandler(async (req, res) => {
    const code = normalizeLoreQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });

    const row = await loadActiveLoreQuestionRow(code);
    if (!row) return res.status(404).json({ error: 'Question introuvable' });

    // Contexte de validation gravé dans le jeton ; question réservée (`strict`) refusée hors flux.
    const db = { queryAll, queryOne };
    const context = await resolvePresentContext(db, {
      product: 'gl',
      query: req.query,
      questionCode: code,
    });
    if (context.error) return res.status(context.status || 400).json({ error: context.error });
    const allowed = await assertPresentAllowed(db, {
      product: 'gl',
      questionCode: code,
      resource: context.resource,
    });
    if (!allowed.ok) {
      return res
        .status(allowed.status || 403)
        .json({ error: allowed.error, reserved_for: allowed.reserved_for });
    }
    // Question verrouillée pour ce lecteur dans le flux de validation : 403 + état du verrou.
    if (context.resource) {
      const open = await assertQuestionOpen(db, {
        product: 'gl',
        glAuth: req.glAuth,
        resource: context.resource,
        questionCode: code,
      });
      if (!open.ok)
        return res.status(open.status).json({ error: open.error, cooldown: open.cooldown });
    }

    const glossaryByKey = await loadLoreGlossaryLookupForReader(req);
    const loreGlossaryTerms = await enrichLoreQuestionWithGlossary(row, glossaryByKey);

    try {
      const presentation = buildLorePresentation(row, loreGlossaryTerms, {
        resource: context.resource,
      });
      return res.json(presentation);
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Présentation impossible',
        req,
        context: 'gl.lore.qcm.present',
      });
    }
  }),
);

/** POST /api/gl/lore/qcm/questions/:code/answer */
router.post(
  '/qcm/questions/:code/answer',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const code = normalizeLoreQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });

    const row = await loadActiveLoreQuestionRow(code);
    if (!row) return res.status(404).json({ error: 'Question introuvable' });

    try {
      const result = verifyPresentationAnswer(
        req.body?.presentationToken,
        code,
        req.body?.choiceId,
      );
      // O2 : contexte de ressource (jeton ou corps) sans compte → refus AVANT de consommer le
      // jeton, sans rien écrire (même contrat que ForêtMap).
      if (isGlDiscoveryGuest(req.glAuth)) {
        if (result.resource || bodyHasResourceContext(req.body)) {
          return res.status(401).json({ ...GL_LOGIN_REQUIRED_BODY });
        }
        return res.status(403).json({ ...GUEST_BLOCKED_BODY });
      }
      // Question verrouillée entre-temps : refus AVANT de consommer le jeton et d'enregistrer.
      if (result.resource) {
        const open = await assertQuestionOpen(
          { queryAll, queryOne },
          { product: 'gl', glAuth: req.glAuth, resource: result.resource, questionCode: code },
        );
        if (!open.ok) {
          return res.status(open.status).json({ error: open.error, cooldown: open.cooldown });
        }
      }
      // Même filet que le QCM biomes hors partie : sans consommation, un seul jeton
      // permettait d'essayer tous les choiceId jusqu'à `correct:true` (et d'écrire une
      // tentative juste qui débloque le conditionnement). La PK (jti) arbitre l'unicité
      // — y compris hors partie (game_id NULL, migration 197).
      // Invité : usage unique tenu en mémoire, rien n'est écrit en base (GL8).
      const consumption = await consumeFreePresentationJti(
        { execute },
        { glAuth: req.glAuth, jti: result.jti, questionCode: code },
      );
      if (consumption === 'already_used') {
        return res.status(409).json({ error: 'Présentation déjà utilisée' });
      }
      const glossaryByKey = await loadLoreGlossaryLookupForReader(req);
      const loreGlossaryTerms = await enrichLoreQuestionWithGlossary(row, glossaryByKey);
      const dbHandle = { queryAll, queryOne, execute };
      const attempt = await recordGlQcmAttemptForReader(dbHandle, {
        glAuth: req.glAuth,
        dataset: 'qcm_lore',
        questionCode: code,
        isCorrect: result.correct,
        choixLettre: result.selectedLetter,
        questionRow: row,
      });
      const voyageurGain = attempt?.firstCorrect
        ? await voyageurGainFor(req.glAuth, ['qcm_lore'])
        : null;
      // Contexte ressource : celui du JETON ; le corps n'est honoré qu'en sévérité `advisory`.
      const context = await resolveAnswerContext(dbHandle, {
        product: 'gl',
        tokenResource: result.resource,
        bodyResource: req.body,
      });
      const cooldown = context
        ? await registerGlCooldownOnWrongIfGating(dbHandle, {
            glAuth: req.glAuth,
            resourceType: context.type,
            resourceRef: context.ref,
            questionCode: code,
            isCorrect: result.correct,
          })
        : null;
      return res.json({
        correct: result.correct,
        feedback: resoudreRetour(row, result),
        correctChoiceId: result.correct ? result.correctChoiceId : undefined,
        qcmSet: 'lore',
        loreGlossaryTerms: result.correct ? loreGlossaryTerms : undefined,
        cooldown: cooldown || undefined,
        voyageurGain: voyageurGain || undefined,
      });
    } catch (err) {
      // AP2 : seul un refus métier (jeton, choix) renvoie son message ; une panne → 500.
      return sendSafeError(res, err, {
        fallbackMessage: 'Réponse invalide',
        req,
        context: 'gl.lore.qcm.answer',
      });
    }
  }),
);

/** GET /api/gl/lore/admin/qcm/stats */
router.get(
  '/admin/qcm/stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const total = await queryOne(
      `SELECT COUNT(*) AS total FROM gl_qcm_lore_questions WHERE statut = 'actif'`,
    );
    const byChapitre = await queryAll(
      `SELECT chapitre_slug, COUNT(*) AS effectif
       FROM gl_qcm_lore_questions WHERE statut = 'actif'
      GROUP BY chapitre_slug ORDER BY effectif DESC`,
    );
    const byCategory = await queryAll(
      `SELECT categorie_slug, COUNT(*) AS effectif
       FROM gl_qcm_lore_questions WHERE statut = 'actif'
      GROUP BY categorie_slug ORDER BY effectif DESC`,
    );
    const byTier = await queryAll(
      `SELECT tier_lore, COUNT(*) AS effectif
       FROM gl_qcm_lore_questions WHERE statut = 'actif'
      GROUP BY tier_lore ORDER BY tier_lore ASC`,
    );
    const glossaryLinks = await queryOne(
      `SELECT COUNT(*) AS total FROM gl_resource_question_links
        WHERE question_dataset = 'qcm_lore' AND resource_type = 'lore_glossary' AND status = 'approved'`,
    );
    return res.json({
      total: Number(total?.total || 0),
      glossaryLinks: Number(glossaryLinks?.total || 0),
      byChapitre,
      byCategory,
      byTier,
    });
  }),
);

/** GET /api/gl/lore/admin/qcm/question-stats — réussite et choix par question du récit. */
router.get(
  '/admin/qcm/question-stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => res.json(await listGlQuestionStats({ queryAll }, 'qcm_lore'))),
);

router.get(
  '/admin/qcm/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async () => ({
    buffer: await buildQcmLoreTemplateWorkbook(),
    filename: 'foretmap-gl-modele-qcm-lore.xlsx',
  })),
);

router.get(
  '/admin/qcm/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (req) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const chapitreSlug = normalizeChapitreSlug(req.query?.chapitreSlug);
    const categorieSlug = normalizeOptionalString(req.query?.categorieSlug);
    const data = await loadQcmLoreExportRows({ queryAll }, { statut, chapitreSlug, categorieSlug });
    return {
      buffer: await buildQcmLoreExportWorkbook(data),
      filename: 'foretmap-gl-export-qcm-lore.xlsx',
    };
  }),
);

router.post(
  '/admin/qcm/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    let parsed;
    try {
      parsed = await resolveQcmLoreImportRows(req.body || {});
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Fichier import invalide',
        trustPlainErrors: true,
        req,
      });
    }
    const { scopeRows, categoryRows, questionRows } = parsed;
    if (!Array.isArray(questionRows) || questionRows.length === 0) {
      return res.status(400).json({ error: 'Feuille questions vide ou absente' });
    }
    if (questionRows.length > QCM_LORE_MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (max ${QCM_LORE_MAX_IMPORT_ROWS})` });
    }
    try {
      // Audit du 19/11/2026 (C6) : en transaction, comme l'import des QCM biomes — une
      // interruption ne laisse ni catalogue partiel ni liens glossaire à moitié régénérés.
      const report = await withTransaction((tx) =>
        applyQcmLoreImport(
          { queryAll: tx.queryAll, execute: tx.execute },
          scopeRows || [],
          categoryRows || [],
          questionRows,
          { dryRun },
        ),
      );
      return res.json({ report });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Import impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

/** GET /api/gl/lore/admin/qcm/questions — liste complète (catalogue admin). */
router.get(
  '/admin/qcm/questions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const items = await listAdminLoreQuestions(
      { queryAll },
      {
        chapitreSlug: req.query?.chapitreSlug,
        categorieSlug: req.query?.categorieSlug,
        tierLore: req.query?.tierLore,
        q: req.query?.q,
        statut: req.query?.statut,
        sort: req.query?.sort,
      },
    );
    return res.json({ items, total: items.length });
  }),
);

/** GET /api/gl/lore/admin/qcm/questions/next-code */
router.get(
  '/admin/qcm/questions/next-code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const question_code = await allocateNextGlQcmLoreQuestionCode({ queryOne });
    return res.json({ question_code });
  }),
);

/** GET /api/gl/lore/admin/qcm/questions/:code */
router.get(
  '/admin/qcm/questions/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = normalizeLoreQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const edit_revision = await glEditRevision('gl_qcm_lore_questions', code);
    const question = await loadAdminLoreQuestionDetail({ queryOne }, code);
    if (!question) return res.status(404).json({ error: 'Question introuvable' });
    return res.json({ question, edit_revision });
  }),
);

/** POST /api/gl/lore/admin/qcm/questions */
router.post(
  '/admin/qcm/questions',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const result = await upsertGlQcmLoreQuestion(
        { queryAll, queryOne, execute },
        req.body || {},
        { requireNew: true },
      );
      const { question } = result;
      const edit_revision = await glEditRevision('gl_qcm_lore_questions', question.question_code);
      return res.status(201).json({ ok: true, created: true, question, edit_revision });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Création impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

/** PUT /api/gl/lore/admin/qcm/questions/:code */
router.put(
  '/admin/qcm/questions/:code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const code = normalizeLoreQuestionCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    try {
      const saved = await withGlEditRevision('gl_qcm_lore_questions', code, req.body, (body, tx) =>
        upsertGlQcmLoreQuestion(tx, body, { question_code: code, requireExisting: true }),
      );
      if (saved.error) return res.status(saved.error.status).json(saved.error.body);
      const { question } = saved.result;
      return res.json({ ok: true, created: false, question, edit_revision: saved.edit_revision });
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Mise à jour impossible',
        trustPlainErrors: true,
        req,
      });
    }
  }),
);

module.exports = {
  router,
  glQcmPoolPreviewQuerySchema, // exporté pour test no-DB du contrat O7
  glLoreFeuilletQuerySchema, // exporté pour test no-DB du contrat O7
};
