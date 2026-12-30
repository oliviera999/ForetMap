const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const { requireGlPermission, hasGlPermission } = require('../../middleware/requireGlAuth');
const {
  resolveImportRows,
  applySpeciesImport,
  upsertSpeciesRow,
  allocateNextSpeciesCode,
  MAX_IMPORT_ROWS,
  buildSpeciesTemplateWorkbook,
  buildSpeciesExportWorkbook,
  loadSpeciesExportRows,
} = require('../../lib/glSpeciesImport');
const {
  loadActiveGlossaryForBiome,
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
} = require('./glossary');
const {
  buildReaderKey,
  listLearningAcks,
  groupLearningAcksByType,
  markItemsLearned,
} = require('../../lib/shared/learningAckCore');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');
const { avecPhotoLocale } = require('../../lib/glSpeciesPhoto');
const { listVisitedWorlds } = require('../../lib/glVisitedWorlds');
const { sendSafeError, looksInternal, isBusinessError } = require('../../lib/safeErrorResponse');
const { glEditRevision, withGlEditRevision } = require('../../lib/glEditRevision');
const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const speciesService = require('../../lib/biodiv/speciesService');
const { logRouteError } = require('../../lib/routeLog');
const { cladePath, COLLAPSE_PROFILE_COLLEGE } = require('../../lib/clades');
const { loadAllClades } = require('../../lib/biodiv/cladesRead');
/** Filtres de requête optionnels (`?q=`, `?categorie=`…) : chaîne rognée ou `null`. */
const normalizeOptionalFilter = normalizeOptionalString;
const normalizeBiomeSlug = normalizeOptionalString;

const db = { queryAll, queryOne, execute };

// O7 — query des routes biome-scopées (`GET /species`, `GET /admin/species`) : reproduit
// exactement l'ancienne validation manuelle `normalizeBiomeSlug(req.query?.biomeSlug)` suivie de
// `if (!biomeSlug) return 400 'biomeSlug requis'`. La vérification est portée au niveau racine
// (path vide) pour que `formatZodError` renvoie le message tel quel (sans préfixe de chemin) et
// pour tolérer un query null/undefined comme l'opérateur `?.` d'origine. Le query n'est PAS
// transformé : le handler continue de lire/normaliser `req.query?.biomeSlug` lui-même.
const biomeSlugQuerySchema = z.unknown().superRefine((q, ctx) => {
  const slug = normalizeBiomeSlug(q == null ? null : q.biomeSlug);
  if (!slug) ctx.addIssue({ code: 'custom', message: 'biomeSlug requis', path: [] });
});

// O7 — param `:code` des routes admin (`GET|PUT|PATCH /admin/species/:code`) : reproduit
// exactement l'ancienne validation manuelle `String(req.params.code || '').trim()` suivie de
// `if (!code) return 400 'Code invalide'`. Refine au niveau racine (path vide) pour préserver le
// message verbatim. Le param n'est PAS transformé : le handler continue de lire/trimmer
// `req.params.code` lui-même.
const speciesCodeParamsSchema = z.unknown().superRefine((p, ctx) => {
  const code = String((p == null ? '' : p.code) || '').trim();
  if (!code) ctx.addIssue({ code: 'custom', message: 'Code invalide', path: [] });
});

async function loadSpeciesLearnedCodes(glAuth) {
  const reader = buildReaderKey(glAuth);
  if (!reader) return [];
  const rows = await listLearningAcks(db, reader, 'species');
  return groupLearningAcksByType(rows).species_codes;
}

const router = express.Router();

/** GET /api/gl/biomes — liste des biomes avec effectifs espèces. */
router.get(
  '/biomes',
  requireGlPermission('gl.read'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      `SELECT b.slug, b.nom, b.order_index,
            COUNT(s.id) AS species_count,
            SUM(CASE WHEN s.type = 'faune' THEN 1 ELSE 0 END) AS faune_count,
            SUM(CASE WHEN s.type = 'flore' THEN 1 ELSE 0 END) AS flore_count
       FROM gl_biomes b
  LEFT JOIN gl_species s ON s.biome_slug = b.slug AND s.statut = 'actif'
      GROUP BY b.slug, b.nom, b.order_index
      ORDER BY b.order_index ASC, b.slug ASC`,
    );
    return res.json(rows);
  }),
);

/**
 * GET /api/gl/biomes/visited — mondes des parties de l'élève (hors brouillon) et leurs biomes,
 * pour relire leurs espèces. Tout autre lecteur : liste vide.
 */
router.get(
  '/biomes/visited',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const worlds =
      req.glAuth.userType === 'gl_player' ? await listVisitedWorlds(db, req.glAuth.userId) : [];
    return res.json({ worlds });
  }),
);

/** GET /api/gl/species?biomeSlug= — espèces d'un biome. */
router.get(
  '/species',
  requireGlPermission('gl.read'),
  validate({ query: biomeSlugQuerySchema }),
  asyncHandler(async (req, res) => {
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    if (!biomeSlug) return res.status(400).json({ error: 'biomeSlug requis' });
    const biome = await queryOne('SELECT slug, nom FROM gl_biomes WHERE slug = ? LIMIT 1', [
      biomeSlug,
    ]);
    if (!biome) return res.status(404).json({ error: 'Biome introuvable' });
    const itemsRaw = await queryAll(
      `SELECT id, species_code, biome_slug, type, nom_commun, nom_scientifique, taxon_rank,
            taxon_source, taxon_source_url, groupe, famille,
            statut_iucn, endemique, role_ecologique, adaptations_cles, taille_adulte, poids_adulte,
            regime_alimentaire, longevite, reproduction, observation_terrain, description_courte,
            anecdote, present_dans_qcm, mots_cles, wikipedia_title, wikipedia_url, photo_url, photo_locale, photo_credit,
            photo_licence, photo_licence_url, statut, clade_id
       FROM gl_species
      WHERE biome_slug = ? AND statut = 'actif'
      ORDER BY type ASC, groupe ASC, nom_commun ASC`,
      [biomeSlug],
    );
    const glossaryRows = await loadActiveGlossaryForBiome(biomeSlug);
    const glossaryByKey = buildGlossaryLookupMap(glossaryRows);
    const learnedCodes = await loadSpeciesLearnedCodes(req.glAuth);
    const items = markItemsLearned(
      itemsRaw.map((row) => ({
        ...avecPhotoLocale(row),
        glossaryTerms: matchGlossaryTermsForSpecies(row.mots_cles, glossaryByKey),
      })),
      learnedCodes,
      'species_code',
    );
    return res.json({ biome, items });
  }),
);

/**
 * GET /api/gl/species/autofill?q= — pré-saisie d'une fiche depuis les sources publiques (T23).
 * Même service que `GET /api/plants/autofill` : mêmes clés, mêmes limites, même cache. Lecture
 * seule : la personne choisit ce qu'elle reprend dans l'éditeur. Déclarée avant `/species/:code`.
 */
router.get(
  '/species/autofill',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const { status, body } = await speciesService.autofill(req.query || {});
      return res.status(status).json(body);
    } catch (err) {
      logRouteError(err, req, 'Pré-saisie biodiversité externe en échec');
      return res
        .status(502)
        .json({ error: 'Impossible de récupérer une pré-saisie pour le moment' });
    }
  }),
);

/**
 * POST /api/gl/species/plantnet-identify — identification d'une plante par photos (Pl@ntNet), même
 * service que `POST /api/plants/plantnet-identify` : la clé reste côté serveur, rien n'est écrit.
 */
router.post(
  '/species/plantnet-identify',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const { status, body } = await speciesService.plantnetIdentify(req.body);
      return res.status(status).json(body);
    } catch (err) {
      logRouteError(err, req, 'Identification Pl@ntNet en échec');
      return res.status(502).json({ error: 'Identification Pl@ntNet temporairement indisponible' });
    }
  }),
);

/** GET /api/gl/species/:code — fiche d'une espèce par code (deep-link « Voir » du carnet). */
router.get(
  '/species/:code',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const code = String(req.params?.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code espèce requis' });
    const row = await loadAdminSpeciesDetail(code);
    if (!row) return res.status(404).json({ error: 'Espèce introuvable' });
    // C9 (audit 30/11) : une espèce archivée ne se sert qu'au staff du contenu.
    if (row.statut !== 'actif' && !hasGlPermission(req.glAuth, 'gl.content.manage')) {
      return res.status(404).json({ error: 'Espèce introuvable' });
    }
    const glossaryRows = await loadActiveGlossaryForBiome(row.biome_slug);
    const glossaryByKey = buildGlossaryLookupMap(glossaryRows);
    const learnedCodes = await loadSpeciesLearnedCodes(req.glAuth);
    const [species] = markItemsLearned(
      [{ ...row, glossaryTerms: matchGlossaryTermsForSpecies(row.mots_cles, glossaryByKey) }],
      learnedCodes,
      'species_code',
    );
    return res.json({ species });
  }),
);

/**
 * GET /api/gl/species/:code/clade-path — fil « Êtres vivants › … » de l'espèce, avec le caractère
 * partagé de chaque groupe. Arbre réduit du collège ; `?profile=complet` : tous les groupes.
 * `path: []` pour une espèce sans groupe : la fiche n'affiche alors rien.
 */
router.get(
  '/species/:code/clade-path',
  requireGlPermission('gl.read'),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    const row = await queryOne(
      'SELECT clade_id, statut FROM gl_species WHERE species_code = ? LIMIT 1',
      [code],
    );
    if (!row || (row.statut !== 'actif' && !hasGlPermission(req.glAuth, 'gl.content.manage'))) {
      return res.status(404).json({ error: 'Espèce introuvable' });
    }
    if (!row.clade_id) return res.json({ path: [], collapsed: false });
    const profile = req.query?.profile === 'complet' ? null : COLLAPSE_PROFILE_COLLEGE;
    return res.json(cladePath(await loadAllClades(), row.clade_id, profile));
  }),
);

const ADMIN_SPECIES_LIST_LIMIT = 500;

function handleSpeciesCrudError(res, err) {
  // AP2 : une panne (pilote SQL, système) n'expose jamais son message.
  if (looksInternal(err) && !isBusinessError(err)) return sendSafeError(res, err);
  const status = err.statusCode || 400;
  return res.status(status).json({
    error: err.message || 'Opération impossible',
    details: Array.isArray(err.details) ? err.details : undefined,
  });
}

async function loadAdminSpeciesDetail(code) {
  const row = await queryOne(
    `SELECT id, species_code, biome_slug, type, nom_commun, nom_scientifique, taxon_rank,
            taxon_source, taxon_source_url, groupe, famille,
            statut_iucn, endemique, role_ecologique, adaptations_cles, taille_adulte, poids_adulte,
            regime_alimentaire, longevite, reproduction, observation_terrain, description_courte,
            anecdote, present_dans_qcm, mots_cles, wikipedia_title, wikipedia_url, photo_url, photo_locale, photo_credit,
            photo_licence, photo_licence_url, statut, clade_id
       FROM gl_species
      WHERE species_code = ?
      LIMIT 1`,
    [code],
  );
  return row ? avecPhotoLocale(row) : null;
}

function filterSpeciesAdminList(rows, { type, q }) {
  let items = rows;
  if (type) items = items.filter((row) => row.type === type);
  if (q) {
    const needle = String(q).toLowerCase();
    items = items.filter((row) => {
      const hay =
        `${row.nom_commun} ${row.nom_scientifique || ''} ${row.species_code}`.toLowerCase();
      return hay.includes(needle);
    });
  }
  return items;
}

/** GET /api/gl/admin/clades — groupes proposés par l'éditeur d'espèces (ils se gèrent côté ForetMap). */
router.get(
  '/admin/clades',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const items = (await loadAllClades()).map(({ id, parent_id, name, label_simple }) => ({
      id,
      parent_id,
      name,
      label_simple,
    }));
    return res.json({ items });
  }),
);

/** GET /api/gl/admin/species/next-code — prochain code SP#### suggéré. */
router.get(
  '/admin/species/next-code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const species_code = await allocateNextSpeciesCode(queryAll);
    return res.json({ species_code });
  }),
);

/** GET /api/gl/admin/species — liste admin par biome. */
router.get(
  '/admin/species',
  requireGlPermission('gl.content.manage'),
  validate({ query: biomeSlugQuerySchema }),
  asyncHandler(async (req, res) => {
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    if (!biomeSlug) return res.status(400).json({ error: 'biomeSlug requis' });
    const biome = await queryOne('SELECT slug, nom FROM gl_biomes WHERE slug = ? LIMIT 1', [
      biomeSlug,
    ]);
    if (!biome) return res.status(404).json({ error: 'Biome introuvable' });

    const type = normalizeOptionalFilter(req.query?.type);
    const q = normalizeOptionalFilter(req.query?.q);
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statutClause = statutRaw === 'all' ? '' : " AND statut = 'actif' ";

    const rows = await queryAll(
      `SELECT species_code, biome_slug, type, nom_commun, nom_scientifique, groupe, statut
       FROM gl_species
      WHERE biome_slug = ?${statutClause}
      ORDER BY type ASC, nom_commun ASC
      LIMIT ${ADMIN_SPECIES_LIST_LIMIT}`,
      [biomeSlug],
    );

    const items = filterSpeciesAdminList(rows, { type, q });
    return res.json({ biome, items, total: items.length });
  }),
);

/** POST /api/gl/admin/species — création. */
router.post(
  '/admin/species',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const explicitCode = String(req.body?.species_code || '').trim();
      const result = await upsertSpeciesRow({ queryAll, execute }, req.body || {}, {
        requireNew: Boolean(explicitCode),
      });
      const code = result.payload.species_code;
      const edit_revision = await glEditRevision('gl_species', code);
      const species = await loadAdminSpeciesDetail(code);
      return res.status(201).json({ ok: true, created: result.created, species, edit_revision });
    } catch (err) {
      return handleSpeciesCrudError(res, err);
    }
  }),
);

/** GET /api/gl/admin/species/stats — agrégats catalogue (admin). */
router.get(
  '/admin/species/stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const byBiome = await queryAll(
      `SELECT s.biome_slug, b.nom AS biome_nom, s.type, COUNT(*) AS effectif
       FROM gl_species s
  INNER JOIN gl_biomes b ON b.slug = s.biome_slug
      WHERE s.statut = 'actif'
      GROUP BY s.biome_slug, b.nom, s.type
      ORDER BY b.order_index ASC, s.type ASC`,
    );
    const total = await queryOne(`SELECT COUNT(*) AS total FROM gl_species WHERE statut = 'actif'`);
    return res.json({
      total: Number(total?.total || 0),
      byBiome,
    });
  }),
);

/** GET /api/gl/admin/species/import/template — modèle XLSX biocénose (especes + biomes_stats). */
router.get(
  '/admin/species/import/template',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const buffer = await buildSpeciesTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="foretmap-gl-modele-biocenose.xlsx"',
    );
    return res.send(buffer);
  }),
);

/** GET /api/gl/admin/species/export — export XLSX ré-importable. */
router.get(
  '/admin/species/export',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const biomeSlug = normalizeBiomeSlug(req.query?.biomeSlug);
    const data = await loadSpeciesExportRows({ queryAll }, { statut, biomeSlug });
    const buffer = await buildSpeciesExportWorkbook(data);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="foretmap-gl-export-biocenose.xlsx"',
    );
    return res.send(buffer);
  }),
);

/** POST /api/gl/admin/species/import — import XLSX espèces/biomes. */
router.post(
  '/admin/species/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    const syncBiomes = req.body?.syncBiomes !== false;
    let parsed;
    try {
      parsed = await resolveImportRows(req.body || {});
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Fichier import invalide',
        trustPlainErrors: true,
        req,
      });
    }
    const { speciesRows, biomeRows } = parsed;
    if (!Array.isArray(speciesRows) || speciesRows.length === 0) {
      return res.status(400).json({ error: 'Feuille especes vide ou absente' });
    }
    if (speciesRows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (max ${MAX_IMPORT_ROWS})` });
    }
    try {
      // G4 (audit 2026-09) : import en transaction, cf. routes/gl/chapters.js.
      const report = await withTransaction(async (tx) =>
        applySpeciesImport({ queryAll: tx.queryAll, execute: tx.execute }, speciesRows, {
          dryRun,
          syncBiomes,
          biomeRows,
        }),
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

/** GET /api/gl/admin/species/:code — fiche admin. */
router.get(
  '/admin/species/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: speciesCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const edit_revision = await glEditRevision('gl_species', code);
    const species = await loadAdminSpeciesDetail(code);
    if (!species) return res.status(404).json({ error: 'Espèce introuvable' });
    return res.json({ species, edit_revision });
  }),
);

/** PUT /api/gl/admin/species/:code — mise à jour. */
router.put(
  '/admin/species/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: speciesCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    try {
      const saved = await withGlEditRevision('gl_species', code, req.body, (body, tx) =>
        upsertSpeciesRow(tx, body, { species_code: code, requireExisting: true }),
      );
      if (saved.error) return res.status(saved.error.status).json(saved.error.body);
      const species = await loadAdminSpeciesDetail(code);
      return res.json({ ok: true, created: false, species, edit_revision: saved.edit_revision });
    } catch (err) {
      return handleSpeciesCrudError(res, err);
    }
  }),
);

/** PATCH /api/gl/admin/species/:code — archivage. */
router.patch(
  '/admin/species/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: speciesCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const existing = await queryOne(
      'SELECT species_code FROM gl_species WHERE species_code = ? LIMIT 1',
      [code],
    );
    if (!existing) return res.status(404).json({ error: 'Espèce introuvable' });
    const statut = normalizeOptionalFilter(req.body?.statut) || 'inactif';
    const saved = await withGlEditRevision('gl_species', code, req.body, (_body, tx) =>
      tx.execute('UPDATE gl_species SET statut = ?, updated_at = NOW() WHERE species_code = ?', [
        statut,
        code,
      ]),
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    const species = await loadAdminSpeciesDetail(code);
    return res.json({ ok: true, species, edit_revision: saved.edit_revision });
  }),
);

module.exports = router;
module.exports.biomeSlugQuerySchema = biomeSlugQuerySchema; // exporté pour test no-DB du contrat O7
module.exports.speciesCodeParamsSchema = speciesCodeParamsSchema; // exporté pour test no-DB du contrat O7
