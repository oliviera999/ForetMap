'use strict';

/**
 * Avertissements d'une écriture directe : ce que la base ne fera pas toute seule, et le geste
 * qui passe par les règles de l'application. Une information, jamais un refus.
 */

const HINTS = Object.freeze([
  {
    tables: ['gl_players'],
    columns: ['health_points', 'power_points'],
    text: 'Bourses (gl_players) : aucune ligne n’est écrite au grand livre (gl_resource_ledger) ; gl_game_diagnostic signalera un écart (LIVRE_SOLDE). Ajouter la ligne du livre dans le même lot (cause geste_prof), ou passer par gl_api.',
  },
  {
    tables: ['gl_resource_ledger'],
    text: 'Grand livre : le solde de la ligne doit égaler la bourse du joueur (gl_players) ; écrire les deux dans le même lot.',
  },
  {
    tables: [
      'gl_games',
      'gl_game_rounds',
      'gl_game_round_phases',
      'gl_teams',
      'gl_team_members',
      'gl_game_tenir_state',
      'gl_game_tenir_effets',
      'gl_game_chasse_pages',
      'gl_game_demandes',
    ],
    text: 'Partie en cours : les écrans ouverts ne sont pas prévenus et rien n’entre au journal ; préférer gl_tour ou gl_api, sinon recharger les écrans.',
  },
  {
    tables: ['tasks', 'task_assignments', 'task_logs', 'task_projects'],
    text: 'Tâches et projets : statuts, avancement et progression des élèves ne sont pas recalculés ; préférer foretmap_tasks ou foretmap_api.',
  },
]);

/** @param {{ tables: string[], columns: string[], kind: string }} classified */
function hintsFor(classified) {
  const columns = new Set((classified.columns || []).map((c) => String(c).toLowerCase()));
  return HINTS.filter(
    (h) =>
      classified.kind === 'dml' &&
      h.tables.some((t) => classified.tables.includes(t)) &&
      (!h.columns || classified.subtype === 'delete' || h.columns.some((c) => columns.has(c))),
  ).map((h) => h.text);
}

module.exports = { HINTS, hintsFor };
