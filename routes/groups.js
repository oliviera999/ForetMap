const express = require('express');
const crypto = require('node:crypto');
const { queryAll, queryOne, execute, withTransaction } = require('../database');
const { requireAuth, hasPermission } = require('../middleware/requireTeacher');
const asyncHandler = require('../lib/asyncHandler');
const { publicErrorMessage } = require('../lib/shared/publicError');
const { rethrowSlugConflict } = require('../lib/slugConflict');
const {
  normalizeId,
  canReadGroups,
  canManageGroups,
  canBypassGroupScope,
  isGroupInManageScope,
  findUsersOutsideManageScope,
  getAllGroups,
  getUserAccessibleGroupIds,
  getScopedStudentIds,
} = require('../lib/groupScope');
const { z, validate } = require('../lib/validate');
const { recomputeGroupMembersRoles, recomputeUsersRoles } = require('../lib/effectiveRole');
const {
  addUserToGroup,
  removeUserFromGroup,
  findUsersNotRemovableBy,
  REMOVAL_RANK_REFUSED_ERROR,
} = require('../lib/groupMembers');
const {
  canManageGroupDefaultRole,
  validateGroupDefaultRole,
  checkGroupJoinAllowed,
  checkGroupJoinAllowedById,
  loadGroupWithDefaultRole,
  isGroupConferrableRole,
  ROLE_OPENS_TEACHER_ACCESS_SQL,
} = require('../lib/groupDefaultRolePolicy');
const { logAudit } = require('../lib/auditLog');
const { slugify } = require('../lib/shared/slug');
const { normalizeLearnerNiveau, LEARNER_NIVEAU_VALUES } = require('../lib/pedagoScales');
const { groupNiveauAnnotations } = require('../lib/pedago/groupLevel');
const {
  BALANCES,
  MIN_TEAM_COUNT,
  MAX_STUDENTS,
  MAX_PAIRS,
  GroupTeamsError,
  buildGroupTeams,
} = require('../lib/groupTeams');

const CURRICULUM_NIVEAU_ERROR = `curriculum_niveau invalide (${LEARNER_NIVEAU_VALUES.join('|')})`;

/**
 * Niveau de la classe reçu d'un formulaire (échelle unique de l'apprenant, migration 301).
 * `undefined` : champ absent ; `null` : vidé (hériter du parent) ; `{ error }` : hors liste.
 */
function parseCurriculumNiveauInput(raw) {
  if (raw === undefined) return undefined;
  if (raw == null || String(raw).trim() === '') return null;
  return normalizeLearnerNiveau(raw) || { error: CURRICULUM_NIVEAU_ERROR };
}

const router = express.Router();

// O7 — Garde d'autorisation extraite en middleware pour POST / : reproduit à l'identique la garde
// `if (!canManageGroups(req.auth)) return res.status(403)...` qui ouvrait le handler, mais en amont
// du middleware `validate`. Indispensable pour conserver l'ordre 403-avant-400 d'origine (un
// non-manager au corps invalide reçoit toujours 403, jamais 400). Même message, même code.
function requireGroupManagement(req, res, next) {
  if (!canManageGroups(req.auth)) {
    return res.status(403).json({ error: 'Permission insuffisante' });
  }
  return next();
}

function normalizeKind(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase();
  if (!raw) return 'class';
  if (['class', 'team', 'unit', 'club'].includes(raw)) return raw;
  return null;
}

function uniqueStrings(values) {
  return [...new Set((values || []).map((v) => String(v || '').trim()).filter(Boolean))];
}

function parseBooleanFlag(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const s = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return fallback;
}

/**
 * Imposer le profil d'un groupe (`force_default_role`) suppose d'avoir choisi ce profil :
 * « imposer la règle automatique » n'aurait pas de sens. Refusé à l'écriture plutôt que
 * silencieusement sans effet — un réglage coché qui ne fait rien est pire qu'un refus.
 */
function forceDefaultRoleError(forceDefaultRole, defaultRoleId) {
  if (!forceDefaultRole || defaultRoleId) return null;
  return 'force_default_role exige un profil par défaut (default_role_id)';
}

/**
 * Enrichit un lot de groupes en 2 requêtes batch (rôle par défaut, classe GL) —
 * remplace le « 2 queryOne par groupe » de la liste (N+1).
 */
async function enrichGroupRows(rows) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return [];
  const roleIds = [...new Set(list.map((r) => r.default_role_id).filter(Boolean))];
  const groupIds = list.map((r) => r.id);
  const [roleRows, glClassRows] = await Promise.all([
    roleIds.length
      ? queryAll(
          `SELECT r.id, r.slug, r.display_name, r.\`rank\`,
                  ${ROLE_OPENS_TEACHER_ACCESS_SQL} AS opens_teacher_access
             FROM roles r WHERE r.id IN (${roleIds.map(() => '?').join(',')})`,
          roleIds,
        )
      : [],
    queryAll(
      `SELECT id, name, foretmap_group_id FROM gl_classes
        WHERE foretmap_group_id IN (${groupIds.map(() => '?').join(',')})`,
      groupIds,
    ),
  ]);
  const roleById = new Map(roleRows.map((r) => [String(r.id), r]));
  // Reproduit le LIMIT 1 par groupe : première classe rencontrée pour un groupe.
  const glClassByGroupId = new Map();
  for (const c of glClassRows) {
    const key = String(c.foretmap_group_id);
    if (!glClassByGroupId.has(key)) glClassByGroupId.set(key, c);
  }
  return list.map((row) => {
    const role = row.default_role_id ? roleById.get(String(row.default_role_id)) || null : null;
    const glClass = glClassByGroupId.get(String(row.id)) || null;
    return {
      ...row,
      default_role_slug: role?.slug ?? row.default_role_slug ?? null,
      default_role_display_name: role?.display_name ?? row.default_role_display_name ?? null,
      default_role_rank: role?.rank != null ? Number(role.rank) : null,
      // Faux pour un profil par défaut hors profils élèves (donnée antérieure à la garde
      // d'écriture) : il n'est conféré à aucun membre (`lib/effectiveRole.js`).
      default_role_conferrable: role ? isGroupConferrableRole(role) : null,
      force_default_role: Number(row.force_default_role) !== 0,
      gl_class_id: glClass?.id ?? row.gl_class_id ?? null,
      gl_class_name: glClass?.name ?? null,
    };
  });
}

async function enrichGroupRow(row) {
  if (!row) return row;
  const [enriched] = await enrichGroupRows([row]);
  return enriched;
}

// O7 — Schéma zod du corps de POST / (création de groupe). Reproduit exactement la validation
// manuelle : normalisation permissive de chaque champ (`slugify(slug || name)`, `name` trimé,
// `description`/`parent_group_id` via `normalizeId`, `kind` via `normalizeKind`), puis les gardes 400
// dans l'ordre d'origine — `!slug || !name` → 'slug et name requis', sinon `!kind` →
// 'kind invalide (class|team|unit|club)'. Les messages restent au niveau racine (path vide) pour que
// `formatZodError` les renvoie tels quels. La vérification d'existence du parent (dépendante de la
// base) reste dans le handler, qui lit les champs normalisés depuis `req.body`.
const createGroupBodySchema = z
  .object({})
  .loose()
  .transform((b) => ({
    slug: slugify(b.slug || b.name),
    name: String(b.name || '').trim(),
    description: normalizeId(b.description),
    kind: normalizeKind(b.kind),
    parent_group_id: normalizeId(b.parent_group_id),
    default_role_id:
      b.default_role_id === undefined || b.default_role_id === null || b.default_role_id === ''
        ? null
        : b.default_role_id,
    force_default_role: b.force_default_role,
    // Niveau de la classe, proposé par le formulaire d'après le nom (décision Q5, 25/09/2026) ;
    // absent du corps normalisé quand il n'est pas envoyé.
    ...(b.curriculum_niveau !== undefined
      ? { curriculum_niveau: parseCurriculumNiveauInput(b.curriculum_niveau) }
      : {}),
  }))
  .superRefine((d, ctx) => {
    if (!d.slug || !d.name)
      ctx.addIssue({ code: 'custom', message: 'slug et name requis', path: [] });
    else if (!d.kind)
      ctx.addIssue({ code: 'custom', message: 'kind invalide (class|team|unit|club)', path: [] });
    else if (d.curriculum_niveau && typeof d.curriculum_niveau === 'object')
      ctx.addIssue({ code: 'custom', message: d.curriculum_niveau.error, path: [] });
  });

async function fetchGroupMembers(groupIds) {
  if (!groupIds.length) return new Map();
  const rows = await queryAll(
    `SELECT gm.group_id, gm.user_id, gm.user_type, u.is_active,
            r.slug AS role_slug, r.display_name AS role_display_name,
            COALESCE(NULLIF(u.display_name, ''), NULLIF(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')), ''), u.pseudo, u.email, u.id) AS user_label
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.user_type = u.user_type AND ur.is_primary = 1
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE gm.group_id IN (${groupIds.map(() => '?').join(',')})
      ORDER BY gm.group_id ASC, gm.user_type DESC, user_label ASC`,
    groupIds,
  );
  const byGroup = new Map();
  for (const row of rows) {
    if (!byGroup.has(row.group_id)) byGroup.set(row.group_id, []);
    byGroup.get(row.group_id).push({
      user_id: row.user_id,
      user_type: row.user_type,
      user_label: row.user_label,
      is_active: Number(row.is_active) !== 0,
      role_slug: row.role_slug ?? null,
      role_display_name: row.role_display_name ?? null,
    });
  }
  return byGroup;
}

/**
 * Membres vus par un **simple membre** du groupe (audit du 19/11/2026, A4) : le prénom seul
 * — ni nom, ni identifiant, ni profil, ni état. Comptes actifs uniquement.
 */
async function fetchGroupMemberFirstNames(groupIds) {
  if (!groupIds.length) return new Map();
  const rows = await queryAll(
    `SELECT gm.group_id, COALESCE(NULLIF(TRIM(u.first_name), ''), NULLIF(TRIM(u.pseudo), '')) AS first_name
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id IN (${groupIds.map(() => '?').join(',')})
        AND u.is_active = 1
      ORDER BY gm.group_id ASC, first_name ASC`,
    groupIds,
  );
  const byGroup = new Map();
  for (const row of rows) {
    if (!row.first_name) continue;
    if (!byGroup.has(row.group_id)) byGroup.set(row.group_id, []);
    byGroup.get(row.group_id).push({ first_name: row.first_name });
  }
  return byGroup;
}

async function fetchGroupScopes(groupIds) {
  if (!groupIds.length) return new Map();
  const rows = await queryAll(
    `SELECT group_id, map_id, project_id
       FROM group_scopes
      WHERE group_id IN (${groupIds.map(() => '?').join(',')})
      ORDER BY group_id ASC, map_id ASC, project_id ASC`,
    groupIds,
  );
  const byGroup = new Map();
  for (const row of rows) {
    if (!byGroup.has(row.group_id)) byGroup.set(row.group_id, []);
    byGroup.get(row.group_id).push({
      map_id: row.map_id || null,
      project_id: row.project_id || null,
    });
  }
  return byGroup;
}

function buildTree(rows) {
  const byId = new Map(rows.map((r) => [r.id, { ...r, children: [] }]));
  const roots = [];
  for (const row of rows) {
    const node = byId.get(row.id);
    if (row.parent_group_id && byId.has(row.parent_group_id)) {
      byId.get(row.parent_group_id).children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

router.use(requireAuth);

router.get(
  '/options',
  asyncHandler(async (req, res) => {
    const scopeGroupIds = await getUserAccessibleGroupIds(req.auth, { includeDescendants: true });
    const bypass = canBypassGroupScope(req.auth);
    if (!canReadGroups(req.auth) && scopeGroupIds.length === 0) {
      return res.json({ groups: [] });
    }
    const rows = await getAllGroups();
    const scoped = (
      bypass ? rows : rows.filter((r) => scopeGroupIds.includes(String(r.id)))
    ).filter((r) => Number(r.is_active) !== 0);
    res.json({
      groups: scoped.map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.slug,
        kind: g.kind,
        parent_group_id: g.parent_group_id || null,
        default_role_id: g.default_role_id ?? null,
        force_default_role: Number(g.force_default_role) !== 0,
        pedago_level: g.pedago_level || null,
        curriculum_niveau: g.curriculum_niveau || null,
      })),
    });
  }),
);

/**
 * F2-B — comptes « en attente de rattachement » : élèves actifs dont le rôle primaire est
 * encore `visiteur` **et qui n'appartiennent à aucun groupe actif**.
 *
 * Le rôle seul ne suffit pas à dire « en attente ». Un visiteur peut très bien être rattaché
 * — à une classe sans accès n3beur, à un club, à un groupe de visite — et rester visiteur
 * parce que c'est le profil voulu : il n'y a alors rien à rattacher, et il gonflait pourtant
 * la pastille d'alerte. Ce qui reste à traiter, c'est le compte qui s'est inscrit seul et
 * n'a encore **aucun** groupe.
 *
 * Minimisation : identité d'affichage seulement (prénom, nom, pseudo, date d'inscription). Pas
 * d'adresse e-mail — elle ne sert pas au rattachement, et la liste est ouverte à tout
 * gestionnaire de groupe.
 */
router.get(
  '/pending-visitors',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `SELECT u.id, u.first_name, u.last_name, u.pseudo, u.created_at
         FROM users u
         JOIN user_roles ur ON ur.user_type = 'student' AND ur.user_id = u.id AND ur.is_primary = 1
         JOIN roles r ON r.id = ur.role_id AND r.slug = 'visiteur'
        WHERE u.user_type = 'student' AND u.is_active = 1
          AND NOT EXISTS (
            SELECT 1
              FROM group_members gm
              INNER JOIN \`groups\` g ON g.id = gm.group_id
             WHERE gm.user_id = u.id
               AND gm.user_type = 'student'
               AND g.is_active = 1
          )
        ORDER BY u.created_at DESC
        LIMIT 500`,
    );
    res.json(rows);
  }),
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const canRead = canReadGroups(req.auth);
    const canManage = canManageGroups(req.auth);
    const scopeGroupIds = await getUserAccessibleGroupIds(req.auth, { includeDescendants: true });
    const bypass = canBypassGroupScope(req.auth);
    if (!canRead && scopeGroupIds.length === 0) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }

    const rows = await getAllGroups();
    // Simple membre (ni `groups.read` ni `groups.manage`) : ses **propres** groupes seulement,
    // sans les sous-groupes, et des membres réduits à leur prénom (audit du 19/11/2026, A4).
    const memberOnly = !canRead;
    const directGroupIds = memberOnly
      ? await getUserAccessibleGroupIds(req.auth, { includeDescendants: false })
      : null;
    let visibleRows;
    if (memberOnly) visibleRows = rows.filter((row) => directGroupIds.includes(String(row.id)));
    else if (bypass) visibleRows = rows;
    else visibleRows = rows.filter((row) => scopeGroupIds.includes(String(row.id)));
    const ids = visibleRows.map((row) => String(row.id));
    const [membersByGroup, scopesByGroup] = await Promise.all([
      memberOnly ? fetchGroupMemberFirstNames(ids) : fetchGroupMembers(ids),
      fetchGroupScopes(ids),
    ]);

    const enrichedRows = await enrichGroupRows(visibleRows);
    // Niveau effectif (hérité compris), manque et proposition d'après le nom : calculés sur
    // TOUS les groupes, un parent hors périmètre transmet quand même son niveau.
    const allById = new Map(rows.map((row) => [String(row.id), row]));
    const list = enrichedRows.map((enriched, i) => ({
      ...enriched,
      ...groupNiveauAnnotations(visibleRows[i], allById),
      parent_group_id: enriched.parent_group_id || null,
      is_active: Number(enriched.is_active) !== 0,
      members: membersByGroup.get(visibleRows[i].id) || [],
      scopes: scopesByGroup.get(visibleRows[i].id) || [],
    }));
    res.json({
      can_manage: canManage,
      // Seuls l'administrateur et le n3boss règlent le profil par défaut / l'imposition.
      can_manage_default_role: canManage && canManageGroupDefaultRole(req.auth),
      groups: list,
      tree: buildTree(list),
    });
  }),
);

router.post(
  '/',
  requireGroupManagement,
  validate({ body: createGroupBodySchema }),
  asyncHandler(async (req, res) => {
    const {
      slug,
      name,
      description,
      kind,
      parent_group_id: parentGroupId,
      curriculum_niveau: curriculumNiveau,
    } = req.body;
    const roleCheck = await validateGroupDefaultRole(req.auth, req.body?.default_role_id);
    if (!roleCheck.ok) return res.status(roleCheck.status).json({ error: roleCheck.error });
    const defaultRoleId = roleCheck.roleId;
    const forceDefaultRole = parseBooleanFlag(req.body?.force_default_role, false);
    if (forceDefaultRole && !canManageGroupDefaultRole(req.auth)) {
      return res
        .status(403)
        .json({ error: 'Seuls un administrateur ou un n3boss imposent un profil' });
    }
    const forceError = forceDefaultRoleError(forceDefaultRole, defaultRoleId);
    if (forceError) return res.status(400).json({ error: forceError });
    if (parentGroupId) {
      const parent = await queryOne('SELECT id FROM `groups` WHERE id = ? LIMIT 1', [
        parentGroupId,
      ]);
      if (!parent) return res.status(400).json({ error: 'parent_group_id introuvable' });
      if (!(await isGroupInManageScope(req.auth, parentGroupId))) {
        return res.status(403).json({ error: 'Groupe hors périmètre' });
      }
    } else if (!canBypassGroupScope(req.auth)) {
      return res.status(403).json({
        error:
          'Sans vue globale, créez uniquement un sous-groupe d’une classe déjà dans votre périmètre',
      });
    }
    const id = crypto.randomUUID();
    try {
      await execute(
        `INSERT INTO \`groups\` (id, slug, name, description, kind, parent_group_id, default_role_id, force_default_role, curriculum_niveau, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          id,
          slug,
          name,
          description,
          kind,
          parentGroupId,
          defaultRoleId,
          forceDefaultRole ? 1 : 0,
          curriculumNiveau || null,
          normalizeId(req.auth?.userId),
        ],
      );
    } catch (err) {
      rethrowSlugConflict(err);
    }
    const created = await enrichGroupRow(
      await queryOne('SELECT * FROM `groups` WHERE id = ? LIMIT 1', [id]),
    );
    await logAudit('create_group', 'group', id, name, {
      req,
      payload: { slug, kind, curriculum_niveau: curriculumNiveau || null },
    });
    res.status(201).json(created);
  }),
);

router.get(
  '/import/template',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const {
      GROUP_TEMPLATE_COLUMNS,
      buildGroupTemplateWorkbookRows,
      csvEscape,
    } = require('../lib/groupImport');
    const { buildWorkbookBuffer, jsonRowsToAoa } = require('../lib/spreadsheet');
    const format = String(req.query?.format || 'csv')
      .trim()
      .toLowerCase();
    const rows = buildGroupTemplateWorkbookRows();
    if (format === 'xlsx') {
      const aoa = jsonRowsToAoa(rows, GROUP_TEMPLATE_COLUMNS);
      const buffer = await buildWorkbookBuffer([{ name: 'groupes', aoa }]);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="foretmap-modele-groupes.xlsx"');
      return res.send(buffer);
    }
    if (format !== 'csv') {
      return res.status(400).json({ error: 'Format invalide (csv ou xlsx)' });
    }
    const BOM = '\uFEFF';
    const header = GROUP_TEMPLATE_COLUMNS.map(csvEscape).join(';');
    const lines = rows.map((row) =>
      GROUP_TEMPLATE_COLUMNS.map((col) => csvEscape(row[col])).join(';'),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="foretmap-modele-groupes.csv"');
    res.send(`${BOM}${header}\r\n${lines.join('\r\n')}\r\n`);
  }),
);

router.post(
  '/import',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const { resolveImportRowsFromBody, importGroupsFromRows } = require('../lib/groupImport');
    const dryRun = !!req.body?.dryRun;
    let rawRows;
    try {
      rawRows = await resolveImportRowsFromBody(req.body || {});
    } catch (err) {
      return res
        .status(400)
        .json({ error: publicErrorMessage(err, 'Fichier invalide', { context: 'groups_import' }) });
    }
    try {
      const report = await importGroupsFromRows(req.auth, rawRows, { dryRun });
      if (!dryRun && report.totals.created > 0) {
        logAudit('groups_import', 'group', null, `Import de ${report.totals.created} groupe(s)`, {
          req,
          payload: { report: report.totals },
        });
      }
      res.json({ report });
    } catch (err) {
      return res.status(400).json({
        error: publicErrorMessage(err, 'Import impossible', { context: 'groups_import' }),
      });
    }
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!canManageGroups(req.auth)) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const id = normalizeId(req.params.id);
    const group = await queryOne('SELECT * FROM `groups` WHERE id = ? LIMIT 1', [id]);
    if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!(await isGroupInManageScope(req.auth, id))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }

    const slug = req.body?.slug !== undefined ? slugify(req.body.slug) : group.slug;
    const name = req.body?.name !== undefined ? String(req.body.name || '').trim() : group.name;
    const description =
      req.body?.description !== undefined ? normalizeId(req.body.description) : group.description;
    const kind = req.body?.kind !== undefined ? normalizeKind(req.body.kind) : group.kind;
    const parentGroupId =
      req.body?.parent_group_id !== undefined
        ? normalizeId(req.body.parent_group_id)
        : group.parent_group_id;
    const isActive =
      req.body?.is_active !== undefined
        ? req.body.is_active
          ? 1
          : 0
        : Number(group.is_active) !== 0
          ? 1
          : 0;
    let defaultRoleId = group.default_role_id ?? null;
    const roleRequested =
      req.body?.default_role_id !== undefined &&
      String(req.body.default_role_id ?? '') !== String(group.default_role_id ?? '');
    if (roleRequested) {
      const roleCheck = await validateGroupDefaultRole(req.auth, req.body.default_role_id);
      if (!roleCheck.ok) return res.status(roleCheck.status).json({ error: roleCheck.error });
      defaultRoleId = roleCheck.roleId;
      if (defaultRoleId == null && !canManageGroupDefaultRole(req.auth)) {
        return res.status(403).json({
          error: 'Seuls un administrateur ou un n3boss règlent le profil par défaut d’un groupe',
        });
      }
    }
    const forceDefaultRole =
      req.body?.force_default_role !== undefined
        ? parseBooleanFlag(req.body.force_default_role, false)
        : Number(group.force_default_role) !== 0;
    if (
      forceDefaultRole !== (Number(group.force_default_role) !== 0) &&
      !canManageGroupDefaultRole(req.auth)
    ) {
      return res
        .status(403)
        .json({ error: 'Seuls un administrateur ou un n3boss imposent un profil' });
    }
    const forceError = forceDefaultRoleError(forceDefaultRole, defaultRoleId);
    if (forceError) return res.status(400).json({ error: forceError });
    if (!slug || !name) return res.status(400).json({ error: 'slug et name requis' });
    if (!kind) return res.status(400).json({ error: 'kind invalide (class|team|unit|club)' });
    const { normalizePedagoLevel } = require('../lib/biodivPedagoLevel');
    let pedagoLevel = normalizePedagoLevel(group.pedago_level);
    if (req.body?.pedago_level !== undefined) {
      if (req.body.pedago_level == null || String(req.body.pedago_level).trim() === '') {
        pedagoLevel = null;
      } else {
        pedagoLevel = normalizePedagoLevel(req.body.pedago_level);
        if (!pedagoLevel) {
          return res
            .status(400)
            .json({ error: 'pedago_level invalide (college|lycee|universite)' });
        }
      }
    }
    // Niveau de la classe (migrations 290 et 301) : LA colonne de niveau des groupes, sur
    // l'échelle unique de l'apprenant (`universite` compris). Il prime sur `pedago_level`.
    let curriculumNiveau = normalizeLearnerNiveau(group.curriculum_niveau);
    const niveauInput = parseCurriculumNiveauInput(req.body?.curriculum_niveau);
    if (niveauInput && typeof niveauInput === 'object') {
      return res.status(400).json({ error: niveauInput.error });
    }
    if (niveauInput !== undefined) curriculumNiveau = niveauInput;
    if (parentGroupId && parentGroupId === id)
      return res.status(400).json({ error: 'Un groupe ne peut pas être son propre parent' });
    // Sans vue globale, on ne crée pas de classe racine (POST) : on n'en fabrique pas non plus
    // en détachant un sous-groupe, et on ne désactive pas une racine qu'on n'aurait pu créer.
    if (!canBypassGroupScope(req.auth)) {
      if (group.parent_group_id && !parentGroupId) {
        return res.status(403).json({
          error: 'Sans vue globale, un sous-groupe ne peut pas être détaché de sa classe',
        });
      }
      if (!group.parent_group_id && isActive === 0 && Number(group.is_active) !== 0) {
        return res.status(403).json({
          error: 'Sans vue globale, une classe racine ne peut pas être désactivée',
        });
      }
    }
    if (parentGroupId) {
      const parent = await queryOne('SELECT id FROM `groups` WHERE id = ? LIMIT 1', [
        parentGroupId,
      ]);
      if (!parent) return res.status(400).json({ error: 'parent_group_id introuvable' });
      // Comme à la création : on ne rattache un groupe qu'à un parent de son périmètre.
      if (
        String(parentGroupId) !== String(group.parent_group_id || '') &&
        !(await isGroupInManageScope(req.auth, parentGroupId))
      ) {
        return res.status(403).json({ error: 'Groupe parent hors périmètre' });
      }
      // Refuser les cycles : si `id` figure dans la chaîne d'ancêtres du nouveau parent,
      // le groupe deviendrait son propre ancêtre (les deux sortiraient de l'arbre
      // et chacun élargirait le périmètre de l'autre).
      const visited = new Set();
      let cursor = parentGroupId;
      while (cursor) {
        if (cursor === id) {
          return res
            .status(400)
            .json({ error: 'Parenté circulaire interdite (le groupe serait son propre ancêtre)' });
        }
        if (visited.has(cursor)) break;
        visited.add(cursor);
        const row = await queryOne('SELECT parent_group_id FROM `groups` WHERE id = ? LIMIT 1', [
          cursor,
        ]);
        cursor = row?.parent_group_id ? normalizeId(row.parent_group_id) : null;
      }
    }

    try {
      await execute(
        `UPDATE \`groups\`
          SET slug = ?, name = ?, description = ?, kind = ?, parent_group_id = ?,
              default_role_id = ?, force_default_role = ?, pedago_level = ?,
              curriculum_niveau = ?, is_active = ?, updated_at = NOW()
        WHERE id = ?`,
        [
          slug,
          name,
          description,
          kind,
          parentGroupId,
          defaultRoleId,
          forceDefaultRole ? 1 : 0,
          pedagoLevel,
          curriculumNiveau,
          isActive,
          id,
        ],
      );
    } catch (err) {
      if (err && (err.errno === 1054 || err.code === 'ER_BAD_FIELD_ERROR')) {
        try {
          await execute(
            `UPDATE \`groups\`
              SET slug = ?, name = ?, description = ?, kind = ?, parent_group_id = ?,
                  default_role_id = ?, force_default_role = ?,
                  is_active = ?, updated_at = NOW()
            WHERE id = ?`,
            [
              slug,
              name,
              description,
              kind,
              parentGroupId,
              defaultRoleId,
              forceDefaultRole ? 1 : 0,
              isActive,
              id,
            ],
          );
        } catch (err2) {
          rethrowSlugConflict(err2);
        }
      } else {
        rethrowSlugConflict(err);
      }
    }

    // Profil par défaut, imposition ou activité modifiés : le profil effectif des membres est
    // recalculé tout de suite (« le plus élevé l'emporte »), sans attendre leur prochain
    // `GET /api/auth/me`. Plus de bouton « Appliquer à tous les membres » : le réglage suffit.
    const membersAffected =
      String(group.default_role_id ?? '') !== String(defaultRoleId ?? '') ||
      (Number(group.force_default_role) !== 0) !== forceDefaultRole ||
      (Number(group.is_active) !== 0 ? 1 : 0) !== isActive;
    const applied = membersAffected
      ? (await recomputeGroupMembersRoles(id)).filter((r) => r.changed).length
      : 0;

    const updated = await enrichGroupRow(
      await queryOne('SELECT * FROM `groups` WHERE id = ? LIMIT 1', [id]),
    );
    await logAudit('update_group', 'group', id, name, {
      req,
      payload: { slug, kind, is_active: isActive, curriculum_niveau: curriculumNiveau },
    });
    res.json(membersAffected ? { ...updated, roles_recomputed: applied } : updated);
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!canManageGroups(req.auth)) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const id = normalizeId(req.params.id);
    const group = await queryOne(
      'SELECT id, name, parent_group_id FROM `groups` WHERE id = ? LIMIT 1',
      [id],
    );
    if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!(await isGroupInManageScope(req.auth, id))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    if (!group.parent_group_id && !canBypassGroupScope(req.auth)) {
      return res.status(403).json({
        error: 'Sans vue globale, une classe racine ne peut pas être supprimée',
      });
    }
    // Membres relevés AVANT la suppression (cascade group_members) pour recalculer leur
    // profil effectif ensuite ; sinon un membre garde un profil issu du groupe supprimé
    // jusqu'à sa prochaine requête /api/auth/me.
    const studentMembers = await queryAll(
      `SELECT DISTINCT gm.user_id FROM group_members gm WHERE gm.group_id = ?`,
      [id],
    );
    // Suppression atomique + détachement des références sans FK (tâches, fils de forum,
    // observations), déclaré par chaque domaine au registre `lib/accounts/cleanerRegistry.js` :
    // sans ce NULLage, elles restaient rattachées à un groupe fantôme après la suppression
    // (effets de filtrage/visibilité). Le tout dans une transaction : le détachement des
    // sous-groupes et la suppression ne peuvent plus diverger.
    const { runGroupDetachCleaners } = require('../lib/accounts/cleanerRegistry');
    await withTransaction(async (tx) => {
      await runGroupDetachCleaners(tx, id);
      // Les sous-groupes remontent d'un cran, sous le parent du groupe supprimé (racines si
      // le groupe supprimé l'était) : un acteur sans vue globale ne les perd plus de son
      // périmètre (audit du 19/11/2026, A11).
      await tx.execute('UPDATE `groups` SET parent_group_id = ? WHERE parent_group_id = ?', [
        group.parent_group_id || null,
        id,
      ]);
      await tx.execute('DELETE FROM `groups` WHERE id = ?', [id]);
    });
    await recomputeUsersRoles(studentMembers.map((row) => row.user_id));
    await logAudit('delete_group', 'group', id, `Suppression groupe ${group.name || id}`, {
      req,
      payload: { name: group.name || null, student_members: studentMembers.length },
    });
    res.json({ ok: true });
  }),
);

/**
 * GET /api/groups/:id — fiche d'un groupe, avec la **même visibilité** que la liste `GET /` :
 * lecture des groupes (`groups.read` / gestion) ou groupe dans son périmètre, et, sans vue
 * globale, seulement un groupe de son périmètre (descendants compris). Les membres ne sont
 * pas listés (nominatif : `GET /:id/members`) mais **comptés** ; les périmètres (cartes,
 * projets) et le niveau effectif sont inclus, comme dans la liste.
 *
 * Déclarée après `/options`, `/pending-visitors` et `/import/template`, segments littéraux
 * que ce paramètre absorberait sinon.
 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = normalizeId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant de groupe requis' });
    const canRead = canReadGroups(req.auth);
    const scopeGroupIds = await getUserAccessibleGroupIds(req.auth, { includeDescendants: true });
    const bypass = canBypassGroupScope(req.auth);
    if (!canRead && scopeGroupIds.length === 0) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const rows = await getAllGroups();
    const row = rows.find((r) => String(r.id) === id);
    if (!row) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!bypass && !scopeGroupIds.includes(id)) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    const [enriched] = await enrichGroupRows([row]);
    const allById = new Map(rows.map((r) => [String(r.id), r]));
    const [counts, scopesByGroup] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS total,
                SUM(gm.user_type = 'student') AS students,
                SUM(gm.user_type = 'teacher') AS teachers,
                SUM(u.is_active = 1) AS active
           FROM group_members gm
           INNER JOIN users u ON u.id = gm.user_id
          WHERE gm.group_id = ?`,
        [id],
      ),
      fetchGroupScopes([id]),
    ]);
    const children = rows
      .filter((r) => String(r.parent_group_id || '') === id)
      .filter((r) => bypass || scopeGroupIds.includes(String(r.id)))
      .map((r) => ({ id: r.id, name: r.name, slug: r.slug, kind: r.kind }));
    res.json({
      ...enriched,
      ...groupNiveauAnnotations(row, allById),
      parent_group_id: enriched.parent_group_id || null,
      is_active: Number(enriched.is_active) !== 0,
      member_counts: {
        total: Number(counts?.total || 0),
        students: Number(counts?.students || 0),
        teachers: Number(counts?.teachers || 0),
        active: Number(counts?.active || 0),
      },
      scopes: scopesByGroup.get(id) || [],
      children,
      can_manage: canManageGroups(req.auth) && (await isGroupInManageScope(req.auth, id)),
    });
  }),
);

router.get(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const groupId = normalizeId(req.params.id);
    // Simple membre : son propre groupe seulement (pas les sous-groupes), prénoms seuls
    // (audit du 19/11/2026, A4). Avec `groups.read` / `groups.manage`, rien ne change.
    if (!canReadGroups(req.auth)) {
      const directIds = await getUserAccessibleGroupIds(req.auth, { includeDescendants: false });
      if (!groupId || !directIds.includes(groupId)) {
        return res.status(403).json({ error: 'Groupe hors périmètre' });
      }
      const firstNames = await fetchGroupMemberFirstNames([groupId]);
      return res.json({ members: firstNames.get(groupId) || [] });
    }
    if (!(await isGroupInManageScope(req.auth, groupId))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    const membersByGroup = await fetchGroupMembers([groupId]);
    res.json({ members: membersByGroup.get(groupId) || [] });
  }),
);

router.put(
  '/:id/members',
  asyncHandler(async (req, res) => {
    if (!canManageGroups(req.auth)) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const groupId = normalizeId(req.params.id);
    const group = await loadGroupWithDefaultRole(groupId);
    if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!(await isGroupInManageScope(req.auth, groupId))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }

    // `manager_user_ids` (ancien « responsable ») est encore accepté et fusionné : le rôle de
    // membre n'a plus d'existence, le périmètre d'un enseignant est son appartenance.
    const memberUserIds = uniqueStrings([
      ...(req.body?.member_user_ids || []),
      ...(req.body?.manager_user_ids || []),
    ]);
    const scopeMapIds = uniqueStrings(req.body?.scope_map_ids || []);
    const scopeProjectIds = uniqueStrings(req.body?.scope_project_ids || []);
    const allUserIds = memberUserIds;
    const previousMembers = await queryAll('SELECT user_id FROM group_members WHERE group_id = ?', [
      groupId,
    ]);

    // Ajouter un membre lui fait conférer le profil par défaut du groupe : même garde de rang
    // que le rattachement unitaire. Réécrire la liste sans nouveau membre reste permis.
    const previousIds = new Set(previousMembers.map((row) => String(row.user_id)));
    // Retirer un membre : hors administrateur, seulement un compte de rang strictement
    // inférieur au sien (décision du 19/11/2026).
    const nextIds = new Set(memberUserIds.map(String));
    const removedIds = [...previousIds].filter((userId) => !nextIds.has(userId));
    const notRemovable = await findUsersNotRemovableBy(req.auth, removedIds);
    if (notRemovable.length > 0) {
      return res
        .status(403)
        .json({ error: REMOVAL_RANK_REFUSED_ERROR, user_ids: notRemovable.slice(0, 20) });
    }
    if (memberUserIds.some((userId) => !previousIds.has(String(userId)))) {
      const joinAllowed = checkGroupJoinAllowed(req.auth, group);
      if (!joinAllowed.ok) return res.status(joinAllowed.status).json({ error: joinAllowed.error });
    }

    if (allUserIds.length > 0) {
      const rows = await queryAll(
        `SELECT id, user_type
         FROM users
        WHERE id IN (${allUserIds.map(() => '?').join(',')})
          AND is_active = 1`,
        allUserIds,
      );
      const byId = new Map(rows.map((r) => [String(r.id), r]));
      for (const userId of allUserIds) {
        if (!byId.has(userId))
          return res.status(400).json({ error: `Utilisateur introuvable: ${userId}` });
      }
      const refused = await findUsersOutsideManageScope(req.auth, groupId, allUserIds);
      if (refused.length > 0) {
        return res
          .status(403)
          .json({ error: 'Utilisateur hors périmètre', user_ids: refused.slice(0, 20) });
      }
    }

    if (scopeMapIds.length > 0) {
      const rows = await queryAll(
        `SELECT id FROM maps WHERE id IN (${scopeMapIds.map(() => '?').join(',')})`,
        scopeMapIds,
      );
      const existing = new Set(rows.map((r) => String(r.id)));
      for (const mapId of scopeMapIds) {
        if (!existing.has(mapId))
          return res.status(400).json({ error: `Carte introuvable: ${mapId}` });
      }
    }

    if (scopeProjectIds.length > 0) {
      const rows = await queryAll(
        `SELECT id FROM task_projects WHERE id IN (${scopeProjectIds.map(() => '?').join(',')})`,
        scopeProjectIds,
      );
      const existing = new Set(rows.map((r) => String(r.id)));
      for (const projectId of scopeProjectIds) {
        if (!existing.has(projectId))
          return res.status(400).json({ error: `Projet introuvable: ${projectId}` });
      }
    }

    await withTransaction(async (tx) => {
      await tx.execute('DELETE FROM group_members WHERE group_id = ?', [groupId]);
      // Resout les `user_type` des membres ET managers en UNE requete (au lieu d'un SELECT par
      // utilisateur), puis insere chaque groupe de roles en UNE requete multi-valeurs (au lieu
      // d'une boucle N+1). Les utilisateurs introuvables sont ignores, comme la version par boucle.
      const userTypeById = new Map();
      if (memberUserIds.length > 0) {
        const userRows = await tx.queryAll(
          `SELECT id, user_type FROM users WHERE id IN (${memberUserIds.map(() => '?').join(',')})`,
          memberUserIds,
        );
        for (const row of userRows) userTypeById.set(String(row.id), row.user_type);
      }

      const memberRows = memberUserIds.filter((userId) => userTypeById.has(String(userId)));
      if (memberRows.length > 0) {
        const placeholders = memberRows.map(() => '(?, ?, ?)').join(', ');
        const params = [];
        for (const userId of memberRows)
          params.push(groupId, userId, userTypeById.get(String(userId)));
        await tx.execute(
          `INSERT INTO group_members (group_id, user_id, user_type) VALUES ${placeholders}`,
          params,
        );
      }

      await tx.execute('DELETE FROM group_scopes WHERE group_id = ?', [groupId]);
      if (scopeMapIds.length > 0) {
        const placeholders = scopeMapIds.map(() => '(?, ?, NULL)').join(', ');
        const params = [];
        for (const mapId of scopeMapIds) params.push(groupId, mapId);
        await tx.execute(
          `INSERT INTO group_scopes (group_id, map_id, project_id) VALUES ${placeholders}`,
          params,
        );
      }
      if (scopeProjectIds.length > 0) {
        const placeholders = scopeProjectIds.map(() => '(?, NULL, ?)').join(', ');
        const params = [];
        for (const projectId of scopeProjectIds) params.push(groupId, projectId);
        await tx.execute(
          `INSERT INTO group_scopes (group_id, map_id, project_id) VALUES ${placeholders}`,
          params,
        );
      }
    });

    // Membres ajoutés **et** retirés : les deux voient leur profil effectif recalculé.
    await recomputeUsersRoles([...memberUserIds, ...previousMembers.map((row) => row.user_id)]);

    const [membersByGroup, scopesByGroup] = await Promise.all([
      fetchGroupMembers([groupId]),
      fetchGroupScopes([groupId]),
    ]);
    res.json({
      group_id: groupId,
      members: membersByGroup.get(groupId) || [],
      scopes: scopesByGroup.get(groupId) || [],
    });
  }),
);

const studentIdSchema = z.coerce.string().trim().min(1).max(64);
const studentPairsSchema = z
  .array(
    z.tuple([studentIdSchema, studentIdSchema]).refine(([a, b]) => a !== b, {
      message: 'deux élèves différents attendus',
    }),
  )
  .max(MAX_PAIRS)
  .default([]);
const TEAM_NUMBER_ERROR = `entier entre ${MIN_TEAM_COUNT} et ${MAX_STUDENTS} attendu`;
const teamNumberSchema = z.coerce
  .number(TEAM_NUMBER_ERROR)
  .int(TEAM_NUMBER_ERROR)
  .min(MIN_TEAM_COUNT, TEAM_NUMBER_ERROR)
  .max(MAX_STUDENTS, TEAM_NUMBER_ERROR)
  .optional();
const composeTeamsBodySchema = z
  .object({
    team_count: teamNumberSchema,
    team_size: teamNumberSchema,
    absent_user_ids: z.array(studentIdSchema).max(1000).default([]),
    together: studentPairsSchema,
    apart: studentPairsSchema,
    balance: z.enum(BALANCES).default('size'),
    seed: z.string().trim().max(40).optional(),
  })
  .refine((b) => (b.team_count == null) !== (b.team_size == null), {
    message: 'Indiquez soit le nombre d’équipes (team_count), soit leur taille (team_size)',
  });

/**
 * « Composer des équipes » : tirage équilibré des élèves du groupe (sous-groupes compris), sans
 * aucune écriture (`lib/groupTeams.js`). Les tâches validées ne servent qu'au calcul : jamais
 * renvoyées, et réservées à qui peut déjà lire les statistiques du groupe.
 */
router.post(
  '/:id/teams/compose',
  requireGroupManagement,
  validate({ body: composeTeamsBodySchema }),
  asyncHandler(async (req, res) => {
    const id = normalizeId(req.params.id);
    const group = await queryOne('SELECT id, name FROM `groups` WHERE id = ? LIMIT 1', [id]);
    if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!(await isGroupInManageScope(req.auth, id))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    const body = req.body;
    if (
      body.balance === 'participation' &&
      !hasPermission(req.auth, 'stats.read.all') &&
      !hasPermission(req.auth, 'stats.read.group')
    ) {
      return res
        .status(403)
        .json({ error: 'L’équilibre sur la participation demande la lecture des statistiques' });
    }
    const scope = await getScopedStudentIds(req.auth, { groupId: id });
    try {
      const result = await buildGroupTeams(scope, {
        teamCount: body.team_count ?? null,
        teamSize: body.team_size ?? null,
        absentIds: body.absent_user_ids,
        together: body.together,
        apart: body.apart,
        balance: body.balance,
        seed: body.seed || null,
      });
      return res.json({ group: { id: group.id, name: group.name }, ...result });
    } catch (err) {
      if (err instanceof GroupTeamsError)
        return res.status(err.status).json({ error: err.message });
      throw err;
    }
  }),
);

/**
 * F2-A — code de classe : génération (rotation) ou suppression du code d'inscription
 * d'un groupe. Codes lisibles sans ambiguïté (pas de 0/O/1/I), unicité garantie en base.
 */
router.post(
  '/:id/class-code',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const id = normalizeId(req.params.id);
    const group = await loadGroupWithDefaultRole(id);
    if (!group) return res.status(404).json({ error: 'Groupe introuvable' });
    if (!(await isGroupInManageScope(req.auth, id))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    const action = String(req.body?.action || 'generate');
    if (action === 'clear') {
      await execute('UPDATE `groups` SET class_code = NULL, updated_at = NOW() WHERE id = ?', [id]);
      return res.json({ ok: true, class_code: null });
    }
    if (action !== 'generate') {
      return res.status(400).json({ error: "Action attendue: 'generate' ou 'clear'" });
    }
    // Un code de classe rattache sans autre contrôle quiconque le saisit : le générer, c'est
    // déléguer le rattachement. Même garde de rang que l'ajout d'un membre.
    const joinAllowed = checkGroupJoinAllowed(req.auth, group);
    if (!joinAllowed.ok) return res.status(joinAllowed.status).json({ error: joinAllowed.error });
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = Array.from(crypto.randomBytes(8))
        .map((b) => alphabet[b % alphabet.length])
        .join('');
      try {
        await execute('UPDATE `groups` SET class_code = ?, updated_at = NOW() WHERE id = ?', [
          code,
          id,
        ]);
        return res.json({ ok: true, class_code: code });
      } catch (err) {
        if (err?.code !== 'ER_DUP_ENTRY') throw err; // collision improbable : on retire
      }
    }
    return res.status(500).json({ error: 'Génération du code impossible, réessayer' });
  }),
);

/**
 * Rattachement **en lot** d'élèves à un groupe (P2 / P14 de l'audit UX) — utilisé par la
 * barre d'actions groupées de l'onglet Comptes et par la fiche utilisateur.
 *
 * Déclarée avant `/:id/members/:userId` : `bulk` est un segment littéral que la route
 * paramétrée absorberait sinon (elle le prendrait pour un `userId`).
 *
 * Chaque élève passe par `addStudentToGroup` — mêmes contrôles et même resynchronisation de
 * rôle que le rattachement unitaire. Un échec n'annule pas les autres : la réponse détaille
 * chaque ligne.
 */
const BULK_MEMBERS_MAX = 200;

router.post(
  '/:id/members/bulk',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const groupId = normalizeId(req.params.id);
    if (!groupId) return res.status(400).json({ error: 'Identifiant de groupe requis' });
    const userIds = Array.isArray(req.body?.user_ids) ? req.body.user_ids : null;
    if (!userIds || userIds.length === 0) {
      return res.status(400).json({ error: 'user_ids[] requis (non vide)' });
    }
    if (userIds.length > BULK_MEMBERS_MAX) {
      return res
        .status(400)
        .json({ error: `user_ids[] limité à ${BULK_MEMBERS_MAX} comptes par appel` });
    }
    if (!(await isGroupInManageScope(req.auth, groupId))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    // Garde de rang sur le profil que le groupe confère : refusée, elle vaut pour tout le lot.
    const joinAllowed = await checkGroupJoinAllowedById(req.auth, groupId);
    if (!joinAllowed.ok && joinAllowed.status === 403) {
      return res.status(403).json({ error: joinAllowed.error });
    }

    const outOfScope = new Set(
      await findUsersOutsideManageScope(
        req.auth,
        groupId,
        userIds.map((raw) => normalizeId(raw)).filter(Boolean),
      ),
    );
    const results = [];
    for (const raw of userIds) {
      const userId = normalizeId(raw);
      if (!userId) {
        results.push({ user_id: String(raw ?? ''), ok: false, error: 'Identifiant invalide' });
        continue;
      }
      if (outOfScope.has(userId)) {
        results.push({ user_id: userId, ok: false, error: 'Utilisateur hors périmètre' });
        continue;
      }
      const result = await addUserToGroup(userId, groupId, { actor: req.auth });
      results.push(
        result.ok
          ? { user_id: userId, ok: true }
          : { user_id: userId, ok: false, error: result.error },
      );
    }
    const added = results.filter((r) => r.ok).length;
    logAudit('groups_add_members_bulk', 'group', groupId, `${added}/${results.length}`, { req });
    res.json({ ok: true, group_id: groupId, added, failed: results.length - added, results });
  }),
);

/**
 * Retrait unitaire d'un membre — symétrique du `POST /:id/members/:userId`. Sans lui, corriger
 * un rattachement depuis la fiche utilisateur imposait de réécrire toute la liste des membres
 * via `PUT /:id/members` (et donc de la connaître entièrement).
 */
router.delete(
  '/:id/members/:userId',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const groupId = normalizeId(req.params.id);
    const userId = normalizeId(req.params.userId);
    if (!groupId || !userId) return res.status(400).json({ error: 'Identifiants requis' });
    if (!(await isGroupInManageScope(req.auth, groupId))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    // Hors administrateur, on ne retire qu'un compte de rang strictement inférieur au sien
    // (décision du 19/11/2026).
    if ((await findUsersNotRemovableBy(req.auth, [userId])).length > 0) {
      return res.status(403).json({ error: REMOVAL_RANK_REFUSED_ERROR });
    }
    const removed = await removeUserFromGroup(userId, groupId);
    if (!removed.ok) return res.status(removed.status).json({ error: removed.error });
    logAudit('groups_remove_member', 'group', groupId, userId, { req });
    res.json({ ok: true, group_id: groupId, user_id: userId });
  }),
);

/** F2-B — rattachement unitaire d'un élève à un groupe (un clic côté prof). */
router.post(
  '/:id/members/:userId',
  requireGroupManagement,
  asyncHandler(async (req, res) => {
    const groupId = normalizeId(req.params.id);
    const userId = normalizeId(req.params.userId);
    if (!groupId || !userId) return res.status(400).json({ error: 'Identifiants requis' });
    if (!(await isGroupInManageScope(req.auth, groupId))) {
      return res.status(403).json({ error: 'Groupe hors périmètre' });
    }
    if ((await findUsersOutsideManageScope(req.auth, groupId, [userId])).length > 0) {
      return res.status(403).json({ error: 'Utilisateur hors périmètre' });
    }
    const result = await addUserToGroup(userId, groupId, { actor: req.auth });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json({ ok: true, group_id: groupId, user_id: userId, role: result.role });
  }),
);

module.exports = router;
// Exporté pour le test no-DB du contrat de validation O7.
module.exports.createGroupBodySchema = createGroupBodySchema;
