'use strict';

const express = require('express');
const { queryOne, queryAll, execute } = require('../../database');
const {
  requireGlAuth,
  requireGlAuthOrTeam,
  isMj,
  actorTypeOf,
  hasGlPermission,
} = require('../../middleware/requireGlAuth');
const { canAccessGlGame } = require('../../lib/glGameAccess');
const { getGlModulesSettings, getGameplaySettings } = require('../../lib/glSettings');
const { resolveTeamContext } = require('../../lib/glTeamContext');
const { parsePositiveId } = require('../../lib/shared/httpHelpers');
const { revealFeuilletForSpeciesStudy } = require('../../lib/glLoreFeuilletSpeciesReveal');
const { awardFeuilletFromConsultation } = require('../../lib/glFeuilletAcquisition');
const {
  parseConfirmBody,
  normalizeTargetCode,
  buildReaderKey,
  recordLearningAck,
  listLearningAcks,
  groupLearningAcksByType,
} = require('../../lib/shared/learningAckCore');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');
const {
  assertGatingSatisfiedForAcknowledge,
  getChallengeState,
} = require('../../lib/learningGatingAcknowledge');
const { serializeChallenge, buildGatingSummary } = require('../../lib/learningGatingSummary');
const { getGatingPresentation } = require('../../lib/learningGatingPresentation');
const {
  normalizeResourceType,
  normalizeResourceRef,
  GL_RESOURCE_TYPES,
} = require('../../lib/shared/resourceQuestionGatingCore');
const { GL_MARKABLE } = require('../../lib/learningGatingRuntime');
const { resourceExists } = require('../../lib/glLearnableResources');
const { voyageurGainFor } = require('../../lib/glVoyageur');
const { queueGlRewards } = require('../../lib/glRewardsHooks');

/** Badges « Savoirs » d'un joueur après un premier acquis (hors transaction, jamais bloquant). */
function queueNatureRewards(glAuth, targetType) {
  if (glAuth?.userType !== 'gl_player') return;
  if (!['species', 'biome', 'ecosystem'].includes(String(targetType))) return;
  queueGlRewards([glAuth.userId], {
    families: ['nature'],
    source: { type: 'learning', ref: String(targetType) },
    reason: 'learning',
  });
}

const router = express.Router();

const db = { queryOne, queryAll, execute };

// O7 — validation déclarative des entrées (zod via lib/validate). Les schémas restent aussi
// permissifs que la validation manuelle qu'ils précèdent : les handlers conservent leur propre
// logique (parseConfirmBody, normalizeTargetCode, Number(req.params.id), etc.) et leurs messages 400.
//
// body `confirm` — reproduit exactement `parseConfirmBody(req.body)` :
// `if (!body || body.confirm !== true) -> 400 'Confirmation explicite requise (confirm: true)'`.
// Refine au niveau racine (path vide) pour préserver le message verbatim et tolérer un body
// null/undefined comme l'helper d'origine. Placé sur `body` pour que `validate` (body → params)
// reproduise l'ordre des gardes du handler (confirm body AVANT code) : précédence des 400 inchangée.
const confirmBodySchema = z.unknown().superRefine((b, ctx) => {
  if (!b || b.confirm !== true) {
    ctx.addIssue({
      code: 'custom',
      message: 'Confirmation explicite requise (confirm: true)',
      path: [],
    });
  }
});

// :code — reproduit exactement `normalizeTargetCode(req.params.code)` suivi de
// `if (!code) -> 400 'Identifiant invalide'`. normalizeTargetCode rejette le vide ET les codes de
// plus de 64 caractères (MAX_TARGET_CODE_LEN) : le refine applique la même règle. Refine racine
// (path vide) pour préserver le message verbatim. Le param n'est PAS transformé : le handler relit
// et re-normalise `req.params.code` lui-même.
const MAX_TARGET_CODE_LEN = 64;
const learningCodeParamsSchema = z.unknown().superRefine((p, ctx) => {
  const code = String((p == null ? '' : p.code) || '').trim();
  if (!code || code.length > MAX_TARGET_CODE_LEN) {
    ctx.addIssue({ code: 'custom', message: 'Identifiant invalide', path: [] });
  }
});

// :id (tutoriels) — reproduit exactement le gate `const id = Number(req.params.id);
// if (!Number.isFinite(id) || id <= 0) -> 400 'Identifiant invalide'`. Refine racine pour préserver
// le message verbatim. Le handler relit `Number(req.params.id)` lui-même : contrat inchangé.
const tutorialIdParamsSchema = z.unknown().superRefine((p, ctx) => {
  const id = Number(p == null ? undefined : p.id);
  if (!Number.isFinite(id) || id <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Identifiant invalide', path: [] });
  }
});

/** GET /api/gl/learning/gating/challenge?resourceType=&resourceRef= */
router.get(
  '/gating/challenge',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const resourceType = normalizeResourceType(req.query.resourceType, GL_RESOURCE_TYPES);
    const resourceRef = normalizeResourceRef(req.query.resourceRef);
    if (!resourceType || !resourceRef || !GL_MARKABLE.has(resourceType)) {
      return res.status(400).json({ error: 'Paramètres de ressource invalides' });
    }
    const reader = buildReaderKey(req.glAuth);
    if (!reader) return res.status(403).json({ error: 'Profil invalide' });

    const alreadyAcked = await hasExistingLearningAck(reader, resourceType, resourceRef);
    const state = await getChallengeState(db, {
      product: 'gl',
      resourceType,
      resourceRef,
      glAuth: req.glAuth,
      skipGating: alreadyAcked,
    });
    if (!state.ok) {
      return res.status(state.status || 400).json({ error: state.error || 'Challenge invalide' });
    }
    const presentation = await getGatingPresentation('gl');
    return res.json({ ...serializeChallenge(state), ...presentation });
  }),
);

/**
 * GET /api/gl/learning/gating/summary?resourceType=&resourceRefs=a,b,c
 *
 * Résumé par lot, jusqu'ici réservé à ForetMap : aucun écran G&L ne pouvait annoncer le
 * contrôle avant le clic. Même corps de réponse des deux côtés (`lib/learningGatingSummary`).
 */
router.get(
  '/gating/summary',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const resourceType = normalizeResourceType(req.query.resourceType, GL_RESOURCE_TYPES);
    if (!resourceType || !GL_MARKABLE.has(resourceType)) {
      return res.status(400).json({ error: 'Type de ressource invalide' });
    }
    const reader = buildReaderKey(req.glAuth);
    if (!reader) return res.status(403).json({ error: 'Profil invalide' });

    const summary = await buildGatingSummary(db, {
      product: 'gl',
      resourceType,
      rawRefs: req.query.resourceRefs,
      glAuth: req.glAuth,
      // Une ressource déjà apprise n'a plus rien à conditionner : sans cette garde, un
      // joueur verrait « 1 question » sur une fiche qu'il a déjà validée.
      isAlreadyDone: (type, ref) => hasExistingLearningAck(reader, type, ref),
    });
    return res.json(summary);
  }),
);

/** Types qui portent une trace de passage : la fiche d'espèce et la page du carnet. */
const TRACE_TYPES = new Set(['species', 'feuillet']);

/**
 * GET /api/gl/learning/traces/:resourceType/:ref — traces de passage (décision du 24/11/2026 à
 * 13 h 53) : combien d'élèves de la classe du lecteur ont déjà un accusé sur cette ressource,
 * le lecteur non compté. Réponse `{ count }`, rien d'autre : jamais un prénom, un identifiant,
 * une date ni un score. Aucune écriture. Staff ou élève sans classe : `{ count: 0 }`. Une page
 * que l'élève ne peut pas lire : 404 (même garde que `resourceExists`).
 */
router.get(
  '/traces/:resourceType/:ref',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const resourceType = String(req.params.resourceType || '').trim();
    const ref = normalizeResourceRef(req.params.ref);
    if (!TRACE_TYPES.has(resourceType) || !ref) {
      return res.status(400).json({ error: 'Type de ressource sans trace' });
    }
    if (!(await resourceExists(db, resourceType, ref, { glAuth: req.glAuth }))) {
      return res.status(404).json({ error: 'Ressource introuvable' });
    }
    if (req.glAuth?.userType !== 'gl_player') return res.json({ count: 0 });
    const readerId = Number(req.glAuth.userId);
    const me = await queryOne('SELECT class_id FROM gl_players WHERE id = ? LIMIT 1', [readerId]);
    const classId = Number(me?.class_id);
    if (!Number.isFinite(classId) || classId <= 0) return res.json({ count: 0 });
    const row = await queryOne(
      `SELECT COUNT(DISTINCT a.reader_user_id) AS cnt
         FROM gl_learning_acknowledgements a
         JOIN gl_players p ON p.id = CAST(a.reader_user_id AS UNSIGNED)
        WHERE a.reader_user_type = 'gl_player'
          AND a.target_type = ? AND a.target_code = ?
          AND p.class_id = ? AND p.id <> ?`,
      [resourceType, ref, classId, readerId],
    );
    const count = Number(row?.cnt);
    return res.json({ count: Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0 });
  }),
);

/** GET /api/gl/learning/me — progression du lecteur connecté. */
router.get('/me', requireGlAuth, async (req, res) => {
  const reader = buildReaderKey(req.glAuth);
  if (!reader) return res.status(403).json({ error: 'Profil invalide' });
  const rows = await listLearningAcks(db, reader);
  return res.json(groupLearningAcksByType(rows));
});

/**
 * Socle d'acquisition ③ : au PREMIER marquage « appris » d'une ressource éligible, tente
 * d'attribuer un feuillet du pool du chapitre à l'équipe, attribué au joueur. À noter : le
 * déclencheur est le marquage, pas la réussite d'un QCM — conditionnement éteint, le feuillet
 * tombe quand même (cf. docs/AUDIT_GATING_QCM_FEUILLETS_2026-08.md, constat J6).
 * Best-effort — n'échoue jamais l'acquittement principal. Renvoie le feuillet ou null.
 */
async function maybeAwardFeuilletFromConsultation(req, { source, sourceRef }) {
  try {
    const gameplay = await getGameplaySettings();
    if (!gameplay.loreFeuilletAcquisitionEnabled) return null;
    if (!(gameplay.loreFeuilletAcquisitionChannels || []).includes(source)) return null;
    const gameId = parsePositiveId(req.body?.gameId ?? req.glAuth.gameId);
    if (!gameId) return null;
    const modules = await getGlModulesSettings();
    if (!modules.loreCarnetEnabled) return null;
    if (!(await canAccessGlGame(req.glAuth, gameId))) return null;
    const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
    if (teamCtx.error) return null;
    return await awardFeuilletFromConsultation(db, {
      gameId,
      teamId: teamCtx.teamId,
      playerId: req.glAuth.userId,
      playerName: req.glAuth.displayName,
      source,
      sourceRef,
      isMj: isMj(req),
    });
  } catch (_) {
    return null; // acquisition best-effort : ne bloque jamais l'acquittement
  }
}

async function handleAcknowledge(
  req,
  res,
  { targetType, resolveTarget, skipGating = false, rewards = true },
) {
  const confirm = parseConfirmBody(req.body);
  if (!confirm.ok) return res.status(400).json({ error: confirm.error });
  const reader = buildReaderKey(req.glAuth);
  if (!reader) return res.status(403).json({ error: 'Profil invalide' });
  const code = normalizeTargetCode(req.params.code ?? req.params.id);
  if (!code) return res.status(400).json({ error: 'Identifiant invalide' });
  const exists = await resolveTarget(code);
  if (!exists) return res.status(404).json({ error: 'Ressource introuvable' });

  const gating = await assertGatingSatisfiedForAcknowledge(db, {
    product: 'gl',
    resourceType: targetType,
    resourceRef: code,
    glAuth: req.glAuth,
    skipGating,
  });
  if (!gating.ok) {
    return res.status(gating.status || 403).json({
      error: gating.error,
      missing_question_codes: gating.missing_question_codes || [],
      cooldown: gating.cooldown,
    });
  }

  // « Première consultation » : dite par l'écriture, pas par la lecture préalable (qui ne
  // sert qu'à dispenser du contrôle). Des requêtes parallèles ne gagnent ainsi qu'une page.
  const { first } = await recordLearningAck(db, reader, targetType, code);
  const response = { success: true, target_type: targetType, target_code: code };
  // `rewards: false` (Histoire d'un chapitre) : ni page, ni regard du voyageur.
  if (first && rewards) {
    const feuilletRevealed = await maybeAwardFeuilletFromConsultation(req, {
      source: targetType,
      sourceRef: code,
    });
    if (feuilletRevealed) response.feuilletRevealed = feuilletRevealed;
    const gain = await voyageurGainFor(req.glAuth, [
      targetType,
      ...(feuilletRevealed ? ['feuillets_found'] : []),
    ]);
    if (gain) response.voyageurGain = gain;
  }
  return res.json(response);
}

async function hasExistingLearningAck(reader, targetType, targetCode) {
  const row = await queryOne(
    `SELECT target_code FROM gl_learning_acknowledgements
      WHERE reader_user_type = ? AND reader_user_id = ?
        AND target_type = ? AND target_code = ?
      LIMIT 1`,
    [reader.reader_user_type, reader.reader_user_id, targetType, targetCode],
  );
  return !!row;
}

/**
 * Piste de veillée « Tenir à deux » (spec § 5) : si la partie joue la mouture et que l'espèce
 * étudiée est liée au feuillet d'une page endormie, la zone passe `revelee` (limite
 * `pistes_par_semaine` par élève). Jamais bloquant : une erreur est journalisée, pas renvoyée.
 */
async function maybeRevealPisteTenir(req, gameId, speciesCode) {
  if (req.glAuth.userType !== 'gl_player') return null;
  try {
    const { isTenirGame } = require('../../lib/glTenir');
    const { withTransaction } = require('../../database');
    const game = await queryOne(
      `SELECT g.id, g.tenir_profil, g.tenir_overrides_json, ch.plateau_number
         FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id WHERE g.id = ? LIMIT 1`,
      [gameId],
    );
    const settings = await getGameplaySettings();
    if (!game || !isTenirGame(settings, game)) return null;
    if (!(await canAccessGlGame(req.glAuth, gameId))) return null;
    const { pisteTx } = require('../../lib/glChasse');
    let result = null;
    await withTransaction(async (tx) => {
      result = await pisteTx(tx, {
        gameId,
        playerId: Number(req.glAuth.userId),
        speciesCode,
        settings,
        actorType: actorTypeOf(req),
        actorId: String(req.glAuth.userId),
      });
    });
    if (result?.event) {
      const { emitGlGameEvent } = require('../../lib/realtime');
      emitGlGameEvent(gameId, result.event);
    }
    if (!result) return null;
    return { zoneKey: result.zoneKey, limite: !!result.limite, deja: !!result.deja };
  } catch (err) {
    require('../../lib/logger').warn({ err, gameId }, 'tenir_piste_failed');
    return null;
  }
}

/** POST /api/gl/learning/species/:code — marquer une espèce comme étudiée. */
router.post(
  '/species/:code',
  requireGlAuth,
  validate({ body: confirmBodySchema, params: learningCodeParamsSchema }),
  async (req, res) => {
    const confirm = parseConfirmBody(req.body);
    if (!confirm.ok) return res.status(400).json({ error: confirm.error });
    const reader = buildReaderKey(req.glAuth);
    if (!reader) return res.status(403).json({ error: 'Profil invalide' });
    const code = normalizeTargetCode(req.params.code);
    if (!code) return res.status(400).json({ error: 'Identifiant invalide' });

    const species = await queryOne(
      "SELECT species_code, biome_slug FROM gl_species WHERE species_code = ? AND statut = 'actif' LIMIT 1",
      [code],
    );
    if (!species) return res.status(404).json({ error: 'Ressource introuvable' });

    const alreadyStudied = await hasExistingLearningAck(reader, 'species', code);

    const gating = await assertGatingSatisfiedForAcknowledge(db, {
      product: 'gl',
      resourceType: 'species',
      resourceRef: code,
      glAuth: req.glAuth,
      skipGating: alreadyStudied,
    });
    if (!gating.ok) {
      return res.status(gating.status || 403).json({
        error: gating.error,
        missing_question_codes: gating.missing_question_codes || [],
        cooldown: gating.cooldown,
      });
    }

    // « Première étude » dite par l'écriture elle-même (cf. handleAcknowledge).
    const { first } = await recordLearningAck(db, reader, 'species', code);

    const response = {
      success: true,
      target_type: 'species',
      target_code: code,
    };

    if (first) {
      const gameId = parsePositiveId(req.body?.gameId ?? req.glAuth.gameId);
      if (gameId) {
        const modules = await getGlModulesSettings();
        if (modules.loreCarnetEnabled && (await canAccessGlGame(req.glAuth, gameId))) {
          const teamCtx = await resolveTeamContext(req, gameId, req.body?.teamId);
          if (!teamCtx.error) {
            const feuilletRevealed = await revealFeuilletForSpeciesStudy(db, {
              gameId,
              teamId: teamCtx.teamId,
              speciesCode: code,
              biomeSlug: species.biome_slug,
              actorType: actorTypeOf(req),
              actorId: String(req.glAuth.userId),
              actorName: req.glAuth.displayName,
              isMj: isMj(req),
            });
            if (feuilletRevealed) {
              response.feuilletRevealed = feuilletRevealed;
            }
          }
        }
        // « Tenir à deux » : piste de veillée (zone endormie liée à l'espèce → révélée).
        const piste = await maybeRevealPisteTenir(req, gameId, code);
        if (piste) response.piste = piste;
      }
      const gain = await voyageurGainFor(req.glAuth, [
        'species',
        ...(response.feuilletRevealed ? ['feuillets_found'] : []),
      ]);
      if (gain) response.voyageurGain = gain;
      queueNatureRewards(req.glAuth, 'species');
    }

    return res.json(response);
  },
);

/** POST /api/gl/learning/glossary/:code — marquer un terme de glossaire comme appris. */
router.post(
  '/glossary/:code',
  requireGlAuth,
  validate({ body: confirmBodySchema, params: learningCodeParamsSchema }),
  async (req, res) => {
    const reader = buildReaderKey(req.glAuth);
    const code = normalizeTargetCode(req.params.code);
    const alreadyAcked =
      reader && code ? await hasExistingLearningAck(reader, 'glossary', code) : false;
    return handleAcknowledge(req, res, {
      targetType: 'glossary',
      skipGating: alreadyAcked,
      resolveTarget: async (targetCode) => {
        const row = await queryOne(
          "SELECT glossary_code FROM gl_glossary_terms WHERE glossary_code = ? AND statut = 'actif' LIMIT 1",
          [targetCode],
        );
        return !!row;
      },
    });
  },
);

/** Refus de la validation de l'Histoire pour tout lecteur qui n'est pas un compte d'élève. */
const CHAPTER_STORY_READER_ERROR = "Chacune et chacun valide l'histoire depuis son compte.";

/**
 * POST /api/gl/learning/chapter-story/:plateau — « Marquer comme lu » l'Histoire d'un chapitre
 * (référence = numéro du plateau, en texte). Seul un compte d'élève (`gl_player`) valide, depuis
 * son compte : ni la tablette d'équipe (`gl_guest`) ni le prof ne valident à sa place, et lire
 * l'histoire en classe ne valide rien. Aucune récompense (ni page, ni regard, ni évènement).
 */
router.post(
  '/chapter-story/:plateau',
  // La tablette d'équipe (invité à session d'équipe) passe l'authentification pour recevoir
  // le refus qui lui est propre ; un invité ordinaire reste refusé par le middleware.
  requireGlAuthOrTeam,
  validate({ body: confirmBodySchema }),
  async (req, res) => {
    if (req.glAuth?.userType !== 'gl_player') {
      return res.status(403).json({ error: CHAPTER_STORY_READER_ERROR });
    }
    const raw = String(req.params.plateau ?? '').trim();
    if (!/^\d{1,2}$/.test(raw) || Number(raw) < 1) {
      return res.status(400).json({ error: 'Plateau invalide' });
    }
    const plateau = String(Number(raw));
    req.params.code = plateau;
    const reader = buildReaderKey(req.glAuth);
    const alreadyAcked = reader
      ? await hasExistingLearningAck(reader, 'chapter_story', plateau)
      : false;
    return handleAcknowledge(req, res, {
      targetType: 'chapter_story',
      skipGating: alreadyAcked,
      rewards: false,
      resolveTarget: (targetCode) => resourceExists(db, 'chapter_story', targetCode),
    });
  },
);

/** POST /api/gl/learning/tutorials/:id — marquer un tutoriel GL comme lu. */
router.post(
  '/tutorials/:id',
  requireGlAuth,
  validate({ params: tutorialIdParamsSchema }),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide' });
    }
    req.params.code = String(id);
    const reader = buildReaderKey(req.glAuth);
    const alreadyAcked = reader
      ? await hasExistingLearningAck(reader, 'tutorial', String(id))
      : false;
    return handleAcknowledge(req, res, {
      targetType: 'tutorial',
      skipGating: alreadyAcked,
      resolveTarget: async (targetCode) => {
        const tid = Number(targetCode);
        if (!Number.isFinite(tid) || tid <= 0) return false;
        // Un tutoriel non publié n'existe que pour qui gère les contenus (même règle que
        // la liste et le détail de routes/gl/tutorials.js).
        const row = await queryOne(
          'SELECT id, is_published FROM gl_tutorials WHERE id = ? LIMIT 1',
          [tid],
        );
        if (!row) return false;
        return Number(row.is_published) === 1 || hasGlPermission(req.glAuth, 'gl.content.manage');
      },
    });
  },
);

/**
 * POST /api/gl/learning/mark/:resourceType/:ref — accusé générique « appris / lu / découvert »
 * pour les types sans endpoint dédié (glossaire lore, feuillet, page de contenu, écosystème…).
 * Même contrat que les endpoints spécifiques : confirm:true, gating éventuel, ressource existante.
 */
router.post(
  '/mark/:resourceType/:ref',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const confirm = parseConfirmBody(req.body);
    if (!confirm.ok) return res.status(400).json({ error: confirm.error });
    const reader = buildReaderKey(req.glAuth);
    if (!reader) return res.status(403).json({ error: 'Profil invalide' });

    const resourceType = normalizeResourceType(req.params.resourceType, GL_RESOURCE_TYPES);
    const ref = normalizeResourceRef(req.params.ref);
    if (!resourceType || !ref || !GL_MARKABLE.has(resourceType)) {
      return res.status(400).json({ error: 'Type de ressource non marquable' });
    }

    // Le lecteur est transmis : un feuillet n'existe, pour un joueur, que s'il l'a déjà
    // rencontré (J1). Un MJ, un admin ou un invité n'a pas cette restriction.
    if (!(await resourceExists(db, resourceType, ref, { glAuth: req.glAuth }))) {
      return res.status(404).json({ error: 'Ressource introuvable' });
    }

    const alreadyAcked = await hasExistingLearningAck(reader, resourceType, ref);
    const gating = await assertGatingSatisfiedForAcknowledge(db, {
      product: 'gl',
      resourceType,
      resourceRef: ref,
      glAuth: req.glAuth,
      skipGating: alreadyAcked,
    });
    if (!gating.ok) {
      return res.status(gating.status || 403).json({
        error: gating.error,
        missing_question_codes: gating.missing_question_codes || [],
        cooldown: gating.cooldown,
      });
    }

    const { first } = await recordLearningAck(db, reader, resourceType, ref);
    const response = { success: true, target_type: resourceType, target_code: ref };
    if (first) {
      const feuilletRevealed = await maybeAwardFeuilletFromConsultation(req, {
        source: resourceType,
        sourceRef: ref,
      });
      if (feuilletRevealed) response.feuilletRevealed = feuilletRevealed;
      const gain = await voyageurGainFor(req.glAuth, [
        resourceType,
        ...(feuilletRevealed ? ['feuillets_found'] : []),
      ]);
      if (gain) response.voyageurGain = gain;
      queueNatureRewards(req.glAuth, resourceType);
    }
    return res.json(response);
  }),
);

module.exports = router;
module.exports.confirmBodySchema = confirmBodySchema; // exporté pour test no-DB du contrat O7
module.exports.learningCodeParamsSchema = learningCodeParamsSchema; // exporté pour test no-DB du contrat O7
module.exports.tutorialIdParamsSchema = tutorialIdParamsSchema; // exporté pour test no-DB du contrat O7
