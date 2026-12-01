'use strict';

/**
 * Plafond API (`TASKS_LIST_MAX_LIMIT`) — à passer en `?limit=` dans les tests de liste.
 *
 * Ce plafond ne garantit pas de retrouver une tâche donnée : la base de test est réutilisée
 * d'un `npm test` à l'autre et dépasse vite 500 tâches. Un test qui doit retrouver ses propres
 * tâches filtre la liste (`project_id` d'un projet créé pour l'occasion, patron dans
 * `tests/tasks-importance.test.js`) au lieu de les chercher dans la première page.
 */
const TASKS_LIST_TEST_LIMIT = 500;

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

module.exports = { tasksListItems, TASKS_LIST_TEST_LIMIT };
