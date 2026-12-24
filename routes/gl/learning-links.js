'use strict';

// API GL (MJ/admin) — liens « ressource <-> question QCM », politique de conditionnement
// et reglages de gating (site + surcharges chapitre/scope lore). Miroir isole du backbone
// ForetMap. Les liens sont sans effet tant que gl_settings 'gating.enabled' = false ; des qu'il
// est vrai, ils sont lus a l'accuse par lib/learningGatingAcknowledge (routes/gl/learning.js).
// La politique par ressource (mode/required_correct/enabled + session/verrou) et la granularite
// ecrites ici SONT relues par le runtime a chaque challenge et a chaque accuse (cascade
// site -> type -> ressource -> chapitre/scope, cf. lib/shared/gatingPolicyLayersCore.js) —
// constats F1 et F5 de docs/AUDIT_GATING_QCM_FEUILLETS_2026-08.md, corriges.
// Permissions : gl.content.manage (liens/politique), gl.settings.manage (reglages site/granularite).
// O8 — erreurs : tous les try/catch etaient generiques (logRouteError + respondInternalError,
// soit 500 { error: 'Erreur serveur' }) ; ils sont remplaces par asyncHandler -> gestionnaire
// central de server.js, qui produit exactement la meme reponse.

const express = require('express');
const { queryAll, queryOne, execute } = require('../../database');
const { requireGlAuth, requireGlPermission } = require('../../middleware/requireGlAuth');
const asyncHandler = require('../../lib/asyncHandler');
const { getGlGatingSettings, setGlGatingSetting, GATING_KEYS } = require('../../lib/glSettings');
const { logGlSettingUpdate } = require('../../lib/gl/settingsAudit');
const core = require('../../lib/shared/resourceQuestionGatingCore');
const gatingAdmin = require('../../lib/learningGatingAdmin');
const linksBulk = require('../../lib/learningLinksBulk');
const { invalidateStrictCodesCache } = require('../../lib/learningGatingLockMode');
const policyHelpers = require('../../lib/gatingPolicyRouteHelpers');
const layers = require('../../lib/shared/gatingPolicyLayersCore');

const router = express.Router();
/** Plafond d'une liste de liens ; renvoyé au client avec `total` (B5). */
const LINKS_MAX_ROWS = 1000;
const ALLOWED = core.GL_RESOURCE_TYPES;

function actor(req) {
  const a = req.glAuth || {};
  return { userType: a.userType || 'gl_admin', userId: a.userId == null ? null : String(a.userId) };
}

/** `statut` d'une question du jeu, ou `null` si elle n'existe pas. */
async function glQuestionStatut(dataset, code) {
  const table = dataset === 'qcm_lore' ? 'gl_qcm_lore_questions' : 'gl_qcm_questions';
  const row = await queryOne(`SELECT statut FROM ${table} WHERE question_code = ? LIMIT 1`, [code]);
  return row ? String(row.statut || '') : null;
}

/**
 * Un lien bloquant vers une question désactivée est enregistré, mais ne verrouille rien : on le
 * dit au MJ, comme `routes/learning-links.js` le dit au professeur.
 */
function inactiveQuestionWarning(link, statut) {
  if (!Number(link?.is_gating) || statut === 'actif') return {};
  return {
    warning: 'Question inactive : ce lien ne conditionnera rien tant qu’elle n’est pas réactivée.',
  };
}

/** GET /api/gl/learning-links — liste filtree (questionDataset, resourceType, resourceRef, questionCode, status). */
router.get(
  '/',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    // Même filtre que ForetMap, avec le critère `question_dataset` propre à G&L
    // (`lib/shared/resourceQuestionGatingCore.js`). Seule la table reste ici.
    const filtre = core.buildLinksFilter(req.query, { allowedTypes: ALLOWED, withDataset: true });
    if (filtre.error) return res.status(400).json({ error: filtre.error });
    const { where, params } = filtre;
    const rows = await queryAll(
      `SELECT * FROM gl_resource_question_links
       ${core.linksWhereClause(where)}
       ORDER BY question_dataset, resource_type, resource_ref, question_code
       LIMIT ${LINKS_MAX_ROWS}`,
      params,
    );
    // Plafond annoncé plutôt que muet (B5).
    const countRow = await queryOne(
      `SELECT COUNT(*) AS n FROM gl_resource_question_links ${core.linksWhereClause(where)}`,
      params,
    );
    return res.json({
      links: rows,
      total: Number(countRow?.n || 0),
      max_rows: LINKS_MAX_ROWS,
      truncated: Number(countRow?.n || 0) > rows.length,
    });
  }),
);

/** POST /api/gl/learning-links — creer/mettre a jour un lien (idempotent). */
router.post(
  '/',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const parsed = core.sanitizeLinkInput(req.body || {}, {
      allowedResourceTypes: ALLOWED,
      requireDataset: true,
    });
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const v = parsed.value;
    const provided = parsed.provided || {};
    const statut = await glQuestionStatut(v.question_dataset, v.question_code);
    if (statut == null) {
      return res.status(404).json({ error: 'Question introuvable' });
    }
    // Meme garde-fou que cote ForetMap : un lien bloquant sur un type que le produit ne
    // sait pas valider resterait inerte, sans que rien ne le dise.
    if (v.is_gating && !linksBulk.isMarkableResourceType('gl', v.resource_type)) {
      return res
        .status(400)
        .json({ error: linksBulk.nonMarkableGatingError('gl', v.resource_type) });
    }
    const who = actor(req);
    await execute(
      `INSERT INTO gl_resource_question_links
        (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin,
         confidence, status, note, created_by_user_type, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         is_gating = COALESCE(?, is_gating), weight = VALUES(weight),
         origin = COALESCE(?, origin),
         confidence = VALUES(confidence), status = VALUES(status), note = VALUES(note),
         updated_at = NOW()`,
      [
        v.question_dataset,
        v.resource_type,
        v.resource_ref,
        v.question_code,
        v.is_gating,
        v.weight,
        v.origin,
        v.confidence == null ? null : v.confidence,
        v.status,
        v.note,
        who.userType,
        who.userId,
        // Lien existant : bloquant et origine ne sont réécrits que si le corps les fournit (B3).
        provided.is_gating ? v.is_gating : null,
        provided.origin ? v.origin : null,
      ],
    );
    const row = await queryOne(
      `SELECT * FROM gl_resource_question_links
        WHERE question_dataset = ? AND resource_type = ? AND resource_ref = ? AND question_code = ? LIMIT 1`,
      [v.question_dataset, v.resource_type, v.resource_ref, v.question_code],
    );
    invalidateStrictCodesCache();
    return res.status(201).json({ link: row, ...inactiveQuestionWarning(row, statut) });
  }),
);

/** PATCH /api/gl/learning-links/:id */
router.patch(
  '/:id',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0)
      return res.status(400).json({ error: 'Identifiant invalide' });
    const sets = [];
    const params = [];
    const body = req.body || {};
    if (body.is_gating !== undefined) {
      if (body.is_gating) {
        const existing = await queryOne(
          'SELECT resource_type FROM gl_resource_question_links WHERE id = ? LIMIT 1',
          [id],
        );
        if (!existing) return res.status(404).json({ error: 'Lien introuvable' });
        if (!linksBulk.isMarkableResourceType('gl', existing.resource_type)) {
          return res
            .status(400)
            .json({ error: linksBulk.nonMarkableGatingError('gl', existing.resource_type) });
        }
      }
      sets.push('is_gating = ?');
      params.push(body.is_gating ? 1 : 0);
    }
    if (body.weight !== undefined) {
      const w = Number(body.weight);
      if (!Number.isFinite(w) || w < 0) return res.status(400).json({ error: 'Poids invalide' });
      sets.push('weight = ?');
      params.push(Math.floor(w));
    }
    if (body.status !== undefined) {
      const s = core.normalizeStatus(body.status, null);
      if (!s) return res.status(400).json({ error: 'Statut invalide' });
      sets.push('status = ?');
      params.push(s);
    }
    if (body.note !== undefined) {
      sets.push('note = ?');
      params.push(body.note == null ? null : String(body.note).trim().slice(0, 255) || null);
    }
    if (!sets.length) return res.status(400).json({ error: 'Aucune modification' });
    params.push(id);
    const result = await execute(
      `UPDATE gl_resource_question_links SET ${sets.join(', ')}, updated_at = NOW() WHERE id = ?`,
      params,
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Lien introuvable' });
    const row = await queryOne('SELECT * FROM gl_resource_question_links WHERE id = ? LIMIT 1', [
      id,
    ]);
    invalidateStrictCodesCache();
    // Seul le geste « rendre bloquant » appelle l'avertissement, pas une note ou un statut.
    const warning =
      body.is_gating && row
        ? inactiveQuestionWarning(
            row,
            await glQuestionStatut(row.question_dataset, row.question_code),
          )
        : {};
    return res.json({ link: row, ...warning });
  }),
);

/**
 * GET /api/gl/learning-links/locks — lecteurs actuellement bloques par le
 * conditionnement. Meme forme de sortie que cote ForetMap (lib/learningGatingAdmin.js) :
 * un seul ecran sert les deux produits.
 */
router.get(
  '/locks',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const includeExpired = String(req.query.includeExpired || '') === '1';
    const rt = req.query.resourceType
      ? core.normalizeResourceType(req.query.resourceType, core.GL_RESOURCE_TYPES)
      : null;
    if (req.query.resourceType && !rt) {
      return res.status(400).json({ error: 'Type de ressource invalide' });
    }
    const locks = await gatingAdmin.listGlLocks({ queryAll }, { includeExpired, resourceType: rt });
    return res.json({ locks, max_rows: gatingAdmin.MAX_ROWS });
  }),
);

/** DELETE /api/gl/learning-links/locks — leve un verrou. */
router.delete(
  '/locks',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const rt = core.normalizeResourceType(
      body.resource_type ?? body.resourceType,
      core.GL_RESOURCE_TYPES,
    );
    const ref = core.normalizeResourceRef(body.resource_ref ?? body.resourceRef);
    const readerUserType = String(body.reader_user_type ?? body.readerUserType ?? '').trim();
    const readerUserId = String(body.reader_user_id ?? body.readerUserId ?? '').trim();
    if (!rt || !ref || !readerUserType || !readerUserId) {
      return res.status(400).json({ error: 'Verrou invalide' });
    }
    const questionCode = core.normalizeQuestionCode(body.question_code ?? body.questionCode) || '';
    const result = await gatingAdmin.releaseGlLock(
      { execute },
      { readerUserType, readerUserId, resourceType: rt, resourceRef: ref, questionCode },
    );
    if (!result.released) return res.status(404).json({ error: 'Verrou introuvable' });
    return res.json({ success: true, released: result.released });
  }),
);

/** DELETE /api/gl/learning-links/:id */
router.delete(
  '/:id',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0)
      return res.status(400).json({ error: 'Identifiant invalide' });
    const result = await execute('DELETE FROM gl_resource_question_links WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Lien introuvable' });
    invalidateStrictCodesCache();
    return res.json({ success: true });
  }),
);

/** GET /api/gl/learning-links/policy?resourceType=&resourceRef=&chapterGranularity= */
router.get(
  '/policy',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const rt = core.normalizeResourceType(req.query.resourceType, ALLOWED);
    const ref = core.normalizeResourceRef(req.query.resourceRef);
    if (!rt || !ref) return res.status(400).json({ error: 'Ressource invalide' });
    const g = await getGlGatingSettings();
    const chapterGranularity = core.normalizeGranularity(req.query.chapterGranularity);
    const bundle = await policyHelpers.loadPolicyBundle(
      { queryOne },
      {
        table: 'gl_resource_gating_policy',
        resourceType: rt,
        resourceRef: ref,
        site: g,
        product: 'gl',
        chapterGranularity,
      },
    );
    return res.json(bundle);
  }),
);

/** PUT /api/gl/learning-links/policy */
router.put(
  '/policy',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const rt = core.normalizeResourceType(body.resource_type ?? body.resourceType, ALLOWED);
    const ref = core.normalizeResourceRef(body.resource_ref ?? body.resourceRef);
    if (!rt || !ref) return res.status(400).json({ error: 'Ressource invalide' });
    const existing = await queryOne(
      'SELECT * FROM gl_resource_gating_policy WHERE resource_type = ? AND resource_ref = ? LIMIT 1',
      [rt, ref],
    );
    const who = actor(req);
    const perResource = await policyHelpers.upsertGatingPolicy(
      { execute, queryOne },
      {
        table: 'gl_resource_gating_policy',
        resourceType: rt,
        resourceRef: ref,
        body,
        existing,
        actor: who,
      },
    );
    const g = await getGlGatingSettings();
    const typePolicy = await queryOne(
      'SELECT * FROM gl_resource_gating_policy WHERE resource_type = ? AND resource_ref = ? LIMIT 1',
      [rt, '*'],
    );
    const chapterGranularity = core.normalizeGranularity(body.chapterGranularity);
    return res.json(
      layers.formatPolicyResponse({
        policy: perResource,
        typePolicy,
        site: g,
        product: 'gl',
        resourceType: rt,
        effective: layers.resolveEffectiveGatingPolicy({
          perResource,
          typePolicy,
          site: g,
          product: 'gl',
          resourceType: rt,
          chapterGranularity,
        }),
      }),
    );
  }),
);

/** GET /api/gl/learning-links/type-policy?resourceType= */
router.get(
  '/type-policy',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const rt = core.normalizeResourceType(req.query.resourceType, ALLOWED);
    if (!rt) return res.status(400).json({ error: 'Type de ressource invalide' });
    const g = await getGlGatingSettings();
    const policy = await queryOne(
      'SELECT * FROM gl_resource_gating_policy WHERE resource_type = ? AND resource_ref = ? LIMIT 1',
      [rt, '*'],
    );
    return res.json(
      layers.formatPolicyResponse({
        policy,
        typePolicy: policy,
        site: g,
        product: 'gl',
        resourceType: rt,
        effective: layers.resolveEffectiveGatingPolicy({
          typePolicy: policy,
          site: g,
          product: 'gl',
          resourceType: rt,
        }),
      }),
    );
  }),
);

/** PUT /api/gl/learning-links/type-policy */
router.put(
  '/type-policy',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const rt = core.normalizeResourceType(body.resource_type ?? body.resourceType, ALLOWED);
    if (!rt) return res.status(400).json({ error: 'Type de ressource invalide' });
    const existing = await queryOne(
      'SELECT * FROM gl_resource_gating_policy WHERE resource_type = ? AND resource_ref = ? LIMIT 1',
      [rt, '*'],
    );
    const who = actor(req);
    const perResource = await policyHelpers.upsertGatingPolicy(
      { execute, queryOne },
      {
        table: 'gl_resource_gating_policy',
        resourceType: rt,
        resourceRef: '*',
        body,
        existing,
        actor: who,
      },
    );
    const g = await getGlGatingSettings();
    return res.json(
      layers.formatPolicyResponse({
        policy: perResource,
        typePolicy: perResource,
        site: g,
        product: 'gl',
        resourceType: rt,
        effective: layers.resolveEffectiveGatingPolicy({
          typePolicy: perResource,
          site: g,
          product: 'gl',
          resourceType: rt,
        }),
      }),
    );
  }),
);

/** GET /api/gl/learning-links/settings — reglages de gating GL effectifs. */
router.get(
  '/settings',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    return res.json({
      gating: await getGlGatingSettings(),
      resource_types: ALLOWED,
      keys: GATING_KEYS,
    });
  }),
);

/** PUT /api/gl/learning-links/settings — modifier un reglage de gating (gl.settings.manage). */
router.put(
  '/settings',
  requireGlAuth,
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const key = String(body.key || '').trim();
    const result = await setGlGatingSetting(key, body.value, actor(req).userId);
    if (!result.ok) return res.status(400).json({ error: result.error });
    await logGlSettingUpdate(req, result.key, result.value);
    return res.json({
      success: true,
      key: result.key,
      value: result.value,
      gating: await getGlGatingSettings(),
    });
  }),
);

/** PUT /api/gl/learning-links/chapter-granularity — surcharge par chapitre de jeu (gl.settings.manage). */
router.put(
  '/chapter-granularity',
  requireGlAuth,
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    const id = Number((req.body || {}).chapterId);
    if (!Number.isFinite(id) || id <= 0)
      return res.status(400).json({ error: 'Chapitre invalide' });
    const raw = (req.body || {}).granularity;
    const granularity = raw == null || raw === '' ? null : core.normalizeGranularity(raw);
    if (raw != null && raw !== '' && !granularity) {
      return res.status(400).json({ error: 'Granularite invalide' });
    }
    const result = await execute('UPDATE gl_chapters SET gating_granularity = ? WHERE id = ?', [
      granularity,
      id,
    ]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Chapitre introuvable' });
    await logGlSettingUpdate(req, `gl_chapters.${id}.gating_granularity`, granularity);
    return res.json({ success: true, chapterId: id, granularity });
  }),
);

/** PUT /api/gl/learning-links/scope-granularity — surcharge par scope lore (gl.settings.manage). */
router.put(
  '/scope-granularity',
  requireGlAuth,
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    const slug = String((req.body || {}).scopeSlug || '').trim();
    if (!slug) return res.status(400).json({ error: 'Scope invalide' });
    const raw = (req.body || {}).granularity;
    const granularity = raw == null || raw === '' ? null : core.normalizeGranularity(raw);
    if (raw != null && raw !== '' && !granularity) {
      return res.status(400).json({ error: 'Granularite invalide' });
    }
    const result = await execute(
      'UPDATE gl_qcm_lore_scopes SET gating_granularity = ? WHERE slug = ?',
      [granularity, slug],
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Scope introuvable' });
    await logGlSettingUpdate(req, `gl_qcm_lore_scopes.${slug}.gating_granularity`, granularity);
    return res.json({ success: true, scopeSlug: slug, granularity });
  }),
);

/** POST /api/gl/learning-links/review — valider/rejeter en masse (phase 2 : liens auto-suggeres). */
router.post(
  '/review',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const action = String(body.action || '').trim();
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: "Action attendue: 'approve' ou 'reject'" });
    }
    const ids = (Array.isArray(body.ids) ? body.ids : [])
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n > 0);
    const status = action === 'approve' ? 'approved' : 'rejected';

    // Forme « toute une ressource », commune aux deux produits (lib/learningLinksBulk) :
    // sans elle, chaque proposition du rattachement automatique demandait un geste.
    if (!ids.length) {
      const rt = core.normalizeResourceType(body.resourceType ?? body.resource_type, ALLOWED);
      const ref = core.normalizeResourceRef(body.resourceRef ?? body.resource_ref);
      if (!rt || !ref) {
        return res.status(400).json({
          error: 'Aucun identifiant fourni (ou indiquez resourceType + resourceRef)',
        });
      }
      const bulk = await linksBulk.reviewSuggestedLinks(
        { execute },
        { product: 'gl', status, resourceType: rt, resourceRef: ref },
      );
      return res.json({ success: true, status, updated: bulk.updated });
    }

    const bulk = await linksBulk.reviewSuggestedLinks({ execute }, { product: 'gl', status, ids });
    return res.json({ success: true, status, updated: bulk.updated });
  }),
);

/** POST /api/gl/learning-links/gating — rendre bloquantes (ou non) des questions, en lot (parité FM). */
router.post(
  '/gating',
  requireGlAuth,
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const rawFlag = body.is_gating ?? body.isGating;
    if (rawFlag == null) return res.status(400).json({ error: 'is_gating attendu' });
    const isGating = rawFlag === true || rawFlag === 1 || rawFlag === '1' || rawFlag === 'true';
    const ids = (Array.isArray(body.ids) ? body.ids : [])
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n > 0);
    let rt = null;
    let ref = null;
    if (!ids.length) {
      rt = core.normalizeResourceType(body.resourceType ?? body.resource_type, ALLOWED);
      ref = core.normalizeResourceRef(body.resourceRef ?? body.resource_ref);
      if (!rt || !ref) {
        return res.status(400).json({
          error: 'Aucun identifiant fourni (ou indiquez resourceType + resourceRef)',
        });
      }
    }
    const bulk = await linksBulk.setLinksGating(
      { execute },
      { product: 'gl', isGating, ids, resourceType: rt, resourceRef: ref },
    );
    if (!bulk.ok) return res.status(400).json({ error: bulk.error });
    return res.json({ success: true, is_gating: isGating ? 1 : 0, updated: bulk.updated });
  }),
);

module.exports = router;
