'use strict';

const crypto = require('node:crypto');

/**
 * Extrait les tâches d'une réponse `GET /api/tasks` (enveloppe paginée ou tableau legacy).
 * @param {unknown} body
 * @returns {object[]}
 */
function tasksListItems(body) {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && Array.isArray(body.items)) return body.items;
  return [];
}

/**
 * Range des tâches de test dans un projet créé pour l'occasion : `GET /api/tasks?project_id=…`
 * ne ramène alors qu'elles, quel que soit le nombre de tâches laissées dans la base par d'autres.
 *
 * La base de test est réutilisée d'un `npm test` à l'autre, et la route rend 200 tâches par
 * défaut, 500 au plus : chercher sa tâche dans la liste non filtrée finit toujours par échouer.
 * Parcourir les pages ne suffirait pas : le tri de la route laisse des ex aequo, dont l'ordre
 * peut changer d'une page à l'autre.
 *
 * Écrit directement en base : aucune règle métier (statut, journal, avancement) n'est déclenchée.
 *
 * @param {string[]} taskIds tâches déjà créées
 * @param {{ mapId?: string }} [options] carte du projet (obligatoire en base, sans effet sur la liste)
 * @returns {Promise<{ projectId: string, listPath: string, cleanup: () => Promise<void> }>}
 *   `listPath` accepte d'autres filtres (`&map_id=…`) ; `cleanup` supprime les tâches et le projet.
 */
async function isolateTasksForList(taskIds, { mapId = 'foret' } = {}) {
  const { execute } = require('../../database');
  const projectId = crypto.randomUUID();
  await execute(
    'INSERT INTO task_projects (id, map_id, title, created_at) VALUES (?, ?, ?, NOW())',
    [projectId, mapId, `Projet d’isolement ${projectId.slice(0, 8)}`],
  );
  for (const taskId of taskIds) {
    await execute('UPDATE tasks SET project_id = ? WHERE id = ?', [projectId, taskId]);
  }
  return {
    projectId,
    listPath: `/api/tasks?project_id=${projectId}`,
    cleanup: async () => {
      for (const taskId of taskIds) await execute('DELETE FROM tasks WHERE id = ?', [taskId]);
      await execute('DELETE FROM task_projects WHERE id = ?', [projectId]);
    },
  };
}

module.exports = { tasksListItems, isolateTasksForList };
