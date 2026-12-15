'use strict';

// O10 — sous-routeur du sous-domaine « mascotte » de routes/visit.js.
// Monté sans préfixe via router.use(...) côté visit.js : chemins inchangés.
// N'importe AUCUN symbole de visit.js (zéro import circulaire) — uniquement lib/, database, middleware.
const express = require('express');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const crypto = require('node:crypto');
const { queryAll, queryOne, execute } = require('../../database');
const {
  requirePermission,
  authenticate,
  hasPermission,
} = require('../../middleware/requireTeacher');
const { logRouteError } = require('../../lib/routeLog');
const asyncHandler = require('../../lib/asyncHandler');
const { z, validate, formatZodError } = require('../../lib/validate');
const { writeBufferToDisk, getAbsolutePath, deleteFile } = require('../../lib/uploads');
const {
  getMascotPackValidatorCandidates,
  getMascotPackLibProbe,
} = require('../../lib/mascotPackValidatorResolve');
const { nowIso } = require('../../lib/visitRouteShared');
const {
  verifyVisitMascotPackAssetPreview,
  appendPreviewTokenToAssetUrl,
} = require('../../lib/visitMascotPackAssetPreview');
const {
  visitMascotPackAssetRelativeDir,
  sanitizeMascotPackImageFilename,
  mascotAssetImageKindFromBuffer,
  decodeMascotAssetImageData,
  buildDefaultVisitMascotPackJson,
  listVisitMascotCatalogTemplateIds,
  resolveVisitMascotImportPublishState,
  serializeVisitMascotPackRow,
  serializeVisitMascotPackListRow,
  classifyMascotPackModuleError,
  mapVisitMascotPackSqlError,
  visitMascotSpriteLibraryRelativeDir,
  visitMascotSpriteLibraryAssetUrl,
  mascotPackAllowedFramesPrefixes,
  mapVisitMascotSpriteLibSqlError,
  buildVisitCatalogPackTemplate,
  visitMascotCatalogModelInfo,
  listVisitMascotCatalogModels,
} = require('../../lib/visitMascotPackHelpers');
const { logAudit } = require('../../lib/auditLog');
const {
  readVisitMascotPackPublishState,
  invalidateVisitMascotPackPublishState,
} = require('../../lib/visitMascotPackPublishCache');
const {
  parseMascotPackZipBuffer,
  buildMascotPackZipBuffer,
  buildVisitExportArchive,
  buildCatalogExportArchive,
  analyzeVisitArchive,
  rewriteVisitPackForServerImport,
  slugifyArchiveFilename,
} = require('../../lib/mascotPackArchive');
const {
  contentLibraryUploadMiddleware,
  readAnalyzeUploadPayload,
} = require('../../lib/contentLibraryUpload');
const {
  resolveVisitMascotSpriteLibraryRelPath,
} = require('../../lib/visitMascotSpriteLibraryFiles');
const {
  listVisitMascotRegistry,
  listStaticVisitMascotEntries,
  listPublishedVisitMascotPacks,
  isVisitMascotOffered,
} = require('../../lib/visitMascotRegistry');
const {
  catalogEntryToPack,
  recordBuiltinMascotDeletion,
} = require('../../lib/visitMascotBuiltinSeed');
const { isValidVisitMascotId } = require('../../lib/settings');
const logger = require('../../lib/logger');
const {
  THUMBNAIL_FILENAME,
  generateVisitMascotPackThumbnail,
  listPublishedVisitMascotPackUuids,
  visitMascotPackThumbnailUrlIfPresent,
} = require('../../lib/visitMascotPackThumbnail');

const router = express.Router();

/** Fichiers PNG listables pour un pack (tri alpha), sans exposer de chemins absolus. */
function listVisitMascotPackAssetFilenames(packId) {
  const relDir = visitMascotPackAssetRelativeDir(packId);
  if (!relDir) return [];
  const absDir = getAbsolutePath(relDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) return [];
  const names = fs.readdirSync(absDir);
  const out = [];
  for (const raw of names) {
    const safe = sanitizeMascotPackImageFilename(raw);
    if (!safe || safe !== raw) continue;
    if (!/\.png$/i.test(safe)) continue;
    // Vignette générée par le serveur : ce n'est pas une image du pack (ni listée au studio,
    // ni copiée à la duplication, ni exportée — elle est refaite à chaque enregistrement).
    if (safe === THUMBNAIL_FILENAME) continue;
    const fp = path.join(absDir, safe);
    try {
      if (fs.statSync(fp).isFile()) out.push(safe);
    } catch (_) {
      /* ignore */
    }
  }
  out.sort((a, b) => a.localeCompare(b, 'en'));
  return out;
}

/**
 * Valide un pack via ESM : `src/utils` en dev, sinon **`lib/visit-pack/`** (copie synchronisée au build,
 * présente sur les déploiements sans dossier `src/`).
 */
async function validateMascotPackForDb(raw, opts = {}) {
  const candidates = getMascotPackValidatorCandidates();
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return {
      ok: false,
      moduleError: new Error(
        'mascotPack validator introuvable: aucun candidat importable (src/utils ou lib/visit-pack miroir incomplet)',
      ),
    };
  }
  let lastErr;
  for (const abs of candidates) {
    try {
      const { validateMascotPackV1 } = await import(pathToFileURL(abs));
      return validateMascotPackV1(raw, opts);
    } catch (moduleErr) {
      lastErr = moduleErr;
    }
  }
  return {
    ok: false,
    moduleError:
      lastErr ||
      new Error(
        'mascotPack introuvable (exécuter `npm run build` ou `node scripts/sync-visit-pack-server-lib.js`)',
      ),
  };
}

function buildMascotPackModuleUnavailableBody(moduleErr) {
  const { reason, hint } = classifyMascotPackModuleError(moduleErr);
  const probe = getMascotPackLibProbe();
  return {
    error: `Validation des packs mascotte indisponible sur ce serveur. ${hint}`,
    code: 'mascot_pack_module_unavailable',
    details: {
      reason,
      message: String(moduleErr?.message || moduleErr || '').slice(0, 400),
      libMirrorOk: !!probe.libMirrorOk,
      candidatesCount: Number(probe.candidatesCount) || 0,
    },
  };
}

async function resolveVisitMascotPackCreatedBy(auth) {
  if (!auth || auth.userId == null) return null;
  const id = String(auth.userId).trim();
  if (!id) return null;
  const row = await queryOne('SELECT id FROM users WHERE id = ? LIMIT 1', [id]);
  return row ? id : null;
}

function jsonVisitMascotPackError(res, req, status, body) {
  return res.status(status).json({
    ...body,
    requestId: req.requestId || null,
  });
}

async function removeVisitMascotPackUploadDir(packId) {
  const rel = visitMascotPackAssetRelativeDir(packId);
  if (!rel) return;
  try {
    const abs = getAbsolutePath(rel);
    await fs.promises.rm(abs, { recursive: true, force: true });
  } catch (_) {
    /* dossier absent ou déjà supprimé */
  }
}

/**
 * Sert un PNG de la bibliothèque si une ligne existe pour ce nom de fichier.
 * Partagé par l'URL canonique et par l'URL historique par carte.
 */
async function serveVisitMascotSpriteLibraryFile(req, res) {
  const { filename } = req.validatedParams;
  const row = await queryOne(
    'SELECT id FROM visit_mascot_sprite_library WHERE filename = ? LIMIT 1',
    [filename],
  );
  if (!row) return res.status(404).json({ error: 'Fichier introuvable' });
  const rel = resolveVisitMascotSpriteLibraryRelPath(filename);
  if (!rel) return res.status(404).json({ error: 'Fichier introuvable' });
  return res.type('image/png').sendFile(getAbsolutePath(rel), { dotfiles: 'allow' }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'Fichier introuvable' });
  });
}

function listPublicMascotStaticAssets() {
  const root = path.join(__dirname, '..', '..', 'public', 'assets', 'mascots');
  if (!fs.existsSync(root)) return [];
  /** @type {string[]} */
  const out = [];
  /** @param {string} dir */
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      const lower = String(entry.name || '').toLowerCase();
      if (!/\.(png|jpg|jpeg|webp|gif|svg|riv)$/i.test(lower)) continue;
      const rel = path
        .relative(path.join(__dirname, '..', '..', 'public'), abs)
        .replace(/\\/g, '/');
      if (!rel || rel.startsWith('..')) continue;
      out.push(`/${rel.replace(/^\/+/, '')}`);
    }
  };
  walk(root);
  out.sort((a, b) => a.localeCompare(b, 'en'));
  return out;
}

const PUBLIC_MASCOT_ASSET_URL_PREFIX = '/assets/mascots/';
const PUBLIC_MASCOT_ASSET_EXT = /\.(png|jpg|jpeg|webp|gif|svg|riv)$/i;

/**
 * Valide une URL catalogue statique et retourne le chemin relatif sous `public/`.
 * @param {string} url
 * @returns {string | null}
 */
function resolvePublicMascotAssetRelativePath(url) {
  const raw = String(url || '').trim();
  if (!raw.startsWith(PUBLIC_MASCOT_ASSET_URL_PREFIX)) return null;
  const withoutQuery = raw.split('?')[0].split('#')[0];
  if (!PUBLIC_MASCOT_ASSET_EXT.test(withoutQuery)) return null;
  const relFromPublic = withoutQuery.replace(/^\/+/, '');
  const publicRoot = path.join(__dirname, '..', '..', 'public');
  const abs = path.resolve(publicRoot, relFromPublic);
  const mascotsRoot = path.resolve(publicRoot, 'assets', 'mascots');
  if (!abs.startsWith(mascotsRoot + path.sep) && abs !== mascotsRoot) return null;
  return relFromPublic.replace(/\\/g, '/');
}

async function copyVisitMascotPackAssetDirectory(fromPackId, toPackId) {
  const fromRel = visitMascotPackAssetRelativeDir(fromPackId);
  const toRel = visitMascotPackAssetRelativeDir(toPackId);
  if (!fromRel || !toRel) return;
  const fromAbs = getAbsolutePath(fromRel);
  const toAbs = getAbsolutePath(toRel);
  if (!fs.existsSync(fromAbs)) return;
  await fs.promises.mkdir(toAbs, { recursive: true });
  const names = listVisitMascotPackAssetFilenames(fromPackId);
  for (const name of names) {
    await fs.promises.copyFile(path.join(fromAbs, name), path.join(toAbs, name));
  }
}

function readVisitArchiveBufferFromRequest(req) {
  if (req.files?.archive?.[0]?.buffer) {
    return Buffer.from(req.files.archive[0].buffer);
  }
  const archive = req.body?.archive;
  if (archive && typeof archive === 'object') {
    const b64 = String(archive.fileDataBase64 || archive.dataBase64 || '').trim();
    if (b64) {
      try {
        return Buffer.from(b64, 'base64');
      } catch (_) {
        return null;
      }
    }
  }
  return null;
}

async function writeVisitArchiveAssetsFromMap(packUuid, assetsMap) {
  await removeVisitMascotPackUploadDir(packUuid);
  const relDir = visitMascotPackAssetRelativeDir(packUuid);
  if (!relDir) return;
  const absDir = getAbsolutePath(relDir);
  await fs.promises.mkdir(absDir, { recursive: true });
  for (const [zipPath, buffer] of assetsMap.entries()) {
    const filename = sanitizeMascotPackImageFilename(path.basename(zipPath));
    if (!filename || !Buffer.isBuffer(buffer)) continue;
    // Seules de vraies images sont posées (N1) ; `writeBufferToDisk` retire aussi l'EXIF (N3).
    if (!mascotAssetImageKindFromBuffer(buffer)) continue;
    await writeBufferToDisk(`${relDir}/${filename}`, buffer);
  }
}

/**
 * (Re)génère la vignette d'un pack (`_vignette.png`, sélecteur de guide de la Visite) après une
 * écriture. Ne lève jamais : un échec est journalisé et la réponse de la route part quand même
 * (le sélecteur garde la silhouette de repli).
 * @param {string} packId UUID du pack
 * @param {object|string|null} [packOrJson] pack déjà en main ; sinon relu en base
 */
async function refreshVisitMascotPackThumbnail(packId, packOrJson = null) {
  try {
    let pack = packOrJson;
    if (pack == null) {
      const row = await queryOne('SELECT pack_json FROM visit_mascot_packs WHERE id = ? LIMIT 1', [
        packId,
      ]);
      pack = row ? row.pack_json : null;
    }
    if (typeof pack === 'string') pack = JSON.parse(pack);
    if (!pack || typeof pack !== 'object') return;
    const result = await generateVisitMascotPackThumbnail({ packId, pack });
    if (!result.ok && result.skipped !== 'aucune_image') {
      logger.info({ packId, skipped: result.skipped }, 'Vignette de mascotte non générée');
    }
  } catch (err) {
    logger.warn({ err, packId }, 'Vignette de mascotte : génération en échec');
  }
}

function canReadVisitMascotPackAsset(req, packId, filename, published) {
  if (published) return true;
  const previewToken = String(req.query.preview_token || '').trim();
  if (previewToken && verifyVisitMascotPackAssetPreview(previewToken, packId, filename)) {
    return true;
  }
  return !!(req.auth && hasPermission(req.auth, 'visit.manage', true));
}

// --- O8 : une seule gestion d'erreurs pour les routes du studio ---------------------------------
//
// Chaque route s'écrit `mascotRoute(politique, handler)` : `asyncHandler` capte toute exception
// (synchrone ou asynchrone), puis `sendMascotRouteError` rend EXACTEMENT la réponse des anciens
// blocs try/catch recopiés sur vingt-sept routes (tests/visit-mascot-routes-characterization.test.js).
// Le gestionnaire central de server.js ne convient pas tel quel : il ne renvoie ni le
// `requestId` ni les messages des tables absentes, que le studio affiche.

/**
 * Politiques d'erreur :
 * - `sqlMappers` : traducteurs d'erreur SQL essayés dans l'ordre (table ou colonne absente,
 *   référence invalide) → statut et corps explicites ;
 * - `honorStatus` : une erreur métier qui porte un `.status` (archives ZIP) est renvoyée telle
 *   quelle, avant les traducteurs ;
 * - sinon 500 « Erreur serveur ». Toujours avec le `requestId`.
 */
const ERRORS_PLAIN = Object.freeze({ honorStatus: false, sqlMappers: [] });
const ERRORS_PACK = Object.freeze({ honorStatus: false, sqlMappers: [mapVisitMascotPackSqlError] });
const ERRORS_PACK_ARCHIVE = Object.freeze({
  honorStatus: true,
  sqlMappers: [mapVisitMascotPackSqlError],
});
const ERRORS_ARCHIVE = Object.freeze({ honorStatus: true, sqlMappers: [] });
const ERRORS_SPRITE = Object.freeze({
  honorStatus: false,
  sqlMappers: [mapVisitMascotSpriteLibSqlError],
});
// Liste complète des images : la famille « packs » est essayée d'abord — y compris pour une
// table de sprites absente, dont le message cite alors les packs (défaut hérité, figé en test).
const ERRORS_ALL_ASSETS = Object.freeze({
  honorStatus: false,
  sqlMappers: [mapVisitMascotPackSqlError, mapVisitMascotSpriteLibSqlError],
});

function sendMascotRouteError(err, req, res, policy) {
  logRouteError(err, req);
  if (policy.honorStatus && Number.isFinite(err?.status)) {
    return jsonVisitMascotPackError(res, req, err.status, { error: err.message });
  }
  for (const mapSqlError of policy.sqlMappers) {
    const mapped = mapSqlError(err);
    if (mapped) return jsonVisitMascotPackError(res, req, mapped.status, mapped.body);
  }
  return res.status(500).json({ error: 'Erreur serveur', requestId: req.requestId || null });
}

/** Handler de route du studio mascotte : `asyncHandler` + politique d'erreur de la route. */
function mascotRoute(policy, handler) {
  const run = asyncHandler(handler);
  return function mascotRouteHandler(req, res, next) {
    return run(req, res, (...args) => {
      // `next()` / `next('route')` explicites : chaînage Express normal ; sinon, une erreur.
      if (args.length === 0 || args[0] === 'route' || args[0] === 'router') return next(...args);
      return sendMascotRouteError(args[0], req, res, policy);
    });
  };
}

// --- O7 : schémas d'entrée (validate()) -------------------------------------------------------
//
// Chaque schéma reprend un contrôle manuel qui se faisait EN TÊTE de handler, avec le même
// message : `formatZodError` rend le message seul pour un problème posé à la racine. Les
// contrôles qui suivaient une lecture en base (« Pack introuvable » avant « filename et
// image_data requis ») restent dans le handler, pour garder l'ordre des réponses.

const PACK_UUID_RE = /^[0-9a-f-]{36}$/i;

function rootIssue(ctx, message) {
  ctx.addIssue({ code: 'custom', message, path: [] });
  return z.NEVER;
}

/** `:id` d'un pack (UUID) ; `message` : texte 400 historique propre à la route. */
function packIdParamsSchema(message) {
  return z.unknown().transform((params, ctx) => {
    const id = String(params?.id || '').trim();
    if (!PACK_UUID_RE.test(id)) return rootIssue(ctx, message);
    return { id };
  });
}

/** `:<idKey>` d'un pack + `:filename` d'image (extension d'image exigée, N1). */
function packAssetParamsSchema(idKey) {
  return z.unknown().transform((params, ctx) => {
    const packId = String(params?.[idKey] || '').trim();
    const filename = sanitizeMascotPackImageFilename(params?.filename);
    if (!PACK_UUID_RE.test(packId) || !filename) return rootIssue(ctx, 'Paramètres invalides');
    return { packId, filename };
  });
}

/** `:filename` d'image de la bibliothèque de sprites. */
const spriteFilenameParamsSchema = z.unknown().transform((params, ctx) => {
  const filename = sanitizeMascotPackImageFilename(params?.filename);
  if (!filename) return rootIssue(ctx, 'Paramètres invalides');
  return { filename };
});

/**
 * Renommage : nouveau nom d'image. Même message que les paramètres — l'ancien contrôle
 * regroupait identifiant, nom actuel et nouveau nom en une seule condition.
 */
const renameBodySchema = z.unknown().transform((body, ctx) => {
  const newFilename = sanitizeMascotPackImageFilename(body?.new_filename);
  if (!newFilename) return rootIssue(ctx, 'Paramètres invalides');
  return { new_filename: newFilename };
});

/**
 * Dépôt d'une image (pack ou bibliothèque) — faille N1 fermée à l'entrée : nom à extension
 * d'image ET contenu à signature d'image (PNG, JPEG, WebP, GIF). Rend `{ filename, buffer }`.
 * Un corps absent (requête sans JSON) n'est pas jugé ici : il reste `undefined`, et le handler
 * répond comme avant (500, comportement figé par les tests de caractérisation).
 */
const mascotImageUploadBodySchema = z.unknown().transform((body, ctx) => {
  if (body === undefined) return undefined;
  const filename = sanitizeMascotPackImageFilename(body?.filename);
  const raw = body?.image_data;
  const imageData = raw !== undefined && raw !== null ? String(raw).trim() : '';
  if (!filename || !imageData) return rootIssue(ctx, 'filename et image_data requis');
  const decoded = decodeMascotAssetImageData(imageData);
  if (decoded.error) return rootIssue(ctx, decoded.error);
  return { filename, buffer: decoded.buffer };
});

/** Suppression d'un fichier du catalogue statique : URL sous `/assets/mascots/`, extension connue. */
const publicAssetDeleteBodySchema = z.unknown().transform((body, ctx) => {
  const rel = resolvePublicMascotAssetRelativePath(body?.url);
  if (!rel) return rootIssue(ctx, 'URL invalide pour un asset catalogue statique');
  return { rel };
});

function visitArchiveImportMode(body) {
  return String(body?.mode || 'create').trim();
}

/** Import d'archive : `mode` create | replace. Le corps (multipart ou JSON) est conservé tel quel. */
const archiveImportBodySchema = z.unknown().superRefine((body, ctx) => {
  const mode = visitArchiveImportMode(body);
  if (mode !== 'create' && mode !== 'replace') rootIssue(ctx, 'mode invalide (create ou replace)');
});

/** Export ZIP : `?unified=1|true|states|unified` → pack aux états unifiés. */
const packExportQuerySchema = z.unknown().transform((query) => ({
  unified: ['1', 'true', 'states', 'unified'].includes(
    String(query?.unified || '')
      .trim()
      .toLowerCase(),
  ),
}));

/** Case « Proposé dans la Visite » : 1 / true / "1" → 1, tout le reste → 0. */
function parseVisitListedFlag(raw) {
  return raw === true || Number(raw) === 1 ? 1 : 0;
}

/**
 * Remplace le `label` du JSON de pack par le libellé de la ligne (source unique). Un JSON
 * illisible est rendu tel quel : la validation du pack a déjà eu lieu en amont.
 * @param {string} packJson
 * @param {string} label
 * @returns {string}
 */
function alignLabelInPackJson(packJson, label) {
  try {
    const pack = JSON.parse(packJson);
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) return packJson;
    if (pack.label === label) return packJson;
    return JSON.stringify({ ...pack, label });
  } catch (_) {
    return packJson;
  }
}

/**
 * Valide `variant_of` (pack « de base » dont celui-ci est la version féminine) : vide → NULL ;
 * sinon un `catalog_id` existant, différent du pack lui-même, et qui n'est pas lui-même une
 * variante (un seul niveau, pas de chaîne ni de boucle).
 * @returns {Promise<{ value: string|null, error?: string }>}
 */
async function resolveVariantOf(raw, selfCatalogId, selfPackId) {
  const wanted = String(raw ?? '').trim();
  if (!wanted) return { value: null };
  if (wanted === selfCatalogId) {
    return { value: null, error: 'Un pack ne peut pas être sa propre variante' };
  }
  const base = await queryOne(
    'SELECT id, catalog_id, variant_of FROM visit_mascot_packs WHERE catalog_id = ? LIMIT 1',
    [wanted],
  );
  if (!base) return { value: null, error: 'Pack de base introuvable' };
  if (base.variant_of) {
    return { value: null, error: 'Le pack de base est lui-même une variante' };
  }
  if (selfPackId) {
    const child = await queryOne(
      'SELECT id FROM visit_mascot_packs WHERE variant_of = ? AND id <> ? LIMIT 1',
      [selfCatalogId, selfPackId],
    );
    if (child) {
      return { value: null, error: 'Ce pack a déjà une variante : il ne peut pas en être une' };
    }
  }
  return { value: base.catalog_id };
}

/**
 * En-tête de cache d'une image de pack (lot reseau-1, DEC-128). Pack **publié** : une semaine
 * dans le cache du navigateur, puis un jour servi tel quel pendant la revalidation (l'`ETag` et
 * `Last-Modified` de `sendFile` la rendent légère) — les images des états animés ne repartent
 * plus au réseau à chaque changement d'état. Pack **non publié** (brouillon, aperçu du studio) :
 * jamais dans un cache partagé, revalidé à chaque usage.
 */
const MASCOT_ASSET_CACHE_PUBLISHED = 'public, max-age=604800, stale-while-revalidate=86400';
const MASCOT_ASSET_CACHE_DRAFT = 'private, no-cache';

function loadVisitMascotPackPublishRow(packId) {
  return queryOne('SELECT id, is_published FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
}

router.get(
  '/mascot-packs/:packId/assets/:filename',
  authenticate,
  validate({ params: packAssetParamsSchema('packId') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const { packId, filename } = req.validatedParams;
    // Statut gardé en mémoire (cinq minutes au plus, invalidé par les routes du studio) : plus
    // une requête SQL par image.
    const state = await readVisitMascotPackPublishState(packId, loadVisitMascotPackPublishRow);
    if (!state) return res.status(404).json({ error: 'Pack introuvable' });
    const { published } = state;
    if (!canReadVisitMascotPackAsset(req, packId, filename, published)) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    const rel = `${visitMascotPackAssetRelativeDir(packId)}/${filename}`;
    const abs = getAbsolutePath(rel);
    if (!fs.existsSync(abs)) return res.status(404).json({ error: 'Fichier introuvable' });
    // Posé avant `sendFile`, qui n'écrase pas un `Cache-Control` déjà là.
    res.set('Cache-Control', published ? MASCOT_ASSET_CACHE_PUBLISHED : MASCOT_ASSET_CACHE_DRAFT);
    return res.type('image/png').sendFile(abs, { dotfiles: 'allow' }, (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'Fichier introuvable' });
    });
  }),
);

/**
 * Registre public des mascottes de visite : catalogue livré + packs publiés
 * (toutes cartes confondues). Sert le panneau de réglages admin, le sélecteur de
 * profil et le catalogue du plan — une seule liste, deux origines traitées à égalité.
 * Public (aucun jeton) : les assets des packs publiés le sont déjà.
 */
router.get(
  '/mascots',
  mascotRoute(ERRORS_PLAIN, async (req, res) => {
    const mascots = await listVisitMascotRegistry();
    // Vignette du sélecteur (`thumbnail_url`, `null` sans vignette ou pour une mascotte servie
    // par le seul catalogue en code). Un échec de cette lecture ne coûte que les vignettes.
    const packUuids = await listPublishedVisitMascotPackUuids({ queryAll }).catch((err) => {
      logRouteError(err, req);
      return new Map();
    });
    // `?light=1` : identifiants, libellés et variantes seulement, sans le JSON des packs
    // (plus de 30 états par pack). La Visite charge ensuite le pack choisi à la demande
    // (`GET /api/visit/mascots/:catalogId`) — audit UI/UX du 19/11/2026, lot 2 point 3.
    const light = String(req.query?.light || '') === '1';
    res.json({
      mascots: mascots.map((entry) => {
        const base = {
          ...entry,
          // Alias de compatibilité : le front construit ses entrées catalogue depuis
          // `catalog_id`/`label`/`pack` (même forme que `mascot_packs` de /api/visit/content).
          catalog_id: entry.id,
          variant_of: entry.variant_of || null,
          thumbnail_url:
            entry.source === 'pack' && packUuids.has(String(entry.id))
              ? visitMascotPackThumbnailUrlIfPresent(packUuids.get(String(entry.id)))
              : null,
        };
        if (!light) return base;
        const { pack, ...rest } = base;
        return { ...rest, has_pack: !!pack };
      }),
    });
  }),
);

/**
 * Un pack proposé dans la Visite, complet (`{ catalog_id, label, variant_of, pack }`) :
 * chargement à la demande quand un visiteur change de guide. Public, comme le registre
 * (les assets d'un pack publié le sont déjà). 404 pour un pack inconnu, non publié ou retiré
 * de la Visite (G&L lit ses packs par une autre voie).
 */
router.get(
  '/mascots/:catalogId',
  validate({
    params: z.object({
      catalogId: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(/^[A-Za-z0-9_.:-]+$/),
    }),
  }),
  mascotRoute(ERRORS_PLAIN, async (req, res) => {
    const wanted = req.validatedParams.catalogId;
    const packs = await listPublishedVisitMascotPacks({ visitListedOnly: true });
    const found = packs.find((entry) => entry.id === wanted);
    if (!found) return res.status(404).json({ error: 'Mascotte introuvable' });
    res.set('Cache-Control', 'public, max-age=300');
    res.json({
      catalog_id: found.id,
      label: found.label,
      variant_of: found.variant_of || null,
      pack: found.pack,
    });
  }),
);

/**
 * Préférence mascotte de l'utilisateur connecté — route **étroite** : elle n'écrit que
 * `users.visit_mascot_catalog_id`, sans mot de passe actuel (contrairement à
 * `PATCH …/profile`, qui reste le chemin d'édition complet du profil).
 *
 * Elle rend le choix **portable d'un appareil à l'autre** : un compte connecté n'utilise
 * plus le stockage local du navigateur (partagé sur une tablette de classe), sa mascotte
 * vit dans son compte. Corps `{ visit_mascot_catalog_id }` ; vide ou `null` efface la
 * préférence (retour à la mascotte par défaut de l'application).
 */
// Pas de schéma validate() ici : le 401 « Authentification requise » est rendu AVANT tout
// contrôle du corps, et un middleware de validation passerait devant lui.
router.put(
  '/mascot-preference',
  authenticate,
  mascotRoute(ERRORS_PLAIN, async (req, res) => {
    const auth = req.auth;
    if (!auth || !auth.userId) {
      return res.status(401).json({ error: 'Authentification requise' });
    }
    const raw = req.body?.visit_mascot_catalog_id;
    const value = raw == null ? '' : String(raw).trim();
    if (value) {
      if (!isValidVisitMascotId(value)) {
        return res.status(400).json({ error: 'Mascotte indisponible pour la visite' });
      }
      // La question est posée **au registre**, la même source que le sélecteur : une mascotte
      // visible est donc toujours choisissable, et une mascotte retirée de la visite l'est
      // vraiment. L'ancien contrôle interrogeait `ui.visit.mascot.allowed_ids`, qui pouvait
      // diverger du sélecteur — d'où des refus incompréhensibles.
      if (!(await isVisitMascotOffered(value))) {
        return res.status(400).json({ error: 'Mascotte indisponible pour la visite' });
      }
    }
    const stored = value || null;
    await execute('UPDATE users SET visit_mascot_catalog_id = ? WHERE id = ?', [
      stored,
      String(auth.userId),
    ]);
    res.json({ ok: true, visit_mascot_catalog_id: stored });
  }),
);

/**
 * Liste **complète** des packs mascotte (brouillons compris) — une seule liste, sans
 * notion de carte : un pack est un objet global de la visite (cf. migration
 * `176_visit_mascot_packs_drop_map.sql`). Un éventuel `?map_id=` est ignoré.
 */
router.get(
  '/mascot-packs',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const rows = await queryAll(
      `SELECT id, catalog_id, label, pack_json, is_published, visit_listed, variant_of, origin, created_at, updated_at, created_by
       FROM visit_mascot_packs
       ORDER BY origin = 'builtin' ASC, updated_at DESC, id ASC`,
    );
    res.json({
      packs: rows.map(serializeVisitMascotPackListRow),
      allowed_catalog_ids: listVisitMascotCatalogTemplateIds(),
    });
  }),
);

router.get(
  '/mascot-packs/:id',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Identifiant de pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne(
      `SELECT id, catalog_id, label, pack_json, is_published, visit_listed, variant_of, origin, created_at, updated_at, created_by
       FROM visit_mascot_packs WHERE id = ? LIMIT 1`,
      [packId],
    );
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    res.json(serializeVisitMascotPackRow(row));
  }),
);

// Pas de schéma de corps : `pack`, `label`, `is_published` et les sources de clonage sont lus
// tels quels (le pack est validé par `validateMascotPackForDb`, module ESM partagé).
router.post(
  '/mascot-packs',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const cloneFromPackId = String(req.body.clone_from_pack_id || '').trim();
    const cloneFromCatalogId = String(req.body.clone_from_catalog_id || '').trim();
    const packUuid = crypto.randomUUID();
    const catalogId = `srv-${packUuid}`;
    const prefixesForNew = mascotPackAllowedFramesPrefixes(packUuid);
    let packObj = req.body.pack;
    let sourcePackIdForCopy = null;

    if (cloneFromPackId && /^[0-9a-f-]{36}$/i.test(cloneFromPackId)) {
      const src = await queryOne(
        'SELECT id, pack_json FROM visit_mascot_packs WHERE id = ? LIMIT 1',
        [cloneFromPackId],
      );
      if (!src) return res.status(404).json({ error: 'Pack source introuvable' });
      let parsed = {};
      try {
        parsed = JSON.parse(src.pack_json);
      } catch (_) {
        parsed = {};
      }
      const oldApiPrefix = `/api/visit/mascot-packs/${cloneFromPackId}/assets/`;
      const newApiPrefix = `/api/visit/mascot-packs/${packUuid}/assets/`;
      packObj = {
        ...parsed,
        mascotPackVersion: Number(parsed.mascotPackVersion) === 2 ? 2 : 2,
        id: catalogId,
      };
      if (String(parsed.framesBase || '').startsWith(oldApiPrefix)) {
        packObj = { ...packObj, framesBase: newApiPrefix };
        sourcePackIdForCopy = cloneFromPackId;
      }
    } else if (cloneFromCatalogId) {
      const fromCatalog = buildVisitCatalogPackTemplate(cloneFromCatalogId, catalogId);
      if (!fromCatalog) {
        return res.status(400).json({
          error: 'clone_from_catalog_id invalide',
          allowed_catalog_ids: listVisitMascotCatalogTemplateIds(),
          requestId: req.requestId || null,
        });
      }
      packObj = { ...fromCatalog, clonedFromCatalogId: cloneFromCatalogId };
    } else if (packObj == null) {
      packObj = buildDefaultVisitMascotPackJson(catalogId);
    }

    const validated = await validateMascotPackForDb(packObj, {
      allowedFramesBasePrefixes: prefixesForNew,
    });
    if (validated.moduleError) {
      logRouteError(validated.moduleError, req, 'visit_mascot_packs: chargement mascotPack.js');
      return jsonVisitMascotPackError(
        res,
        req,
        503,
        buildMascotPackModuleUnavailableBody(validated.moduleError),
      );
    }
    if (!validated.ok) {
      return res.status(400).json({
        error: 'Pack JSON invalide',
        details: validated.error?.format ? validated.error.format() : String(validated.error),
        requestId: req.requestId || null,
      });
    }
    const label = String(req.body.label || validated.pack.label || 'Pack mascotte')
      .trim()
      .slice(0, 120);
    const isPublished = Number(req.body.is_published) === 1 ? 1 : 0;
    // « Proposé dans la Visite » : oui par défaut (migration 374) ; distinct de la publication.
    const visitListed =
      req.body.visit_listed === undefined ? 1 : parseVisitListedFlag(req.body.visit_listed);
    const variantCheck = await resolveVariantOf(req.body.variant_of, catalogId, null);
    if (variantCheck.error) return res.status(400).json({ error: variantCheck.error });
    const now = nowIso();
    const createdBy = await resolveVisitMascotPackCreatedBy(req.auth);
    await execute(
      `INSERT INTO visit_mascot_packs (id, catalog_id, label, pack_json, is_published, visit_listed, variant_of, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        packUuid,
        catalogId,
        label,
        // Source unique du nom affiché : la colonne `label` (cf. alignLabelInPackJson).
        alignLabelInPackJson(JSON.stringify(validated.pack), label),
        isPublished,
        visitListed,
        variantCheck.value,
        now,
        now,
        createdBy,
      ],
    );
    if (sourcePackIdForCopy) {
      await copyVisitMascotPackAssetDirectory(sourcePackIdForCopy, packUuid);
    }
    await refreshVisitMascotPackThumbnail(packUuid, validated.pack);
    const row = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packUuid]);
    await logAudit('visit_mascot_pack_create', 'visit_mascot_pack', packUuid, label, {
      req,
      payload: { catalog_id: catalogId, is_published: isPublished },
    });
    res.status(201).json(serializeVisitMascotPackRow(row));
  }),
);

router.put(
  '/mascot-packs/:id',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const exists = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [
      packId,
    ]);
    if (!exists) return res.status(404).json({ error: 'Pack introuvable' });
    const label =
      req.body.label !== undefined
        ? String(req.body.label || '')
            .trim()
            .slice(0, 120)
        : exists.label;
    if (!label) return res.status(400).json({ error: 'label requis' });
    const isPublished =
      req.body.is_published !== undefined
        ? Number(req.body.is_published) === 1
          ? 1
          : 0
        : Number(exists.is_published);
    let packJson = exists.pack_json;
    if (req.body.pack !== undefined) {
      const validated = await validateMascotPackForDb(req.body.pack, {
        allowedFramesBasePrefixes: mascotPackAllowedFramesPrefixes(packId),
      });
      if (validated.moduleError) {
        logRouteError(validated.moduleError, req, 'visit_mascot_packs: chargement mascotPack.js');
        return jsonVisitMascotPackError(
          res,
          req,
          503,
          buildMascotPackModuleUnavailableBody(validated.moduleError),
        );
      }
      if (!validated.ok) {
        return res.status(400).json({
          error: 'Pack JSON invalide',
          details: validated.error?.format ? validated.error.format() : String(validated.error),
          requestId: req.requestId || null,
        });
      }
      packJson = JSON.stringify(validated.pack);
    }
    // Le nom affiché a une source unique, la colonne `label` : le `label` interne du JSON est
    // réaligné à chaque enregistrement (un pack renommé au studio — « Oiseau noir » — ne
    // garde pas l'ancien nom dans son JSON, d'où il pourrait ressortir à l'export ou en repli).
    packJson = alignLabelInPackJson(packJson, label);
    const visitListed =
      req.body.visit_listed !== undefined
        ? parseVisitListedFlag(req.body.visit_listed)
        : exists.visit_listed === undefined || exists.visit_listed === null
          ? 1
          : Number(exists.visit_listed)
            ? 1
            : 0;
    let variantOf = exists.variant_of || null;
    if (req.body.variant_of !== undefined) {
      const variantCheck = await resolveVariantOf(req.body.variant_of, exists.catalog_id, packId);
      if (variantCheck.error) return res.status(400).json({ error: variantCheck.error });
      variantOf = variantCheck.value;
    }
    const now = nowIso();
    await execute(
      `UPDATE visit_mascot_packs
          SET label = ?, pack_json = ?, is_published = ?, visit_listed = ?, variant_of = ?, updated_at = ?
        WHERE id = ?`,
      [label, packJson, isPublished, visitListed, variantOf, now, packId],
    );
    // Publication ou retrait : la route des images relit le statut à la prochaine image.
    invalidateVisitMascotPackPublishState(packId);
    await refreshVisitMascotPackThumbnail(packId, packJson);
    const row = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    await logAudit('visit_mascot_pack_update', 'visit_mascot_pack', packId, label, {
      req,
      payload: { is_published: isPublished, visit_listed: visitListed, variant_of: variantOf },
    });
    res.json(serializeVisitMascotPackRow(row));
  }),
);

router.get(
  '/mascot-packs/:id/export.zip',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide'), query: packExportQuerySchema }),
  mascotRoute(ERRORS_PACK_ARCHIVE, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    let packJson = {};
    try {
      packJson = row.pack_json ? JSON.parse(row.pack_json) : {};
    } catch (_) {
      packJson = {};
    }
    const built = buildVisitExportArchive({
      packRow: row,
      packJson,
      unified: req.validatedQuery.unified,
    });
    const zipBuffer = buildMascotPackZipBuffer({
      manifest: built.manifest,
      pack: built.pack,
      assetFiles: built.assetFiles,
    });
    const filename = `mascot-pack-${slugifyArchiveFilename(row.label)}-${packId.slice(0, 8)}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(zipBuffer);
  }),
);

/**
 * Fiches des **modèles catalogue** proposés au studio comme point de départ.
 *
 * `has_real_animation` distingue les mascottes qui portent de vraies trames de celles qui
 * retombent sur un modèle à image fixe — douze des seize font pointer leurs vingt et un états
 * sur la même image. Sans cette information, le studio les propose toutes à égalité et « partir
 * de ce modèle » promet une animation qui n'existe pas ; la déception n'arrive qu'à l'aperçu.
 *
 * `can_manage_visibility` a disparu de la réponse avec le réglage qu'il gardait
 * (`ui.visit.mascot.allowed_ids`) : proposer une mascotte aux visiteurs, c'est la publier, et
 * publier relève de `visit.manage` comme le reste du studio. Plus deux permissions pour un geste.
 */
router.get(
  '/mascot-catalog/models',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_PLAIN, async (req, res) => {
    return res.json({
      models: listVisitMascotCatalogModels().map((m) => ({
        catalog_id: m.id,
        label: m.label,
        fallback_silhouette: m.fallbackSilhouette,
        frame_count: m.frameCount,
        has_real_animation: m.hasRealAnimation,
      })),
    });
  }),
);

/**
 * Archive ZIP d'un modèle catalogue, **sans passer par un pack serveur**.
 *
 * Jusqu'ici, exporter une mascotte livrée demandait de la cloner d'abord : on créait un pack pour
 * le jeter aussitôt. Le modèle se suffit à lui-même — ses trames sont sous `public/assets/`.
 */
router.get(
  '/mascot-catalog/:catalogId/export.zip',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_ARCHIVE, async (req, res) => {
    const catalogId = String(req.params.catalogId || '').trim();
    const modelInfo = visitMascotCatalogModelInfo(catalogId);
    if (!modelInfo) {
      return res.status(404).json({
        error: 'Modèle catalogue inconnu',
        allowed_catalog_ids: listVisitMascotCatalogTemplateIds(),
        requestId: req.requestId || null,
      });
    }
    const pack = buildVisitCatalogPackTemplate(catalogId, catalogId);
    const built = buildCatalogExportArchive({ catalogId, pack, modelInfo });
    const zipBuffer = buildMascotPackZipBuffer({
      manifest: built.manifest,
      pack: built.pack,
      assetFiles: built.assetFiles,
    });
    const filename = `mascot-pack-${slugifyArchiveFilename(modelInfo.label)}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(zipBuffer);
  }),
);

router.post(
  '/mascot-packs/import/analyze',
  requirePermission('visit.manage'),
  contentLibraryUploadMiddleware,
  mascotRoute(ERRORS_ARCHIVE, async (req, res) => {
    let buffer = readVisitArchiveBufferFromRequest(req);
    if (!buffer) {
      const payload = readAnalyzeUploadPayload(req);
      if (payload.archive?.buffer) buffer = payload.archive.buffer;
    }
    if (!buffer)
      return res.status(400).json({ error: 'Archive ZIP requise (archive ou fileDataBase64)' });
    const parsed = parseMascotPackZipBuffer(buffer);
    if (parsed.manifest.variant !== 'visit') {
      return res.status(400).json({ error: 'Archive GL — importez depuis le studio GL' });
    }
    const validated = await validateMascotPackForDb(parsed.pack, {
      relaxAssetPrefix: true,
      // Import souple : les comportements personnalisés non déclarés à la source sont créés.
      autoDeclareCustomStates: true,
    });
    if (validated.moduleError) {
      return jsonVisitMascotPackError(
        res,
        req,
        503,
        buildMascotPackModuleUnavailableBody(validated.moduleError),
      );
    }
    const analysis = analyzeVisitArchive(parsed);
    if (!validated.ok) {
      return res.json({
        ...analysis,
        ok: false,
        validationError: validated.error?.format
          ? validated.error.format()
          : String(validated.error || 'Pack invalide'),
      });
    }
    const autoDeclared = Array.isArray(validated.autoDeclaredStates)
      ? validated.autoDeclaredStates
      : [];
    if (autoDeclared.length) {
      analysis.autoDeclaredStates = autoDeclared;
      analysis.warnings = [
        ...analysis.warnings,
        `${autoDeclared.length} comportement(s) personnalisé(s) seront créés à l'import : ${autoDeclared
          .map((s) => s.key)
          .join(', ')}.`,
      ];
    }
    return res.json(analysis);
  }),
);

router.post(
  '/mascot-packs/import',
  requirePermission('visit.manage'),
  contentLibraryUploadMiddleware,
  validate({ body: archiveImportBodySchema }),
  mascotRoute(ERRORS_PACK_ARCHIVE, async (req, res) => {
    const mode = visitArchiveImportMode(req.body);
    const targetPackId = String(req.body?.target_pack_id || '').trim();
    let buffer = readVisitArchiveBufferFromRequest(req);
    if (!buffer) {
      const payload = readAnalyzeUploadPayload(req);
      if (payload.archive?.buffer) buffer = payload.archive.buffer;
    }
    if (!buffer) return res.status(400).json({ error: 'Archive ZIP requise' });

    const parsed = parseMascotPackZipBuffer(buffer);
    if (parsed.manifest.variant !== 'visit') {
      return res.status(400).json({ error: 'Archive GL — importez depuis le studio GL' });
    }

    let packUuid;
    let catalogId;
    let existingRow = null;
    if (mode === 'replace') {
      if (!/^[0-9a-f-]{36}$/i.test(targetPackId)) {
        return res.status(400).json({ error: 'target_pack_id requis en mode replace' });
      }
      existingRow = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [
        targetPackId,
      ]);
      if (!existingRow) return res.status(404).json({ error: 'Pack cible introuvable' });
      packUuid = targetPackId;
      catalogId = existingRow.catalog_id;
    } else {
      packUuid = crypto.randomUUID();
      catalogId = `srv-${packUuid}`;
    }

    const serverPack = rewriteVisitPackForServerImport(parsed.pack, packUuid);
    serverPack.id = catalogId;
    const validated = await validateMascotPackForDb(serverPack, {
      allowedFramesBasePrefixes: mascotPackAllowedFramesPrefixes(packUuid),
      // Import souple : crée les comportements personnalisés implicites (états non déclarés).
      autoDeclareCustomStates: true,
    });
    if (validated.moduleError) {
      return jsonVisitMascotPackError(
        res,
        req,
        503,
        buildMascotPackModuleUnavailableBody(validated.moduleError),
      );
    }
    if (!validated.ok) {
      return res.status(400).json({
        error: 'Pack JSON invalide',
        details: validated.error?.format ? validated.error.format() : String(validated.error),
        requestId: req.requestId || null,
      });
    }

    const label = String(
      req.body?.label || parsed.pack?.label || parsed.manifest?.source?.label || 'Pack importé',
    )
      .trim()
      .slice(0, 120);
    // Import publié par défaut (create) → le pack est immédiatement visible en visite ;
    // replace conserve l'état du pack cible. Override : `is_published` du corps de requête.
    const isPublished = resolveVisitMascotImportPublishState({
      mode,
      existingPublished: existingRow ? Number(existingRow.is_published) : null,
      requested: req.body?.is_published,
    });
    const now = nowIso();
    const createdBy = await resolveVisitMascotPackCreatedBy(req.auth);

    await writeVisitArchiveAssetsFromMap(packUuid, parsed.assets);

    if (mode === 'replace') {
      await execute(
        `UPDATE visit_mascot_packs SET label = ?, pack_json = ?, updated_at = ? WHERE id = ?`,
        [label, JSON.stringify(validated.pack), now, packUuid],
      );
    } else {
      await execute(
        `INSERT INTO visit_mascot_packs (id, catalog_id, label, pack_json, is_published, created_at, updated_at, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          packUuid,
          catalogId,
          label,
          JSON.stringify(validated.pack),
          isPublished,
          now,
          now,
          createdBy,
        ],
      );
    }

    invalidateVisitMascotPackPublishState(packUuid);
    await refreshVisitMascotPackThumbnail(packUuid, validated.pack);
    const row = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packUuid]);
    const autoDeclared = Array.isArray(validated.autoDeclaredStates)
      ? validated.autoDeclaredStates
      : [];
    const warnings = [...analyzeVisitArchive(parsed).warnings];
    if (autoDeclared.length) {
      warnings.push(
        `${autoDeclared.length} comportement(s) personnalisé(s) créé(s) à l'import : ${autoDeclared
          .map((s) => s.key)
          .join(', ')}.`,
      );
    }
    return res.status(mode === 'replace' ? 200 : 201).json({
      ...serializeVisitMascotPackRow(row),
      warnings,
      autoDeclaredStates: autoDeclared,
    });
  }),
);

/**
 * Suppression d'un pack — **y compris une mascotte livrée**.
 *
 * Elle était refusée sur `origin = 'builtin'`, pour une raison réelle : le semis réinsère toute
 * mascotte livrée absente de la table, donc la suppression se serait annulée toute seule au
 * prochain `npm run db:migrate`. Un bouton qui rend la main puis défait son effet des semaines
 * plus tard est pire qu'un bouton absent.
 *
 * Ce n'était pourtant pas une fatalité, seulement une mémoire qui manquait : la suppression est
 * désormais **enregistrée** (`visit_mascot_pack_deletions`), et le semis la respecte. Le studio
 * n'a donc plus qu'une seule liste, dont toutes les lignes se suppriment de la même façon.
 *
 * Ce que la suppression coûte, elle le coûte pour de bon : les images téléversées partent avec.
 * `npm run visit:mascots:restore` rend les mascottes livrées effacées — leur apparence d'origine,
 * pas les modifications qu'on leur avait apportées.
 */
router.delete(
  '/mascot-packs/:id',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne(
      'SELECT id, origin, catalog_id FROM visit_mascot_packs WHERE id = ? LIMIT 1',
      [packId],
    );
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    const estLivree = String(row.origin || 'custom') === 'builtin';
    // La pierre tombale **avant** la suppression : si elle échoue (table absente sur une base en
    // retard de migration), on refuse plutôt que de supprimer une ligne que le semis ferait
    // revenir. Mieux vaut ne rien faire et le dire que réussir à moitié.
    if (estLivree) {
      // `deleted_by` est une **clé étrangère vers `users`** : le même piège que `created_by` sur
      // le semis. Le résolveur rend `null` plutôt qu'un identifiant qui n'existe plus en base.
      const supprimePar = await resolveVisitMascotPackCreatedBy(req.auth);
      try {
        await recordBuiltinMascotDeletion(String(row.catalog_id || '').trim(), supprimePar);
      } catch (err) {
        if (err?.errno === 1146) {
          return res.status(503).json({
            error:
              'Le schéma de la base est en retard : la table qui retient les suppressions de mascottes livrées manque. Lancez « npm run db:migrate » puis redémarrez avant de réessayer.',
            code: 'visit_mascot_pack_deletions_missing',
            requestId: req.requestId || null,
          });
        }
        throw err;
      }
    }
    await removeVisitMascotPackUploadDir(packId);
    await execute('DELETE FROM visit_mascot_packs WHERE id = ?', [packId]);
    invalidateVisitMascotPackPublishState(packId);
    await logAudit(
      'visit_mascot_pack_delete',
      'visit_mascot_pack',
      packId,
      `Suppression pack mascotte ${packId}`,
      {
        req,
        payload: {
          origin: estLivree ? 'builtin' : 'custom',
          catalog_id: row.catalog_id || null,
        },
      },
    );
    res.json({ ok: true, origin: estLivree ? 'builtin' : 'custom' });
  }),
);

/**
 * **Réinitialiser une mascotte livrée depuis son origine.**
 *
 * C'est le geste qui rend l'édition des mascottes livrées sans risque : on peut tout casser et
 * revenir en arrière. Le catalogue en code reste la **graine** — il n'est plus servi à l'écran
 * (la ligne en base l'emporte depuis l'étape 2), mais il reste la référence à laquelle revenir.
 *
 * On **met à jour** la ligne plutôt que de la supprimer pour la re-semer : l'identifiant du pack
 * ne change pas, les images téléversées dessus survivent, et un `is_published` à 0 (mascotte
 * masquée) n'est pas réactivé dans le dos de l'administrateur. Réinitialiser rend l'apparence
 * d'origine, pas la visibilité d'origine — ce sont deux décisions distinctes.
 */
router.post(
  '/mascot-packs/:id/reset',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    if (String(row.origin || 'custom') !== 'builtin') {
      return res.status(409).json({
        error:
          'Cette mascotte n’a pas d’origine à laquelle revenir : elle a été créée ou importée ici.',
        code: 'visit_mascot_pack_not_builtin',
        requestId: req.requestId || null,
      });
    }

    const catalogId = String(row.catalog_id || '').trim();
    const entries = await listStaticVisitMascotEntries();
    const entry = entries.find((e) => String(e?.id || '').trim() === catalogId);
    const pack = entry ? catalogEntryToPack(entry) : null;
    if (!pack) {
      // Le cas où la graine a disparu : mascotte retirée du catalogue par une mise à jour. On
      // ne touche à rien — la ligne en base est alors la **seule** copie qui reste.
      return res.status(409).json({
        error:
          'Aucune version d’origine disponible pour cette mascotte : elle ne figure plus dans le catalogue livré. La version enregistrée ici est désormais la seule.',
        code: 'visit_mascot_pack_origin_gone',
        requestId: req.requestId || null,
      });
    }

    const now = nowIso();
    await execute(
      'UPDATE visit_mascot_packs SET label = ?, pack_json = ?, updated_at = ? WHERE id = ?',
      [String(pack.label || catalogId), JSON.stringify(pack), now, packId],
    );
    await refreshVisitMascotPackThumbnail(packId, pack);
    const fresh = await queryOne('SELECT * FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    return res.json(serializeVisitMascotPackRow(fresh));
  }),
);

router.get(
  '/mascot-packs/:id/assets',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne('SELECT id FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    const filenames = listVisitMascotPackAssetFilenames(packId);
    const assets = filenames.map((filename) => {
      const url = `/api/visit/mascot-packs/${packId}/assets/${encodeURIComponent(filename)}`;
      return {
        filename,
        url,
        preview_url: appendPreviewTokenToAssetUrl(url, packId, filename),
      };
    });
    res.json({ pack_id: packId, assets });
  }),
);

/**
 * Dépôt d'une image dans un pack. Le corps passe par le MÊME schéma que la bibliothèque de
 * sprites (`mascotImageUploadBodySchema`, N1), mais APRÈS la lecture du pack : un pack inconnu
 * répond 404 même quand le corps est invalide, comme avant l'alignement.
 */
router.post(
  '/mascot-packs/:id/assets',
  requirePermission('visit.manage'),
  validate({ params: packIdParamsSchema('Pack invalide') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const packId = req.validatedParams.id;
    const row = await queryOne('SELECT id FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    const parsed = mascotImageUploadBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });
    // Corps absent : `parsed.data` vaut `undefined` et la déstructuration lève (500 historique).
    const { filename, buffer } = parsed.data;
    const rel = `${visitMascotPackAssetRelativeDir(packId)}/${filename}`;
    try {
      await writeBufferToDisk(rel, buffer);
    } catch (fileErr) {
      logRouteError(fileErr, req);
      return res.status(400).json({ error: 'Image invalide ou trop volumineuse' });
    }
    // L'image déposée peut être la première trame de `idle` (remplacement à nom égal).
    await refreshVisitMascotPackThumbnail(packId);
    const publicUrl = `/api/visit/mascot-packs/${packId}/assets/${encodeURIComponent(filename)}`;
    res.status(201).json({
      ok: true,
      url: publicUrl,
      preview_url: appendPreviewTokenToAssetUrl(publicUrl, packId, filename),
      filename,
    });
  }),
);

router.delete(
  '/mascot-packs/:id/assets/:filename',
  requirePermission('visit.manage'),
  validate({ params: packAssetParamsSchema('id') }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const { packId, filename } = req.validatedParams;
    const row = await queryOne('SELECT id FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    const rel = `${visitMascotPackAssetRelativeDir(packId)}/${filename}`;
    deleteFile(rel);
    await refreshVisitMascotPackThumbnail(packId);
    res.json({ ok: true });
  }),
);

router.patch(
  '/mascot-packs/:id/assets/:filename',
  requirePermission('visit.manage'),
  validate({ params: packAssetParamsSchema('id'), body: renameBodySchema }),
  mascotRoute(ERRORS_PACK, async (req, res) => {
    const { packId, filename } = req.validatedParams;
    const newFilename = req.body.new_filename;
    if (filename === newFilename) {
      return res.status(400).json({ error: 'Le nouveau nom est identique à l’actuel' });
    }
    const row = await queryOne('SELECT id FROM visit_mascot_packs WHERE id = ? LIMIT 1', [packId]);
    if (!row) return res.status(404).json({ error: 'Pack introuvable' });
    const relDir = visitMascotPackAssetRelativeDir(packId);
    const relFrom = `${relDir}/${filename}`;
    const relTo = `${relDir}/${newFilename}`;
    const absFrom = getAbsolutePath(relFrom);
    const absTo = getAbsolutePath(relTo);
    if (!fs.existsSync(absFrom)) {
      return res.status(404).json({ error: 'Fichier introuvable' });
    }
    if (fs.existsSync(absTo)) {
      return res.status(409).json({ error: 'Un fichier porte déjà ce nom' });
    }
    await fs.promises.rename(absFrom, absTo);
    await refreshVisitMascotPackThumbnail(packId);
    const publicUrl = `/api/visit/mascot-packs/${packId}/assets/${encodeURIComponent(newFilename)}`;
    res.json({
      ok: true,
      filename: newFilename,
      url: publicUrl,
      preview_url: appendPreviewTokenToAssetUrl(publicUrl, packId, newFilename),
      previous_filename: filename,
    });
  }),
);

/** PNG bibliothèque sprites (public si la ligne existe — utilisé par les packs publiés). */
router.get(
  '/mascot-assets',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_ALL_ASSETS, async (req, res) => {
    const publicAssets = listPublicMascotStaticAssets().map((url, idx) => ({
      id: `public:${idx}:${url}`,
      source: 'public',
      filename: String(url).split('/').pop() || '',
      url,
    }));
    const packRows = await queryAll(
      `SELECT id, catalog_id, label
         FROM visit_mascot_packs
         ORDER BY updated_at DESC, id ASC`,
    );
    const packAssets = [];
    for (const row of packRows) {
      const filenames = listVisitMascotPackAssetFilenames(row.id);
      for (const filename of filenames) {
        packAssets.push({
          id: `pack:${row.id}:${filename}`,
          source: 'pack',
          pack_id: row.id,
          pack_catalog_id: row.catalog_id,
          pack_label: row.label,
          filename,
          url: `/api/visit/mascot-packs/${row.id}/assets/${encodeURIComponent(filename)}`,
        });
      }
    }

    const libraryRows = await queryAll(
      `SELECT filename
         FROM visit_mascot_sprite_library
         ORDER BY filename ASC`,
    );
    const libraryAssets = libraryRows.map((row) => ({
      id: `library:${row.filename}`,
      source: 'library',
      filename: row.filename,
      url: visitMascotSpriteLibraryAssetUrl(row.filename),
    }));

    const assets = [...publicAssets, ...packAssets, ...libraryAssets];
    res.json({
      assets,
      counts: {
        total: assets.length,
        public: publicAssets.length,
        pack: packAssets.length,
        library: libraryAssets.length,
      },
    });
  }),
);

router.delete(
  '/mascot-assets/public',
  requirePermission('visit.manage'),
  validate({ body: publicAssetDeleteBodySchema }),
  mascotRoute(ERRORS_PLAIN, async (req, res) => {
    const { rel } = req.body;
    const publicRoot = path.join(__dirname, '..', '..', 'public');
    const abs = path.resolve(publicRoot, rel);
    if (!fs.existsSync(abs)) {
      return res.status(404).json({ error: 'Fichier introuvable' });
    }
    await fs.promises.unlink(abs);
    return res.json({ ok: true, url: `/${rel.replace(/^\/+/, '')}` });
  }),
);

/**
 * PNG de la bibliothèque partagée — **public si la ligne existe** (les packs publiés
 * référencent ces URLs). Aucun contrôle de rôle : seuls les profs peuvent créer une
 * entrée, la protection tient à cela et à la discrétion des URLs.
 */
router.get(
  '/mascot-sprite-library/assets/:filename',
  validate({ params: spriteFilenameParamsSchema }),
  mascotRoute(ERRORS_SPRITE, serveVisitMascotSpriteLibraryFile),
);

/**
 * Compatibilité : URL historique par carte
 * (`/api/visit/mascot-sprite-library/<map_id>/assets/<fichier>`) référencée dans le
 * `framesBase` des packs créés avant la migration `176_visit_mascot_packs_drop_map.sql`.
 * Le segment carte est ignoré : seul le nom de fichier compte désormais.
 */
router.get(
  '/mascot-sprite-library/:legacyMapId/assets/:filename',
  validate({ params: spriteFilenameParamsSchema }),
  mascotRoute(ERRORS_SPRITE, serveVisitMascotSpriteLibraryFile),
);

router.get(
  '/mascot-sprite-library/assets',
  requirePermission('visit.manage'),
  mascotRoute(ERRORS_SPRITE, async (req, res) => {
    const rows = await queryAll(
      `SELECT id, filename, created_at
         FROM visit_mascot_sprite_library
         ORDER BY filename ASC`,
    );
    const assets = (rows || []).map((r) => ({
      id: r.id,
      filename: r.filename,
      url: visitMascotSpriteLibraryAssetUrl(r.filename),
      created_at: r.created_at,
    }));
    res.json({ assets });
  }),
);

router.post(
  '/mascot-sprite-library/assets',
  requirePermission('visit.manage'),
  validate({ body: mascotImageUploadBodySchema }),
  mascotRoute(ERRORS_SPRITE, async (req, res) => {
    // Corps absent : laissé `undefined` par le schéma, la déstructuration lève (500 historique).
    const { filename, buffer } = req.body;
    // Réécriture en place d'un fichier historique (sous-dossier carte) plutôt que
    // création d'un doublon à plat : l'URL déjà référencée par les packs reste valide.
    const rel =
      resolveVisitMascotSpriteLibraryRelPath(filename) ||
      `${visitMascotSpriteLibraryRelativeDir()}/${filename}`;
    try {
      await writeBufferToDisk(rel, buffer);
    } catch (fileErr) {
      logRouteError(fileErr, req);
      return res.status(400).json({ error: 'Image invalide ou trop volumineuse' });
    }
    const now = nowIso();
    const createdBy = await resolveVisitMascotPackCreatedBy(req.auth);
    const existing = await queryOne(
      'SELECT id FROM visit_mascot_sprite_library WHERE filename = ? LIMIT 1',
      [filename],
    );
    if (existing) {
      await execute(
        'UPDATE visit_mascot_sprite_library SET created_at = ?, created_by = ? WHERE id = ?',
        [now, createdBy, existing.id],
      );
    } else {
      const rowId = crypto.randomUUID();
      await execute(
        `INSERT INTO visit_mascot_sprite_library (id, filename, created_at, created_by)
           VALUES (?, ?, ?, ?)`,
        [rowId, filename, now, createdBy],
      );
    }
    res.status(201).json({ ok: true, url: visitMascotSpriteLibraryAssetUrl(filename), filename });
  }),
);

router.delete(
  '/mascot-sprite-library/assets/:filename',
  requirePermission('visit.manage'),
  validate({ params: spriteFilenameParamsSchema }),
  mascotRoute(ERRORS_SPRITE, async (req, res) => {
    const { filename } = req.validatedParams;
    const row = await queryOne(
      'SELECT id FROM visit_mascot_sprite_library WHERE filename = ? LIMIT 1',
      [filename],
    );
    if (!row) return res.status(404).json({ error: 'Entrée introuvable' });
    const rel = resolveVisitMascotSpriteLibraryRelPath(filename);
    if (rel) deleteFile(rel);
    await execute('DELETE FROM visit_mascot_sprite_library WHERE id = ?', [row.id]);
    res.json({ ok: true });
  }),
);

router.patch(
  '/mascot-sprite-library/assets/:filename',
  requirePermission('visit.manage'),
  validate({ params: spriteFilenameParamsSchema, body: renameBodySchema }),
  mascotRoute(ERRORS_SPRITE, async (req, res) => {
    const { filename } = req.validatedParams;
    const newFilename = req.body.new_filename;
    if (filename === newFilename) {
      return res.status(400).json({ error: 'Le nouveau nom est identique à l’actuel' });
    }
    const row = await queryOne(
      'SELECT id FROM visit_mascot_sprite_library WHERE filename = ? LIMIT 1',
      [filename],
    );
    if (!row) return res.status(404).json({ error: 'Entrée introuvable' });
    const collision = await queryOne(
      'SELECT id FROM visit_mascot_sprite_library WHERE filename = ? LIMIT 1',
      [newFilename],
    );
    if (collision) {
      return res.status(409).json({ error: 'Un fichier porte déjà ce nom' });
    }
    const relFrom = resolveVisitMascotSpriteLibraryRelPath(filename);
    if (!relFrom) return res.status(404).json({ error: 'Fichier introuvable' });
    // Renommage **dans le dossier d'origine** (à plat, ou sous-dossier historique).
    const relTo = `${relFrom.slice(0, relFrom.lastIndexOf('/'))}/${newFilename}`;
    const absFrom = getAbsolutePath(relFrom);
    const absTo = getAbsolutePath(relTo);
    if (fs.existsSync(absTo)) {
      return res.status(409).json({ error: 'Un fichier porte déjà ce nom' });
    }
    await fs.promises.rename(absFrom, absTo);
    await execute('UPDATE visit_mascot_sprite_library SET filename = ? WHERE id = ?', [
      newFilename,
      row.id,
    ]);
    res.json({
      ok: true,
      filename: newFilename,
      url: visitMascotSpriteLibraryAssetUrl(newFilename),
      previous_filename: filename,
    });
  }),
);

module.exports = router;
