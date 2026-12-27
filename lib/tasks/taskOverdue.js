'use strict';

/**
 * Tâche « encore à faire », au sens d'une échéance : à faire ou en cours, et son projet n'est ni
 * en attente, ni terminé, ni validé. Côté écran : `isTaskOverdue` (`src/utils/taskSectioning.js`).
 *
 * Source unique des rappels quotidiens et des compteurs « en retard » du connecteur. La part déjà
 * faite d'un inscrit (`task_assignments.done_at`) s'écarte en plus, dès qu'on parle d'un élève.
 */

/** @param {string} alias alias de `tasks` dans la requête (constante du code, jamais une saisie) */
function openTaskSql(alias = 't') {
  return (
    `(${alias}.status IN ('available', 'in_progress') ` +
    `AND NOT EXISTS (SELECT 1 FROM task_projects otp WHERE otp.id = ${alias}.project_id ` +
    `AND otp.status IN ('on_hold', 'completed', 'validated')))`
  );
}

/** Encore à faire, et échéance passée (date du serveur de base). */
function overdueTaskSql(alias = 't') {
  return (
    `(${alias}.due_date IS NOT NULL AND ${alias}.due_date <> '' ` +
    `AND LEFT(${alias}.due_date, 10) < CURDATE() AND ${openTaskSql(alias)})`
  );
}

/**
 * Tâche comptée dans le bilan d'un élève : tout, sauf une tâche archivée **sans** avoir été
 * validée. L'archivage automatique range les tâches validées : elles restent au bilan. Une tâche
 * retirée avant la fin, elle, ne se ferait plus et passait pour « en cours ».
 * Source unique des statistiques ForêtMap et des bilans du connecteur.
 */
function countedTaskSql(alias = 't') {
  return `(${alias}.archived_at IS NULL OR ${alias}.status = 'validated')`;
}

const OPEN_STATUSES = new Set(['available', 'in_progress']);
const CLOSED_PROJECT_STATUSES = new Set(['on_hold', 'completed', 'validated']);

/**
 * Même règle, sur une tâche déjà chargée (`GET /api/tasks`).
 * @param {{ status?: string, project_status?: string, due_date?: string }} task
 * @param {string} today date du jour, `AAAA-MM-JJ`
 */
function isOverdueTask(task, today) {
  const due = String(task?.due_date || '').slice(0, 10);
  if (!due || due >= today) return false;
  return (
    OPEN_STATUSES.has(String(task.status)) &&
    !CLOSED_PROJECT_STATUSES.has(String(task.project_status || ''))
  );
}

module.exports = { openTaskSql, overdueTaskSql, countedTaskSql, isOverdueTask };
