'use strict';

const express = require('express');
const crypto = require('node:crypto');
const { queryOne, queryAll, execute, withTransaction } = require('../../database');
const {
  requireGlAuth,
  requireGlPermission,
  hasGlPermission,
} = require('../../middleware/requireGlAuth');
const { getAbsolutePath, writeBufferToDisk, deleteFile } = require('../../lib/uploads');
const { sendFilePrivateImageOptions } = require('../../lib/httpImageCache');
const { decodeUserContentImageBuffer } = require('../../lib/userContentImages');
const { getGlModulesSettings } = require('../../lib/glSettings');
const { loadJournalCount, voyageurGainFor } = require('../../lib/glVoyageur');
const {
  loadStaffJournalScope,
  journalClassWhere,
  canReadPlayerJournal,
} = require('../../lib/glJournalAccess');
const {
  getArticlesForPlayer,
  getJournalFeed,
  mapAsset,
  getArticleDto,
  getArticleOwned,
  validateArticleBody,
  mondeDuNouvelArticle,
  normalizeArticleTitle,
  countArticleAssets,
  getPlayerJournalLimits,
  playerJournalUploadPrefix,
  getPlayerJournalImports,
  getPlayerJournalImportRefs,
  setArticlePinned,
  setImportPinned,
  resolveJournalEmbedCards,
  searchJournalEmbeds,
  hasLearnedResource,
} = require('../../lib/glPlayerJournal');
const { parseArticleId, parsePinned } = require('../../lib/shared/journalCore');
const {
  normalizeResourceType,
  normalizeResourceRef,
  GL_RESOURCE_TYPES,
} = require('../../lib/shared/resourceQuestionGatingCore');
const {
  isLearnableResourceType,
  resourceExists,
  resolveResourceTitle,
} = require('../../lib/glLearnableResources');
const asyncHandler = require('../../lib/asyncHandler');

const router = express.Router();

async function ensurePlayerJournalModuleEnabled(res) {
  const modules = await getGlModulesSettings();
  if (modules.playerJournalEnabled !== true) {
    res.status(503).json({ error: '« Mon journal » est fermé pour le moment.' });
    return false;
  }
  return true;
}

function requireGlPlayer(req, res) {
  if (req.glAuth?.userType !== 'gl_player') {
    res.status(403).json({ error: 'Réservé aux joueurs GL' });
    return false;
  }
  return true;
}

/**
 * « +1 regard du loin » de « Mon journal » (décision du 24/11/2026 à 13 h 53) : si le compte du
 * journal (règle existante, `loadJournalCount`) a monté entre avant et après l'écriture, la
 * réponse porte `voyageurGain` ; sinon rien. `voyageurGainFor` rend null module éteint.
 */
async function journalGain(req, playerId, countBefore) {
  const countAfter = await loadJournalCount({ queryAll }, playerId);
  if (countAfter <= countBefore) return {};
  const voyageurGain = await voyageurGainFor(req.glAuth, ['journal']);
  return voyageurGain ? { voyageurGain } : {};
}

router.use(requireGlAuth);

/**
 * Prise de contrôle d'un joueur par un membre du personnel : son journal ne s'ouvre que si ce
 * prof peut le lire (`lib/glJournalAccess.js`). Posé sur les routes qui rendent du texte
 * (`PUT` compris : il renvoie l'article enregistré) ; le reste du jeu n'est pas concerné.
 */
const requireReadableJournal = asyncHandler(async (req, res, next) => {
  if (!req.glAuth.impersonating || (await canReadPlayerJournal(req.glAuth, req.glAuth.userId))) {
    return next();
  }
  return res.status(403).json({
    error: 'Tu ne peux pas lire ce journal : ce joueur n’est pas dans une de tes classes.',
    code: 'JOURNAL_OUT_OF_SCOPE',
  });
});
router.use('/me/articles', requireReadableJournal);

// Image d'un article : le joueur propriétaire, ou le prof dont le périmètre couvre ce journal.
router.get(
  '/assets/:assetId/file',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    const assetId = Number(req.params.assetId);
    if (!Number.isFinite(assetId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const asset = await queryOne(
      'SELECT player_id, asset_path FROM gl_player_journal_article_assets WHERE id = ? LIMIT 1',
      [assetId],
    );
    const isPlayer = req.glAuth.userType === 'gl_player';
    const readable =
      !!asset?.asset_path &&
      (isPlayer || hasGlPermission(req.glAuth, 'gl.players.manage')) &&
      (await canReadPlayerJournal(req.glAuth, asset.player_id));
    if (!readable) return res.status(404).json({ error: 'Illustration introuvable' });
    res.sendFile(getAbsolutePath(asset.asset_path), sendFilePrivateImageOptions(), (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'Fichier introuvable' });
    });
  }),
);

// Liste des articles du carnet du joueur courant.
router.get(
  '/me',
  requireReadableJournal,
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const data = await getArticlesForPlayer(req.glAuth.userId);
    const imports = await getPlayerJournalImports(req.glAuth.userId);
    return res.json({ ...data, imports });
  }),
);

// Références légères des éléments déjà importés (type + ref), pour l'état « déjà
// dans mon journal » des boutons d'import sur les pages d'éléments. Volontairement
// séparé de /me (qui charge tout le carnet) pour rester peu coûteux.
router.get(
  '/me/imports/refs',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const refs = await getPlayerJournalImportRefs(req.glAuth.userId);
    return res.json({ refs });
  }),
);

/** Joueur qui lit (même emprunté par un prof) : ses mondes atteints seulement ; `null` : prof. */
const joueurLecteur = (req) =>
  req.glAuth.userType === 'gl_admin' ? null : Number(req.glAuth.userId) || 0;

// Résolution batch des titres + cartes enrichies des encarts `gl-journal-embed`,
// pour l'affichage hydraté (le corps stocke seulement type + ref). Accessible aux
// joueurs comme au MJ (lecture des carnets), en lecture seule.
router.post(
  '/embeds/resolve',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    const raw = Array.isArray(req.body?.embeds) ? req.body.embeds.slice(0, 200) : [];
    const { titles, cards } = await resolveJournalEmbedCards(raw, joueurLecteur(req));
    return res.json({ titles, cards });
  }),
);

router.get(
  '/embeds/search',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    const type = String(req.query?.type || '').trim();
    const q = String(req.query?.q || '').trim();
    const results = await searchJournalEmbeds(type, q, 20, joueurLecteur(req));
    return res.json({ results });
  }),
);

/** Clé d'idempotence d'un article (`client_uuid`) : format court et opaque, tiré par le client. */
const ARTICLE_CLIENT_UUID_RE = /^[A-Za-z0-9-]{8,64}$/;

/** Article déjà enregistré par ce joueur avec cette clé (renvoi d'une écriture hors ligne). */
async function findArticleIdByClientUuid(playerId, clientUuid) {
  const row = await queryOne(
    'SELECT id FROM gl_player_journal_articles WHERE player_id = ? AND client_uuid = ? LIMIT 1',
    [playerId, clientUuid],
  );
  return row ? Number(row.id) : null;
}

// Création d'un nouvel article (titre optionnel, corps éventuellement vide → « média seul »).
// `client_uuid` (facultatif) : un article renvoyé avec la même clé n'est créé qu'une fois ;
// la réponse du renvoi porte `replayed: true` et ne redonne pas de « +1 ».
// `chapterId` (facultatif, brouillon écrit sans réseau) : monde connu au moment de l'écriture.
router.post(
  '/me/articles',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const rawClientUuid = req.body?.client_uuid;
    let clientUuid = null;
    if (rawClientUuid != null && rawClientUuid !== '') {
      if (typeof rawClientUuid !== 'string' || !ARTICLE_CLIENT_UUID_RE.test(rawClientUuid)) {
        return res.status(400).json({ error: 'client_uuid invalide' });
      }
      clientUuid = rawClientUuid;
      const existingId = await findArticleIdByClientUuid(playerId, clientUuid);
      if (existingId != null) {
        return res.json({ article: await getArticleDto(existingId), replayed: true });
      }
    }
    const title = normalizeArticleTitle(req.body?.title);
    const bodyMarkdown = req.body?.bodyMarkdown != null ? String(req.body.bodyMarkdown) : '';
    // Un brouillon écrit sans réseau peut citer un élément supprimé entre-temps : il part quand même.
    const validation = await validateArticleBody(bodyMarkdown, playerId, {
      tolerateMissingEmbeds: clientUuid != null,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const chapterId = await mondeDuNouvelArticle(
      playerId,
      clientUuid ? req.body.chapterId : undefined,
    );

    const countBefore = await loadJournalCount({ queryAll }, playerId);
    let result;
    try {
      result = await execute(
        `INSERT INTO gl_player_journal_articles
           (player_id, title, body_markdown, client_uuid, chapter_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [playerId, title, validation.bodyMarkdown, clientUuid, chapterId],
      );
    } catch (err) {
      // Deux envois simultanés de la même clé : l'index unique a tranché, le second rejoue.
      const existingId =
        err?.code === 'ER_DUP_ENTRY' && clientUuid
          ? await findArticleIdByClientUuid(playerId, clientUuid)
          : null;
      if (existingId == null) throw err;
      return res.json({ article: await getArticleDto(existingId), replayed: true });
    }
    // Audit GL §4.6 — le contrat renvoie createdAt/updatedAt générés en BDD :
    // getArticleDto(insertId) est déjà le SELECT ciblé par id requis (la sérialisation
    // centralisée dans lib/glPlayerJournal.js garantit un DTO identique à l'octet près).
    const article = await getArticleDto(result.insertId);
    return res.status(201).json({ article, ...(await journalGain(req, playerId, countBefore)) });
  }),
);

// Mise à jour d'un article (titre + corps). Met à jour updated_at.
router.put(
  '/me/articles/:articleId',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, playerId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const title = Object.prototype.hasOwnProperty.call(req.body || {}, 'title')
      ? normalizeArticleTitle(req.body.title)
      : owned.title;
    // Champ absent = texte inchangé (comme `title`), à l'image du carnet ForêtMap
    // (`routes/user-journal.js`) : un `PUT` partiel ne doit pas effacer l'article.
    const bodyMarkdown =
      req.body?.bodyMarkdown != null
        ? String(req.body.bodyMarkdown)
        : owned.body_markdown != null
          ? String(owned.body_markdown)
          : '';
    const validation = await validateArticleBody(bodyMarkdown, playerId, {
      previousBody: owned.body_markdown,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });

    const countBefore = await loadJournalCount({ queryAll }, playerId);
    await execute(
      `UPDATE gl_player_journal_articles
          SET title = ?, body_markdown = ?, updated_at = NOW()
        WHERE id = ? AND player_id = ?`,
      [title, validation.bodyMarkdown, articleId, playerId],
    );
    const article = await getArticleDto(articleId);
    return res.json({ article, ...(await journalGain(req, playerId, countBefore)) });
  }),
);

// Épinglage / désépinglage d'un article (propriétaire uniquement).
router.put(
  '/me/articles/:articleId/pin',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;
    const pinned = parsePinned(req, res);
    if (pinned == null) return;

    const affected = await setArticlePinned(articleId, playerId, pinned);
    if (!affected) return res.status(404).json({ error: 'Article introuvable' });
    return res.json({ ok: true, pinned });
  }),
);

// Suppression d'un article (et de ses médias sur disque).
router.delete(
  '/me/articles/:articleId',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, playerId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const assets = await queryAll(
      'SELECT asset_path FROM gl_player_journal_article_assets WHERE article_id = ?',
      [articleId],
    );
    // La suppression de l'article cascade sur les lignes d'assets ; on retire ensuite les fichiers.
    await execute('DELETE FROM gl_player_journal_articles WHERE id = ? AND player_id = ?', [
      articleId,
      playerId,
    ]);
    for (const asset of assets) {
      if (asset.asset_path) deleteFile(asset.asset_path);
    }
    return res.json({ ok: true });
  }),
);

// Ajout d'une illustration à un article.
router.post(
  '/me/articles/:articleId/assets',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;

    const owned = await getArticleOwned(articleId, playerId);
    if (!owned) return res.status(404).json({ error: 'Article introuvable' });

    const limits = await getPlayerJournalLimits();
    const current = await countArticleAssets(articleId);
    // maxAssets = 0 → illimité : aucun plafond d'illustrations n'est appliqué.
    if (limits.maxAssets > 0 && current >= limits.maxAssets) {
      return res.status(400).json({
        error: `Nombre maximum d’illustrations atteint (${limits.maxAssets})`,
      });
    }

    const decoded = decodeUserContentImageBuffer(req.body?.imageData);
    if (decoded.error) return res.status(400).json({ error: decoded.error });

    const prefix = playerJournalUploadPrefix(playerId);
    // Suffixe aléatoire (jumeau du correctif ForêtMap) : deux envois simultanés lisaient le même
    // `current` et pouvaient, dans la même milliseconde, viser le même fichier (l'un écrasait
    // l'autre, et supprimer une illustration effaçait l'image de l'autre ligne).
    const rel = `${prefix}/${articleId}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${decoded.ext}`;
    await writeBufferToDisk(rel, decoded.buffer);

    const mimeType = decoded.ext === 'jpg' ? 'image/jpeg' : `image/${decoded.ext}`;
    // Jumeau de T10 (audit du 19/11/2026, corrigé côté ForêtMap) : le plafond était compté hors
    // verrou — des envois simultanés le dépassaient. Décompte décisif et insertion sous verrou de
    // l'article parent (`SELECT … FOR UPDATE`), qui sérialise les ajouts d'un même article ;
    // le fichier écrit est retiré si l'insertion n'a pas lieu.
    let outcome;
    try {
      outcome = await withTransaction(async (tx) => {
        const parent = await tx.queryOne(
          'SELECT id FROM gl_player_journal_articles WHERE id = ? AND player_id = ? FOR UPDATE',
          [articleId, playerId],
        );
        if (!parent) return { notFound: true };
        const countRow = await tx.queryOne(
          'SELECT COUNT(*) AS n FROM gl_player_journal_article_assets WHERE article_id = ?',
          [articleId],
        );
        const lockedCount = Number(countRow?.n) || 0;
        if (limits.maxAssets > 0 && lockedCount >= limits.maxAssets) return { limit: true };
        const inserted = await tx.execute(
          `INSERT INTO gl_player_journal_article_assets (article_id, player_id, asset_path, mime_type, byte_size, created_at)
           VALUES (?, ?, ?, ?, ?, NOW())`,
          [articleId, playerId, rel, mimeType, decoded.buffer.length],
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
      'SELECT id, mime_type, byte_size, created_at FROM gl_player_journal_article_assets WHERE id = ? LIMIT 1',
      [outcome.insertId],
    );
    return res.status(201).json({
      asset: mapAsset(asset),
      usage: {
        assetCount: outcome.assetCount,
        maxAssets: limits.maxAssets,
      },
    });
  }),
);

// Suppression d'une illustration d'un article.
router.delete(
  '/me/articles/:articleId/assets/:assetId',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const articleId = parseArticleId(req, res);
    if (articleId == null) return;
    const assetId = Number(req.params.assetId);
    if (!Number.isFinite(assetId)) return res.status(400).json({ error: 'Identifiant invalide' });

    const asset = await queryOne(
      `SELECT id, asset_path FROM gl_player_journal_article_assets
        WHERE id = ? AND article_id = ? AND player_id = ? LIMIT 1`,
      [assetId, articleId, playerId],
    );
    if (!asset) return res.status(404).json({ error: 'Illustration introuvable' });

    await execute('DELETE FROM gl_player_journal_article_assets WHERE id = ? AND player_id = ?', [
      assetId,
      playerId,
    ]);
    if (asset.asset_path) deleteFile(asset.asset_path);

    const limits = await getPlayerJournalLimits();
    const assetCount = await countArticleAssets(articleId);
    return res.json({
      ok: true,
      usage: { assetCount, maxAssets: limits.maxAssets },
    });
  }),
);

// Import d'un élément du site (appris au préalable) dans le carnet.
router.post(
  '/me/imports',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const resourceType = normalizeResourceType(req.body?.resourceType, GL_RESOURCE_TYPES);
    const resourceRef = normalizeResourceRef(req.body?.resourceRef);
    if (!resourceType || !resourceRef || !isLearnableResourceType(resourceType)) {
      return res.status(400).json({ error: 'Ressource invalide' });
    }
    const db = { queryOne, queryAll };
    if (!(await resourceExists(db, resourceType, resourceRef, { glAuth: req.glAuth }))) {
      return res.status(404).json({ error: 'Ressource introuvable' });
    }
    if (!(await hasLearnedResource(playerId, resourceType, resourceRef))) {
      return res
        .status(403)
        .json({ error: 'Marque d’abord cet élément comme appris pour l’importer' });
    }
    const clientTitle = normalizeArticleTitle(req.body?.title);
    const title =
      clientTitle ||
      (await resolveResourceTitle(db, resourceType, resourceRef)) ||
      `${resourceType} · ${resourceRef}`;
    await execute(
      `INSERT INTO gl_player_journal_imports (player_id, resource_type, resource_ref, title, created_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE title = VALUES(title)`,
      [playerId, resourceType, resourceRef, title],
    );
    const row = await queryOne(
      `SELECT id, resource_type, resource_ref, title, created_at
         FROM gl_player_journal_imports
        WHERE player_id = ? AND resource_type = ? AND resource_ref = ? LIMIT 1`,
      [playerId, resourceType, resourceRef],
    );
    return res.status(201).json({
      import: {
        id: Number(row.id),
        resourceType: row.resource_type,
        resourceRef: row.resource_ref,
        title: row.title || '',
        createdAt: row.created_at,
      },
    });
  }),
);

// Retrait d'un élément importé du carnet.
router.delete(
  '/me/imports/:importId',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const importId = Number(req.params.importId);
    if (!Number.isFinite(importId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const row = await queryOne(
      'SELECT id FROM gl_player_journal_imports WHERE id = ? AND player_id = ? LIMIT 1',
      [importId, playerId],
    );
    if (!row) return res.status(404).json({ error: 'Import introuvable' });
    await execute('DELETE FROM gl_player_journal_imports WHERE id = ? AND player_id = ?', [
      importId,
      playerId,
    ]);
    return res.json({ ok: true });
  }),
);

// Épinglage / désépinglage d'un import (propriétaire uniquement).
router.put(
  '/me/imports/:importId/pin',
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    if (!requireGlPlayer(req, res)) return;
    const playerId = Number(req.glAuth.userId);
    const importId = Number(req.params.importId);
    if (!Number.isFinite(importId)) return res.status(400).json({ error: 'Identifiant invalide' });
    const pinned = parsePinned(req, res);
    if (pinned == null) return;

    const affected = await setImportPinned(importId, playerId, pinned);
    if (!affected) return res.status(404).json({ error: 'Import introuvable' });
    return res.json({ ok: true, pinned });
  }),
);

// Vue d'ensemble du prof : les 100 derniers articles des classes dont il peut lire les journaux.
router.get(
  '/feed',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    const requested = String(req.query?.class_id || '').trim();
    const classId = requested ? Number(requested) : null;
    if (requested && !Number.isInteger(classId)) {
      return res.status(400).json({ error: 'Identifiant de classe invalide' });
    }
    const where = journalClassWhere(await loadStaffJournalScope(req.glAuth));
    const classes = await queryAll(
      `SELECT c.id, c.name FROM gl_classes c
        WHERE c.is_active = 1 AND ${where.sql}
        ORDER BY c.name ASC, c.id ASC`,
      where.params,
    );
    if (classId != null && !classes.some((c) => Number(c.id) === classId)) {
      return res.status(403).json({ error: 'Classe hors périmètre' });
    }
    return res.json({
      articles: await getJournalFeed(where, classId),
      classes: classes.map((c) => ({ id: Number(c.id), name: c.name })),
    });
  }),
);

// Lecture (prof) des articles du journal d'un joueur de son périmètre.
router.get(
  '/players/:playerId',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    if (!(await ensurePlayerJournalModuleEnabled(res))) return;
    const targetId = Number(req.params.playerId);
    if (!Number.isFinite(targetId))
      return res.status(400).json({ error: 'Identifiant joueur invalide' });
    if (!(await canReadPlayerJournal(req.glAuth, targetId))) {
      return res.status(404).json({ error: 'Joueur introuvable' });
    }
    const data = await getArticlesForPlayer(targetId);
    const imports = await getPlayerJournalImports(targetId);
    const player = await queryOne(
      'SELECT id, pseudo, first_name, last_name FROM gl_players WHERE id = ? LIMIT 1',
      [targetId],
    );
    return res.json({
      ...data,
      imports,
      player: player
        ? {
            id: Number(player.id),
            pseudo: player.pseudo,
            firstName: player.first_name,
            lastName: player.last_name,
          }
        : null,
    });
  }),
);

module.exports = router;
