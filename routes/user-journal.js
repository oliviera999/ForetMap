'use strict';

const express = require('express');
const crypto = require('node:crypto');
const { queryOne, queryAll, execute, withTransaction } = require('../database');
const { requireAuth } = require('../middleware/requireTeacher');
const { buildAuthzPayload } = require('../lib/rbac');
const { writeBufferToDisk, deleteFile, getAbsolutePath } = require('../lib/uploads');
const { sendFilePrivateImageOptions } = require('../lib/httpImageCache');
const { decodeUserContentImageBuffer } = require('../lib/userContentImages');
const { getSettingValue } = require('../lib/settings');
const asyncHandler = require('../lib/asyncHandler');
const { canAccessStudentId, canBypassGroupScope } = require('../lib/groupScope');
const { emitObservationsChanged } = require('../lib/realtime');
const { loadPlaceRow, isPlaceVisibleForRequest } = require('../lib/placeVisibility');
const {
  normalizeResourceType,
  normalizeResourceRef,
} = require('../lib/shared/resourceQuestionGatingCore');
const {
  getArticlesForUser,
  getArticleDto,
  getArticleOwned,
  validateArticleBody,
  normalizeArticleTitle,
  countArticleAssets,
  getUserJournalLimits,
  userJournalUploadPrefix,
  journalAssetFileUrl,
  getUserJournalImports,
  getUserJournalImportRefs,
  setArticlePinned,
  setImportPinned,
  resolveJournalEmbedCards,
  searchJournalEmbeds,
  hasLearnedResource,
  resourceExists,
  resolveResourceTitle,
  IMPORT_TYPES,
  migrateObservationLogsOnce,
} = require('../lib/fmUserJournal');
const {
  isPersonalResourceType,
  loadPersonalResources,
} = require('../lib/fmJournalPersonalResources');
const { recordJournalArticle } = require('../lib/rewards/journalArticles');
const { parseArticleId, parsePinned } = require('../lib/shared/journalCore');

const router = express.Router();

async function ensureJournalModuleEnabled(res) {
  const enabled = await getSettingValue('ui.modules.observations_enabled', true);
  if (enabled === false || enabled === 'false' || enabled === 0 || enabled === '0') {
    res.status(503).json({ error: 'Le carnet est désactivé sur cette plateforme' });
    return false;
  }
  return true;
}

function authUserId(req) {
  const id = String(req.auth?.userId || '').trim();
  return id || null;
}

function canReadObservations(auth) {
  const perms = Array.isArray(auth?.permissions) ? auth.permissions : [];
  return perms.includes('observations.read.all') || perms.includes('observations.read.group');
}

async function assertCanReadUserJournal(auth, targetUserId) {
  const tid = String(targetUserId || '').trim();
  if (!tid) return { ok: false, status: 400, error: 'Identifiant invalide' };
  if (String(auth?.userId) === tid) return { ok: true };
  const perms = Array.isArray(auth?.permissions) ? auth.permissions : [];
  const canReadAll = perms.includes('observations.read.all');
  const canReadGroup = perms.includes('observations.read.group');
  if (!canReadAll && !canReadGroup) {
    return { ok: false, status: 403, error: 'Accès refusé à ce carnet' };
  }
  // Vue globale selon le rang, comme `/feed` : le droit « .all » seul ne sort pas de ses groupes.
  if (!canBypassGroupScope(auth)) {
    const allowed = await canAccessStudentId(auth, tid);
    if (!allowed) return { ok: false, status: 403, error: 'Accès refusé à ce carnet' };
  }
  const user = await queryOne('SELECT id FROM users WHERE id = ? LIMIT 1', [tid]);
  if (!user) return { ok: false, status: 404, error: 'Utilisateur introuvable' };
  return { ok: true };
}

/**
 * Pendant une prise de contrôle, `req.auth` est l'élève : `assertCanReadUserJournal` le
 * prend pour le propriétaire et ouvre tout le carnet. La règle de lecture doit suivre le
 * compte qui tient la session, comme pour « Mon journal » G&L (`lib/glJournalAccess.js`).
 */
async function journalReaderAuth(req) {
  if (!req.auth?.impersonating || !req.auth.impersonatedBy) return req.auth;
  const actorType = req.auth.impersonatedBy.userType;
  const actorId = req.auth.impersonatedBy.userId;
  const authz = await buildAuthzPayload(actorType, actorId);
  if (!authz) return null;
  return {
    userType: actorType,
    userId: actorId,
    roleSlug: authz.roleSlug,
    roleRank: authz.roleRank,
    permissions: authz.permissions,
  };
}

async function assertJournalReadableByActor(req, targetUserId) {
  if (!req.auth?.impersonating) return { ok: true };
  const actorAuth = await journalReaderAuth(req);
  if (!actorAuth) {
    return {
      ok: false,
      status: 403,
      error: 'Accès refusé à ce carnet',
      code: 'JOURNAL_OUT_OF_SCOPE',
    };
  }
  const access = await assertCanReadUserJournal(actorAuth, targetUserId);
  if (access.ok) return access;
  return { ...access, code: 'JOURNAL_OUT_OF_SCOPE' };
}

const requireReadableJournal = asyncHandler(async (req, res, next) => {
  const access = await assertJournalReadableByActor(req, authUserId(req));
  if (access.ok) return next();
  return res.status(access.status).json({
    error: access.error,
    ...(access.code ? { code: access.code } : {}),
  });
});

router.use(requireAuth);
router.use('/me', requireReadableJournal);

router.get(
  '/assets/:assetId/file',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const assetId = Number(req.params.assetId);
    if (!Number.isFinite(assetId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const asset = await queryOne(
      `SELECT id, user_id, asset_path FROM user_journal_article_assets WHERE id = ? LIMIT 1`,
      [assetId],
    );
    if (!asset?.asset_path) return res.status(404).json({ error: 'Illustration introuvable' });
    const reader = await journalReaderAuth(req);
    const access = reader
      ? await assertCanReadUserJournal(reader, asset.user_id)
      : { ok: false, status: 403, error: 'Accès refusé à ce carnet' };
    if (!access.ok) return res.status(access.status).json({ error: access.error });
    const absolutePath = getAbsolutePath(asset.asset_path);
    res.sendFile(absolutePath, sendFilePrivateImageOptions(), (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'Fichier introuvable' });
    });
  }),
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const data = await getArticlesForUser(userId);
    const imports = await getUserJournalImports(userId, { req });
    return res.json({ ...data, imports });
  }),
);

router.get(
  '/me/imports/refs',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const refs = await getUserJournalImportRefs(userId);
    return res.json({ refs });
  }),
);

router.post(
  '/embeds/resolve',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const raw = Array.isArray(req.body?.embeds) ? req.body.embeds.slice(0, 200) : [];
    const { titles, cards } = await resolveJournalEmbedCards(raw, req);
    return res.json({ titles, cards });
  }),
);

router.get(
  '/embeds/search',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const type = String(req.query?.type || '').trim();
    const q = String(req.query?.q || '').trim();
    const results = await searchJournalEmbeds(type, q, 20, req);
    return res.json({ results });
  }),
);

/**
 * Clé d'idempotence d'un article (migration 299) : un article écrit sans réseau part au retour
 * du réseau avec sa clé ; renvoyé (réponse perdue, file rejouée), il n'est créé qu'une fois.
 */
const ARTICLE_CLIENT_UUID_RE = /^[A-Za-z0-9-]{8,64}$/;

async function findArticleIdByClientUuid(userId, clientUuid) {
  if (!clientUuid) return null;
  const row = await queryOne(
    'SELECT id FROM user_journal_articles WHERE user_id = ? AND client_uuid = ? LIMIT 1',
    [userId, clientUuid],
  );
  return row ? Number(row.id) : null;
}

router.post(
  '/me/articles',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });

    const rawClientUuid = req.body?.client_uuid;
    let clientUuid = null;
    if (rawClientUuid != null && rawClientUuid !== '') {
      if (typeof rawClientUuid !== 'string' || !ARTICLE_CLIENT_UUID_RE.test(rawClientUuid)) {
        return res.status(400).json({ error: 'client_uuid invalide' });
      }
      clientUuid = rawClientUuid;
      // Renvoi d'un article déjà créé : on rejoue la réponse, sans second article.
      const existingId = await findArticleIdByClientUuid(userId, clientUuid);
      if (existingId) {
        return res.json({ article: await getArticleDto(existingId), replayed: true });
      }
    }

    const title = normalizeArticleTitle(req.body?.title);
    const bodyMarkdown = req.body?.bodyMarkdown != null ? String(req.body.bodyMarkdown) : '';
    // Une clé = un brouillon écrit hors ligne : un élément disparu entre-temps ne le bloque pas
    // (l'élève n'y peut rien) ; le type et le format de l'encart restent contrôlés.
    const validation = await validateArticleBody(bodyMarkdown, userId, {
      tolerateMissingEmbeds: clientUuid != null,
      req,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });

    let zoneId = null;
    if (req.body?.zoneId != null && String(req.body.zoneId).trim() !== '') {
      zoneId = String(req.body.zoneId).trim();
      // Une zone réservée ou hors périmètre se dit « introuvable », comme sur la carte.
      const zone = await loadPlaceRow('zone', zoneId);
      if (!(await isPlaceVisibleForRequest(req, 'zone', zone))) {
        return res.status(400).json({ error: 'Zone introuvable' });
      }
    }

    let result;
    try {
      result = await execute(
        `INSERT INTO user_journal_articles (user_id, title, body_markdown, zone_id, client_uuid, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [userId, title, validation.bodyMarkdown, zoneId, clientUuid],
      );
    } catch (err) {
      // Deux envois simultanés du même article : l'index unique tranche, le second rejoue.
      if (!clientUuid || !(err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062)) throw err;
      const existingId = await findArticleIdByClientUuid(userId, clientUuid);
      if (!existingId) throw err;
      return res.json({ article: await getArticleDto(existingId), replayed: true });
    }
    const article = await getArticleDto(result.insertId);
    emitObservationsChanged({
      reason: 'journal_article_created',
      articleId: result.insertId,
      userId,
    });
    const badgeProgress = await recordJournalArticle(userId, {
      articleId: result.insertId,
      body: validation.bodyMarkdown,
    });
    return res.status(201).json({ article, ...(badgeProgress && { badgeProgress }) });
  }),
);

router.put(
  '/me/articles/:articleId',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, userId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const title = Object.prototype.hasOwnProperty.call(req.body || {}, 'title')
      ? normalizeArticleTitle(req.body.title)
      : owned.title;
    // Champ absent = texte inchangé (comme `title` et `zoneId`) : un `PUT` partiel ne doit pas
    // effacer l'article.
    const bodyMarkdown =
      req.body?.bodyMarkdown != null
        ? String(req.body.bodyMarkdown)
        : owned.body_markdown != null
          ? String(owned.body_markdown)
          : '';
    const validation = await validateArticleBody(bodyMarkdown, userId, {
      previousBody: owned.body_markdown,
      req,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });

    let zoneId = owned.zone_id;
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'zoneId')) {
      if (req.body.zoneId == null || String(req.body.zoneId).trim() === '') {
        zoneId = null;
      } else {
        zoneId = String(req.body.zoneId).trim();
        // Zone inchangée : un article ancien reste modifiable, même si le lieu a été réservé depuis.
        if (zoneId !== String(owned.zone_id ?? '')) {
          const zone = await loadPlaceRow('zone', zoneId);
          if (!(await isPlaceVisibleForRequest(req, 'zone', zone))) {
            return res.status(400).json({ error: 'Zone introuvable' });
          }
        }
      }
    }

    await execute(
      `UPDATE user_journal_articles
          SET title = ?, body_markdown = ?, zone_id = ?, updated_at = NOW()
        WHERE id = ? AND user_id = ?`,
      [title, validation.bodyMarkdown, zoneId, articleId, userId],
    );
    const article = await getArticleDto(articleId);
    emitObservationsChanged({ reason: 'journal_article_updated', articleId, userId });
    const badgeProgress = await recordJournalArticle(userId, {
      articleId,
      previousBody: owned.body_markdown,
      body: validation.bodyMarkdown,
    });
    return res.json({ article, ...(badgeProgress && { badgeProgress }) });
  }),
);

router.put(
  '/me/articles/:articleId/pin',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;
    const pinned = parsePinned(req, res);
    if (pinned == null) return;

    const affected = await setArticlePinned(articleId, userId, pinned);
    if (!affected) return res.status(404).json({ error: 'Article introuvable' });
    return res.json({ ok: true, pinned });
  }),
);

router.delete(
  '/me/articles/:articleId',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, userId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const assets = await queryAll(
      'SELECT asset_path FROM user_journal_article_assets WHERE article_id = ?',
      [articleId],
    );
    await execute('DELETE FROM user_journal_articles WHERE id = ? AND user_id = ?', [
      articleId,
      userId,
    ]);
    for (const asset of assets) {
      // Ne pas supprimer les fichiers legacy observations/… partagés avec observation_logs
      if (asset.asset_path && !String(asset.asset_path).startsWith('observations/')) {
        deleteFile(asset.asset_path);
      }
    }
    emitObservationsChanged({ reason: 'journal_article_deleted', articleId, userId });
    return res.json({ ok: true });
  }),
);

router.post(
  '/me/articles/:articleId/assets',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, userId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const limits = await getUserJournalLimits();
    const current = await countArticleAssets(articleId);
    if (limits.maxAssets > 0 && current >= limits.maxAssets) {
      return res.status(400).json({
        error: `Nombre maximum d’illustrations atteint (${limits.maxAssets})`,
      });
    }

    const decoded = decodeUserContentImageBuffer(req.body?.imageData);
    if (decoded.error) return res.status(400).json({ error: decoded.error });

    const prefix = userJournalUploadPrefix(userId);
    // Suffixe aléatoire : deux envois simultanés lisaient le même `current` et pouvaient, dans
    // la même milliseconde, viser le même fichier (l'un écrasait l'autre).
    const rel = `${prefix}/${articleId}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${decoded.ext}`;
    await writeBufferToDisk(rel, decoded.buffer);

    const mimeType = decoded.ext === 'jpg' ? 'image/jpeg' : `image/${decoded.ext}`;
    // T10 (audit du 19/11/2026) : le plafond était compté hors verrou — des envois simultanés
    // le dépassaient. Décompte décisif et insertion sous verrou de l'article parent
    // (`SELECT … FOR UPDATE`), qui sérialise les ajouts d'illustrations d'un même article.
    let outcome;
    try {
      outcome = await withTransaction(async (tx) => {
        const parent = await tx.queryOne(
          'SELECT id FROM user_journal_articles WHERE id = ? AND user_id = ? FOR UPDATE',
          [articleId, userId],
        );
        if (!parent) return { notFound: true };
        const countRow = await tx.queryOne(
          'SELECT COUNT(*) AS n FROM user_journal_article_assets WHERE article_id = ?',
          [articleId],
        );
        const lockedCount = Number(countRow?.n) || 0;
        if (limits.maxAssets > 0 && lockedCount >= limits.maxAssets) return { limit: true };
        const inserted = await tx.execute(
          `INSERT INTO user_journal_article_assets (article_id, user_id, asset_path, mime_type, byte_size, created_at)
           VALUES (?, ?, ?, ?, ?, NOW())`,
          [articleId, userId, rel, mimeType, decoded.buffer.length],
        );
        return { insertId: inserted.insertId, assetCount: lockedCount + 1 };
      });
    } catch (err) {
      deleteFile(rel);
      throw err;
    }
    if (outcome.notFound || outcome.limit) {
      deleteFile(rel);
      if (outcome.notFound) return res.status(404).json({ error: 'Article introuvable' });
      return res.status(400).json({
        error: `Nombre maximum d’illustrations atteint (${limits.maxAssets})`,
      });
    }
    const asset = await queryOne(
      'SELECT id, asset_path, mime_type, byte_size, created_at FROM user_journal_article_assets WHERE id = ? LIMIT 1',
      [outcome.insertId],
    );
    emitObservationsChanged({ reason: 'journal_asset_added', articleId, userId });
    return res.status(201).json({
      asset: {
        id: Number(asset.id),
        url: journalAssetFileUrl(asset.id),
        mimeType: asset.mime_type,
        byteSize: Number(asset.byte_size) || 0,
        createdAt: asset.created_at,
      },
      usage: {
        assetCount: outcome.assetCount,
        maxAssets: limits.maxAssets,
      },
    });
  }),
);

router.delete(
  '/me/articles/:articleId/assets/:assetId',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;
    const assetId = Number(req.params.assetId);
    if (!Number.isFinite(assetId)) return res.status(400).json({ error: 'Identifiant invalide' });

    const asset = await queryOne(
      `SELECT id, asset_path FROM user_journal_article_assets
        WHERE id = ? AND article_id = ? AND user_id = ? LIMIT 1`,
      [assetId, articleId, userId],
    );
    if (!asset) return res.status(404).json({ error: 'Illustration introuvable' });

    await execute('DELETE FROM user_journal_article_assets WHERE id = ? AND user_id = ?', [
      assetId,
      userId,
    ]);
    if (asset.asset_path && !String(asset.asset_path).startsWith('observations/')) {
      deleteFile(asset.asset_path);
    }

    const limits = await getUserJournalLimits();
    const assetCount = await countArticleAssets(articleId);
    return res.json({
      ok: true,
      usage: { assetCount, maxAssets: limits.maxAssets },
    });
  }),
);

router.post(
  '/me/imports',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const resourceType = normalizeResourceType(req.body?.resourceType, [...IMPORT_TYPES]);
    const resourceRef = normalizeResourceRef(req.body?.resourceRef);
    if (!resourceType || !resourceRef) {
      return res.status(400).json({ error: 'Ressource invalide' });
    }
    let title;
    let personal = null;
    if (isPersonalResourceType(resourceType)) {
      // Zone, observation, clé : rien à « apprendre » avant de les garder. L'accès du compte fait
      // foi, et le titre vient toujours du serveur.
      const found = await loadPersonalResources(req, resourceType, [resourceRef], {
        ownOnly: true,
      });
      personal = found.get(resourceRef);
      if (!personal) return res.status(404).json({ error: 'Ressource introuvable' });
      title = normalizeArticleTitle(personal.title);
    } else {
      if (!(await resourceExists(resourceType, resourceRef))) {
        return res.status(404).json({ error: 'Ressource introuvable' });
      }
      if (!(await hasLearnedResource(userId, resourceType, resourceRef))) {
        return res
          .status(403)
          .json({ error: 'Marque d’abord cet élément comme appris pour l’importer' });
      }
      title =
        normalizeArticleTitle(req.body?.title) ||
        (await resolveResourceTitle(resourceType, resourceRef)) ||
        `${resourceType} · ${resourceRef}`;
    }
    await execute(
      `INSERT INTO user_journal_imports (user_id, resource_type, resource_ref, title, created_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE title = VALUES(title)`,
      [userId, resourceType, resourceRef, title],
    );
    const row = await queryOne(
      `SELECT id, resource_type, resource_ref, title, pinned, created_at
         FROM user_journal_imports
        WHERE user_id = ? AND resource_type = ? AND resource_ref = ? LIMIT 1`,
      [userId, resourceType, resourceRef],
    );
    emitObservationsChanged({ reason: 'journal_import_added', userId });
    return res.status(201).json({
      import: {
        id: Number(row.id),
        resourceType: row.resource_type,
        resourceRef: row.resource_ref,
        title: row.title || '',
        available: true,
        mapId: personal?.mapId ?? null,
        pinned: !!row.pinned,
        createdAt: row.created_at,
      },
    });
  }),
);

router.delete(
  '/me/imports/:importId',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const importId = Number(req.params.importId);
    if (!Number.isFinite(importId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const row = await queryOne(
      'SELECT id FROM user_journal_imports WHERE id = ? AND user_id = ? LIMIT 1',
      [importId, userId],
    );
    if (!row) return res.status(404).json({ error: 'Import introuvable' });
    await execute('DELETE FROM user_journal_imports WHERE id = ? AND user_id = ?', [
      importId,
      userId,
    ]);
    emitObservationsChanged({ reason: 'journal_import_deleted', userId });
    return res.json({ ok: true });
  }),
);

router.put(
  '/me/imports/:importId/pin',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const userId = authUserId(req);
    if (!userId) return res.status(403).json({ error: 'Profil utilisateur invalide' });
    const importId = Number(req.params.importId);
    if (!Number.isFinite(importId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const pinned = parsePinned(req, res);
    if (pinned == null) return;

    const affected = await setImportPinned(importId, userId, pinned);
    if (!affected) return res.status(404).json({ error: 'Import introuvable' });
    return res.json({ ok: true, pinned });
  }),
);

router.get(
  '/feed',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    const reader = await journalReaderAuth(req);
    const perms = Array.isArray(reader?.permissions) ? reader.permissions : [];
    const canReadAll = perms.includes('observations.read.all');
    const canReadGroup = perms.includes('observations.read.group');
    if (!canReadAll && !canReadGroup) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    await migrateObservationLogsOnce();
    const { getScopedStudentIds } = require('../lib/groupScope');
    const requestedGroupId = String(req.query?.group_id || '').trim();
    const scope = await getScopedStudentIds(reader, { groupId: requestedGroupId || null });
    if (scope.unauthorizedGroup) return res.status(403).json({ error: 'Groupe hors périmètre' });

    const where = scope.all
      ? ''
      : scope.studentIds.length > 0
        ? `WHERE a.user_id IN (${scope.studentIds.map(() => '?').join(',')})`
        : 'WHERE 1 = 0';
    const rows = await queryAll(
      `SELECT a.id, a.user_id, a.title, a.body_markdown, a.zone_id, a.pinned, a.created_at, a.updated_at,
              z.name AS zone_name, u.first_name, u.last_name
         FROM user_journal_articles a
         LEFT JOIN zones z ON z.id = a.zone_id
         LEFT JOIN users u ON u.id = a.user_id
         ${where}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT 100`,
      scope.all ? [] : scope.studentIds,
    );
    return res.json({
      articles: rows.map((r) => ({
        id: Number(r.id),
        userId: String(r.user_id),
        title: r.title || '',
        bodyMarkdown: r.body_markdown || '',
        zoneId: r.zone_id != null ? String(r.zone_id) : null,
        zoneName: r.zone_name || null,
        pinned: !!r.pinned,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        firstName: r.first_name,
        lastName: r.last_name,
      })),
    });
  }),
);

router.get(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    if (!(await ensureJournalModuleEnabled(res))) return;
    // Identifiants `VARCHAR(64)` (UUID) : `Number()` donnait NaN des deux côtés, et un compte
    // sans permission de lecture se voyait refuser la lecture de son propre carnet.
    const reader = await journalReaderAuth(req);
    if (
      !canReadObservations(reader) &&
      String(reader?.userId || '') !== String(req.params.userId || '')
    ) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const access = reader
      ? await assertCanReadUserJournal(reader, req.params.userId)
      : { ok: false, status: 403, error: 'Accès refusé à ce carnet' };
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    await migrateObservationLogsOnce();
    const targetId = String(req.params.userId);
    const data = await getArticlesForUser(targetId);
    const imports = await getUserJournalImports(targetId, { req });
    const user = await queryOne(
      'SELECT id, first_name, last_name, pseudo, user_type FROM users WHERE id = ? LIMIT 1',
      [targetId],
    );
    return res.json({
      ...data,
      imports,
      user: user
        ? {
            id: String(user.id),
            firstName: user.first_name,
            lastName: user.last_name,
            pseudo: user.pseudo,
            userType: user.user_type,
          }
        : null,
    });
  }),
);

module.exports = router;
