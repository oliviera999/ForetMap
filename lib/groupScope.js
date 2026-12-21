const { queryAll, queryOne, getGroupScopeWriteVersion } = require('../database');
const { hasGlobalScopeByRole } = require('./shared/n3beurRolesCore');

/**
 * Cache du scope groupes (audit charge serveur, piste 3) — même principe que le cache
 * RBAC de lib/rbac.js : une entrée n'est resservie que si AUCUNE écriture sur
 * groups / group_members / roles / gl_classes n'a eu lieu depuis (version d'écriture
 * incrémentée par database.js). Économise les 2 requêtes SQL que chaque requête
 * authentifiée refaisait pour l'hydratation de session.
 */
const scopeCache = new Map();
const SCOPE_CACHE_MAX = 500;
function scopeCacheGet(key) {
  const hit = scopeCache.get(key);
  if (hit && hit.version === getGroupScopeWriteVersion()) return hit;
  return undefined;
}
function scopeCacheSet(key, value, version) {
  if (scopeCache.size >= SCOPE_CACHE_MAX) scopeCache.clear();
  scopeCache.set(key, { version, value });
}

function normalizeId(value) {
  if (value == null) return null;
  const s = String(value).trim();
  return s || null;
}

function uniqueStrings(values) {
  return [...new Set((values || []).map((v) => String(v || '').trim()).filter(Boolean))];
}

function authPermissions(auth) {
  return Array.isArray(auth?.permissions) ? auth.permissions : [];
}

function canReadGroups(auth) {
  const perms = authPermissions(auth);
  return perms.includes('groups.read') || perms.includes('groups.manage');
}

function canManageGroups(auth) {
  const perms = authPermissions(auth);
  return perms.includes('groups.manage');
}

/**
 * « Vue globale » : l'administrateur et tout profil de rang n3boss ou plus. Le prof de
 * classe reste borné à ses groupes. Ce n'est plus une permission de statistiques qui
 * l'ouvrait (CDG-10) : `stats.read.all` ne gouverne que les lectures de statistiques.
 */
function canBypassGroupScope(auth) {
  return hasGlobalScopeByRole({ slug: auth?.roleSlug, rank: auth?.roleRank });
}

/** Vrai si l'acteur peut gérer ce groupe (bypass global ou appartenance au périmètre). */
async function isGroupInManageScope(auth, groupId) {
  const id = normalizeId(groupId);
  if (!id) return false;
  if (canBypassGroupScope(auth)) return true;
  const ids = await getUserAccessibleGroupIds(auth, { includeDescendants: true });
  return ids.includes(id);
}

/**
 * Comptes qu'un gestionnaire **sans vue globale** n'a pas le droit de faire entrer dans un
 * groupe. Sans ce filtre, un prof de classe pouvait s'annexer des élèves d'autres classes :
 * `PUT /api/groups/:id/members` ne vérifiait que le groupe, pas les comptes ajoutés.
 *
 * Un compte est admis s'il est déjà membre du groupe, s'il appartient à un groupe du
 * périmètre du gestionnaire, ou s'il s'agit d'un élève sans aucun groupe actif (accueil
 * d'un élève inscrit sans code de classe).
 *
 * @returns {Promise<string[]>} identifiants refusés (vide si tout est admis).
 */
async function findUsersOutsideManageScope(auth, groupId, userIds) {
  const candidates = uniqueStrings(userIds);
  if (candidates.length === 0 || canBypassGroupScope(auth)) return [];
  const placeholders = candidates.map(() => '?').join(',');
  const scopeGroupIds = await getUserAccessibleGroupIds(auth, { includeDescendants: true });
  const allowedGroupIds = uniqueStrings([...scopeGroupIds, normalizeId(groupId)]);

  const memberships = await queryAll(
    `SELECT gm.user_id, gm.group_id
       FROM group_members gm
      INNER JOIN \`groups\` g ON g.id = gm.group_id
      WHERE gm.user_id IN (${placeholders})
        AND g.is_active = 1`,
    candidates,
  );
  const users = await queryAll(
    `SELECT id, user_type FROM users WHERE id IN (${placeholders})`,
    candidates,
  );
  const userTypeById = new Map(users.map((u) => [String(u.id), u.user_type]));
  const groupsByUser = new Map();
  for (const row of memberships) {
    const key = String(row.user_id);
    if (!groupsByUser.has(key)) groupsByUser.set(key, []);
    groupsByUser.get(key).push(String(row.group_id));
  }

  return candidates.filter((userId) => {
    const groups = groupsByUser.get(userId) || [];
    if (groups.some((id) => allowedGroupIds.includes(id))) return false;
    if (groups.length === 0 && userTypeById.get(userId) === 'student') return false;
    return true;
  });
}

async function getAllGroups() {
  try {
    return await queryAll(
      `SELECT g.id, g.slug, g.name, g.description, g.kind, g.parent_group_id,
              g.default_role_id, g.force_default_role, g.is_active, g.pedago_level,
              g.curriculum_niveau, g.created_by, g.created_at, g.updated_at,
              r.slug AS default_role_slug, r.display_name AS default_role_display_name,
              gc.id AS gl_class_id
         FROM \`groups\` g
         LEFT JOIN roles r ON r.id = g.default_role_id
         LEFT JOIN gl_classes gc ON gc.foretmap_group_id = g.id
        ORDER BY g.name ASC, g.id ASC`,
    );
  } catch (e) {
    if (!(e && (e.errno === 1054 || e.code === 'ER_BAD_FIELD_ERROR'))) throw e;
    return queryAll(
      `SELECT g.id, g.slug, g.name, g.description, g.kind, g.parent_group_id,
              g.default_role_id, g.force_default_role, g.is_active, NULL AS pedago_level,
              NULL AS curriculum_niveau, g.created_by, g.created_at, g.updated_at,
              r.slug AS default_role_slug, r.display_name AS default_role_display_name,
              gc.id AS gl_class_id
         FROM \`groups\` g
         LEFT JOIN roles r ON r.id = g.default_role_id
         LEFT JOIN gl_classes gc ON gc.foretmap_group_id = g.id
        ORDER BY g.name ASC, g.id ASC`,
    );
  }
}

function collectDescendants(seedGroupIds, rows) {
  const byParent = new Map();
  for (const row of rows) {
    const parentId = normalizeId(row.parent_group_id);
    if (!parentId) continue;
    if (!byParent.has(parentId)) byParent.set(parentId, []);
    byParent.get(parentId).push(String(row.id));
  }
  const out = new Set(uniqueStrings(seedGroupIds));
  const queue = [...out];
  while (queue.length) {
    const current = queue.shift();
    const children = byParent.get(current) || [];
    for (const childId of children) {
      if (out.has(childId)) continue;
      out.add(childId);
      queue.push(childId);
    }
  }
  return [...out];
}

async function getUserDirectGroupIds(userId) {
  const normalized = normalizeId(userId);
  if (!normalized) return [];
  const rows = await queryAll(
    `SELECT gm.group_id
       FROM group_members gm
      INNER JOIN \`groups\` g ON g.id = gm.group_id
      WHERE gm.user_id = ?
        AND g.is_active = 1`,
    [normalized],
  );
  return uniqueStrings(rows.map((r) => r.group_id));
}

async function getUserAccessibleGroupIds(auth, options = {}) {
  const includeDescendants = options.includeDescendants !== false;
  if (!auth?.userId) return [];
  const cacheKey = `scope:${auth.userId}:${includeDescendants ? 1 : 0}`;
  const cached = scopeCacheGet(cacheKey);
  // Copie défensive : les appelants peuvent trier/muter le tableau retourné.
  if (cached) return [...cached.value];
  const version = getGroupScopeWriteVersion();
  const directGroupIds = await getUserDirectGroupIds(auth.userId);
  let result;
  if (!includeDescendants || directGroupIds.length === 0) {
    result = directGroupIds;
  } else {
    result = collectDescendants(directGroupIds, await getAllGroups());
  }
  scopeCacheSet(cacheKey, result, version);
  return [...result];
}

async function getScopedStudentIds(auth, options = {}) {
  const requestedGroupId = normalizeId(options.groupId || options.subgroupId);
  const requestedMapId = normalizeId(options.mapId);
  const requestedProjectId = normalizeId(options.projectId);
  const scopeGroupIds = await getUserAccessibleGroupIds(auth, { includeDescendants: true });
  // stats.read.all / rôle admin : vue globale sauf filtre group_id explicite (même si l’utilisateur est membre de groupes).
  const bypassAll = canBypassGroupScope(auth);

  let effectiveGroupIds = scopeGroupIds;
  if (requestedGroupId) {
    if (bypassAll) {
      const groups = await getAllGroups();
      effectiveGroupIds = collectDescendants([requestedGroupId], groups);
    } else {
      if (!scopeGroupIds.includes(requestedGroupId)) {
        return { all: false, studentIds: [], groupIds: [], unauthorizedGroup: true };
      }
      const groups = await getAllGroups();
      effectiveGroupIds = collectDescendants([requestedGroupId], groups).filter((id) =>
        scopeGroupIds.includes(id),
      );
    }
  }

  const where = [];
  const params = [];
  if (!bypassAll) {
    if (effectiveGroupIds.length === 0) {
      return { all: false, studentIds: [], groupIds: [] };
    }
    where.push(`gm.group_id IN (${effectiveGroupIds.map(() => '?').join(',')})`);
    params.push(...effectiveGroupIds);
  } else if (requestedGroupId && effectiveGroupIds.length > 0) {
    where.push(`gm.group_id IN (${effectiveGroupIds.map(() => '?').join(',')})`);
    params.push(...effectiveGroupIds);
  }

  if (requestedMapId) {
    where.push(
      `(
        NOT EXISTS (SELECT 1 FROM group_scopes gs0 WHERE gs0.group_id = gm.group_id)
        OR EXISTS (
          SELECT 1 FROM group_scopes gsm
           WHERE gsm.group_id = gm.group_id
             AND gsm.map_id = ?
        )
      )`,
    );
    params.push(requestedMapId);
  }
  if (requestedProjectId) {
    where.push(
      `(
        NOT EXISTS (SELECT 1 FROM group_scopes gs1 WHERE gs1.group_id = gm.group_id)
        OR EXISTS (
          SELECT 1 FROM group_scopes gsp
           WHERE gsp.group_id = gm.group_id
             AND gsp.project_id = ?
        )
      )`,
    );
    params.push(requestedProjectId);
  }

  const sql = `
    SELECT DISTINCT gm.user_id AS student_id
      FROM group_members gm
      INNER JOIN users u ON u.id = gm.user_id
     WHERE u.user_type = 'student'
       AND u.is_active = 1
       ${where.length ? `AND ${where.join(' AND ')}` : ''}
  `;
  const rows = await queryAll(sql, params);
  return {
    all: bypassAll && !requestedGroupId && !requestedMapId && !requestedProjectId,
    studentIds: uniqueStrings(rows.map((r) => r.student_id)),
    groupIds: effectiveGroupIds,
  };
}

async function canAccessStudentId(auth, studentId, options = {}) {
  const normalized = normalizeId(studentId);
  if (!normalized) return false;
  if (canBypassGroupScope(auth)) {
    const row = await queryOne(
      "SELECT id FROM users WHERE id = ? AND user_type = 'student' AND is_active = 1 LIMIT 1",
      [normalized],
    );
    return !!row;
  }
  const scope = await getScopedStudentIds(auth, options);
  return scope.studentIds.includes(normalized);
}

module.exports = {
  normalizeId,
  canReadGroups,
  canManageGroups,
  canBypassGroupScope,
  isGroupInManageScope,
  findUsersOutsideManageScope,
  getAllGroups,
  getUserDirectGroupIds,
  getUserAccessibleGroupIds,
  getScopedStudentIds,
  canAccessStudentId,
};
