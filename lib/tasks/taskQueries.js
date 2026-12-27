/**
 * Requêtes et helpers partagés du cluster « tasks » (routes/tasks.js,
 * routes/tasks/proposals.js, routes/tasks/assignments.js).
 *
 * Ce module ne dépend que de database.js, du middleware d'auth et de lib/* :
 * il ne crée aucun import circulaire avec les routeurs qui le consomment
 * (il remplace les copies locales « recopiées pour éviter tout import circulaire »).
 *
 * Les helpers d'écriture acceptent un exécuteur optionnel (`dbx`) : soit la base
 * par défaut (avec `withTransaction`), soit un `tx` fourni par `withTransaction`
 * — même modèle que lib/speciesJunction.js.
 *
 * Dépôt de référence du domaine « tâches » (piste B, étape B5) : le SQL seulement, sans
 * règle métier. Les règles vivent dans `lib/tasks/taskService.js`.
 */
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const { buildInClauseParams } = require('../shared/httpHelpers');
const { JWT_SECRET, hydrateAuthFromTokenClaims } = require('../../middleware/requireTeacher');
const { parseOptionalForetAuth } = require('../auth/jwtPipeline');
const logger = require('../logger');
const {
  normalizeTaskStatusForRead,
  normalizeTaskCompletionMode,
  recalculateTaskStatusWithConn,
} = require('../taskStatusRecalc');
const {
  taskDangerLevelForResponse,
  taskDifficultyLevelForResponse,
  taskImportanceLevelForResponse,
  attachTaskLivingBeingsApiFields,
  attachTaskImagePublicFields,
  countDoneAssignments,
  isTaskBeforeStartDate,
  enrichTaskRow,
} = require('../taskRouteHelpers');
const { loadTaskSpeciesMap } = require('../speciesJunction');
const { TASK_REFERENT_SOURCE_ENUM } = require('../shared/taskEnums');
const { mapExists } = require('../mapQueries');

/** Exécuteur par défaut : le pool (avec `withTransaction` disponible). */
const defaultDb = { queryAll, queryOne, execute, withTransaction };

async function parseOptionalAuth(req) {
  return parseOptionalForetAuth(req, { jwtSecret: JWT_SECRET, hydrateAuthFromTokenClaims });
}

async function recalculateTaskStatus(taskLike, dbx = defaultDb) {
  return recalculateTaskStatusWithConn({ queryOne: dbx.queryOne, execute: dbx.execute }, taskLike);
}

/**
 * Valide les listes de zones/repères, vérifie une carte unique, retourne mapId résolu ou erreur.
 */
async function validateTaskLocations(zoneIds, markerIds, explicitMapId) {
  const mapIds = new Set();
  // Chargement groupé (une requête par famille) au lieu d'un getZone/getMarker par id (N+1).
  // La validation se fait ensuite en mémoire pour conserver le comportement observable :
  // priorité aux zones (avant les repères), mêmes messages d'erreur, mêmes map_id agrégés.
  if (zoneIds.length > 0) {
    // Un id falsy était traité comme « introuvable » par getZone() (getZone(null) -> null).
    if (zoneIds.some((zid) => !zid)) return { error: 'Zone introuvable' };
    const { clause, params } = buildInClauseParams(zoneIds);
    const rows = await queryAll(`SELECT id, map_id FROM zones WHERE id IN ${clause}`, params);
    const zoneById = new Map(rows.map((r) => [String(r.id), r]));
    for (const zid of zoneIds) {
      const zone = zoneById.get(String(zid));
      if (!zone) return { error: 'Zone introuvable' };
      mapIds.add(zone.map_id);
    }
  }
  if (markerIds.length > 0) {
    if (markerIds.some((mid) => !mid)) return { error: 'Repère introuvable' };
    const { clause, params } = buildInClauseParams(markerIds);
    const rows = await queryAll(`SELECT id, map_id FROM map_markers WHERE id IN ${clause}`, params);
    const markerById = new Map(rows.map((r) => [String(r.id), r]));
    for (const mid of markerIds) {
      const marker = markerById.get(String(mid));
      if (!marker) return { error: 'Repère introuvable' };
      mapIds.add(marker.map_id);
    }
  }
  const uniqueMaps = [...mapIds].filter(Boolean);
  if (uniqueMaps.length > 1) {
    return { error: 'Les zones et repères choisis doivent appartenir à la même carte' };
  }
  let resolvedMapId = uniqueMaps[0] || null;
  if (explicitMapId != null && String(explicitMapId).trim() !== '') {
    const asked = String(explicitMapId).trim();
    if (!(await mapExists(asked))) return { error: 'Carte introuvable' };
    if (resolvedMapId && resolvedMapId !== asked) {
      return { error: 'Incohérence entre la carte et les zones/repères' };
    }
    resolvedMapId = asked;
  } else if (!resolvedMapId && explicitMapId != null && String(explicitMapId).trim() === '') {
    resolvedMapId = null;
  } else if (!resolvedMapId && zoneIds.length + markerIds.length === 0) {
    if (explicitMapId != null && String(explicitMapId).trim() !== '') {
      const asked = String(explicitMapId).trim();
      if (!(await mapExists(asked))) return { error: 'Carte introuvable' };
      resolvedMapId = asked;
    }
  }
  return { zoneIds, markerIds, mapId: resolvedMapId };
}

/**
 * Remplace les lignes de jointure d'une tache (DELETE puis re-INSERT) en UNE seule requete
 * multi-valeurs au lieu d'une boucle N+1. `table`/`column` sont des litteraux codes en dur
 * (jamais de l'entree client) ; les valeurs passent en parametres `?`.
 * Appelé seul (sans `dbx`), le DELETE+INSERT est rendu atomique via `withTransaction` ;
 * appelé avec un `tx`, il s'exécute dans la transaction englobante.
 *
 * `options.extraColumns` (littéraux, comme `column`) : colonnes supplémentaires ; chaque
 * élément de `ids` est alors un tableau `[id, ...valeurs]` dans l'ordre de ces colonnes.
 */
async function replaceTaskJoinRows(table, column, taskId, ids, dbx = defaultDb, options = {}) {
  const extra = Array.isArray(options.extraColumns) ? options.extraColumns : [];
  const run = async (tx) => {
    await tx.execute(`DELETE FROM ${table} WHERE task_id = ?`, [taskId]);
    const list = Array.isArray(ids) ? ids : [];
    if (list.length === 0) return;
    const rowPlaceholder = `(${['?', '?', ...extra.map(() => '?')].join(', ')})`;
    const placeholders = list.map(() => rowPlaceholder).join(', ');
    const params = [];
    for (const item of list) {
      if (extra.length) {
        const [id, ...values] = item;
        params.push(taskId, id);
        for (let i = 0; i < extra.length; i += 1) params.push(values[i] ?? null);
      } else {
        params.push(taskId, item);
      }
    }
    const columns = ['task_id', column, ...extra].join(', ');
    await tx.execute(`INSERT INTO ${table} (${columns}) VALUES ${placeholders}`, params);
  };
  if (typeof dbx.withTransaction === 'function') {
    await dbx.withTransaction(run);
  } else {
    await run(dbx);
  }
}

async function setTaskZones(taskId, zoneIds, dbx = defaultDb) {
  return replaceTaskJoinRows('task_zones', 'zone_id', taskId, zoneIds, dbx);
}

async function setTaskMarkers(taskId, markerIds, dbx = defaultDb) {
  return replaceTaskJoinRows('task_markers', 'marker_id', taskId, markerIds, dbx);
}

async function setTaskTutorials(taskId, tutorialIds, dbx = defaultDb) {
  return replaceTaskJoinRows('task_tutorials', 'tutorial_id', taskId, tutorialIds, dbx);
}

/** Colonnes de `task_referents` recopiées avec l'identifiant (migration `task_referents_auto`). */
const REFERENT_LINK_COLUMNS = Object.freeze(['source', 'added_at']);
const REFERENT_SOURCES = TASK_REFERENT_SOURCE_ENUM.values;

function normalizeReferentSource(value) {
  return REFERENT_SOURCES.includes(value) ? value : 'manual';
}

/**
 * Pose exactement ces liens référents (avec leur source et leur date de pose) : recopie d'une
 * occurrence à l'autre, sans rien réinterpréter.
 * @param {Array<{ user_id: string, source?: string, added_at?: any }>} links
 */
async function setTaskReferentLinks(taskId, links, dbx = defaultDb) {
  const rows = (Array.isArray(links) ? links : []).map((l) => [
    String(l.user_id),
    normalizeReferentSource(l.source),
    l.added_at ?? null,
  ]);
  return replaceTaskJoinRows('task_referents', 'user_id', taskId, rows, dbx, {
    extraColumns: REFERENT_LINK_COLUMNS,
  });
}

/**
 * Remplace les référents d'une tâche par `userIds` **sans perdre la source** des liens gardés
 * (lot 4 des élèves référents) : seuls les liens retirés sont supprimés, et seuls les nouveaux
 * sont insérés, en `manual` (ajout par une personne). Un appel qui ne change pas la liste
 * n'écrit rien.
 * @returns {Promise<{ added: string[], removed: Array<{ user_id: string, source: string }> }>}
 */
async function setTaskReferents(taskId, userIds, dbx = defaultDb) {
  const wanted = [...new Set((Array.isArray(userIds) ? userIds : []).map((id) => String(id)))];
  const run = async (tx) => {
    const current = await getTaskReferentLinks(taskId, tx);
    const currentIds = new Set(current.map((l) => l.user_id));
    const wantedIds = new Set(wanted);
    const removed = current.filter((l) => !wantedIds.has(l.user_id));
    const added = wanted.filter((id) => !currentIds.has(id));
    if (removed.length) {
      const { clause, params } = buildInClauseParams(removed.map((l) => l.user_id));
      await tx.execute(`DELETE FROM task_referents WHERE task_id = ? AND user_id IN ${clause}`, [
        taskId,
        ...params,
      ]);
    }
    if (added.length) {
      const values = added.map(() => "(?, ?, 'manual', NOW())").join(', ');
      const params = [];
      for (const id of added) params.push(taskId, id);
      await tx.execute(
        `INSERT INTO task_referents (task_id, user_id, source, added_at) VALUES ${values}`,
        params,
      );
    }
    return { added, removed: removed.map((l) => ({ user_id: l.user_id, source: l.source })) };
  };
  if (typeof dbx.withTransaction === 'function') return dbx.withTransaction(run);
  return run(dbx);
}

/** Référents d'une tâche recopiée : mêmes personnes, même source (un lien `auto` le reste). */
async function copyTaskReferents(fromTaskId, toTaskId, dbx = defaultDb) {
  await dbx.execute(
    `INSERT INTO task_referents (task_id, user_id, source, added_at)
     SELECT ?, user_id, source, NOW() FROM task_referents WHERE task_id = ?`,
    [toTaskId, fromTaskId],
  );
}

// --- Écritures du moteur des élèves référents (lib/tasks/studentReferents.js) -----------------

/** Pose un lien `auto` sur ces occurrences (un lien déjà présent, quelle que soit sa source, est gardé). */
async function addAutoReferentLinks(taskIds, userId, dbx = defaultDb) {
  if (!taskIds.length) return 0;
  const values = taskIds.map(() => "(?, ?, 'auto', NOW())").join(', ');
  const params = [];
  for (const tid of taskIds) params.push(tid, userId);
  const r = await dbx.execute(
    `INSERT IGNORE INTO task_referents (task_id, user_id, source, added_at) VALUES ${values}`,
    params,
  );
  return Number(r?.affectedRows) || 0;
}

/** Retire le lien de cet élève sur ces occurrences, **seulement s'il est `auto`**. */
async function removeAutoReferentLinks(taskIds, userId, dbx = defaultDb) {
  if (!taskIds.length) return 0;
  const { clause, params } = buildInClauseParams(taskIds);
  const r = await dbx.execute(
    `DELETE FROM task_referents WHERE user_id = ? AND source = 'auto' AND task_id IN ${clause}`,
    [userId, ...params],
  );
  return Number(r?.affectedRows) || 0;
}

/** Convertit en `auto` les liens `manual` de cet élève sur ces occurrences (reprise). */
async function adoptReferentLinksAsAuto(taskIds, userId, dbx = defaultDb) {
  if (!taskIds.length) return 0;
  const { clause, params } = buildInClauseParams(taskIds);
  const r = await dbx.execute(
    `UPDATE task_referents SET source = 'auto', added_at = COALESCE(added_at, NOW())
      WHERE user_id = ? AND source = 'manual' AND task_id IN ${clause}`,
    [userId, ...params],
  );
  return Number(r?.affectedRows) || 0;
}

/** Refus d'un n3boss : le moteur ne reposera plus ces élèves sur la série (règle 7). */
async function recordReferentVetoes(seriesId, userIds, createdBy = null, dbx = defaultDb) {
  if (!seriesId || !userIds.length) return 0;
  const values = userIds.map(() => '(?, ?, ?, NOW())').join(', ');
  const params = [];
  for (const uid of userIds) params.push(String(seriesId), String(uid), createdBy || null);
  const r = await dbx.execute(
    `INSERT IGNORE INTO task_series_referent_vetoes (series_id, user_id, created_by, created_at)
     VALUES ${values}`,
    params,
  );
  return Number(r?.affectedRows) || 0;
}

/** Un ajout manuel du même élève lève le refus. */
async function liftReferentVetoes(seriesId, userIds, dbx = defaultDb) {
  if (!seriesId || !userIds.length) return 0;
  const { clause, params } = buildInClauseParams(userIds.map(String));
  const r = await dbx.execute(
    `DELETE FROM task_series_referent_vetoes WHERE series_id = ? AND user_id IN ${clause}`,
    [String(seriesId), ...params],
  );
  return Number(r?.affectedRows) || 0;
}

/**
 * Utilitaire unique de recopie des jonctions d'une tâche (clonage récurrent) : chaque clé
 * présente remplace la jonction correspondante par `replaceTaskJoinRows` ; une clé absente
 * laisse la jonction intacte.
 * @param {{ zoneIds?: string[], markerIds?: string[], tutorialIds?: number[],
 *           referentLinks?: Array<{ user_id: string, source?: string, added_at?: any }>,
 *           plantIds?: Array<string|number> }} joins
 */
async function writeTaskJoinRows(taskId, joins, dbx = defaultDb) {
  const j = joins || {};
  if (j.zoneIds) await setTaskZones(taskId, j.zoneIds, dbx);
  if (j.markerIds) await setTaskMarkers(taskId, j.markerIds, dbx);
  if (j.tutorialIds) await setTaskTutorials(taskId, j.tutorialIds, dbx);
  if (j.referentLinks) await setTaskReferentLinks(taskId, j.referentLinks, dbx);
  if (j.plantIds) await replaceTaskJoinRows('task_species', 'plant_id', taskId, j.plantIds, dbx);
}

// F5 — invariant : tasks.zone_id / tasks.marker_id sont UNIQUEMENT la copie du
// premier lien task_zones / task_markers (compat exports & données historiques).
// Ne jamais les écrire ailleurs, ne jamais les lire comme source de vérité.
async function syncLegacyLocationColumns(taskId, zoneIds, markerIds, dbx = defaultDb) {
  await dbx.execute('UPDATE tasks SET zone_id = ?, marker_id = ? WHERE id = ?', [
    zoneIds[0] || null,
    markerIds[0] || null,
    taskId,
  ]);
}

async function getTaskProposerStudentId(taskId) {
  if (!taskId) return null;
  try {
    const row = await queryOne(
      `SELECT actor_user_id AS student_id
         FROM audit_log
        WHERE action = 'propose_task'
          AND target_type = 'task'
          AND target_id = ?
          AND actor_user_type = 'student'
          AND actor_user_id IS NOT NULL
        ORDER BY id DESC
        LIMIT 1`,
      [taskId],
    );
    return row?.student_id ? String(row.student_id) : null;
  } catch (err) {
    logger.warn(
      { err, taskId },
      'Lecture proposeur (audit_log) en échec — poursuite sans métadonnée',
    );
    return null;
  }
}

async function fetchZonesForTasks(taskIds) {
  if (!taskIds.length) return new Map();
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tz.task_id, z.id AS zone_id, z.name AS zone_name, z.map_id
       FROM task_zones tz
       INNER JOIN zones z ON z.id = tz.zone_id
      WHERE tz.task_id IN (${ph})
      ORDER BY z.name`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    m.get(r.task_id).push({ id: r.zone_id, name: r.zone_name, map_id: r.map_id });
  }
  return m;
}

async function fetchMarkersForTasks(taskIds) {
  if (!taskIds.length) return new Map();
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tm.task_id, m.id AS marker_id, m.label AS marker_label, m.map_id
       FROM task_markers tm
       INNER JOIN map_markers m ON m.id = tm.marker_id
      WHERE tm.task_id IN (${ph})
      ORDER BY m.label`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    m.get(r.task_id).push({ id: r.marker_id, label: r.marker_label, map_id: r.map_id });
  }
  return m;
}

/**
 * Tutoriels liés aux tâches.
 * @param {string[]} taskIds
 * @param {{ includeSources?: boolean }} [options] — `includeSources:false` pour les listes
 *   de polling (omet `source_url` / `source_file_path` ; l’aperçu peut les résoudre via le
 *   catalogue `/api/tutorials` ou `GET /api/tasks/:id`).
 */
async function fetchTutorialsForTasks(taskIds, options = {}) {
  if (!taskIds.length) return new Map();
  const includeSources = options.includeSources !== false;
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tt.task_id, tu.id AS tutorial_id, tu.title, tu.slug, tu.type
            ${includeSources ? ', tu.source_url, tu.source_file_path' : ''}
       FROM task_tutorials tt
       INNER JOIN tutorials tu ON tu.id = tt.tutorial_id
      WHERE tt.task_id IN (${ph}) AND tu.is_active = 1
      ORDER BY tu.sort_order ASC, tu.title ASC`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    const item = {
      id: Number(r.tutorial_id),
      title: r.title,
      slug: r.slug,
      type: r.type,
    };
    if (includeSources) {
      item.source_url = r.source_url;
      item.source_file_path = r.source_file_path;
    }
    m.get(r.task_id).push(item);
  }
  return m;
}

async function fetchReferentsForTasks(taskIds) {
  if (!taskIds.length) return new Map();
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tr.task_id, tr.source, u.id AS uid, u.user_type, u.first_name, u.last_name, u.display_name, r.slug AS role_slug
       FROM task_referents tr
       INNER JOIN users u ON u.id = tr.user_id AND u.is_active = 1
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.user_type = u.user_type AND ur.is_primary = 1
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE tr.task_id IN (${ph})
      ORDER BY tr.task_id,
               COALESCE(NULLIF(TRIM(u.display_name), ''), CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    m.get(r.task_id).push({
      id: String(r.uid),
      user_type: r.user_type,
      first_name: r.first_name,
      last_name: r.last_name,
      display_name: r.display_name,
      role_slug: r.role_slug || null,
      source: normalizeReferentSource(r.source),
    });
  }
  return m;
}

// --- Lectures unitaires et écritures de la mise à jour d'une tâche (B5) -----------------------
// Extraites de l'ancien handler `PUT /api/tasks/:id` (routes/tasks.js) : SQL inchangé, rendu
// seulement réutilisable (exécuteur `dbx` : pool par défaut, ou `tx` d'une transaction).

/** Ligne `tasks` complète, ou `null`. */
async function getTaskRowById(taskId, dbx = defaultDb) {
  return dbx.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]);
}

/** Projet de tâches minimal (`id, map_id, title, status`), ou `null` si l'identifiant est vide. */
async function getTaskProject(projectId, dbx = defaultDb) {
  if (!projectId) return null;
  return dbx.queryOne('SELECT id, map_id, title, status FROM task_projects WHERE id = ?', [
    projectId,
  ]);
}

async function getTaskZoneIds(taskId, dbx = defaultDb) {
  const rows = await dbx.queryAll(
    'SELECT zone_id FROM task_zones WHERE task_id = ? ORDER BY zone_id',
    [taskId],
  );
  return rows.map((r) => r.zone_id);
}

async function getTaskMarkerIds(taskId, dbx = defaultDb) {
  const rows = await dbx.queryAll(
    'SELECT marker_id FROM task_markers WHERE task_id = ? ORDER BY marker_id',
    [taskId],
  );
  return rows.map((r) => r.marker_id);
}

async function getTaskTutorialIds(taskId, dbx = defaultDb) {
  const rows = await dbx.queryAll(
    'SELECT tutorial_id FROM task_tutorials WHERE task_id = ? ORDER BY tutorial_id',
    [taskId],
  );
  return rows.map((r) => Number(r.tutorial_id));
}

/**
 * Chargeur unique des liens référents d'une tâche (édition, clonage, moteur) :
 * `[{ user_id, source, added_at }]`, triés par identifiant.
 */
async function getTaskReferentLinks(taskId, dbx = defaultDb) {
  const rows = await dbx.queryAll(
    'SELECT user_id, source, added_at FROM task_referents WHERE task_id = ? ORDER BY user_id',
    [taskId],
  );
  return rows.map((r) => ({
    user_id: String(r.user_id),
    source: normalizeReferentSource(r.source),
    added_at: r.added_at ?? null,
  }));
}

async function getTaskReferentIds(taskId, dbx = defaultDb) {
  return (await getTaskReferentLinks(taskId, dbx)).map((l) => l.user_id);
}

/** Comptes actifs (enseignant ou élève) parmi `userIds` : lignes `{ id, user_type }`. */
async function findActiveReferentUsers(userIds, dbx = defaultDb) {
  if (!userIds.length) return [];
  const placeholders = userIds.map(() => '?').join(',');
  return dbx.queryAll(
    `SELECT id, user_type FROM users
      WHERE id IN (${placeholders}) AND is_active = 1 AND user_type IN ('teacher','student')`,
    userIds,
  );
}

/** Tutoriels actifs parmi `tutorialIds` : lignes `{ id }`. */
async function findActiveTutorialIds(tutorialIds, dbx = defaultDb) {
  if (!tutorialIds.length) return [];
  const placeholders = tutorialIds.map(() => '?').join(',');
  return dbx.queryAll(
    `SELECT id FROM tutorials WHERE id IN (${placeholders}) AND is_active = 1`,
    tutorialIds,
  );
}

/** Séance pédagogique désignée par son identifiant OU son slug : `{ id }` ou `null`. */
async function findPedagoSessionByKey(key, dbx = defaultDb) {
  return dbx.queryOne('SELECT id FROM pedago_sessions WHERE id = ? OR slug = ? LIMIT 1', [
    key,
    key,
  ]);
}

let recurrenceTemplateColumnsReady = null;

/**
 * Présence des colonnes `recurrence_template_*` (migration 051), mémorisée pour le processus.
 * Une écriture qui découvre leur absence (`persistDetachedLocationsSnapshot`) remet le cache à
 * `false`.
 */
async function hasRecurrenceTemplateColumns() {
  if (recurrenceTemplateColumnsReady !== null) return recurrenceTemplateColumnsReady;
  try {
    const row = await queryOne(
      `SELECT COUNT(*) AS c
         FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'tasks'
          AND COLUMN_NAME = 'recurrence_template_zone_ids'`,
    );
    recurrenceTemplateColumnsReady = Number(row?.c) > 0;
  } catch (err) {
    logger.warn({ err }, 'Vérification colonnes recurrence_template_* en échec');
    recurrenceTemplateColumnsReady = false;
  }
  return recurrenceTemplateColumnsReady;
}

/**
 * Mémorise les zones/repères d'une tâche **avant** qu'une validation ne l'en détache.
 *
 * Deux usages, un seul enregistrement (colonnes `recurrence_template_*`, migration 051) :
 * - le job de récurrence y reprend les lieux de l'occurrence suivante ;
 * - une tâche remise à un statut actif y retrouve les siens (`restoreDetachedLocations` du
 *   service des tâches).
 *
 * Ce second usage vaut pour **toute** tâche, récurrente ou non : sans lui, repasser une tâche
 * validée en « à faire » la laissait sans lieu — donc sans pastille et introuvable sur la
 * carte, alors que rien à l'écran ne le signalait.
 */
async function persistDetachedLocationsSnapshot(taskId, zoneIds, markerIds, dbx) {
  if (!(await hasRecurrenceTemplateColumns())) {
    logger.warn(
      { taskId },
      'Colonnes recurrence_template_* absentes — mémoire des lieux ignorée (migration 051 ?)',
    );
    return;
  }
  const z = Array.isArray(zoneIds) ? zoneIds : [];
  const m = Array.isArray(markerIds) ? markerIds : [];
  try {
    await (dbx || { execute }).execute(
      'UPDATE tasks SET recurrence_template_zone_ids = ?, recurrence_template_marker_ids = ? WHERE id = ?',
      [JSON.stringify(z), JSON.stringify(m), taskId],
    );
  } catch (err) {
    if (err && (err.errno === 1054 || err.code === 'ER_BAD_FIELD_ERROR')) {
      recurrenceTemplateColumnsReady = false;
      logger.warn({ err, taskId }, 'Snapshot récurrence ignoré — colonnes manquantes');
      return;
    }
    throw err;
  }
}

/** Ancre de récurrence (migration 258) : date de départ de la série, ou `null`. */
async function setTaskRecurrenceAnchor(taskId, anchorDate, dbx = defaultDb) {
  await dbx.execute('UPDATE tasks SET recurrence_anchor_date = ? WHERE id = ?', [
    anchorDate || null,
    taskId,
  ]);
}

/**
 * Réécrit les champs éditables d'une tâche (UPDATE unique de l'ancien `PUT`).
 * `recurrenceSeriesId` n'écrase jamais une série existante (`COALESCE`).
 */
async function updateTaskEditableFields(taskId, fields, dbx = defaultDb) {
  await dbx.execute(
    'UPDATE tasks SET title=?, description=?, map_id=?, project_id=?, group_id=?, zone_id=?, marker_id=?, start_date=?, due_date=?, required_students=?, status=?, completion_mode=?, danger_level=?, difficulty_level=?, importance_level=?, category=?, format=?, project_phase=?, recurrence=?, recurrence_series_id=COALESCE(?, recurrence_series_id), pedago_session_id=? WHERE id=?',
    [
      fields.title,
      fields.description,
      fields.mapId,
      fields.projectId,
      fields.groupId,
      fields.zoneId,
      fields.markerId,
      fields.startDate,
      fields.dueDate,
      fields.requiredStudents,
      fields.status,
      fields.completionMode,
      fields.dangerLevel,
      fields.difficultyLevel,
      fields.importanceLevel,
      fields.category ?? null,
      fields.format ?? null,
      fields.projectPhase ?? null,
      fields.recurrence,
      fields.recurrenceSeriesId,
      fields.pedagoSessionId,
      taskId,
    ],
  );
}

/** Horodatage de validation (référence de l'archivage automatique). */
async function markTaskValidatedNow(taskId, dbx = defaultDb) {
  await dbx.execute('UPDATE tasks SET validated_at = NOW() WHERE id = ?', [taskId]);
}

/** Chemin relatif (sous `uploads/`) de l'image de la tâche, ou `null` pour la retirer. */
async function setTaskImagePath(taskId, imagePath, dbx = defaultDb) {
  if (imagePath == null) {
    await dbx.execute('UPDATE tasks SET image_path = NULL WHERE id = ?', [taskId]);
    return;
  }
  await dbx.execute('UPDATE tasks SET image_path = ? WHERE id = ?', [imagePath, taskId]);
}

async function getTaskWithAssignments(taskId) {
  const task = await queryOne(
    `SELECT t.*,
            tp.map_id AS project_map_id, tp.title AS project_title, tp.status AS project_status,
            t.image_path AS task_cover_image_path
       FROM tasks t
       LEFT JOIN task_projects tp ON tp.id = t.project_id
      WHERE t.id = ?`,
    [taskId],
  );
  if (!task) return null;
  const zm = await fetchZonesForTasks([taskId]);
  const mm = await fetchMarkersForTasks([taskId]);
  const tm = await fetchTutorialsForTasks([taskId]);
  const rm = await fetchReferentsForTasks([taskId]);
  enrichTaskRow(task, zm.get(taskId), mm.get(taskId), tm.get(taskId), rm.get(taskId));
  task.status = normalizeTaskStatusForRead(task.status);
  task.completion_mode = normalizeTaskCompletionMode(task.completion_mode) || 'single_done';
  task.danger_level = taskDangerLevelForResponse(task.danger_level);
  task.difficulty_level = taskDifficultyLevelForResponse(task.difficulty_level);
  task.importance_level = taskImportanceLevelForResponse(task.importance_level);
  task.is_before_start_date = isTaskBeforeStartDate(task);
  const m = await queryOne('SELECT id, label FROM maps WHERE id = ?', [task.map_id_resolved]);
  task.map_label = m ? m.label : null;
  task.assignments = await queryAll(
    'SELECT * FROM task_assignments WHERE task_id = ? ORDER BY assigned_at',
    [taskId],
  );
  task.assigned_count = Array.isArray(task.assignments) ? task.assignments.length : 0;
  task.assignees_total_count = task.assigned_count;
  task.assignees_done_count = countDoneAssignments(task.assignments);
  task.proposed_by_student_id = await getTaskProposerStudentId(taskId);
  // Colonne interne (migration 329, badges « Semeur d'idées ») : l'identité du proposant
  // reste exposée par `proposed_by_student_id`, déjà masqué selon le lecteur.
  delete task.proposed_by_user_id;
  const taskSpeciesRows = await loadTaskSpeciesMap(defaultDb, [taskId]);
  attachTaskLivingBeingsApiFields(task, taskSpeciesRows.get(taskId) || []);
  attachTaskImagePublicFields(task);
  return task;
}

module.exports = {
  parseOptionalAuth,
  recalculateTaskStatus,
  mapExists,
  validateTaskLocations,
  replaceTaskJoinRows,
  setTaskZones,
  setTaskMarkers,
  setTaskTutorials,
  setTaskReferents,
  copyTaskReferents,
  setTaskReferentLinks,
  writeTaskJoinRows,
  addAutoReferentLinks,
  removeAutoReferentLinks,
  adoptReferentLinksAsAuto,
  recordReferentVetoes,
  liftReferentVetoes,
  REFERENT_SOURCES,
  syncLegacyLocationColumns,
  getTaskProposerStudentId,
  fetchZonesForTasks,
  fetchMarkersForTasks,
  fetchTutorialsForTasks,
  fetchReferentsForTasks,
  getTaskWithAssignments,
  getTaskRowById,
  getTaskProject,
  getTaskZoneIds,
  getTaskMarkerIds,
  getTaskTutorialIds,
  getTaskReferentIds,
  getTaskReferentLinks,
  findActiveReferentUsers,
  findActiveTutorialIds,
  findPedagoSessionByKey,
  hasRecurrenceTemplateColumns,
  persistDetachedLocationsSnapshot,
  setTaskRecurrenceAnchor,
  updateTaskEditableFields,
  markTaskValidatedNow,
  setTaskImagePath,
};
