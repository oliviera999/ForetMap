'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const { queryOne, queryAll, execute, withTransaction } = require('../../database');
const {
  requireGlAuth,
  requireGlAuthOrProjection,
  requireGlPermission,
  authenticateGl,
  isGlGuest,
} = require('../../middleware/requireGlAuth');
const {
  getGlMascotCatalogParts,
  getGlUnifiedMascotById,
} = require('../../lib/glUnifiedMascotCatalog');
const { validateGlMascotPack } = require('../../lib/gl-pack/mascotPack');
const {
  assertUploadSize,
  writeBufferToDisk,
  deleteFile,
  deleteDirectory,
  getAbsolutePath,
} = require('../../lib/uploads');
const {
  readMascotPackArchiveBuffer,
  parseMascotPackZipBuffer,
  buildMascotPackZipBuffer,
  buildGlExportArchive,
  analyzeGlArchive,
  glArchiveAssetMimeType,
  sortGlArchiveAssets,
  rewriteGlPayloadForServerImport,
  slugifyArchiveFilename,
} = require('../../lib/mascotPackArchive');
const {
  contentLibraryUploadMiddleware,
  readAnalyzeUploadPayload,
} = require('../../lib/contentLibraryUpload');

const router = express.Router();

function sanitizeFilename(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 0 ? cleaned : null;
}

const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');

// O7 — query friction-free (coercition permissive, jamais de 400) :
// `gameId` reproduit l'ancien `Number(raw)` gardé par `Number.isFinite(gameId) && gameId > 0`
// (sinon : pas de chargement des assignations) ;
// `chapterId` reproduit l'ancien `raw != null ? Number(raw) : null` + branche `Number.isFinite`.
const glMascotsCatalogQuerySchema = z.object({
  gameId: z.preprocess(
    (v) => (v == null ? null : Number(v)),
    z.number().finite().positive().nullable().catch(null),
  ),
});
const glMascotsChapterQuerySchema = z.object({
  chapterId: z.preprocess(
    (v) => (v == null ? null : Number(v)),
    z.number().finite().nullable().catch(null),
  ),
});

/** Un fichier trop lourd répond 413 avec la limite, au lieu d'une erreur 500. */
function exposeUploadTooLarge(err) {
  if (err?.code === 'UPLOAD_TOO_LARGE') {
    err.status = 413;
    err.expose = true;
  }
  return err;
}

/**
 * Fichier de mascotte envoyé en base64 : même contrôle que l'import d'archive (extension et
 * signature d'image, ou animation Rive). Le type est déduit du contenu ; celui qu'annonce le
 * client n'est pas repris, car le fichier est servi publiquement sous `/uploads`.
 * @returns {{ buffer: Buffer, mimeType: string } | { error: string }}
 */
function decodeGlMascotAsset(filename, dataBase64) {
  const raw = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
  const buffer = Buffer.from(raw, 'base64');
  try {
    assertUploadSize(buffer.length);
  } catch (err) {
    throw exposeUploadTooLarge(err);
  }
  const mimeType = glArchiveAssetMimeType(filename, buffer);
  if (!mimeType) {
    return { error: 'Fichier refusé (PNG, JPEG, WebP, GIF ou Rive attendu)' };
  }
  return { buffer, mimeType };
}

function toAssetUrl(relativePath) {
  return `/uploads/${String(relativePath).replace(/\\/g, '/')}`;
}

/**
 * Remplace les fichiers d'un pack par ceux d'une archive. Seuls une vraie image ou un fichier
 * Rive sont posés (`sortGlArchiveAssets`), par `writeBufferToDisk` (signature, taille,
 * métadonnées retirées) comme pour la Visite (audit shared du 20/12/2026, B15).
 *
 * Tout est d'abord écrit dans un dossier d'attente : ces fichiers sont servis publiquement sous
 * `/uploads`, et une image refusée (422, échec fermé — RG7, audit RGPD du 30/09/2026) ou trop
 * lourde (413) ne doit pas laisser un pack à moitié remplacé.
 */
async function replaceGlPackAssetsFromArchive(packId, assetsMap) {
  const { accepted } = sortGlArchiveAssets(assetsMap);
  const folder = `gl-mascot-packs/${packId}`;
  const stagingFolder = `gl-mascot-packs/import-${crypto.randomUUID()}`;
  const filenameToUploadUrl = new Map();
  try {
    const staged = [];
    for (const { filename, buffer, mimeType } of accepted) {
      const hashedPrefix = crypto.createHash('sha1').update(filename).digest('hex').slice(0, 12);
      const diskFilename = `${hashedPrefix}-${filename}`;
      await writeBufferToDisk(`${stagingFolder}/${diskFilename}`, buffer);
      staged.push({ filename, mimeType, diskFilename });
    }
    const existing = await queryAll(
      'SELECT asset_path FROM gl_mascot_pack_assets WHERE pack_id = ?',
      [packId],
    );
    await execute('DELETE FROM gl_mascot_pack_assets WHERE pack_id = ?', [packId]);
    for (const row of existing) {
      if (row?.asset_path) deleteFile(row.asset_path);
    }
    await fs.promises.mkdir(getAbsolutePath(folder), { recursive: true });
    for (const { filename, mimeType, diskFilename } of staged) {
      const relativePath = `${folder}/${diskFilename}`;
      await fs.promises.rename(
        getAbsolutePath(`${stagingFolder}/${diskFilename}`),
        getAbsolutePath(relativePath),
      );
      filenameToUploadUrl.set(filename, toAssetUrl(relativePath));
      await execute(
        `INSERT INTO gl_mascot_pack_assets (pack_id, filename, mime_type, asset_path, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
        [packId, filename, mimeType, relativePath],
      );
    }
  } catch (err) {
    throw exposeUploadTooLarge(err);
  } finally {
    deleteDirectory(stagingFolder);
  }
  return filenameToUploadUrl;
}

/**
 * GET /api/gl/mascots — catalogue (auth GL requise, joueur ou MJ). `mascots` : les packs où l'on
 * choisit une mascotte, sans le pack de l'oiseau témoin (`gameplay.oiseau_temoin_pack_id`) ;
 * `temoin` : l'entrée de ce pack, servie pour que l'oiseau s'anime (ou `null`).
 */
router.get(
  '/',
  requireGlAuth,
  validate({ query: glMascotsCatalogQuerySchema }),
  asyncHandler(async (req, res) => {
    const { choix: catalog, temoin } = await getGlMascotCatalogParts();
    let assignments = [];
    const gameId = req.validatedQuery?.gameId;
    if (gameId != null) {
      assignments = await queryAll(
        `SELECT team_id, mascot_id
         FROM gl_mascot_assignments
        WHERE game_id = ?`,
        [gameId],
      );
    }
    return res.json({ mascots: catalog, assignments, temoin });
  }),
);

/**
 * GET /api/gl/mascots/temoin — le seul pack de l'oiseau témoin (lot ecrans-10), pour qu'il
 * s'anime aussi sur une tablette d'équipe et au tableau, qui ne lisent pas le catalogue de
 * choix. `{ temoin }` : l'entrée du pack désigné par `gameplay.oiseau_temoin_pack_id`, ou
 * `null`. Ouvert à un compte, à une session d'équipe et à un jeton de projection.
 */
router.get(
  '/temoin',
  requireGlAuthOrProjection,
  asyncHandler(async (_req, res) => {
    const { temoin } = await getGlMascotCatalogParts();
    return res.json({ temoin });
  }),
);

/**
 * Le catalogue de rendu s'ouvre aussi à l'invité de la découverte (vitrine « Découvrir sans
 * compte », sans tablette ni projection) : la vitrine montre une figurine animée, comme une
 * vraie table, et plus l'avatar de repli. Il y passe par `gl.read`, la permission de lecture du
 * rôle invité ; tout autre jeton suit `requireGlAuthOrProjection`, inchangé.
 */
async function requireGlAffichage(req, res, next) {
  let result;
  try {
    result = await authenticateGl(req);
  } catch (err) {
    return next(err);
  }
  const glAuth = result?.ok ? result.glAuth : null;
  if (glAuth && isGlGuest(glAuth) && !glAuth.teamSession && !glAuth.projection) {
    return requireGlPermission('gl.read')(req, res, next);
  }
  return requireGlAuthOrProjection(req, res, next);
}

/**
 * GET /api/gl/mascots/affichage — catalogue **de rendu** pour les écrans qui affichent les
 * mascottes sans en choisir (tablette d'équipe, projection, vitrine de découverte) :
 * `{ mascots, temoin }`, où `mascots` = les packs publiés sans celui de l'oiseau témoin et
 * `temoin` = l'entrée de ce pack (ou `null`). Aucune donnée d'élève, aucune assignation : les
 * images des packs publiés sont déjà servies publiquement sous `/uploads`. Ouvert à un compte,
 * à une session d'équipe, à un jeton de projection et à l'invité de la découverte.
 * `GET /api/gl/mascots/temoin` reste servie.
 */
router.get(
  '/affichage',
  requireGlAffichage,
  asyncHandler(async (_req, res) => {
    const { choix, temoin } = await getGlMascotCatalogParts();
    return res.json({ mascots: choix, temoin });
  }),
);

/**
 * POST /api/gl/mascots/assign — assigne une mascotte à une équipe.
 *
 * Transactionnel : applique la même `mascot_id` sur `gl_teams` et insère/
 * met à jour la ligne `gl_mascot_assignments` (clé unique `(game_id, team_id)`).
 * Refuse `409` si la mascotte est déjà utilisée par une autre équipe de la
 * même partie.
 */
router.post(
  '/assign',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = Number(req.body?.gameId);
    const teamId = Number(req.body?.teamId);
    const mascotId = String(req.body?.mascotId || '').trim();
    if (!Number.isFinite(gameId) || gameId <= 0) {
      return res.status(400).json({ error: 'gameId invalide' });
    }
    if (!Number.isFinite(teamId) || teamId <= 0) {
      return res.status(400).json({ error: 'teamId invalide' });
    }
    if (!mascotId) {
      return res.status(400).json({ error: 'mascotId requis' });
    }
    const mascot = await getGlUnifiedMascotById(mascotId);
    if (!mascot) {
      return res.status(404).json({ error: 'Mascotte inconnue dans le catalogue GL/ForetMap' });
    }
    const team = await queryOne('SELECT id, game_id FROM gl_teams WHERE id = ? LIMIT 1', [teamId]);
    if (!team) return res.status(404).json({ error: 'Équipe introuvable' });
    if (Number(team.game_id) !== gameId) {
      return res.status(400).json({ error: "team_id n'appartient pas à la partie spécifiée" });
    }

    const collision = await queryOne(
      `SELECT team_id
       FROM gl_mascot_assignments
      WHERE game_id = ? AND mascot_id = ? AND team_id <> ?
      LIMIT 1`,
      [gameId, mascotId, teamId],
    );
    if (collision) {
      return res
        .status(409)
        .json({ error: 'Mascotte déjà utilisée par une autre équipe de cette partie' });
    }

    await withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO gl_mascot_assignments (game_id, team_id, mascot_id, created_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE mascot_id = VALUES(mascot_id), created_at = VALUES(created_at)`,
        [gameId, teamId, mascotId],
      );
      await tx.execute('UPDATE gl_teams SET mascot_id = ?, updated_at = NOW() WHERE id = ?', [
        mascotId,
        teamId,
      ]);
    });

    const row = await queryOne(
      `SELECT game_id, team_id, mascot_id, created_at
       FROM gl_mascot_assignments
      WHERE game_id = ? AND team_id = ?
      LIMIT 1`,
      [gameId, teamId],
    );
    return res.status(200).json({ assignment: row, mascot });
  }),
);

router.get(
  '/packs',
  requireGlPermission('gl.content.manage'),
  validate({ query: glMascotsChapterQuerySchema }),
  asyncHandler(async (req, res) => {
    const chapterId = req.validatedQuery?.chapterId;
    const rows = Number.isFinite(chapterId)
      ? await queryAll(
          `SELECT id, chapter_id, name, version, payload_json, updated_at
         FROM gl_mascot_packs
        WHERE chapter_id = ?
        ORDER BY updated_at DESC, id DESC`,
          [chapterId],
        )
      : await queryAll(
          `SELECT id, chapter_id, name, version, payload_json, updated_at
         FROM gl_mascot_packs
        ORDER BY updated_at DESC, id DESC`,
        );
    const packs = rows.map((row) => {
      let payload = {};
      try {
        payload = row.payload_json ? JSON.parse(row.payload_json) : {};
      } catch (_) {
        payload = {};
      }
      return {
        id: Number(row.id),
        chapter_id: row.chapter_id == null ? null : Number(row.chapter_id),
        name: row.name,
        version: row.version,
        payload,
        updated_at: row.updated_at,
      };
    });
    return res.json({ packs });
  }),
);

router.post(
  '/packs',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const name = normalizeOptionalString(req.body?.name);
    const version = normalizeOptionalString(req.body?.version) || '1.0';
    const chapterId = req.body?.chapterId == null ? null : Number(req.body.chapterId);
    const payload = req.body?.payload ?? {};
    if (!name) return res.status(400).json({ error: 'Nom de pack requis' });
    const parsed = validateGlMascotPack(payload);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Pack invalide', details: parsed.error.issues || [] });
    }
    if (chapterId != null && !Number.isFinite(chapterId)) {
      return res.status(400).json({ error: 'chapterId invalide' });
    }
    const result = await execute(
      `INSERT INTO gl_mascot_packs (chapter_id, name, version, payload_json, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [chapterId, name, version, JSON.stringify(parsed.data), req.glAuth.userId],
    );
    const insertId = Number(result?.insertId);
    if (!Number.isFinite(insertId) || insertId <= 0) {
      return res.status(500).json({ error: 'Création pack impossible' });
    }
    // Audit GL §4.6 — réponse construite depuis insertId + paramètres (plus de relecture du
    // payload_json complet, potentiellement volumineux). Seul `updated_at`, généré en BDD,
    // impose encore un SELECT ciblé par id. `payload` passe par le même aller-retour JSON
    // que l'ancienne relecture pour rester identique à l'octet près.
    const created = await queryOne('SELECT updated_at FROM gl_mascot_packs WHERE id = ? LIMIT 1', [
      insertId,
    ]);
    return res.status(201).json({
      pack: {
        id: insertId,
        chapter_id: chapterId == null ? null : Number(chapterId),
        name,
        version,
        payload: JSON.parse(JSON.stringify(parsed.data)),
        updated_at: created?.updated_at ?? null,
      },
    });
  }),
);

router.put(
  '/packs/:id',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne('SELECT id FROM gl_mascot_packs WHERE id = ? LIMIT 1', [id]);
    if (!existing) return res.status(404).json({ error: 'Pack introuvable' });
    const name = normalizeOptionalString(req.body?.name);
    const version = normalizeOptionalString(req.body?.version);
    // C10 (audit 30/11) : `chapterId` présent s'écrit, même vide (vide ou `null` → `NULL`,
    // pack détaché du chapitre) ; absent, il reste inchangé.
    const hasChapter =
      req.body != null &&
      typeof req.body === 'object' &&
      Object.prototype.hasOwnProperty.call(req.body, 'chapterId');
    const rawChapter = hasChapter ? req.body.chapterId : null;
    const chapterId = rawChapter == null || rawChapter === '' ? null : Number(rawChapter);
    let parsedPayload = null;
    if (req.body?.payload != null) {
      const parsed = validateGlMascotPack(req.body.payload);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Pack invalide', details: parsed.error.issues || [] });
      }
      parsedPayload = parsed.data;
    }
    if (chapterId != null && !Number.isFinite(chapterId)) {
      return res.status(400).json({ error: 'chapterId invalide' });
    }
    await execute(
      `UPDATE gl_mascot_packs
        SET chapter_id = ${hasChapter ? '?' : 'chapter_id'},
            name = COALESCE(?, name),
            version = COALESCE(?, version),
            payload_json = COALESCE(?, payload_json),
            updated_at = NOW()
      WHERE id = ?`,
      [
        ...(hasChapter ? [chapterId] : []),
        name,
        version,
        parsedPayload == null ? null : JSON.stringify(parsedPayload),
        id,
      ],
    );
    const updated = await queryOne(
      'SELECT id, chapter_id, name, version, payload_json, updated_at FROM gl_mascot_packs WHERE id = ? LIMIT 1',
      [id],
    );
    return res.json({
      pack: {
        id: Number(updated.id),
        chapter_id: updated.chapter_id == null ? null : Number(updated.chapter_id),
        name: updated.name,
        version: updated.version,
        payload: JSON.parse(updated.payload_json),
        updated_at: updated.updated_at,
      },
    });
  }),
);

router.delete(
  '/packs/:id',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const assets = await queryAll(
      'SELECT asset_path FROM gl_mascot_pack_assets WHERE pack_id = ?',
      [id],
    );
    await execute('DELETE FROM gl_mascot_packs WHERE id = ?', [id]);
    for (const asset of assets) {
      if (asset?.asset_path) deleteFile(asset.asset_path);
    }
    return res.json({ ok: true });
  }),
);

router.get(
  '/packs/:id/export.zip',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const row = await queryOne(
      'SELECT id, chapter_id, name, version, payload_json FROM gl_mascot_packs WHERE id = ? LIMIT 1',
      [id],
    );
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    let payload = {};
    try {
      payload = row.payload_json ? JSON.parse(row.payload_json) : {};
    } catch (_) {
      payload = {};
    }
    const built = buildGlExportArchive({ packRow: row, payload });
    const zipBuffer = buildMascotPackZipBuffer({
      manifest: built.manifest,
      pack: built.pack,
      assetFiles: built.assetFiles,
    });
    const filename = `gl-mascot-pack-${slugifyArchiveFilename(row.name)}-${id}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(zipBuffer);
  }),
);

router.post(
  '/packs/import/analyze',
  requireGlPermission('gl.content.manage'),
  contentLibraryUploadMiddleware,
  asyncHandler(async (req, res) => {
    let buffer = readMascotPackArchiveBuffer(req);
    if (!buffer) {
      const payload = readAnalyzeUploadPayload(req);
      if (payload.archive?.buffer) buffer = payload.archive.buffer;
    }
    if (!buffer) return res.status(400).json({ error: 'Archive ZIP requise' });
    const parsed = parseMascotPackZipBuffer(buffer);
    if (parsed.manifest.variant !== 'gl') {
      return res.status(400).json({ error: 'Archive visite — importez depuis le studio visite' });
    }
    const validated = validateGlMascotPack(parsed.pack);
    const analysis = analyzeGlArchive(parsed);
    if (!validated.success) {
      return res.json({
        ...analysis,
        ok: false,
        validationError: validated.error?.issues || [],
      });
    }
    return res.json(analysis);
  }),
);

router.post(
  '/packs/import',
  requireGlPermission('gl.content.manage'),
  contentLibraryUploadMiddleware,
  asyncHandler(async (req, res) => {
    const mode = String(req.body?.mode || 'create').trim();
    const targetPackId = req.body?.target_pack_id == null ? null : Number(req.body.target_pack_id);
    const chapterId = req.body?.chapterId == null ? null : Number(req.body.chapterId);
    if (mode !== 'create' && mode !== 'replace') {
      return res.status(400).json({ error: 'mode invalide (create ou replace)' });
    }
    if (chapterId != null && !Number.isFinite(chapterId)) {
      return res.status(400).json({ error: 'chapterId invalide' });
    }

    let buffer = readMascotPackArchiveBuffer(req);
    if (!buffer) {
      const payload = readAnalyzeUploadPayload(req);
      if (payload.archive?.buffer) buffer = payload.archive.buffer;
    }
    if (!buffer) return res.status(400).json({ error: 'Archive ZIP requise' });

    const parsed = parseMascotPackZipBuffer(buffer);
    if (parsed.manifest.variant !== 'gl') {
      return res.status(400).json({ error: 'Archive visite — importez depuis le studio visite' });
    }

    let packId;
    let existing = null;
    if (mode === 'replace') {
      if (!Number.isFinite(targetPackId) || targetPackId <= 0) {
        return res.status(400).json({ error: 'target_pack_id requis en mode replace' });
      }
      existing = await queryOne('SELECT * FROM gl_mascot_packs WHERE id = ? LIMIT 1', [
        targetPackId,
      ]);
      if (!existing) return res.status(404).json({ error: 'Pack cible introuvable' });
      packId = targetPackId;
    } else {
      const name = normalizeOptionalString(req.body?.name || parsed.pack?.name) || 'Pack importé';
      const version = normalizeOptionalString(req.body?.version || parsed.pack?.version) || '1.0';
      const draftPayload = rewriteGlPayloadForServerImport(parsed.pack, new Map());
      const precheck = validateGlMascotPack(draftPayload);
      if (!precheck.success) {
        return res.status(400).json({
          error: 'Pack invalide',
          details: precheck.error.issues || [],
        });
      }
      const result = await execute(
        `INSERT INTO gl_mascot_packs (chapter_id, name, version, payload_json, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [chapterId, name, version, JSON.stringify(precheck.data), req.glAuth.userId],
      );
      packId = Number(result?.insertId);
      if (!Number.isFinite(packId) || packId <= 0) {
        return res.status(500).json({ error: 'Création pack impossible' });
      }
    }

    let filenameToUrl;
    try {
      filenameToUrl = await replaceGlPackAssetsFromArchive(packId, parsed.assets);
    } catch (err) {
      // Image refusée (422, 413) : pas de pack vide en mode création.
      if (mode === 'create') await execute('DELETE FROM gl_mascot_packs WHERE id = ?', [packId]);
      throw err;
    }
    const serverPayload = rewriteGlPayloadForServerImport(parsed.pack, filenameToUrl);
    const validated = validateGlMascotPack(serverPayload);
    if (!validated.success) {
      if (mode === 'create') {
        await execute('DELETE FROM gl_mascot_packs WHERE id = ?', [packId]);
      }
      return res.status(400).json({
        error: 'Pack invalide après import assets',
        details: validated.error.issues || [],
      });
    }

    const name =
      normalizeOptionalString(req.body?.name || parsed.pack?.name || existing?.name) ||
      'Pack importé';
    const version =
      normalizeOptionalString(req.body?.version || parsed.pack?.version || existing?.version) ||
      '1.0';

    await execute(
      `UPDATE gl_mascot_packs
        SET chapter_id = COALESCE(?, chapter_id),
            name = ?,
            version = ?,
            payload_json = ?,
            updated_at = NOW()
      WHERE id = ?`,
      [chapterId, name, version, JSON.stringify(validated.data), packId],
    );

    // Audit GL §4.6 — réponse construite depuis packId + valeurs écrites (name/version/payload
    // sont écrasés sans COALESCE par l'UPDATE ; chapter_id vaut COALESCE(chapterId, existant),
    // reproduit ici : en mode create, l'INSERT a déjà posé chapterId). Seul `updated_at`,
    // généré en BDD, impose encore un SELECT ciblé par id — on ne relit plus payload_json.
    const finalChapterId =
      chapterId != null
        ? Number(chapterId)
        : existing?.chapter_id == null
          ? null
          : Number(existing.chapter_id);
    const updated = await queryOne('SELECT updated_at FROM gl_mascot_packs WHERE id = ? LIMIT 1', [
      packId,
    ]);
    return res.status(mode === 'replace' ? 200 : 201).json({
      pack: {
        id: Number(packId),
        chapter_id: finalChapterId,
        name,
        version,
        payload: JSON.parse(JSON.stringify(validated.data)),
        updated_at: updated?.updated_at ?? null,
      },
      warnings: analyzeGlArchive(parsed).warnings,
    });
  }),
);

router.get(
  '/packs/:id/assets',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const rows = await queryAll(
      'SELECT id, filename, mime_type, asset_path, created_at FROM gl_mascot_pack_assets WHERE pack_id = ? ORDER BY id ASC',
      [id],
    );
    return res.json({
      assets: rows.map((row) => ({
        id: Number(row.id),
        filename: row.filename,
        mime_type: row.mime_type,
        asset_path: row.asset_path,
        url: toAssetUrl(row.asset_path),
        created_at: row.created_at,
      })),
    });
  }),
);

router.post(
  '/packs/:id/assets',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const filename = sanitizeFilename(req.body?.filename);
    const dataBase64 = normalizeOptionalString(req.body?.dataBase64);
    // P14 (audit 30/11) : identifiant entier strictement positif (`1.5` ne se rattache plus au
    // pack 2 par conversion SQL) ; pack inexistant → 404 avant toute écriture sur disque.
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide' });
    }
    if (!filename || !dataBase64) {
      return res.status(400).json({ error: 'filename et dataBase64 requis' });
    }
    const pack = await queryOne('SELECT id FROM gl_mascot_packs WHERE id = ? LIMIT 1', [id]);
    if (!pack) return res.status(404).json({ error: 'Pack introuvable' });
    const upload = decodeGlMascotAsset(filename, dataBase64);
    if (upload.error) return res.status(400).json({ error: upload.error });
    const previous = await queryOne(
      'SELECT id FROM gl_mascot_pack_assets WHERE pack_id = ? AND filename = ? LIMIT 1',
      [id, filename],
    );
    const folder = `gl-mascot-packs/${id}`;
    const hashedPrefix = crypto.createHash('sha1').update(filename).digest('hex').slice(0, 12);
    const diskFilename = `${hashedPrefix}-${filename}`;
    const relativePath = `${folder}/${diskFilename}`;
    await writeBufferToDisk(relativePath, upload.buffer);
    try {
      await execute(
        `INSERT INTO gl_mascot_pack_assets (pack_id, filename, mime_type, asset_path, created_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), asset_path = VALUES(asset_path), created_at = NOW()`,
        [id, filename, upload.mimeType, relativePath],
      );
    } catch (err) {
      // Pas de fichier orphelin : il n'est retiré que s'il ne remplaçait pas un asset existant
      // (même chemin), pour ne pas laisser une ligne pointer vers un fichier supprimé.
      if (!previous) deleteFile(relativePath);
      throw err;
    }
    const asset = await queryOne(
      'SELECT id, filename, mime_type, asset_path, created_at FROM gl_mascot_pack_assets WHERE pack_id = ? AND filename = ? LIMIT 1',
      [id, filename],
    );
    return res.status(201).json({
      asset: {
        id: Number(asset.id),
        filename: asset.filename,
        mime_type: asset.mime_type,
        asset_path: asset.asset_path,
        url: toAssetUrl(asset.asset_path),
        created_at: asset.created_at,
      },
    });
  }),
);

router.delete(
  '/packs/:id/assets/:filename',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const filename = sanitizeFilename(req.params.filename);
    if (!Number.isFinite(id) || !filename)
      return res.status(400).json({ error: 'Paramètres invalides' });
    const asset = await queryOne(
      'SELECT asset_path FROM gl_mascot_pack_assets WHERE pack_id = ? AND filename = ? LIMIT 1',
      [id, filename],
    );
    await execute('DELETE FROM gl_mascot_pack_assets WHERE pack_id = ? AND filename = ?', [
      id,
      filename,
    ]);
    if (asset?.asset_path) deleteFile(asset.asset_path);
    return res.json({ ok: true });
  }),
);

router.get(
  '/sprite-library',
  requireGlPermission('gl.content.manage'),
  validate({ query: glMascotsChapterQuerySchema }),
  asyncHandler(async (req, res) => {
    const chapterId = req.validatedQuery?.chapterId;
    const rows = Number.isFinite(chapterId)
      ? await queryAll(
          `SELECT id, chapter_id, filename, mime_type, asset_path, created_at
         FROM gl_mascot_sprite_library
        WHERE chapter_id = ?
        ORDER BY id DESC`,
          [chapterId],
        )
      : await queryAll(
          `SELECT id, chapter_id, filename, mime_type, asset_path, created_at
         FROM gl_mascot_sprite_library
        ORDER BY id DESC`,
        );
    return res.json({
      assets: rows.map((row) => ({
        id: Number(row.id),
        chapter_id: row.chapter_id == null ? null : Number(row.chapter_id),
        filename: row.filename,
        mime_type: row.mime_type,
        asset_path: row.asset_path,
        url: toAssetUrl(row.asset_path),
        created_at: row.created_at,
      })),
    });
  }),
);

router.post(
  '/sprite-library',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const chapterId = req.body?.chapterId == null ? null : Number(req.body.chapterId);
    const filename = sanitizeFilename(req.body?.filename);
    const dataBase64 = normalizeOptionalString(req.body?.dataBase64);
    if (!filename || !dataBase64) {
      return res.status(400).json({ error: 'filename et dataBase64 requis' });
    }
    if (chapterId != null && !Number.isFinite(chapterId)) {
      return res.status(400).json({ error: 'chapterId invalide' });
    }
    const upload = decodeGlMascotAsset(filename, dataBase64);
    if (upload.error) return res.status(400).json({ error: upload.error });
    const folder =
      chapterId == null
        ? 'gl-mascot-sprite-library/global'
        : `gl-mascot-sprite-library/chapter-${chapterId}`;
    const hashedPrefix = crypto.createHash('sha1').update(filename).digest('hex').slice(0, 12);
    const diskFilename = `${hashedPrefix}-${filename}`;
    const relativePath = `${folder}/${diskFilename}`;
    await writeBufferToDisk(relativePath, upload.buffer);
    await execute(
      `INSERT INTO gl_mascot_sprite_library (chapter_id, filename, mime_type, asset_path, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), asset_path = VALUES(asset_path), created_by = VALUES(created_by), created_at = NOW()`,
      [chapterId, filename, upload.mimeType, relativePath, req.glAuth.userId],
    );
    const row = await queryOne(
      `SELECT id, chapter_id, filename, mime_type, asset_path, created_at
       FROM gl_mascot_sprite_library
      WHERE chapter_id <=> ? AND filename = ?
      LIMIT 1`,
      [chapterId, filename],
    );
    return res.status(201).json({
      asset: {
        id: Number(row.id),
        chapter_id: row.chapter_id == null ? null : Number(row.chapter_id),
        filename: row.filename,
        mime_type: row.mime_type,
        asset_path: row.asset_path,
        url: toAssetUrl(row.asset_path),
        created_at: row.created_at,
      },
    });
  }),
);

router.delete(
  '/sprite-library/:id',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const row = await queryOne(
      'SELECT asset_path FROM gl_mascot_sprite_library WHERE id = ? LIMIT 1',
      [id],
    );
    await execute('DELETE FROM gl_mascot_sprite_library WHERE id = ?', [id]);
    if (row?.asset_path) deleteFile(row.asset_path);
    return res.json({ ok: true });
  }),
);

module.exports = router;
// exportés pour test no-DB du contrat O7
module.exports.glMascotsCatalogQuerySchema = glMascotsCatalogQuerySchema;
module.exports.glMascotsChapterQuerySchema = glMascotsChapterQuerySchema;
