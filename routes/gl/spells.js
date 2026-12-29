const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const { requireGlPermission, isMj } = require('../../middleware/requireGlAuth');
const {
  resolveImportRows,
  applySpellsImport,
  upsertSpellRow,
  allocateNextSpellCode,
  MAX_IMPORT_ROWS,
  buildSpellsTemplateWorkbook,
  buildSpellsExportWorkbook,
  loadSpellsExportRows,
} = require('../../lib/glSpellsImport');
const {
  SPELL_LISIBLE_SQL,
  normalizeSpellCodeList,
  parseSpellCodesFromQuery,
} = require('../../lib/glChapterSpells');
const { buildSpellBulkPatch, buildSpellBulkUpdateSql } = require('../../lib/glSpellBulkPatch');
const {
  updateTenirSpell,
  createTenirSpell,
  tenirSpellToDto,
  tenirSpellToFileEntry,
} = require('../../lib/glSpellTenirEdit');
const { reloadTenirSpellFromFile, codesSortsDuFichier } = require('../../lib/glTenirSync');
const { logAudit } = require('../../lib/auditLog');
const { z, validate } = require('../../lib/validate');
const asyncHandler = require('../../lib/asyncHandler');
const { sendSafeError, looksInternal, isBusinessError } = require('../../lib/safeErrorResponse');
const {
  glEditRevision,
  withGlEditRevision,
  withOpenGlEditRevision,
} = require('../../lib/glEditRevision');
const {
  normalizeOptionalString: normalizeOptionalFilter,
} = require('../../lib/shared/httpHelpers');

const router = express.Router();

/**
 * Un sort qu'un réglage éteint (`SORTS_A_REGLAGE`, ex. Relance et `gameplay.tenir_relance`)
 * l'est-il en ce moment ? L'éditeur du grimoire le dit au prof : le régler ici ne le rallume pas.
 */
async function eteintParReglage(code) {
  const { SORTS_A_REGLAGE, sortEteintParReglage } = require('../../lib/shared/glTenirEscalierCore');
  if (!SORTS_A_REGLAGE[String(code || '')]) return false;
  const { getGameplaySettings } = require('../../lib/glSettings');
  const { resolveTenirSettings } = require('../../lib/glTenir');
  return sortEteintParReglage(resolveTenirSettings(await getGameplaySettings(), null), code);
}

// O7 — query `GET /spells` : reproduit exactement l'ancienne validation manuelle
// `const spellCodes = parseSpellCodesFromQuery(req.query); if (spellCodes.length === 0) -> 400`.
// La vérification est portée au niveau racine (path vide) pour que `formatZodError` renvoie le
// message tel quel (sans préfixe de chemin) et pour tolérer un query null/undefined comme
// `parseSpellCodesFromQuery` (qui retourne []). Le query n'est PAS transformé : le handler refait
// l'appel `parseSpellCodesFromQuery(req.query)` lui-même.
const spellCodesQuerySchema = z.unknown().superRefine((q, ctx) => {
  const spellCodes = parseSpellCodesFromQuery(q == null ? null : q);
  if (spellCodes.length === 0) {
    ctx.addIssue({
      code: 'custom',
      message: 'spellCodes requis (liste de codes séparés par des virgules)',
      path: [],
    });
  }
});

// O7 — query `GET /admin/spells` : reproduit exactement `normalizeCategorySlug(req.query?.categorySlug)`
// suivi de `if (!categorySlug) -> 400 'categorySlug requis'`. Refine au niveau racine (path vide)
// pour préserver le message verbatim et tolérer un query null/undefined comme l'opérateur `?.`
// d'origine. Le query n'est PAS transformé : le handler continue de lire/normaliser lui-même.
const categorySlugQuerySchema = z.unknown().superRefine((q, ctx) => {
  const slug = normalizeCategorySlug(q == null ? null : q.categorySlug);
  if (!slug) ctx.addIssue({ code: 'custom', message: 'categorySlug requis', path: [] });
});

// O7 — param `:code` des routes sort (`GET /spells/:code`, `GET|PUT|DELETE /admin/spells/:code`) :
// reproduit exactement `String(req.params.code || '').trim().toUpperCase()` suivi de
// `if (!code) -> 400 'Code invalide'`. Refine au niveau racine (path vide) pour préserver le message
// verbatim. Le param n'est PAS transformé : le handler refait le trim/upper lui-même.
const spellCodeParamsSchema = z.unknown().superRefine((p, ctx) => {
  const code = String((p == null ? '' : p.code) || '')
    .trim()
    .toUpperCase();
  if (!code) ctx.addIssue({ code: 'custom', message: 'Code invalide', path: [] });
});

function normalizeCategorySlug(value) {
  if (value == null) return null;
  const s = String(value).trim().toLowerCase();
  return s.length > 0 ? s : null;
}

function handleSpellCrudError(res, err) {
  // AP2 : une panne (pilote SQL, système) n'expose jamais son message.
  if (looksInternal(err) && !isBusinessError(err)) return sendSafeError(res, err);
  const status = err.statusCode || 400;
  return res.status(status).json({
    error: err.message || 'Opération impossible',
    details: Array.isArray(err.details) ? err.details : undefined,
  });
}

const SPELL_LIST_COLUMNS = `
  spell_code, category_slug, nom, emoji, cout_gemmes, cout_coeurs, cout_total_eq,
  portee, cible, timing, effet_court, effet_detaille, limite_usage, cumul,
  statut, source, notes_pedagogiques, cree_le,
  caster_kind, approval_mode, cast_scope
`;

// Audit S12 — projection servie aux comptes `gl.read` (joueurs, observateurs) : mêmes
// champs qu'affichent le catalogue et la fiche, sans `source` ni `notes_pedagogiques`,
// qui sont des notes de préparation destinées au MJ.
const SPELL_PLAYER_COLUMNS = `
  spell_code, category_slug, nom, emoji, cout_gemmes, cout_coeurs, cout_total_eq,
  portee, cible, timing, effet_court, effet_detaille, limite_usage, cumul,
  statut, cree_le,
  caster_kind, approval_mode, cast_scope
`;

async function loadAdminSpellDetail(code) {
  const row = await queryOne(
    `SELECT id, ${SPELL_LIST_COLUMNS}, tenir_v2, modifie_interface_at
       FROM gl_spells
      WHERE spell_code = ?
      LIMIT 1`,
    [code],
  );
  return row || null;
}

/** Fiche sort servie au joueur (popover) : sans les notes de préparation du MJ. */
/** Fiche d'un sort ; hors prof, un sort retiré du jeu est introuvable (`SPELL_LISIBLE_SQL`). */
async function loadPlayerSpellDetail(code, { mj = false } = {}) {
  const row = await queryOne(
    `SELECT id, ${SPELL_PLAYER_COLUMNS}
       FROM gl_spells s
      WHERE spell_code = ?${mj ? '' : ` AND ${SPELL_LISIBLE_SQL}`}
      LIMIT 1`,
    [code],
  );
  return row || null;
}

function filterSpellAdminList(rows, { statut, q }) {
  let items = rows;
  if (statut) items = items.filter((row) => row.statut === statut);
  if (q) {
    const needle = String(q).toLowerCase();
    items = items.filter((row) => {
      const hay = `${row.nom} ${row.spell_code} ${row.effet_court || ''}`.toLowerCase();
      return hay.includes(needle);
    });
  }
  return items;
}

/** GET /api/gl/spell-categories — liste des catégories avec effectifs. */
router.get(
  '/spell-categories',
  requireGlPermission('gl.read'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      `SELECT c.slug, c.nom, c.order_index,
            COUNT(s.id) AS spell_count,
            SUM(CASE WHEN s.statut = 'officiel' THEN 1 ELSE 0 END) AS officiel_count,
            SUM(CASE WHEN s.statut = 'propose' THEN 1 ELSE 0 END) AS propose_count
       FROM gl_spell_categories c
  LEFT JOIN gl_spells s ON s.category_slug = c.slug
      GROUP BY c.slug, c.nom, c.order_index
      ORDER BY c.order_index ASC, c.slug ASC`,
    );
    return res.json(rows);
  }),
);

/** GET /api/gl/spells?spellCodes=SL001,SL002 — sorts filtrés par codes chapitre. */
router.get(
  '/spells',
  requireGlPermission('gl.read'),
  validate({ query: spellCodesQuerySchema }),
  asyncHandler(async (req, res) => {
    const spellCodes = parseSpellCodesFromQuery(req.query);
    if (spellCodes.length === 0) {
      return res
        .status(400)
        .json({ error: 'spellCodes requis (liste de codes séparés par des virgules)' });
    }
    const normalized = normalizeSpellCodeList(spellCodes);
    const placeholders = normalized.map(() => '?').join(', ');
    const items = await queryAll(
      `SELECT id, ${SPELL_PLAYER_COLUMNS}
       FROM gl_spells s
      WHERE spell_code IN (${placeholders})${isMj(req) ? '' : ` AND ${SPELL_LISIBLE_SQL}`}
      ORDER BY category_slug ASC, nom ASC`,
      normalized,
    );
    return res.json({ items, total: items.length });
  }),
);

/** GET /api/gl/spells/:code — détail sort (popover). */
router.get(
  '/spells/:code',
  requireGlPermission('gl.read'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const spell = await loadPlayerSpellDetail(code, { mj: isMj(req) });
    if (!spell) return res.status(404).json({ error: 'Sort introuvable' });
    const category = await queryOne(
      'SELECT slug, nom FROM gl_spell_categories WHERE slug = ? LIMIT 1',
      [spell.category_slug],
    );
    return res.json({ spell, category: category || null });
  }),
);

const ADMIN_SPELL_LIST_LIMIT = 500;

/** GET /api/gl/admin/spells/next-code */
router.get(
  '/admin/spells/next-code',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const spell_code = await allocateNextSpellCode(queryAll);
    return res.json({ spell_code });
  }),
);

/** GET /api/gl/admin/spells — liste admin par catégorie. */
router.get(
  '/admin/spells',
  requireGlPermission('gl.content.manage'),
  validate({ query: categorySlugQuerySchema }),
  asyncHandler(async (req, res) => {
    const categorySlug = normalizeCategorySlug(req.query?.categorySlug);
    if (!categorySlug) return res.status(400).json({ error: 'categorySlug requis' });
    const category = await queryOne(
      'SELECT slug, nom FROM gl_spell_categories WHERE slug = ? LIMIT 1',
      [categorySlug],
    );
    if (!category) return res.status(404).json({ error: 'Catégorie introuvable' });

    const statut = normalizeOptionalFilter(req.query?.statut);
    const q = normalizeOptionalFilter(req.query?.q);
    const statutRaw = String(req.query?.statutFilter || 'all').toLowerCase();
    const statutClause = statutRaw === 'all' ? '' : " AND statut = 'officiel' ";

    const rows = await queryAll(
      `SELECT spell_code, category_slug, nom, emoji, cout_gemmes, cout_coeurs, cout_total_eq,
              statut, caster_kind, approval_mode, cast_scope, tenir_v2, modifie_interface_at
       FROM gl_spells
      WHERE category_slug = ?${statutClause}
      ORDER BY nom ASC
      LIMIT ${ADMIN_SPELL_LIST_LIMIT}`,
      [categorySlug],
    );

    const items = filterSpellAdminList(rows, { statut, q });
    return res.json({ category, items, total: items.length });
  }),
);

/** GET /api/gl/admin/spells/all — liste complète (sélection chapitre). */
router.get(
  '/admin/spells/all',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      `SELECT s.spell_code, s.nom, s.emoji, s.category_slug, c.nom AS category_nom, s.statut
       FROM gl_spells s
  INNER JOIN gl_spell_categories c ON c.slug = s.category_slug
      ORDER BY c.order_index ASC, s.nom ASC`,
    );
    return res.json({ items: rows });
  }),
);

/** POST /api/gl/admin/spells */
router.post(
  '/admin/spells',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const explicitCode = String(req.body?.spell_code || req.body?.id || '').trim();
      const result = await upsertSpellRow({ queryAll, execute }, req.body || {}, {
        requireNew: Boolean(explicitCode),
      });
      const code = result.payload.spell_code;
      const edit_revision = await glEditRevision('gl_spells', code);
      const spell = await loadAdminSpellDetail(code);
      return res.status(201).json({ ok: true, created: result.created, spell, edit_revision });
    } catch (err) {
      return handleSpellCrudError(res, err);
    }
  }),
);

/**
 * POST /api/gl/admin/spells/bulk — édition en masse des options d'une sélection de sorts.
 * Body : `{ codes?: string[], categorySlug?: string, patch: { caster_kind?, approval_mode?,
 * cast_scope?, statut? } }`. `codes` prime ; à défaut `categorySlug` cible toute la
 * catégorie (les codes sont alors résolus côté serveur pour être retournés à l'appelant).
 * `open_code` + `expected_revision` : sort ouvert dans l'éditeur, dont la révision est contrôlée
 * et rendue à jour (`lib/glEditRevision.js`).
 */
router.post(
  '/admin/spells/bulk',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const { patch, errors } = buildSpellBulkPatch(req.body?.patch || {});
    if (errors.length) return res.status(400).json({ error: errors[0].error, errors });
    if (!Object.keys(patch).length) {
      return res.status(400).json({ error: 'Aucun champ à modifier' });
    }

    let codes = normalizeSpellCodeList(req.body?.codes ?? req.body?.spellCodes);
    const categorySlug = normalizeCategorySlug(req.body?.categorySlug);
    if (codes.length === 0 && categorySlug) {
      const rows = await queryAll('SELECT spell_code FROM gl_spells WHERE category_slug = ?', [
        categorySlug,
      ]);
      codes = normalizeSpellCodeList(rows.map((row) => row.spell_code));
    }
    if (codes.length === 0) {
      return res.status(400).json({ error: 'Aucun sortilège sélectionné' });
    }
    if (codes.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de sortilèges (max ${MAX_IMPORT_ROWS})` });
    }

    const { setSql, params } = buildSpellBulkUpdateSql(patch);
    const placeholders = codes.map(() => '?').join(', ');
    const saved = await withOpenGlEditRevision('gl_spells', req.body, { execute }, (dbx) =>
      dbx.execute(
        `UPDATE gl_spells SET ${setSql}, updated_at = NOW()
        WHERE spell_code IN (${placeholders})`,
        [...params, ...codes],
      ),
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    return res.json({
      ok: true,
      edit_revision: saved.edit_revision,
      requested: codes.length,
      updated: saved.result?.affectedRows ?? 0,
      codes,
      patch,
    });
  }),
);

/** GET /api/gl/admin/spells/stats */
router.get(
  '/admin/spells/stats',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const byCategory = await queryAll(
      `SELECT s.category_slug, c.nom AS category_nom, s.statut, COUNT(*) AS effectif
       FROM gl_spells s
  INNER JOIN gl_spell_categories c ON c.slug = s.category_slug
      GROUP BY s.category_slug, c.nom, s.statut
      ORDER BY c.order_index ASC, s.statut ASC`,
    );
    const total = await queryOne('SELECT COUNT(*) AS total FROM gl_spells');
    return res.json({
      total: Number(total?.total || 0),
      byCategory,
    });
  }),
);

/** GET /api/gl/admin/spells/import/template */
router.get(
  '/admin/spells/import/template',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const buffer = await buildSpellsTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="foretmap-gl-modele-sortileges.xlsx"',
    );
    return res.send(buffer);
  }),
);

/** GET /api/gl/admin/spells/export */
router.get(
  '/admin/spells/export',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'all').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : statutRaw;
    const categorySlug = normalizeCategorySlug(req.query?.categorySlug);
    const data = await loadSpellsExportRows({ queryAll }, { statut, categorySlug });
    const buffer = await buildSpellsExportWorkbook(data);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="foretmap-gl-export-sortileges.xlsx"',
    );
    return res.send(buffer);
  }),
);

/** POST /api/gl/admin/spells/import */
router.post(
  '/admin/spells/import',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    const syncCategories = req.body?.syncCategories !== false;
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
    const { spellRows, categoryRows } = parsed;
    if (!Array.isArray(spellRows) || spellRows.length === 0) {
      return res.status(400).json({ error: 'Feuille sortileges vide ou absente' });
    }
    if (spellRows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (max ${MAX_IMPORT_ROWS})` });
    }
    try {
      // G4 (audit 2026-09) : import en transaction, cf. routes/gl/chapters.js.
      const report = await withTransaction(async (tx) =>
        applySpellsImport({ queryAll: tx.queryAll, execute: tx.execute }, spellRows, {
          dryRun,
          syncCategories,
          categoryRows,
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

/** GET /api/gl/admin/spells/:code */
router.get(
  '/admin/spells/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const edit_revision = await glEditRevision('gl_spells', code);
    const spell = await loadAdminSpellDetail(code);
    if (!spell) return res.status(404).json({ error: 'Sort introuvable' });
    return res.json({ spell, edit_revision });
  }),
);

/** PUT /api/gl/admin/spells/:code */
router.put(
  '/admin/spells/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    try {
      const saved = await withGlEditRevision('gl_spells', code, req.body, (body, tx) =>
        upsertSpellRow(tx, body, { spell_code: code, requireExisting: true }),
      );
      if (saved.error) return res.status(saved.error.status).json(saved.error.body);
      const spell = await loadAdminSpellDetail(code);
      return res.json({ ok: true, created: false, spell, edit_revision: saved.edit_revision });
    } catch (err) {
      return handleSpellCrudError(res, err);
    }
  }),
);

/**
 * POST /api/gl/admin/spells/tenir — crée un sort du grimoire v2 de toute pièce (type d'effet
 * connu du moteur). Code SL### attribué par le serveur ; né « modifié depuis l'interface ».
 */
router.post(
  '/admin/spells/tenir',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const result = await withTransaction((tx) => createTenirSpell(tx, req.body || {}));
    if (result.status !== 201) {
      return res
        .status(result.status)
        .json({ error: result.error, ...(result.details ? { details: result.details } : {}) });
    }
    const code = result.spell.spell_code;
    await logAudit('gl_spell_tenir_create', 'gl_spells', code, 'Sort du grimoire créé', {
      req,
      payload: { fields: Object.keys(req.body || {}) },
    });
    const row = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
    return res.status(201).json({
      ok: true,
      created: true,
      spell: result.spell,
      entreeFichier: tenirSpellToFileEntry(row),
      dansFichier: codesSortsDuFichier().has(code),
      eteintParReglage: await eteintParReglage(code),
    });
  }),
);

function normalizeParamCode(req) {
  return String(req.params.code || '')
    .trim()
    .toUpperCase();
}

/**
 * GET /api/gl/admin/spells/:code/tenir — réglages de jeu d'un sort du grimoire v2 (effet
 * automatique, fenêtre, limite, exécution…) et son entrée au format `sorts.json`.
 */
router.get(
  '/admin/spells/:code/tenir',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = normalizeParamCode(req);
    const edit_revision = await glEditRevision('gl_spells', code);
    const row = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
    if (!row) return res.status(404).json({ error: 'Sort introuvable' });
    if (Number(row.tenir_v2) !== 1) {
      return res
        .status(409)
        .json({ error: 'Ce sort n’appartient pas au grimoire « Tenir à deux »' });
    }
    return res.json({
      spell: tenirSpellToDto(row),
      edit_revision,
      entreeFichier: tenirSpellToFileEntry(row),
      dansFichier: codesSortsDuFichier().has(code),
      eteintParReglage: await eteintParReglage(code),
    });
  }),
);

/**
 * PUT /api/gl/admin/spells/:code/tenir — règle un sort du grimoire v2 depuis l'interface.
 * Mêmes règles que le chargeur de `sorts.json` ; le sort est marqué « modifié depuis
 * l'interface » et la synchronisation du fichier ne le réécrit plus.
 */
router.put(
  '/admin/spells/:code/tenir',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = normalizeParamCode(req);
    const saved = await withGlEditRevision('gl_spells', code, req.body, (body, tx) =>
      updateTenirSpell(tx, code, body),
    );
    if (saved.error) return res.status(saved.error.status).json(saved.error.body);
    const { result } = saved;
    if (result.status !== 200) {
      return res
        .status(result.status)
        .json({ error: result.error, ...(result.details ? { details: result.details } : {}) });
    }
    await logAudit('gl_spell_tenir_update', 'gl_spells', code, 'Sort du grimoire réglé', {
      req,
      payload: { fields: Object.keys(req.body || {}) },
    });
    const row = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
    return res.json({
      ok: true,
      spell: result.spell,
      edit_revision: saved.edit_revision,
      entreeFichier: tenirSpellToFileEntry(row),
      dansFichier: codesSortsDuFichier().has(code),
      eteintParReglage: await eteintParReglage(code),
    });
  }),
);

/**
 * POST /api/gl/admin/spells/:code/tenir/revenir-fichier — recharge ce sort depuis
 * `sorts.json` et efface la marque « modifié depuis l'interface ».
 */
router.post(
  '/admin/spells/:code/tenir/revenir-fichier',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = normalizeParamCode(req);
    const row = await queryOne(
      'SELECT spell_code, tenir_v2 FROM gl_spells WHERE spell_code = ? LIMIT 1',
      [code],
    );
    if (!row) return res.status(404).json({ error: 'Sort introuvable' });
    if (Number(row.tenir_v2) !== 1) {
      return res
        .status(409)
        .json({ error: 'Ce sort n’appartient pas au grimoire « Tenir à deux »' });
    }
    const report = await reloadTenirSpellFromFile({ queryOne, queryAll, execute }, code);
    if (report.refuse || report.upserted !== 1) {
      return res.status(409).json({
        error: 'Version du fichier introuvable ou invalide pour ce sort',
        details: [...report.errors],
      });
    }
    await logAudit(
      'gl_spell_tenir_reset',
      'gl_spells',
      code,
      'Sort du grimoire remis à la version du fichier',
      { req },
    );
    const edit_revision = await glEditRevision('gl_spells', code);
    const saved = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
    return res.json({
      ok: true,
      spell: tenirSpellToDto(saved),
      edit_revision,
      entreeFichier: tenirSpellToFileEntry(saved),
      dansFichier: codesSortsDuFichier().has(code),
      eteintParReglage: await eteintParReglage(code),
    });
  }),
);

/** DELETE /api/gl/admin/spells/:code */
router.delete(
  '/admin/spells/:code',
  requireGlPermission('gl.content.manage'),
  validate({ params: spellCodeParamsSchema }),
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase();
    if (!code) return res.status(400).json({ error: 'Code invalide' });
    const existing = await queryOne(
      'SELECT spell_code FROM gl_spells WHERE spell_code = ? LIMIT 1',
      [code],
    );
    if (!existing) return res.status(404).json({ error: 'Sort introuvable' });
    // Suppression complète même si le sort est lié à des chapitres : la FK
    // gl_chapter_spells → gl_spells est en ON DELETE RESTRICT, on retire donc
    // d'abord les liens chapitre dans la même transaction (les chapitres restent,
    // ils perdent simplement ce sort de leur liste). Compteur exposé pour info UI.
    const unlinkedChapters = await withTransaction(async (tx) => {
      const { affectedRows } = await tx.execute(
        'DELETE FROM gl_chapter_spells WHERE spell_code = ?',
        [code],
      );
      await tx.execute('DELETE FROM gl_spells WHERE spell_code = ?', [code]);
      return Number(affectedRows || 0);
    });
    return res.json({ ok: true, deleted: code, unlinkedChapters });
  }),
);

module.exports = router;
module.exports.spellCodesQuerySchema = spellCodesQuerySchema; // exporté pour test no-DB du contrat O7
module.exports.categorySlugQuerySchema = categorySlugQuerySchema; // exporté pour test no-DB du contrat O7
module.exports.spellCodeParamsSchema = spellCodeParamsSchema; // exporté pour test no-DB du contrat O7
