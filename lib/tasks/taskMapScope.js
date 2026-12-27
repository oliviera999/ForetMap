'use strict';

/**
 * Périmètre de cartes d'un groupe, appliqué aux **tâches** et aux **projets** — même borne que
 * `GET /api/zones` et `GET /api/maps` (`lib/mapAccess.js`).
 *
 * Reste lisible, même sur une carte hors périmètre : une tâche où l'élève est déjà inscrit ou
 * qu'il a proposée (il doit pouvoir la finir ou s'en retirer), une tâche sans carte, et le
 * projet qui contient l'une d'elles. Profs, administrateurs et lecture sans compte ne sont pas
 * bornés (`getAllowedMapIdsForAuth` rend `null`).
 */

const { queryOne } = require('../../database');
const { getAllowedMapIdsForAuth } = require('../mapAccess');

function readerId(auth) {
  return String(auth?.canonicalUserId || auth?.userId || '');
}

/** Tâche où le lecteur est inscrit, ou qu'il a proposée. */
const OWN_TASK_SQL = `(t.proposed_by_user_id = ?
      OR EXISTS (SELECT 1 FROM task_assignments sta WHERE sta.task_id = t.id AND sta.student_id = ?))`;

/**
 * Condition SQL pour une liste de tâches (alias `t`).
 * @returns {Promise<{ sql: string, params: string[] }|null>} `null` = rien à restreindre.
 */
async function taskMapScopeCondition(auth) {
  const allowed = await getAllowedMapIdsForAuth(auth);
  if (allowed == null) return null;
  const me = readerId(auth);
  // Un périmètre vide n'est jamais produit ; `''` évite tout de même un `IN ()` invalide.
  const maps = allowed.length ? allowed : [''];
  const ph = maps.map(() => '?').join(',');
  return {
    sql: `(
         t.id IN (SELECT stz.task_id FROM task_zones stz INNER JOIN zones sz ON sz.id = stz.zone_id WHERE sz.map_id IN (${ph}))
         OR t.id IN (SELECT stm.task_id FROM task_markers stm INNER JOIN map_markers sm ON sm.id = stm.marker_id WHERE sm.map_id IN (${ph}))
         OR (
           NOT EXISTS (SELECT 1 FROM task_zones stz2 WHERE stz2.task_id = t.id)
           AND NOT EXISTS (SELECT 1 FROM task_markers stm2 WHERE stm2.task_id = t.id)
           AND (t.map_id IS NULL OR t.map_id IN (${ph}))
         )
         OR ${OWN_TASK_SQL}
       )`,
    params: [...maps, ...maps, ...maps, me, me],
  };
}

/** Une tâche déjà chargée (`getTaskWithAssignments`, ou ligne `{ id, map_id_resolved }`). */
async function isTaskInMapScope(auth, task) {
  const allowed = await getAllowedMapIdsForAuth(auth);
  if (allowed == null) return true;
  const mapId = task?.map_id_resolved ?? task?.map_id;
  if (!mapId || allowed.includes(String(mapId))) return true;
  const me = readerId(auth);
  const own = await queryOne(`SELECT 1 AS x FROM tasks t WHERE t.id = ? AND ${OWN_TASK_SQL}`, [
    task.id,
    me,
    me,
  ]);
  return !!own;
}

/** Condition SQL pour une liste de projets (alias `p`), ou `null`. */
async function projectMapScopeCondition(auth) {
  const allowed = await getAllowedMapIdsForAuth(auth);
  if (allowed == null) return null;
  const me = readerId(auth);
  const maps = allowed.length ? allowed : [''];
  return {
    sql: `(p.map_id IN (${maps.map(() => '?').join(',')})
      OR EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.archived_at IS NULL AND ${OWN_TASK_SQL}))`,
    params: [...maps, me, me],
  };
}

async function isProjectInMapScope(auth, projectId) {
  const scope = await projectMapScopeCondition(auth);
  if (!scope) return true;
  return !!(await queryOne(
    `SELECT 1 AS x FROM task_projects p WHERE p.id = ? AND ${scope.sql} LIMIT 1`,
    [projectId, ...scope.params],
  ));
}

module.exports = {
  taskMapScopeCondition,
  isTaskInMapScope,
  projectMapScopeCondition,
  isProjectInMapScope,
};
