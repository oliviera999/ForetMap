const express = require('express');
const crypto = require('node:crypto');
const { queryAll, queryOne, execute, withTransaction } = require('../database');
const { nowDbTimestamp } = require('../lib/shared/isoTimestamp');
const { requirePermission } = require('../middleware/requireTeacher');
const { deleteFile, writeBufferToDisk } = require('../lib/uploads');
const { respondInternalError } = require('../lib/routeLog');
const asyncHandler = require('../lib/asyncHandler');
const logger = require('../lib/logger');
const { logAudit } = require('../lib/auditLog');
const { emitTasksChanged } = require('../lib/realtime');
const { syncTaskProjectCompletionForProjects } = require('../lib/syncTaskProjectCompletion');
const { syncTaskSpecies, loadTaskSpeciesMap } = require('../lib/speciesJunction');
const dbSpecies = { queryAll, queryOne, execute, withTransaction };
const {
  normalizeTaskStatusForRead,
  normalizeTaskCompletionMode,
} = require('../lib/taskStatusRecalc');
const { getScopedStudentIds, getUserAccessibleGroupIds } = require('../lib/groupScope');
const { listN3beurStudents, filterN3beurStudentIds } = require('../lib/n3beurStudents');
const {
  parseOptionalAuth,
  mapExists,
  validateTaskLocations,
  setTaskZones,
  setTaskMarkers,
  setTaskTutorials,
  setTaskReferents,
  syncLegacyLocationColumns,
  fetchZonesForTasks,
  fetchMarkersForTasks,
  fetchTutorialsForTasks,
  fetchReferentsForTasks,
  getTaskWithAssignments,
  getTaskProject,
} = require('../lib/tasks/taskQueries');
const {
  TaskRuleError,
  updateTask,
  assertTaskEditable,
  normalizeTaskRecurrenceInput,
  validateTaskProject,
  validateReferentUserIds,
  validateTutorialIds,
  validatePedagoSessionId,
} = require('../lib/tasks/taskService');
const { withEditRevision, withoutRevisionField } = require('../lib/editRevision');
const { parsePositiveInt } = require('../lib/shared/httpHelpers');

/** Pagination liste tâches (audit 26/11 P1) : défaut 200, plafond 500. */
const TASKS_LIST_DEFAULT_LIMIT = 200;
const TASKS_LIST_MAX_LIMIT = 500;
const {
  TaskActionError,
  deleteTaskAction,
  setTaskArchivedAction,
  validateTaskAction,
} = require('../lib/tasks/taskActions');
const {
  resolveTaskTaxonomy,
  parseTaskTaxonomyListFilters,
} = require('../lib/tasks/taskTaxonomyRules');
const {
  parseTaskDangerLevelFromClient,
  parseTaskDifficultyLevelFromClient,
  parseTaskImportanceLevelFromClient,
  taskDangerLevelForResponse,
  taskDifficultyLevelForResponse,
  taskImportanceLevelForResponse,
  taskImportanceOrderBySql,
  attachTaskLivingBeingsApiFields,
  decodeTaskImageBuffer,
  attachTaskImagePublicFields,
  isTaskBeforeStartDate,
  sanitizeRequiredStudents,
  normalizeIdArray,
  normalizeTutorialIdArray,
  normalizeOptionalId,
  enrichTaskRow,
  referentPublicLabel,
  normalizeArchivedFilter,
  archivedFilterSql,
  normalizeTaskDateInput,
  validateTaskDateRange,
} = require('../lib/taskRouteHelpers');
const { canReadAllAssignments, canManageTasks, isVisitorRole } = require('../lib/taskAuthzHelpers');
const {
  getRecurrenceToday,
  resolveRecurrenceAnchor,
  computeNextOccurrenceWindow,
  computeSpawnDate,
  computeNextStartWithoutDue,
  hasNoDueDate,
  createOpenDayResolver,
} = require('../lib/recurringTasks');
const { getSettingValue } = require('../lib/settings');
const { signUploadRelativePath } = require('../lib/uploadsSignedUrls');
const { withoutReservedPlaces } = require('../lib/placeVisibility');
const { taskMapScopeCondition, isTaskInMapScope } = require('../lib/tasks/taskMapScope');
const { MAP_OUT_OF_SCOPE } = require('../lib/mapAccess');
const { withoutClosedTutorials } = require('../lib/pedagoModuleGate');
const {
  createViewerContext,
  isOwnRow,
  filterAssignmentsForViewer,
  sanitizeTaskForViewer,
  redactTaskForAnonymous,
  redactProposerForViewer,
  filterReferentsForViewer,
  getAssigneesVisibilityMode,
} = require('../lib/tasks/assignmentVisibility');

const router = express.Router();

async function fetchTaskProposerMap(taskIds) {
  if (!taskIds.length) return new Map();
  try {
    const placeholders = taskIds.map(() => '?').join(',');
    const rows = await queryAll(
      `SELECT target_id AS task_id, actor_user_id AS student_id
         FROM audit_log
        WHERE action = 'propose_task'
          AND target_type = 'task'
          AND actor_user_type = 'student'
          AND actor_user_id IS NOT NULL
          AND target_id IN (${placeholders})
        ORDER BY id DESC`,
      taskIds,
    );
    const map = new Map();
    for (const row of rows) {
      if (!row?.task_id || !row?.student_id) continue;
      if (!map.has(row.task_id)) {
        map.set(row.task_id, String(row.student_id));
      }
    }
    return map;
  } catch (err) {
    logger.warn(
      { err, taskCount: taskIds.length },
      'Liste proposeurs (audit_log) en échec — tâches renvoyées sans proposed_by',
    );
    return new Map();
  }
}

/** Colonnes assignations pour listes (évite SELECT * × N tâches). */
const TASK_ASSIGNMENT_LIST_COLUMNS =
  'id, task_id, student_id, student_first_name, student_last_name, done_at, assigned_at';

/**
 * Projection SQL liste polling — omet living_beings brut et recurrence_template_* (TEXT).
 * Le détail `GET /api/tasks/:id` conserve `SELECT t.*` via getTaskWithAssignments.
 */
const TASK_LIST_SQL_BASE = `
    SELECT t.id, t.title, t.description, t.image_path, t.map_id, t.project_id, t.group_id,
           t.zone_id, t.marker_id, t.start_date, t.due_date, t.required_students, t.completion_mode,
           t.danger_level, t.difficulty_level, t.importance_level, t.sort_order, t.status,
           t.category, t.format, t.project_phase,
           t.archived_at, t.archived_via_project, t.validated_at, t.created_at, t.edit_revision,
           t.recurrence, t.parent_task_id, t.recurrence_series_id, t.pedago_session_id,
           tp.map_id AS project_map_id, tp.title AS project_title, tp.status AS project_status,
           m.id AS map_id_resolved_join, m.label AS map_label,
           t.image_path AS task_cover_image_path
      FROM tasks t
      LEFT JOIN zones z ON t.zone_id = z.id
      LEFT JOIN map_markers mkr ON t.marker_id = mkr.id
      LEFT JOIN task_projects tp ON tp.id = t.project_id
      LEFT JOIN maps m ON m.id = COALESCE(t.map_id, z.map_id, mkr.map_id)
  `;

/** Assignations pour GET /api/tasks (liste), selon le rôle. */
async function fetchTaskListAssignments(auth, taskIds) {
  if (!taskIds.length) return [];
  if (canReadAllAssignments(auth)) {
    const perms = Array.isArray(auth?.permissions) ? auth.permissions : [];
    const hasGlobalRead =
      perms.includes('stats.read.all') ||
      perms.includes('tasks.manage') ||
      perms.includes('tasks.validate');
    const ph = taskIds.map(() => '?').join(',');
    if (hasGlobalRead) {
      return queryAll(
        `SELECT ${TASK_ASSIGNMENT_LIST_COLUMNS} FROM task_assignments WHERE task_id IN (${ph})`,
        taskIds,
      );
    }
    const scope = await getScopedStudentIds(auth);
    if (!scope.studentIds.length) return [];
    const sph = scope.studentIds.map(() => '?').join(',');
    return queryAll(
      `SELECT ${TASK_ASSIGNMENT_LIST_COLUMNS} FROM task_assignments
        WHERE task_id IN (${ph})
          AND student_id IN (${sph})`,
      [...taskIds, ...scope.studentIds],
    );
  }
  if (auth?.userType === 'student' && auth?.userId) {
    const ph = taskIds.map(() => '?').join(',');
    if (isVisitorRole(auth)) {
      return queryAll(
        `SELECT ${TASK_ASSIGNMENT_LIST_COLUMNS} FROM task_assignments WHERE task_id IN (${ph}) AND student_id = ?`,
        [...taskIds, auth.userId],
      );
    }
    const rows = await queryAll(
      `SELECT id, task_id, student_id, student_first_name, student_last_name, done_at, assigned_at
         FROM task_assignments
        WHERE task_id IN (${ph})
        ORDER BY assigned_at`,
      taskIds,
    );
    const ctx = createViewerContext(auth);
    const visible = await filterAssignmentsForViewer(auth, rows, { ctx });
    // La liste n'a jamais exposé l'identifiant des autres inscrits : seul le sien reste.
    // `is_mine` dit laquelle est la sienne : sans identifiant, l'écran ne distinguait pas un
    // homonyme du lecteur.
    return Promise.all(
      visible.map(async (row) => {
        if (await isOwnRow(ctx, row)) return { ...row, is_mine: true };
        const { student_id: _hidden, ...rest } = row;
        return { ...rest, is_mine: false };
      }),
    );
  }
  return [];
}

async function fetchTaskAssignmentAggregates(taskIds) {
  if (!taskIds.length) return [];
  const ph = taskIds.map(() => '?').join(',');
  return queryAll(
    `SELECT task_id,
            COUNT(*) AS assigned_count,
            SUM(CASE WHEN done_at IS NOT NULL THEN 1 ELSE 0 END) AS done_count
       FROM task_assignments
      WHERE task_id IN (${ph})
      GROUP BY task_id`,
    taskIds,
  );
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const auth = await parseOptionalAuth(req);
    const mapId = req.query.map_id ? String(req.query.map_id).trim() : '';
    const projectId = req.query.project_id ? String(req.query.project_id).trim() : '';
    const groupId = req.query.group_id ? String(req.query.group_id).trim() : '';
    // Portée d'archivage : 'active' (défaut) masque les tâches archivées. Les portées
    // 'archived'/'all' sont réservées à la gestion (prof) — un élève ne voit jamais
    // d'archive : on force 'active' hors permission tasks.manage.
    const archivedScope = canManageTasks(auth)
      ? normalizeArchivedFilter(req.query.archived)
      : 'active';
    if (mapId && !(await mapExists(mapId))) {
      return res.status(400).json({ error: 'Carte introuvable' });
    }
    if (projectId && !(await getTaskProject(projectId))) {
      return res.status(400).json({ error: 'Projet introuvable' });
    }
    const sqlBase = TASK_LIST_SQL_BASE;
    const where = [];
    const params = [];
    if (mapId) {
      where.push(`(
         t.id IN (SELECT tz.task_id FROM task_zones tz INNER JOIN zones zz ON zz.id = tz.zone_id WHERE zz.map_id = ?)
         OR t.id IN (SELECT tm.task_id FROM task_markers tm INNER JOIN map_markers mm ON mm.id = tm.marker_id WHERE mm.map_id = ?)
         OR (
           NOT EXISTS (SELECT 1 FROM task_zones tz2 WHERE tz2.task_id = t.id)
           AND NOT EXISTS (SELECT 1 FROM task_markers tm2 WHERE tm2.task_id = t.id)
           AND (t.map_id = ? OR t.map_id IS NULL)
         )
       )`);
      params.push(mapId, mapId, mapId);
    }
    if (projectId) {
      where.push('t.project_id = ?');
      params.push(projectId);
    }
    if (groupId) {
      where.push('t.group_id = ?');
      params.push(groupId);
    }
    // Périmètre de cartes du groupe (élèves) : même borne que les zones, sauf ses propres tâches.
    const mapScope = await taskMapScopeCondition(auth);
    if (mapScope) {
      where.push(mapScope.sql);
      params.push(...mapScope.params);
    }
    // Filtres de taxonomie (migration 329) : valeurs multiples séparées par des virgules ;
    // une valeur inconnue répond 400 plutôt que d'être ignorée.
    const taxonomyFilters = parseTaskTaxonomyListFilters(req.query);
    if (taxonomyFilters.error) return res.status(400).json({ error: taxonomyFilters.error });
    for (const { column, values } of taxonomyFilters.filters) {
      where.push(`t.${column} IN (${values.map(() => '?').join(',')})`);
      params.push(...values);
    }
    const archivedSql = archivedFilterSql(archivedScope, 't.archived_at');
    if (archivedSql) where.push(archivedSql);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderSql = `ORDER BY ${taskImportanceOrderBySql('t.')}`;
    const limit = Math.min(
      TASKS_LIST_MAX_LIMIT,
      parsePositiveInt(req.query.limit, TASKS_LIST_DEFAULT_LIMIT),
    );
    const offsetRaw = Number.parseInt(req.query.offset, 10);
    const pageOffset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;
    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM tasks t ${whereSql}`, params);
    const total = Number(countRow?.total) || 0;
    const tasks = await queryAll(`${sqlBase} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      pageOffset,
    ]);
    const taskIds = tasks.map((t) => t.id);
    const proposedTaskIds = tasks
      .filter((t) => normalizeTaskStatusForRead(t?.status) === 'proposed')
      .map((t) => t.id);
    const [
      zm,
      mm,
      tutorialsMap,
      referentsMap,
      proposerByTask,
      assignments,
      countRows,
      taskSpeciesMap,
    ] = await Promise.all([
      fetchZonesForTasks(taskIds),
      fetchMarkersForTasks(taskIds),
      fetchTutorialsForTasks(taskIds),
      fetchReferentsForTasks(taskIds),
      fetchTaskProposerMap(proposedTaskIds),
      fetchTaskListAssignments(auth, taskIds),
      fetchTaskAssignmentAggregates(taskIds),
      loadTaskSpeciesMap(dbSpecies, taskIds),
    ]);
    const assignmentsByTask = new Map();
    for (const a of assignments) {
      if (!assignmentsByTask.has(a.task_id)) assignmentsByTask.set(a.task_id, []);
      assignmentsByTask.get(a.task_id).push(a);
    }
    const assignedCountByTask = new Map();
    const doneCountByTask = new Map();
    for (const row of countRows) {
      assignedCountByTask.set(row.task_id, Number(row.assigned_count) || 0);
      doneCountByTask.set(row.task_id, Number(row.done_count) || 0);
    }
    const enriched = tasks.map((t) => {
      const row = { ...t };
      enrichTaskRow(
        row,
        zm.get(t.id),
        mm.get(t.id),
        tutorialsMap.get(t.id),
        referentsMap.get(t.id),
      );
      row.status = normalizeTaskStatusForRead(row.status);
      row.completion_mode = normalizeTaskCompletionMode(row.completion_mode) || 'single_done';
      row.danger_level = taskDangerLevelForResponse(row.danger_level);
      row.difficulty_level = taskDifficultyLevelForResponse(row.difficulty_level);
      row.importance_level = taskImportanceLevelForResponse(row.importance_level);
      row.is_before_start_date = isTaskBeforeStartDate(row);
      delete row.map_id_resolved_join;
      row.assignments = assignmentsByTask.get(t.id) || [];
      row.assigned_count = assignedCountByTask.get(t.id) || 0;
      row.assignees_total_count = row.assigned_count;
      row.assignees_done_count = doneCountByTask.get(t.id) || 0;
      row.proposed_by_student_id = proposerByTask.get(t.id) || null;
      attachTaskLivingBeingsApiFields(row, taskSpeciesMap.get(t.id) || [], {
        includeSpeciesObjects: false,
      });
      attachTaskImagePublicFields(row);
      return row;
    });
    const mapLabelIds = [...new Set(enriched.map((r) => r.map_id_resolved).filter(Boolean))];
    if (mapLabelIds.length) {
      const ph = mapLabelIds.map(() => '?').join(',');
      const mrows = await queryAll(`SELECT id, label FROM maps WHERE id IN (${ph})`, mapLabelIds);
      const labelByMap = Object.fromEntries(mrows.map((r) => [r.id, r.label]));
      for (const row of enriched) {
        if (row.map_id_resolved && labelByMap[row.map_id_resolved]) {
          row.map_label = labelByMap[row.map_id_resolved];
        }
      }
    }
    // Sans compte : aucune identité d'élève ni de référent.
    let items = !auth ? enriched.map(redactTaskForAnonymous) : enriched;
    if (auth) {
      // Proposant masqué comme dans le détail (identifiant et ligne « Proposition n3beur »)
      // quand le lecteur ne le voit pas (audit du 19/11/2026, T4). Contexte partagé : le
      // périmètre du lecteur n'est résolu qu'une fois pour toute la liste.
      const viewerCtx = createViewerContext(auth);
      const assigneesMode = await getAssigneesVisibilityMode();
      for (const row of items) {
        await redactProposerForViewer(auth, row, { ctx: viewerCtx, mode: assigneesMode });
        // Référents élèves : même règle que les inscrits (élèves référents automatiques, lot 6).
        await filterReferentsForViewer(auth, row, { ctx: viewerCtx, mode: assigneesMode });
      }
    }
    // Enveloppe paginée (audit 26/11 P1) — plus de tableau nu non borné.
    const hasMore = pageOffset + items.length < total;
    res.json({
      items: await withoutReservedPlaces(auth, await withoutClosedTutorials(auth, items)),
      limit,
      offset: pageOffset,
      total,
      hasMore,
    });
  }),
);

router.post(
  '/reorder-project',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const projectId = normalizeOptionalId(req.body?.project_id);
    const orderedTaskIdsInput = normalizeIdArray(req.body?.task_ids);
    if (!projectId) return res.status(400).json({ error: 'Projet requis' });
    if (!orderedTaskIdsInput.length)
      return res.status(400).json({ error: 'Liste de tâches requise' });
    const project = await getTaskProject(projectId);
    if (!project) return res.status(404).json({ error: 'Projet introuvable' });

    const mapId = project.map_id || null;
    const projectTasks = await queryAll(
      `SELECT id, sort_order, importance_level, due_date
       FROM tasks
      WHERE project_id = ?
      ORDER BY ${taskImportanceOrderBySql()},
        id ASC`,
      [projectId],
    );
    if (!projectTasks.length)
      return res.status(400).json({ error: 'Ce projet ne contient aucune tâche à ordonner' });

    const knownIds = new Set(projectTasks.map((row) => String(row.id)));
    const orderedTaskIds = [];
    const seen = new Set();
    for (const tid of orderedTaskIdsInput) {
      const normalized = String(tid || '').trim();
      if (!normalized || seen.has(normalized)) continue;
      if (!knownIds.has(normalized)) {
        return res
          .status(400)
          .json({ error: 'La liste contient une tâche qui n’appartient pas au projet cible' });
      }
      seen.add(normalized);
      orderedTaskIds.push(normalized);
    }
    for (const row of projectTasks) {
      const tid = String(row.id);
      if (!seen.has(tid)) orderedTaskIds.push(tid);
    }

    await withTransaction(async (tx) => {
      for (let idx = 0; idx < orderedTaskIds.length; idx += 1) {
        await tx.execute('UPDATE tasks SET sort_order = ? WHERE id = ?', [
          idx + 1,
          orderedTaskIds[idx],
        ]);
      }
    });

    logAudit('reorder_project_tasks', 'task_project', projectId, project.title || 'Projet', {
      req,
      payload: {
        project_id: projectId,
        task_count: orderedTaskIds.length,
      },
    });
    emitTasksChanged({ reason: 'reorder_project_tasks', projectId, mapId });
    res.json({ success: true, project_id: projectId, ordered_task_ids: orderedTaskIds });
  }),
);

/**
 * Réordonnancement global (flèches ↑↓ hors projet) : densifie `sort_order` = 1..n
 * pour exactement les ids fournis (actives, non archivées). Le client envoie la liste
 * ordonnée complète du périmètre affiché (ex. tâches de la carte courante).
 * `map_id` optionnel : audit / événement temps réel uniquement.
 */
router.post(
  '/reorder',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const orderedTaskIdsInput = normalizeIdArray(req.body?.task_ids);
    const mapId = normalizeOptionalId(req.body?.map_id);
    if (!orderedTaskIdsInput.length)
      return res.status(400).json({ error: 'Liste de tâches requise' });
    if (mapId && !(await mapExists(mapId)))
      return res.status(400).json({ error: 'Carte introuvable' });

    const orderedTaskIds = [];
    const seen = new Set();
    for (const tid of orderedTaskIdsInput) {
      const normalized = String(tid || '').trim();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      orderedTaskIds.push(normalized);
    }
    if (!orderedTaskIds.length) return res.status(400).json({ error: 'Liste de tâches requise' });

    const placeholders = orderedTaskIds.map(() => '?').join(',');
    const scopeRows = await queryAll(
      `SELECT id FROM tasks
        WHERE archived_at IS NULL AND id IN (${placeholders})`,
      orderedTaskIds,
    );
    const knownIds = new Set(scopeRows.map((row) => String(row.id)));
    if (knownIds.size !== orderedTaskIds.length) {
      return res.status(400).json({ error: 'La liste contient une tâche introuvable ou archivée' });
    }

    await withTransaction(async (tx) => {
      for (let idx = 0; idx < orderedTaskIds.length; idx += 1) {
        await tx.execute('UPDATE tasks SET sort_order = ? WHERE id = ?', [
          idx + 1,
          orderedTaskIds[idx],
        ]);
      }
    });

    logAudit('reorder_tasks', 'task', null, 'Ordre des tâches', {
      req,
      payload: {
        map_id: mapId || null,
        task_count: orderedTaskIds.length,
      },
    });
    emitTasksChanged({ reason: 'reorder_tasks', mapId: mapId || null });
    res.json({ success: true, map_id: mapId || null, ordered_task_ids: orderedTaskIds });
  }),
);

async function getScopedAssignableStudentIds(auth) {
  const scope = await getScopedStudentIds(auth);
  return scope.all ? null : scope.studentIds;
}

async function getScopedTeacherIds(auth) {
  const perms = Array.isArray(auth?.permissions) ? auth.permissions : [];
  const isAdmin = String(auth?.roleSlug || '').toLowerCase() === 'admin';
  if (isAdmin || perms.includes('stats.read.all')) return null;
  const groupIds = await getUserAccessibleGroupIds(auth, { includeDescendants: true });
  if (!groupIds.length) return [];
  const rows = await queryAll(
    `SELECT DISTINCT gm.user_id
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id IN (${groupIds.map(() => '?').join(',')})
        AND u.user_type = 'teacher'
        AND u.is_active = 1`,
    groupIds,
  );
  return rows.map((r) => String(r.user_id));
}

router.get(
  '/assignable-students',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const groupId = req.query.group_id ? String(req.query.group_id).trim() : '';
    const scope = await getScopedStudentIds(req.auth, { groupId: groupId || null });
    if (scope.unauthorizedGroup) return res.status(403).json({ error: 'Groupe hors périmètre' });
    const rows = await listN3beurStudents(scope.all ? null : scope.studentIds);
    rows.sort((a, b) =>
      `${a.first_name || ''} ${a.last_name || ''}`
        .trim()
        .localeCompare(`${b.first_name || ''} ${b.last_name || ''}`.trim(), 'fr', {
          sensitivity: 'base',
        }),
    );
    res.json({
      students: rows.map((row) => ({
        id: row.id,
        first_name: row.first_name,
        last_name: row.last_name,
        pseudo: row.pseudo,
        avatar_path: signUploadRelativePath(row.avatar_path),
        role_slug: row.role_slug ?? null,
        role_display_name: row.role_display_name ?? null,
      })),
    });
  }),
);

router.get(
  '/referent-candidates',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const [scopedStudentIds, scopedTeacherIds] = await Promise.all([
      getScopedAssignableStudentIds(req.auth),
      getScopedTeacherIds(req.auth),
    ]);
    const rows = await queryAll(
      `SELECT u.id, u.user_type, u.first_name, u.last_name, u.display_name, r.slug AS primary_role_slug
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.user_type = u.user_type AND ur.is_primary = 1
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE u.is_active = 1 AND u.user_type IN ('teacher', 'student')`,
    );
    function teacherTier(slug) {
      const s = String(slug || '').toLowerCase();
      if (s === 'admin') return 0;
      if (s === 'prof') return 1;
      return 2;
    }
    function labelForSort(row) {
      return referentPublicLabel({ ...row, uid: row.id });
    }
    const teachers = rows.filter((r) => {
      if (r.user_type !== 'teacher') return false;
      if (scopedTeacherIds == null) return true;
      return scopedTeacherIds.includes(String(r.id));
    });
    // Un compte `student` porteur d'un profil non n3beur (visiteur, personnel, prof de classe,
    // profil GL) n'a aucune permission de tâche : il ne doit pas être proposé comme référent.
    const n3beurIds = new Set(
      await filterN3beurStudentIds(
        rows.filter((r) => r.user_type === 'student').map((r) => String(r.id)),
      ),
    );
    const students = rows.filter((r) => {
      if (r.user_type !== 'student') return false;
      if (!n3beurIds.has(String(r.id))) return false;
      if (scopedStudentIds == null) return true;
      return scopedStudentIds.includes(String(r.id));
    });
    teachers.sort((a, b) => {
      const ta = teacherTier(a.primary_role_slug);
      const tb = teacherTier(b.primary_role_slug);
      if (ta !== tb) return ta - tb;
      return labelForSort(a).localeCompare(labelForSort(b), 'fr', { sensitivity: 'base' });
    });
    students.sort((a, b) =>
      labelForSort(a).localeCompare(labelForSort(b), 'fr', { sensitivity: 'base' }),
    );
    res.json([...teachers, ...students]);
  }),
);

/**
 * Prochaine occurrence prévue de chaque série récurrente.
 *
 * Rend visible la règle d'ancrage plutôt que de la laisser à la documentation : le panneau
 * prof affiche la date que le job posera, et sur quelle ancre elle est calculée. Déclarée
 * AVANT `/:id`, sinon Express prendrait « recurring-preview » pour un identifiant.
 */
router.get(
  '/recurring-preview',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const today = getRecurrenceToday();
    // Le calcul par série coûte plusieurs allers-retours en base (`nextOpenDay` scanne le
    // calendrier jour par jour) : la liste reste donc bornée. Mais l'ORDRE de ce plafond
    // décide de CE QU'ON PERD, et il était exactement à l'envers.
    //
    // `ORDER BY due_date DESC` gardait les séries dont l'échéance est la plus LOINTAINE —
    // celles qui roulent toutes seules — et coupait les plus anciennes. Or une série
    // bloquée garde une vieille échéance *parce qu'*elle est bloquée : les séries en
    // attente de validation étaient donc les premières à sortir de la fenêtre. Le panneau
    // perdait silencieusement sa ligne de prévision (le front la masque quand la série est
    // absente de la réponse) précisément pour les séries qui réclamaient une action.
    //
    // On classe donc par ce qui appelle le professeur : non validée d'abord, puis échéance
    // la plus ancienne. Et on demande une ligne de plus que le plafond pour pouvoir DIRE
    // que la liste est tronquée, au lieu de l'amputer en silence.
    const PREVIEW_LIMIT = 200;
    const rows = await queryAll(
      `SELECT t.id, t.title, t.recurrence, t.recurrence_series_id, t.recurrence_anchor_date,
              t.start_date, t.due_date, t.status, t.created_at, t.recurrence_spawned_for_due_date
         FROM tasks t
        WHERE t.recurrence IN ('weekly','biweekly','monthly')
          AND t.archived_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM tasks p
             WHERE p.recurrence_series_id = t.recurrence_series_id
               AND p.recurrence_series_id IS NOT NULL
               AND p.id <> t.id
               AND p.archived_at IS NULL
               AND (
                 (t.due_date IS NOT NULL AND p.due_date > t.due_date)
                 OR ((t.due_date IS NULL OR p.due_date IS NULL) AND p.created_at > t.created_at)
               )
          )
        ORDER BY (t.status = 'validated') ASC, t.due_date ASC
        LIMIT ?`,
      [PREVIEW_LIMIT + 1],
    );
    const truncated = rows.length > PREVIEW_LIMIT;
    if (truncated) rows.length = PREVIEW_LIMIT;

    // Cache calendrier partagé par toute la prévisualisation : `isSchoolOpenDay` interroge
    // la base jour par jour, et les séries partagent largement les mêmes dates.
    const nextOpenDay = createOpenDayResolver();
    const series = [];
    for (const row of rows) {
      const anchor = resolveRecurrenceAnchor(row);
      const withoutDue = hasNoDueDate(row);
      const spawnDate = await computeSpawnDate(row, today, { nextOpenDay });
      // La fenêtre est calculée depuis le jour de duplication, comme le fera le job ce
      // jour-là : vue d'aujourd'hui, elle pourrait viser une échéance déjà passée alors.
      const computeWindow = withoutDue ? computeNextStartWithoutDue : computeNextOccurrenceWindow;
      const window = await computeWindow(row, String(row.recurrence || ''), spawnDate || today, {
        nextOpenDay,
      });
      const validated = String(row.status || '').trim() === 'validated';
      const dueReached = withoutDue || String(row.due_date || '') <= today;
      // Le job marque la source une fois dupliquée (pour son échéance, ou sans échéance pour
      // de bon) et ne la reprend plus : si la copie a été supprimée ou archivée, la série est
      // à l'arrêt tant que l'échéance n'est pas changée.
      const marker = String(row.recurrence_spawned_for_due_date || '').trim();
      const alreadySpawned =
        marker !== '' && (withoutDue || marker === String(row.due_date).trim());
      series.push({
        series_id: row.recurrence_series_id || row.id,
        task_id: row.id,
        title: row.title,
        recurrence: row.recurrence,
        anchor_date: anchor,
        // Ce que le professeur doit faire pour que l'occurrence suivante arrive.
        pending: !validated ? 'validation' : dueReached ? null : 'due_date',
        current_start: row.start_date || null,
        current_due: row.due_date || null,
        next_start: window?.startDate || null,
        next_due: window?.dueDate || null,
        spawn_date: alreadySpawned ? null : spawnDate || null,
        already_spawned: alreadySpawned,
        without_due: withoutDue,
      });
    }
    const automationEnabled = Boolean(
      await getSettingValue('tasks.recurring_automation_enabled', true),
    );
    // `truncated` permet au panneau de dire « prévision non calculée pour ces séries-là »
    // au lieu de laisser croire qu'elles n'en ont pas.
    res.json({
      today,
      series,
      truncated,
      limit: PREVIEW_LIMIT,
      automation_enabled: automationEnabled,
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const task = await getTaskWithAssignments(req.params.id);
    if (!task) return res.status(404).json({ error: 'Tâche introuvable' });
    const authOne = await parseOptionalAuth(req);
    // Même visibilité que la liste (et que les projets) : une tâche archivée n'est lue que de la
    // gestion.
    if (task.archived_at != null && !canManageTasks(authOne)) {
      return res.status(404).json({ error: 'Tâche introuvable' });
    }
    if (!(await isTaskInMapScope(authOne, task))) return res.status(403).json(MAP_OUT_OF_SCOPE);
    const [vue] = await withoutClosedTutorials(authOne, [
      await sanitizeTaskForViewer(authOne, task),
    ]);
    res.json(vue);
  }),
);

router.post(
  '/',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const {
      title,
      description,
      zone_id,
      marker_id,
      zone_ids,
      marker_ids,
      tutorial_ids,
      referent_user_ids,
      map_id,
      project_id,
      start_date,
      due_date,
      required_students,
      recurrence,
      completion_mode,
      danger_level,
      difficulty_level,
      importance_level,
      group_id,
      living_beings,
      imageData,
    } = req.body;
    if (!title) return res.status(400).json({ error: 'Titre requis' });

    let decodedTaskImage = null;
    if (
      Object.prototype.hasOwnProperty.call(req.body || {}, 'imageData') &&
      imageData != null &&
      String(imageData).trim()
    ) {
      decodedTaskImage = decodeTaskImageBuffer(imageData);
      if (decodedTaskImage.error) return res.status(400).json({ error: decodedTaskImage.error });
    }

    let zIds = normalizeIdArray(zone_ids);
    let mIds = normalizeIdArray(marker_ids);
    if (!zIds.length && zone_id) zIds = [String(zone_id).trim()].filter(Boolean);
    if (!mIds.length && marker_id) mIds = [String(marker_id).trim()].filter(Boolean);

    const explicitMap = map_id !== undefined ? map_id : null;
    const loc = await validateTaskLocations(zIds, mIds, explicitMap);
    if (loc.error) return res.status(400).json({ error: loc.error });
    const projectValidation = await validateTaskProject(normalizeOptionalId(project_id), loc.mapId);
    if (projectValidation.error) return res.status(400).json({ error: projectValidation.error });
    const tutorialIds = normalizeTutorialIdArray(tutorial_ids);
    const tutorialValidation = await validateTutorialIds(tutorialIds);
    if (tutorialValidation.error) return res.status(400).json({ error: tutorialValidation.error });
    const referentIds = normalizeIdArray(referent_user_ids);
    const referentValidation = await validateReferentUserIds(referentIds);
    if (referentValidation.error) return res.status(400).json({ error: referentValidation.error });
    const sessionValidation = await validatePedagoSessionId(req.body?.pedago_session_id);
    if (sessionValidation.error) return res.status(400).json({ error: sessionValidation.error });

    const reqStudents = sanitizeRequiredStudents(required_students);
    const completionMode = normalizeTaskCompletionMode(completion_mode);
    if (!completionMode) return res.status(400).json({ error: 'Mode de validation invalide' });
    const parsedDanger = parseTaskDangerLevelFromClient(danger_level);
    if (parsedDanger.error) return res.status(400).json({ error: parsedDanger.error });
    const parsedDifficulty = parseTaskDifficultyLevelFromClient(difficulty_level);
    if (parsedDifficulty.error) return res.status(400).json({ error: parsedDifficulty.error });
    const parsedImportance = parseTaskImportanceLevelFromClient(importance_level);
    if (parsedImportance.error) return res.status(400).json({ error: parsedImportance.error });
    const parsedRecurrence = normalizeTaskRecurrenceInput(recurrence);
    if (parsedRecurrence.error) return res.status(400).json({ error: parsedRecurrence.error });
    const parsedStart = normalizeTaskDateInput(start_date, 'Date de début');
    if (parsedStart.error) return res.status(400).json({ error: parsedStart.error });
    const parsedDue = normalizeTaskDateInput(due_date, "Date d'échéance");
    if (parsedDue.error) return res.status(400).json({ error: parsedDue.error });
    const rangeError = validateTaskDateRange(parsedStart.value, parsedDue.value);
    if (rangeError) return res.status(400).json({ error: rangeError.error });
    const taxonomy = resolveTaskTaxonomy(req.body, {
      projectId: projectValidation.projectId,
      recurrence: parsedRecurrence.value,
    });
    if (taxonomy.error) return res.status(400).json({ error: taxonomy.error });
    const normalizedGroupId = normalizeOptionalId(group_id);
    const id = crypto.randomUUID();
    const seriesId = parsedRecurrence.value ? crypto.randomUUID() : null;
    // Ancre de récurrence posée dès la création (migration 258) : la date de départ porte
    // le rythme de la série. Sans date de départ elle reste nulle, et le job la dérivera de
    // la date de création au premier clone.
    const anchorDate = parsedRecurrence.value ? parsedStart.value : null;
    // Écritures atomiques (audit §2.5) : INSERT tasks + jointures + colonnes legacy + espèces
    // + image dans UNE transaction — en cas d'échec (image comprise), tout est annulé
    // et le fichier image éventuellement écrit est supprimé.
    await withTransaction(async (tx) => {
      await tx.execute(
        'INSERT INTO tasks (id, title, description, map_id, project_id, group_id, zone_id, marker_id, start_date, due_date, required_students, completion_mode, danger_level, difficulty_level, importance_level, category, format, project_phase, recurrence, recurrence_series_id, recurrence_anchor_date, pedago_session_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          title,
          description || '',
          projectValidation.mapId,
          projectValidation.projectId,
          normalizedGroupId,
          zIds[0] || null,
          mIds[0] || null,
          parsedStart.value,
          parsedDue.value,
          reqStudents,
          completionMode,
          parsedDanger.level,
          parsedDifficulty.level,
          parsedImportance.level,
          taxonomy.category,
          taxonomy.format,
          taxonomy.projectPhase,
          parsedRecurrence.value,
          seriesId,
          anchorDate,
          sessionValidation.sessionId,
          nowDbTimestamp(),
        ],
      );
      await setTaskZones(id, zIds, tx);
      await setTaskMarkers(id, mIds, tx);
      await setTaskTutorials(id, tutorialIds, tx);
      await setTaskReferents(id, referentValidation.userIds, tx);
      await syncLegacyLocationColumns(id, zIds, mIds, tx);
      if (
        Object.prototype.hasOwnProperty.call(req.body || {}, 'living_beings') ||
        Object.prototype.hasOwnProperty.call(req.body || {}, 'species_ids')
      ) {
        await syncTaskSpecies(tx, id, req.body.species_ids, living_beings);
      }
      if (decodedTaskImage) {
        const rel = `tasks/${id}.${decodedTaskImage.ext}`;
        try {
          await writeBufferToDisk(rel, decodedTaskImage.buffer);
          await tx.execute('UPDATE tasks SET image_path = ? WHERE id = ?', [rel, id]);
        } catch (imgErr) {
          try {
            deleteFile(rel);
          } catch (_) {
            /* ignore */
          }
          // Le rollback de la transaction supprime la tâche et ses jointures.
          throw imgErr;
        }
      }
    });
    const task = await getTaskWithAssignments(id);
    logAudit('create_task', 'task', id, title, {
      req,
      payload: { map_id: projectValidation.mapId, project_id: projectValidation.projectId || null },
    });
    emitTasksChanged({
      reason: 'create_task',
      taskId: id,
      projectId: projectValidation.projectId || null,
      mapId: projectValidation.mapId,
    });
    await syncTaskProjectCompletionForProjects([projectValidation.projectId]);
    res.status(201).json(task);
  }),
);

// Mise à jour d'une tâche : règles métier dans `lib/tasks/taskService.js` (B5). La route
// garde son propre try/catch (et non asyncHandler) pour le mode diagnostic
// FORETMAP_DEBUG_TASK_PUT_CLIENT, qui expose le détail d'une panne à la gestion.
router.put('/:id', async (req, res) => {
  let auth = null;
  try {
    auth = await parseOptionalAuth(req);
    // Droits vérifiés AVANT de réserver la révision (T8) : un appel refusé ne doit pas faire
    // recevoir un 409 à un enregistrement légitime simultané.
    await assertTaskEditable({
      taskId: req.params.id,
      body: withoutRevisionField(req.body || {}),
      auth,
    });
    const result = await withEditRevision('tasks', req.params.id, req.body, async (body) => {
      const updated = await updateTask({ taskId: req.params.id, body, auth, auditReq: req });
      return { status: 200, body: await sanitizeTaskForViewer(auth, updated) };
    });
    return res.status(result.status).json(result.body);
  } catch (e) {
    if (e instanceof TaskRuleError) return res.status(e.status).json({ error: e.message });
    const exposeDetail =
      String(process.env.FORETMAP_DEBUG_TASK_PUT_CLIENT || '').trim() === '1' &&
      canManageTasks(auth);
    return respondInternalError(res, req, e, 'Erreur serveur', { exposeDetail });
  }
});

/** Traduit une `TaskActionError` (règle métier) en réponse HTTP ; relance le reste. */
function sendTaskActionError(res, err) {
  if (err instanceof TaskActionError) return res.status(err.status).json({ error: err.message });
  throw err;
}

// Suppression, archivage, désarchivage et validation : logique dans `lib/tasks/taskActions.js`
// (extraite à l'identique, lot D du connecteur Claude), partagée avec les outils MCP.
router.delete(
  '/:id',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    try {
      res.json(await deleteTaskAction(req.params.id, { req }));
    } catch (err) {
      sendTaskActionError(res, err);
    }
  }),
);

// Archivage (soft-delete) : masque la tâche des listes actives sans la supprimer.
// L'archivage est réversible (POST /:id/unarchive) et n'altère ni le statut ni les
// données liées (assignations, logs, zones). Réservé à la gestion (tasks.manage).
async function setTaskArchivedState(req, res, { archive }) {
  try {
    res.json(await setTaskArchivedAction(req.params.id, { archive, req }));
  } catch (err) {
    sendTaskActionError(res, err);
  }
}

router.post(
  '/:id/archive',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => setTaskArchivedState(req, res, { archive: true })),
);

router.post(
  '/:id/unarchive',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => setTaskArchivedState(req, res, { archive: false })),
);

router.post(
  '/:id/validate',
  requirePermission('tasks.validate'),
  asyncHandler(async (req, res) => {
    try {
      res.json(await validateTaskAction(req.params.id, { req }));
    } catch (err) {
      sendTaskActionError(res, err);
    }
  }),
);

// Gestion ajoutée pour le connecteur Claude (lot D) : duplication, occurrence suivante d'une
// série, compte rendu de la gestion (`/:id/duplicate`, `/:id/recurrence/spawn`, `/:id/logs`).
router.use(require('./tasks/extras'));
// O10 — sous-domaine propositions de tâches (POST /proposals par les n3beurs) extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./tasks/proposals'));
// O10 — sous-domaine assignations (assign / assign-group / done / unassign) extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./tasks/assignments'));
// O10 — sous-domaine import de tâches/projets extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./tasks/import'));
// O10 — sous-domaine logs de tâches extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./tasks/logs'));
// O10 — sous-domaine média de tâche (service d'image de couverture, GET /:id/image) extrait en sous-routeur dédié (chemins inchangés).
router.use(require('./tasks/media'));

module.exports = router;
