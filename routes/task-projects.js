const express = require('express');
const crypto = require('node:crypto');
const { queryAll, queryOne, execute, withTransaction } = require('../database');
const { nowDbTimestamp } = require('../lib/shared/isoTimestamp');
const { requirePermission } = require('../middleware/requireTeacher');
const asyncHandler = require('../lib/asyncHandler');
const { z, validate } = require('../lib/validate');
const { emitTasksChanged } = require('../lib/realtime');
const { logAudit } = require('../lib/auditLog');
const {
  normalizeIdArray,
  normalizeArchivedFilter,
  archivedFilterSql,
  currentLocalDateOnly,
  dueDateForCopy,
} = require('../lib/taskRouteHelpers');
const { copyTaskReferents, parseOptionalAuth } = require('../lib/tasks/taskQueries');
const { canManageTasks } = require('../lib/taskAuthzHelpers');
const { syncTaskProjectCompletionForProjects } = require('../lib/syncTaskProjectCompletion');
const { queueRewardsForProject } = require('../lib/rewards/hooks');
const { withoutReservedPlaces } = require('../lib/placeVisibility');
const { projectMapScopeCondition, isProjectInMapScope } = require('../lib/tasks/taskMapScope');
const { MAP_OUT_OF_SCOPE } = require('../lib/mapAccess');
const { withoutClosedTutorials } = require('../lib/pedagoModuleGate');
const {
  parseTaxonomyInput,
  computePhaseProgress,
  effectiveTaskFormat,
} = require('../lib/shared/taskTaxonomyCore');

const router = express.Router();
/** Statuts acceptés sur POST/PUT corps JSON (pas `completed` : réservé à la synchro tâches). */
const PROJECT_STATUSES_API_WRITE = new Set(['active', 'on_hold']);

function normalizeText(value) {
  return value == null ? '' : String(value).trim();
}

function normalizeProjectStatusForApi(value, fallback = 'active') {
  const raw = normalizeText(value).toLowerCase();
  if (!raw) return fallback;
  if (raw === 'en_attente' || raw === 'en attente' || raw === 'attente') return 'on_hold';
  return PROJECT_STATUSES_API_WRITE.has(raw) ? raw : '';
}

function normalizeTutorialIdArray(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of value) {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

// O7 — Schéma zod du corps de POST / (création projet). Reproduit exactement la validation
// manuelle : normalisation permissive de tous les champs, puis vérification des champs requis
// dans l'ordre map_id → title → status (mêmes messages, statut 400 via lib/validate). Les
// contrôles dépendants de la base (carte/zones/repères/tutoriels) restent dans le handler.
const createProjectBodySchema = z
  .object({})
  .loose()
  .superRefine((b, ctx) => {
    const projectType = parseTaxonomyInput('project_type', b.project_type);
    if (projectType.error) ctx.addIssue({ code: 'custom', message: projectType.error, path: [] });
  })
  .transform((b) => ({
    map_id: normalizeText(b.map_id),
    title: normalizeText(b.title),
    description: normalizeText(b.description) || null,
    status: normalizeProjectStatusForApi(b.status, 'active'),
    zone_ids: normalizeIdArray(b.zone_ids),
    marker_ids: normalizeIdArray(b.marker_ids),
    tutorial_ids: normalizeTutorialIdArray(b.tutorial_ids),
    // Type de projet (migration 329) : clé ou libellé ; absent = non renseigné.
    ...(b.project_type !== undefined
      ? { project_type: parseTaxonomyInput('project_type', b.project_type).value }
      : {}),
  }))
  .superRefine((d, ctx) => {
    if (!d.map_id) ctx.addIssue({ code: 'custom', message: 'Carte requise', path: [] });
    else if (!d.title) ctx.addIssue({ code: 'custom', message: 'Titre requis', path: [] });
    else if (!d.status)
      ctx.addIssue({ code: 'custom', message: 'Statut projet invalide', path: [] });
  });

async function ensureMapExists(mapId) {
  const map = await queryOne('SELECT id FROM maps WHERE id = ?', [mapId]);
  return !!map;
}

async function getProjectZoneIds(projectId) {
  const rows = await queryAll(
    'SELECT zone_id FROM project_zones WHERE project_id = ? ORDER BY zone_id',
    [projectId],
  );
  return rows.map((r) => r.zone_id);
}

async function getProjectMarkerIds(projectId) {
  const rows = await queryAll(
    'SELECT marker_id FROM project_markers WHERE project_id = ? ORDER BY marker_id',
    [projectId],
  );
  return rows.map((r) => r.marker_id);
}

async function getProjectTutorialIds(projectId) {
  const rows = await queryAll(
    'SELECT tutorial_id FROM project_tutorials WHERE project_id = ? ORDER BY tutorial_id',
    [projectId],
  );
  return rows.map((r) => Number(r.tutorial_id));
}

// DELETE + INSERT multi-valeurs (au lieu d'un INSERT par ligne — N+1).
// `db` : exécuteur SQL (pool global ou transaction `tx`), même contrat `.execute` — permet
// d'écrire projet + liens de façon atomique dans un `withTransaction` (cf. lib/speciesJunction.js).
async function replaceProjectJunctionRows(db, table, childCol, projectId, ids) {
  await db.execute(`DELETE FROM ${table} WHERE project_id = ?`, [projectId]);
  if (!ids.length) return;
  const placeholders = ids.map(() => '(?, ?)').join(', ');
  const params = ids.flatMap((id) => [projectId, id]);
  await db.execute(`INSERT INTO ${table} (project_id, ${childCol}) VALUES ${placeholders}`, params);
}

async function setProjectZones(db, projectId, zoneIds) {
  await replaceProjectJunctionRows(db, 'project_zones', 'zone_id', projectId, zoneIds);
}

async function setProjectMarkers(db, projectId, markerIds) {
  await replaceProjectJunctionRows(db, 'project_markers', 'marker_id', projectId, markerIds);
}

async function setProjectTutorials(db, projectId, tutorialIds) {
  await replaceProjectJunctionRows(db, 'project_tutorials', 'tutorial_id', projectId, tutorialIds);
}

async function validateProjectLinksForMap(mapId, zoneIds, markerIds) {
  // 2 requêtes IN au lieu d'un queryOne par id ; l'itération dans l'ordre des ids
  // demandés préserve le message d'erreur du premier élément fautif.
  if (zoneIds.length) {
    const rows = await queryAll(
      `SELECT id, map_id FROM zones WHERE id IN (${zoneIds.map(() => '?').join(',')})`,
      zoneIds,
    );
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    for (const zid of zoneIds) {
      const zone = byId.get(String(zid));
      if (!zone) return { error: 'Zone introuvable' };
      if (zone.map_id !== mapId)
        return { error: 'Une zone ne fait pas partie de la carte du projet' };
    }
  }
  if (markerIds.length) {
    const rows = await queryAll(
      `SELECT id, map_id FROM map_markers WHERE id IN (${markerIds.map(() => '?').join(',')})`,
      markerIds,
    );
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    for (const mid of markerIds) {
      const marker = byId.get(String(mid));
      if (!marker) return { error: 'Repère introuvable' };
      if (marker.map_id !== mapId)
        return { error: 'Un repère ne fait pas partie de la carte du projet' };
    }
  }
  return {};
}

async function validateTutorialIds(tutorialIds) {
  if (!tutorialIds.length) return { tutorialIds };
  const placeholders = tutorialIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT id FROM tutorials WHERE id IN (${placeholders}) AND is_active = 1`,
    tutorialIds,
  );
  const existing = new Set(rows.map((r) => Number(r.id)));
  for (const tid of tutorialIds) {
    if (!existing.has(Number(tid))) return { error: 'Tutoriel introuvable' };
  }
  return { tutorialIds };
}

async function fetchZonesForProjects(projectIds) {
  if (!projectIds.length) return new Map();
  const ph = projectIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT pz.project_id, z.id AS zone_id, z.name AS zone_name, z.map_id
       FROM project_zones pz
       INNER JOIN zones z ON z.id = pz.zone_id
      WHERE pz.project_id IN (${ph})
      ORDER BY z.name`,
    projectIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.project_id)) m.set(r.project_id, []);
    m.get(r.project_id).push({ id: r.zone_id, name: r.zone_name, map_id: r.map_id });
  }
  return m;
}

async function fetchMarkersForProjects(projectIds) {
  if (!projectIds.length) return new Map();
  const ph = projectIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT pm.project_id, mk.id AS marker_id, mk.label AS marker_label, mk.map_id
       FROM project_markers pm
       INNER JOIN map_markers mk ON mk.id = pm.marker_id
      WHERE pm.project_id IN (${ph})
      ORDER BY mk.label`,
    projectIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.project_id)) m.set(r.project_id, []);
    m.get(r.project_id).push({ id: r.marker_id, label: r.marker_label, map_id: r.map_id });
  }
  return m;
}

async function fetchTutorialsForProjects(projectIds) {
  if (!projectIds.length) return new Map();
  const ph = projectIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT pt.project_id, tu.id AS tutorial_id, tu.title, tu.slug, tu.type, tu.source_url, tu.source_file_path
       FROM project_tutorials pt
       INNER JOIN tutorials tu ON tu.id = pt.tutorial_id
      WHERE pt.project_id IN (${ph}) AND tu.is_active = 1
      ORDER BY tu.sort_order ASC, tu.title ASC`,
    projectIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.project_id)) m.set(r.project_id, []);
    m.get(r.project_id).push({
      id: Number(r.tutorial_id),
      title: r.title,
      slug: r.slug,
      type: r.type,
      source_url: r.source_url,
      source_file_path: r.source_file_path,
    });
  }
  return m;
}

function enrichProjectRow(project, zonesLinked, markersLinked, tutorialsLinked) {
  const zl = zonesLinked || [];
  const ml = markersLinked || [];
  const tl = tutorialsLinked || [];
  project.zone_ids = zl.map((z) => z.id);
  project.marker_ids = ml.map((x) => x.id);
  project.tutorial_ids = tl.map((x) => Number(x.id));
  project.zones_linked = zl.map((z) => ({ id: z.id, name: z.name }));
  project.markers_linked = ml.map((x) => ({ id: x.id, label: x.label }));
  project.tutorials_linked = tl.map((x) => ({
    id: Number(x.id),
    title: x.title,
    slug: x.slug,
    type: x.type,
    source_url: x.source_url || null,
    source_file_path: x.source_file_path || null,
  }));
}

async function enrichProjects(rows) {
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const [zm, mm, tm] = await Promise.all([
    fetchZonesForProjects(ids),
    fetchMarkersForProjects(ids),
    fetchTutorialsForProjects(ids),
  ]);
  return rows.map((r) => {
    const copy = { ...r };
    enrichProjectRow(copy, zm.get(r.id), mm.get(r.id), tm.get(r.id));
    return copy;
  });
}

async function loadProjectRow(projectId) {
  const row = await queryOne(
    `SELECT p.*, m.label AS map_label
       FROM task_projects p
       INNER JOIN maps m ON m.id = p.map_id
      WHERE p.id = ?`,
    [projectId],
  );
  if (!row) return null;
  const [zm, mm, tm] = await Promise.all([
    fetchZonesForProjects([projectId]),
    fetchMarkersForProjects([projectId]),
    fetchTutorialsForProjects([projectId]),
  ]);
  enrichProjectRow(row, zm.get(projectId), mm.get(projectId), tm.get(projectId));
  return row;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const mapId = normalizeText(req.query.map_id);
    if (mapId && !(await ensureMapExists(mapId))) {
      return res.status(400).json({ error: 'Carte introuvable' });
    }

    // Portée d'archivage réservée à la gestion : un non-prof ne voit jamais d'archive.
    const auth = await parseOptionalAuth(req);
    const archivedScope = canManageTasks(auth)
      ? normalizeArchivedFilter(req.query.archived)
      : 'active';
    const where = [];
    const params = [];
    if (mapId) {
      where.push('p.map_id = ?');
      params.push(mapId);
    }
    const mapScope = await projectMapScopeCondition(auth);
    if (mapScope) {
      where.push(mapScope.sql);
      params.push(...mapScope.params);
    }
    const archivedSql = archivedFilterSql(archivedScope, 'p.archived_at');
    if (archivedSql) where.push(archivedSql);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const sql = `
    SELECT p.*, m.label AS map_label
    FROM task_projects p
    INNER JOIN maps m ON m.id = p.map_id
    ${whereSql}
    ORDER BY p.created_at DESC, p.title ASC
  `;
    const rows = await queryAll(sql, params);
    const projects = await withoutReservedPlaces(auth, await enrichProjects(rows));
    res.json(await withoutClosedTutorials(auth, projects));
  }),
);

// Lecture d'un projet (connecteur Claude, lot D) : même visibilité que la liste — un projet
// archivé n'est visible que de la gestion (`tasks.manage`). Avancement : compteurs des tâches
// actives par statut.
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const row = await loadProjectRow(req.params.id);
    if (!row) return res.status(404).json({ error: 'Projet introuvable' });
    const auth = await parseOptionalAuth(req);
    if (row.archived_at != null && !canManageTasks(auth)) {
      return res.status(404).json({ error: 'Projet introuvable' });
    }
    if (!(await isProjectInMapScope(auth, row.id))) return res.status(403).json(MAP_OUT_OF_SCOPE);
    const counts = await queryAll(
      `SELECT status, COUNT(*) AS n FROM tasks
        WHERE project_id = ? AND archived_at IS NULL
        GROUP BY status`,
      [req.params.id],
    );
    const byStatus = {};
    let total = 0;
    for (const c of counts) {
      byStatus[c.status] = Number(c.n);
      total += Number(c.n);
    }
    // Avancement par phase (migration 329) : tâches et tâches validées par phase, phase
    // courante = première phase non terminée dans l'ordre de la démarche.
    const phaseRows = await queryAll(
      `SELECT project_phase, status FROM tasks WHERE project_id = ? AND archived_at IS NULL`,
      [req.params.id],
    );
    const phaseProgress = computePhaseProgress(phaseRows);
    const [vue] = await withoutClosedTutorials(auth, await withoutReservedPlaces(auth, [row]));
    res.json({
      ...vue,
      progress: {
        total,
        validated: byStatus.validated || 0,
        by_status: byStatus,
        percent: total ? Math.round(((byStatus.validated || 0) * 100) / total) : 0,
      },
      phase_progress: {
        phases: phaseProgress.phases,
        current_phase: phaseProgress.currentPhase,
        without_phase: phaseProgress.unphased,
      },
    });
  }),
);

router.post(
  '/',
  requirePermission('tasks.manage'),
  validate({ body: createProjectBodySchema }),
  asyncHandler(async (req, res) => {
    const {
      map_id: mapId,
      title,
      description,
      status,
      zone_ids: zoneIds,
      marker_ids: markerIds,
      tutorial_ids: tutorialIds,
      project_type: projectType,
    } = req.body;

    if (!(await ensureMapExists(mapId)))
      return res.status(400).json({ error: 'Carte introuvable' });

    const loc = await validateProjectLinksForMap(mapId, zoneIds, markerIds);
    if (loc.error) return res.status(400).json({ error: loc.error });
    const tuto = await validateTutorialIds(tutorialIds);
    if (tuto.error) return res.status(400).json({ error: tuto.error });

    const id = crypto.randomUUID();
    const createdAt = nowDbTimestamp();
    // Atomicité (audit §2.5) : projet + liens dans une seule transaction — un crash au milieu
    // ne laisse plus de liens orphelins. Validations 400/403/404 déjà faites ci-dessus.
    await withTransaction(async (tx) => {
      await tx.execute(
        'INSERT INTO task_projects (id, map_id, title, description, status, project_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, mapId, title, description, status, projectType ?? null, createdAt],
      );
      await setProjectZones(tx, id, zoneIds);
      await setProjectMarkers(tx, id, markerIds);
      await setProjectTutorials(tx, id, tutorialIds);
    });

    const created = await loadProjectRow(id);
    emitTasksChanged({ reason: 'project_create', projectId: id, mapId });
    res.status(201).json(created);
  }),
);

router.put(
  '/:id',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne('SELECT * FROM task_projects WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Projet introuvable' });

    const nextMapId =
      req.body.map_id !== undefined ? normalizeText(req.body.map_id) : existing.map_id;
    const nextTitle = req.body.title !== undefined ? normalizeText(req.body.title) : existing.title;
    const nextDescription =
      req.body.description !== undefined
        ? normalizeText(req.body.description) || null
        : existing.description;
    const nextStatus =
      req.body.status !== undefined
        ? normalizeProjectStatusForApi(req.body.status, 'active')
        : existing.status || 'active';

    let nextZoneIds;
    if (Object.prototype.hasOwnProperty.call(req.body, 'zone_ids')) {
      nextZoneIds = normalizeIdArray(req.body.zone_ids);
    } else {
      nextZoneIds = await getProjectZoneIds(req.params.id);
    }

    let nextMarkerIds;
    if (Object.prototype.hasOwnProperty.call(req.body, 'marker_ids')) {
      nextMarkerIds = normalizeIdArray(req.body.marker_ids);
    } else {
      nextMarkerIds = await getProjectMarkerIds(req.params.id);
    }

    let nextTutorialIds;
    if (Object.prototype.hasOwnProperty.call(req.body, 'tutorial_ids')) {
      nextTutorialIds = normalizeTutorialIdArray(req.body.tutorial_ids);
    } else {
      nextTutorialIds = await getProjectTutorialIds(req.params.id);
    }

    if (!nextMapId) return res.status(400).json({ error: 'Carte requise' });
    if (!nextTitle) return res.status(400).json({ error: 'Titre requis' });
    if (!nextStatus) return res.status(400).json({ error: 'Statut projet invalide' });
    const projectTypeParsed = parseTaxonomyInput('project_type', req.body.project_type);
    if (projectTypeParsed.error) return res.status(400).json({ error: projectTypeParsed.error });
    const nextProjectType =
      projectTypeParsed.value === undefined
        ? existing.project_type || null
        : projectTypeParsed.value;
    if (!(await ensureMapExists(nextMapId)))
      return res.status(400).json({ error: 'Carte introuvable' });

    const loc = await validateProjectLinksForMap(nextMapId, nextZoneIds, nextMarkerIds);
    if (loc.error) return res.status(400).json({ error: loc.error });
    const tuto = await validateTutorialIds(nextTutorialIds);
    if (tuto.error) return res.status(400).json({ error: tuto.error });

    // Invariant tâches↔projet (cf. validateTaskProject) : une tâche doit être sur la même
    // carte que son projet. Refuser le changement de carte tant que des tâches y sont liées,
    // sinon elles resteraient sur l'ancienne carte avec des zones incohérentes.
    if (String(nextMapId) !== String(existing.map_id)) {
      const linked = await queryOne(
        'SELECT COUNT(*) AS c FROM tasks WHERE project_id = ? AND map_id <> ?',
        [req.params.id, nextMapId],
      );
      if (Number(linked?.c) > 0) {
        return res.status(400).json({
          error:
            'Impossible de changer la carte : des tâches de ce projet sont sur l’ancienne carte (déplacez-les ou détachez-les d’abord)',
        });
      }
    }

    // Atomicité (audit §2.5) : mise à jour projet + liens dans une seule transaction — un crash
    // au milieu ne laisse plus de liens orphelins. Validations 400/403/404 déjà faites ci-dessus.
    await withTransaction(async (tx) => {
      await tx.execute(
        'UPDATE task_projects SET map_id = ?, title = ?, description = ?, status = ?, project_type = ? WHERE id = ?',
        [nextMapId, nextTitle, nextDescription, nextStatus, nextProjectType, req.params.id],
      );
      await setProjectZones(tx, req.params.id, nextZoneIds);
      await setProjectMarkers(tx, req.params.id, nextMarkerIds);
      await setProjectTutorials(tx, req.params.id, nextTutorialIds);
    });

    const updated = await loadProjectRow(req.params.id);
    emitTasksChanged({ reason: 'project_update', projectId: req.params.id, mapId: nextMapId });
    res.json(updated);
  }),
);

router.delete(
  '/:id',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne('SELECT id, map_id FROM task_projects WHERE id = ?', [
      req.params.id,
    ]);
    if (!existing) return res.status(404).json({ error: 'Projet introuvable' });
    await execute('DELETE FROM task_projects WHERE id = ?', [req.params.id]);
    emitTasksChanged({
      reason: 'project_delete',
      projectId: req.params.id,
      mapId: existing.map_id,
    });
    res.json({ success: true });
  }),
);

/** Corps `{ cascade }` : par défaut l'archivage/désarchivage se propage aux tâches du projet. */
function readCascadeFlag(body) {
  const raw = body?.cascade;
  if (raw === false) return false;
  if (String(raw ?? '').toLowerCase() === 'false') return false;
  return true;
}

// Archivage (soft-delete) d'un projet. Masque le projet des listes actives sans le
// supprimer, réversible via /:id/unarchive. Par défaut (cascade), archive aussi les
// tâches actives du projet en posant le marqueur `archived_via_project = 1`, ce qui
// permet au désarchivage de ne restaurer QUE ces tâches (sans dépendre d'un matching
// par horodatage, fragile en cas d'archivages dans la même seconde).
async function setProjectArchivedState(req, res, { archive }) {
  const existing = await queryOne(
    'SELECT id, map_id, title, archived_at FROM task_projects WHERE id = ?',
    [req.params.id],
  );
  if (!existing) return res.status(404).json({ error: 'Projet introuvable' });

  const alreadyArchived = existing.archived_at != null;
  if (archive === alreadyArchived) {
    return res.json(await loadProjectRow(req.params.id)); // idempotent
  }

  const cascade = readCascadeFlag(req.body);

  await withTransaction(async (tx) => {
    if (archive) {
      await tx.execute('UPDATE task_projects SET archived_at = NOW() WHERE id = ?', [
        req.params.id,
      ]);
      if (cascade) {
        // Seules les tâches actuellement actives sont propagées (marquées cascade).
        await tx.execute(
          'UPDATE tasks SET archived_at = NOW(), archived_via_project = 1 WHERE project_id = ? AND archived_at IS NULL',
          [req.params.id],
        );
      }
    } else {
      await tx.execute('UPDATE task_projects SET archived_at = NULL WHERE id = ?', [req.params.id]);
      if (cascade) {
        // Ne restaurer que les tâches archivées PAR ce projet (marqueur) : celles
        // archivées individuellement (marqueur 0) restent archivées.
        await tx.execute(
          'UPDATE tasks SET archived_at = NULL, archived_via_project = 0 WHERE project_id = ? AND archived_via_project = 1',
          [req.params.id],
        );
      }
    }
  });

  logAudit(
    archive ? 'archive_task_project' : 'unarchive_task_project',
    'task_project',
    req.params.id,
    existing.title || 'Projet',
    { req, payload: { map_id: existing.map_id, cascade } },
  );
  await syncTaskProjectCompletionForProjects([req.params.id]);
  emitTasksChanged({
    reason: archive ? 'project_archive' : 'project_unarchive',
    projectId: req.params.id,
    mapId: existing.map_id,
  });
  res.json(await loadProjectRow(req.params.id));
}

router.post(
  '/:id/archive',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => setProjectArchivedState(req, res, { archive: true })),
);

router.post(
  '/:id/unarchive',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => setProjectArchivedState(req, res, { archive: false })),
);

router.post(
  '/:id/validate',
  requirePermission('tasks.validate'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne(
      'SELECT id, map_id, title, status FROM task_projects WHERE id = ?',
      [req.params.id],
    );
    if (!existing) return res.status(404).json({ error: 'Projet introuvable' });

    const cur = String(existing.status || 'active')
      .trim()
      .toLowerCase();
    if (cur === 'validated') {
      const unchanged = await loadProjectRow(req.params.id);
      return res.json(unchanged);
    }

    // finished_at = référence de délai pour l'archivage automatique des projets validés.
    await execute('UPDATE task_projects SET status = ?, finished_at = NOW() WHERE id = ?', [
      'validated',
      req.params.id,
    ]);
    const updated = await loadProjectRow(req.params.id);
    queueRewardsForProject(req.params.id);
    logAudit('validate_task_project', 'task_project', req.params.id, existing.title || 'Projet', {
      req,
      payload: { previous_status: cur, map_id: existing.map_id },
    });
    emitTasksChanged({
      reason: 'project_validate',
      projectId: req.params.id,
      mapId: existing.map_id,
    });
    res.json(updated);
  }),
);

function duplicateTitleSuffix(title) {
  const base = normalizeText(title) || 'Projet';
  return base.endsWith(' (copie)') ? base : `${base} (copie)`;
}

// `copyLocationLinks` : ne recopier zones/repères que si la carte cible est identique à
// la source. Vers une autre carte, ces liens pointeraient sur des lieux d'une carte étrangère.
async function copyProjectLinksTx(tx, sourceProjectId, targetProjectId, copyLocationLinks = true) {
  if (copyLocationLinks) {
    const zoneRows = await tx.queryAll(
      'SELECT zone_id FROM project_zones WHERE project_id = ? ORDER BY zone_id',
      [sourceProjectId],
    );
    for (const row of zoneRows) {
      await tx.execute('INSERT INTO project_zones (project_id, zone_id) VALUES (?, ?)', [
        targetProjectId,
        row.zone_id,
      ]);
    }

    const markerRows = await tx.queryAll(
      'SELECT marker_id FROM project_markers WHERE project_id = ? ORDER BY marker_id',
      [sourceProjectId],
    );
    for (const row of markerRows) {
      await tx.execute('INSERT INTO project_markers (project_id, marker_id) VALUES (?, ?)', [
        targetProjectId,
        row.marker_id,
      ]);
    }
  }

  const tutorialRows = await tx.queryAll(
    'SELECT tutorial_id FROM project_tutorials WHERE project_id = ? ORDER BY tutorial_id',
    [sourceProjectId],
  );
  for (const row of tutorialRows) {
    await tx.execute('INSERT INTO project_tutorials (project_id, tutorial_id) VALUES (?, ?)', [
      targetProjectId,
      row.tutorial_id,
    ]);
  }
}

async function copyProjectTasksTx(
  tx,
  sourceProjectId,
  targetProjectId,
  mapId,
  copyLocationLinks = true,
) {
  const sourceTasks = await tx.queryAll(
    `SELECT id, title, description, zone_id, marker_id, start_date, due_date, required_students,
            completion_mode, danger_level, difficulty_level, importance_level,
            recurrence, sort_order, category, format, project_phase, group_id, pedago_session_id
       FROM tasks
      WHERE project_id = ?
        -- Une tâche archivée est une tâche retirée du jeu : la dupliquer la ferait
        -- revenir en clone ACTIF (statut « available ») dans le projet copié, ressuscitant
        -- du travail que l'enseignant avait justement rangé.
        AND archived_at IS NULL
      ORDER BY sort_order ASC, created_at ASC, title ASC`,
    [sourceProjectId],
  );

  const createdTaskIds = [];
  const duplicatedStartDate = currentLocalDateOnly();
  for (const task of sourceTasks) {
    const newTaskId = crypto.randomUUID();
    const createdAt = nowDbTimestamp();
    await tx.execute(
      `INSERT INTO tasks (
        id, title, description, map_id, project_id, zone_id, marker_id,
        start_date, due_date, required_students, completion_mode, danger_level, difficulty_level,
        importance_level, recurrence, sort_order, status, created_at, category, format, project_phase,
        group_id, pedago_session_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newTaskId,
        task.title,
        task.description || '',
        mapId,
        targetProjectId,
        copyLocationLinks ? task.zone_id || null : null,
        copyLocationLinks ? task.marker_id || null : null,
        duplicatedStartDate,
        dueDateForCopy(task.due_date),
        task.required_students != null ? Number(task.required_students) : 1,
        task.completion_mode || 'single_done',
        task.danger_level || null,
        task.difficulty_level || null,
        task.importance_level || null,
        task.recurrence || null,
        Number(task.sort_order) || 0,
        'available',
        createdAt,
        task.category || null,
        effectiveTaskFormat(task.recurrence, task.format || null),
        task.project_phase || null,
        // Même contenu que la copie d'une tâche seule (`routes/tasks/extras.js`).
        task.group_id || null,
        task.pedago_session_id || null,
      ],
    );

    if (copyLocationLinks) {
      const zoneRows = await tx.queryAll('SELECT zone_id FROM task_zones WHERE task_id = ?', [
        task.id,
      ]);
      const zoneIds = [
        ...new Set(
          [
            ...zoneRows.map((row) => String(row.zone_id || '').trim()).filter(Boolean),
            task.zone_id != null ? String(task.zone_id).trim() : '',
          ].filter(Boolean),
        ),
      ];
      for (const zoneId of zoneIds) {
        await tx.execute('INSERT INTO task_zones (task_id, zone_id) VALUES (?, ?)', [
          newTaskId,
          zoneId,
        ]);
      }
      const markerRows = await tx.queryAll('SELECT marker_id FROM task_markers WHERE task_id = ?', [
        task.id,
      ]);
      const markerIds = [
        ...new Set(
          [
            ...markerRows.map((row) => String(row.marker_id || '').trim()).filter(Boolean),
            task.marker_id != null ? String(task.marker_id).trim() : '',
          ].filter(Boolean),
        ),
      ];
      for (const markerId of markerIds) {
        await tx.execute('INSERT INTO task_markers (task_id, marker_id) VALUES (?, ?)', [
          newTaskId,
          markerId,
        ]);
      }
    }
    const tutorialRows = await tx.queryAll(
      'SELECT tutorial_id FROM task_tutorials WHERE task_id = ?',
      [task.id],
    );
    for (const tr of tutorialRows) {
      await tx.execute('INSERT INTO task_tutorials (task_id, tutorial_id) VALUES (?, ?)', [
        newTaskId,
        tr.tutorial_id,
      ]);
    }

    const speciesRows = await tx.queryAll(
      'SELECT plant_id FROM task_species WHERE task_id = ? ORDER BY plant_id',
      [task.id],
    );
    for (const sr of speciesRows) {
      await tx.execute('INSERT INTO task_species (task_id, plant_id) VALUES (?, ?)', [
        newTaskId,
        sr.plant_id,
      ]);
    }

    await copyTaskReferents(task.id, newTaskId, tx);

    createdTaskIds.push(newTaskId);
  }
  return createdTaskIds;
}

router.post(
  '/:id/duplicate',
  requirePermission('tasks.manage'),
  asyncHandler(async (req, res) => {
    const source = await queryOne('SELECT * FROM task_projects WHERE id = ?', [req.params.id]);
    if (!source) return res.status(404).json({ error: 'Projet introuvable' });

    const requestedTitle = req.body?.title !== undefined ? normalizeText(req.body.title) : '';
    const nextTitle = requestedTitle || duplicateTitleSuffix(source.title);
    if (!nextTitle) return res.status(400).json({ error: 'Titre requis' });

    const nextMapId =
      req.body?.map_id !== undefined ? normalizeText(req.body.map_id) : source.map_id;
    if (!nextMapId) return res.status(400).json({ error: 'Carte requise' });
    if (!(await ensureMapExists(nextMapId)))
      return res.status(400).json({ error: 'Carte introuvable' });

    const newProjectId = crypto.randomUUID();
    const createdAt = nowDbTimestamp();

    const createdTaskIds = await withTransaction(async (tx) => {
      await tx.execute(
        'INSERT INTO task_projects (id, map_id, title, description, status, project_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          newProjectId,
          nextMapId,
          nextTitle,
          source.description || null,
          'active',
          source.project_type || null,
          createdAt,
        ],
      );
      // Ne conserver les liens zones/repères que si la duplication reste sur la même carte.
      const sameMap = String(nextMapId) === String(source.map_id || '');
      await copyProjectLinksTx(tx, source.id, newProjectId, sameMap);
      return copyProjectTasksTx(tx, source.id, newProjectId, nextMapId, sameMap);
    });

    const created = await loadProjectRow(newProjectId);
    logAudit('duplicate_task_project', 'task_project', newProjectId, nextTitle, {
      req,
      payload: {
        source_project_id: source.id,
        map_id: nextMapId,
        tasks_copied: createdTaskIds.length,
      },
    });
    emitTasksChanged({
      reason: 'project_duplicate',
      projectId: newProjectId,
      mapId: nextMapId,
    });
    res.status(201).json({
      project: created,
      source_project_id: source.id,
      tasks_copied: createdTaskIds.length,
      task_ids: createdTaskIds,
    });
  }),
);

module.exports = router;
// Exporté pour les tests unitaires (sans base) du schéma de validation O7.
module.exports.createProjectBodySchema = createProjectBodySchema;
