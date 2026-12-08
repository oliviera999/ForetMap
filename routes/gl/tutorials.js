'use strict';

const express = require('express');
const { queryAll, queryOne, execute } = require('../../database');
const {
  requireGlAuth,
  requireGlPermission,
  hasGlPermission,
} = require('../../middleware/requireGlAuth');
const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');
const {
  buildReaderKey,
  listLearningAcks,
  groupLearningAcksByType,
} = require('../../lib/shared/learningAckCore');
const { slugify } = require('../../lib/shared/slug');

const db = { queryAll, queryOne, execute };

/** Slug de tutoriel : points autorisés (`intro.v2`), chaîne vide si rien ne subsiste. */
const normalizeSlug = (value) => slugify(value, { allowDots: true }) || '';

const router = express.Router();

// O7 — `chapterId` : coercition permissive reproduisant l'ancien
// `req.query?.chapterId != null ? Number(...) : null` + filtre `Number.isFinite(chapterId)` :
// fini → filtre par chapitre, absent/non numérique → null (liste complète) — jamais de 400.
const glTutorialsListQuerySchema = z.object({
  chapterId: z.preprocess(
    (v) => (v == null ? null : Number(v)),
    z.number().finite().nullable().catch(null),
  ),
});

/** Un brouillon (`is_published = 0`) n'est servi qu'à qui gère les contenus. */
const canSeeUnpublished = (req) => hasGlPermission(req.glAuth, 'gl.content.manage');

const MIN_TITLE = 3;
const MAX_TITLE = 200;
const MIN_BODY = 1;
const MAX_BODY = 50000;

router.get(
  '/',
  requireGlAuth,
  validate({ query: glTutorialsListQuerySchema }),
  asyncHandler(async (req, res) => {
    const chapterId = req.validatedQuery?.chapterId;
    const publishedOnly = canSeeUnpublished(req) ? '' : 'AND is_published = 1';
    const rows = Number.isFinite(chapterId)
      ? await queryAll(
          `SELECT id, slug, title, chapter_id, marker_id, order_index, is_published, updated_at
         FROM gl_tutorials
        WHERE chapter_id = ? ${publishedOnly}
        ORDER BY order_index ASC, id ASC`,
          [chapterId],
        )
      : await queryAll(
          `SELECT id, slug, title, chapter_id, marker_id, order_index, is_published, updated_at
         FROM gl_tutorials
        WHERE 1 = 1 ${publishedOnly}
        ORDER BY order_index ASC, id ASC`,
        );
    return res.json({ tutorials: rows });
  }),
);

router.get(
  '/me/read-ids',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const reader = buildReaderKey(req.glAuth);
    if (!reader) return res.json({ ids: [] });
    const rows = await listLearningAcks(db, reader, 'tutorial');
    const { tutorial_ids: ids } = groupLearningAcksByType(rows);
    return res.json({ ids });
  }),
);

router.get(
  '/:idOrSlug',
  requireGlAuth,
  asyncHandler(async (req, res) => {
    const idOrSlug = String(req.params.idOrSlug || '');
    const numeric = Number(idOrSlug);
    const row = Number.isFinite(numeric)
      ? await queryOne('SELECT * FROM gl_tutorials WHERE id = ? LIMIT 1', [numeric])
      : await queryOne('SELECT * FROM gl_tutorials WHERE slug = ? LIMIT 1', [idOrSlug]);
    if (!row || (Number(row.is_published) !== 1 && !canSeeUnpublished(req))) {
      return res.status(404).json({ error: 'Tutoriel introuvable' });
    }
    return res.json(row);
  }),
);

router.post(
  '/',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const slug = normalizeSlug(req.body?.slug);
    const title = normalizeOptionalString(req.body?.title);
    const bodyMarkdown = normalizeOptionalString(req.body?.bodyMarkdown);
    const chapterId = req.body?.chapterId == null ? null : Number(req.body.chapterId);
    const markerId = req.body?.markerId == null ? null : Number(req.body.markerId);
    const orderIndex = Number(req.body?.orderIndex) || 0;
    const isPublished = req.body?.isPublished == null ? 1 : req.body.isPublished ? 1 : 0;
    if (!slug) return res.status(400).json({ error: 'Slug invalide' });
    if (!title || title.length < MIN_TITLE || title.length > MAX_TITLE) {
      return res
        .status(400)
        .json({ error: `Titre invalide (${MIN_TITLE}-${MAX_TITLE} caractères)` });
    }
    if (!bodyMarkdown || bodyMarkdown.length < MIN_BODY || bodyMarkdown.length > MAX_BODY) {
      return res.status(400).json({ error: 'Contenu markdown invalide' });
    }
    const existing = await queryOne('SELECT id FROM gl_tutorials WHERE slug = ? LIMIT 1', [slug]);
    if (existing) return res.status(409).json({ error: 'Slug déjà utilisé' });
    const result = await execute(
      `INSERT INTO gl_tutorials
      (slug, title, body_markdown, chapter_id, marker_id, order_index, is_published, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [slug, title, bodyMarkdown, chapterId, markerId, orderIndex, isPublished],
    );
    const created = await queryOne('SELECT * FROM gl_tutorials WHERE id = ? LIMIT 1', [
      result.insertId,
    ]);
    return res.status(201).json(created);
  }),
);

router.put(
  '/:id',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne('SELECT id FROM gl_tutorials WHERE id = ? LIMIT 1', [id]);
    if (!existing) return res.status(404).json({ error: 'Tutoriel introuvable' });
    const title = normalizeOptionalString(req.body?.title);
    const bodyMarkdown =
      req.body?.bodyMarkdown == null ? null : normalizeOptionalString(req.body.bodyMarkdown);
    // C10 (audit 30/11) : `chapterId` / `markerId` présents dans le corps s'écrivent, même
    // vides (vide ou `null` → `NULL`, rattachement retiré) ; absents, ils restent inchangés.
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const hasChapter = Object.prototype.hasOwnProperty.call(body, 'chapterId');
    const hasMarker = Object.prototype.hasOwnProperty.call(body, 'markerId');
    const toNullableId = (value) => (value == null || value === '' ? null : Number(value));
    const chapterId = hasChapter ? toNullableId(body.chapterId) : null;
    const markerId = hasMarker ? toNullableId(body.markerId) : null;
    if (chapterId != null && !Number.isFinite(chapterId)) {
      return res.status(400).json({ error: 'chapterId invalide' });
    }
    if (markerId != null && !Number.isFinite(markerId)) {
      return res.status(400).json({ error: 'markerId invalide' });
    }
    const orderIndex = req.body?.orderIndex == null ? null : Number(req.body.orderIndex);
    const isPublished = req.body?.isPublished == null ? null : req.body.isPublished ? 1 : 0;
    await execute(
      `UPDATE gl_tutorials
        SET title = COALESCE(?, title),
            body_markdown = COALESCE(?, body_markdown),
            chapter_id = ${hasChapter ? '?' : 'chapter_id'},
            marker_id = ${hasMarker ? '?' : 'marker_id'},
            order_index = COALESCE(?, order_index),
            is_published = COALESCE(?, is_published),
            updated_at = NOW()
      WHERE id = ?`,
      [
        title,
        bodyMarkdown,
        ...(hasChapter ? [chapterId] : []),
        ...(hasMarker ? [markerId] : []),
        orderIndex,
        isPublished,
        id,
      ],
    );
    const updated = await queryOne('SELECT * FROM gl_tutorials WHERE id = ? LIMIT 1', [id]);
    return res.json(updated);
  }),
);

router.delete(
  '/:id',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    await execute('DELETE FROM gl_tutorials WHERE id = ?', [id]);
    return res.json({ ok: true });
  }),
);

module.exports = router;
module.exports.glTutorialsListQuerySchema = glTutorialsListQuerySchema; // exporté pour test no-DB du contrat O7
