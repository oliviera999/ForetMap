'use strict';

/**
 * « Tenir à deux » — les rôles du jour (chantier G&L « projection », lot `roles-1`, `DEC-159`).
 *
 * À l'ouverture du tour, l'application distribue les cinq rôles de chaque équipe entre ses
 * membres présents (`lib/shared/glRolesDuJourCore.js`) et garde la distribution
 * (`gl_game_team_roles`, migration `mig-roles-du-jour`). Elle est refaite quand les absences
 * changent pendant l'ouverture (la console, ou l'équipe qui dit « Il manque quelqu'un ? ») ; le
 * prof peut échanger deux membres d'une équipe (le tour suivant repart du calcul, pas de
 * l'échange).
 *
 * **Rien n'est contrôlé** : aucune route ne lit cette table pour accorder ou refuser un geste
 * (`glTenirPermissionsCore` n'en sait rien). Les rôles se montrent : à la projection (le moment
 * « Les rôles du jour »), sur la tablette (la plaque du geste, le tiroir « L'équipe ») et dans
 * « Mon sac ». Le prénom affiché (celui que l'application montre déjà : `first_name`, sinon le
 * pseudo), jamais un nom de famille ; jamais dans un évènement de journal.
 *
 * Base en retard (table absente) : rien n'est gardé ni servi, sans erreur.
 */

const { insertGameEvent } = require('./glGameEvents');
const { httpError } = require('./shared/httpError');
const core = require('./shared/glRolesDuJourCore');

const tableAbsente = (err) => err?.errno === 1146 || err?.code === 'ER_NO_SUCH_TABLE';

/** `role` est un SET : « gestionnaire,assistant » → ['gestionnaire', 'assistant']. */
function lireRoles(valeur) {
  return String(valeur || '')
    .split(',')
    .map((r) => r.trim())
    .filter((r) => core.ROLES_DU_JOUR.includes(r));
}

/**
 * Les rôles du jour d'une partie pour un tour, par équipe : `Map<teamId, Array<{ playerId, role,
 * prenom }>>`, une ligne par rôle porté, dans l'ordre des rôles. `teamId` : une seule équipe.
 */
async function loadRolesDuJour(db, gameId, roundNumber, teamId = null) {
  const out = new Map();
  if (!(Number(roundNumber) > 0)) return out;
  let rows = [];
  try {
    rows = await db.queryAll(
      `SELECT r.team_id, r.user_id, r.role, p.first_name, p.pseudo
         FROM gl_game_team_roles r
         LEFT JOIN gl_players p ON p.id = r.user_id
        WHERE r.game_id = ? AND r.round_number = ?${teamId != null ? ' AND r.team_id = ?' : ''}
        ORDER BY r.team_id ASC, r.user_id ASC`,
      teamId != null ? [gameId, roundNumber, teamId] : [gameId, roundNumber],
    );
  } catch (err) {
    if (tableAbsente(err)) return out;
    throw err;
  }
  const brut = new Map();
  for (const r of rows) {
    const t = Number(r.team_id);
    if (!brut.has(t)) brut.set(t, []);
    const prenom = String(r.first_name || r.pseudo || '').trim() || null;
    for (const role of lireRoles(r.role)) {
      brut.get(t).push({ playerId: Number(r.user_id), role, prenom });
    }
  }
  for (const [t, lignes] of brut) {
    const ordonnees = [];
    for (const role of core.ROLES_DU_JOUR) {
      for (const l of lignes) if (l.role === role) ordonnees.push(l);
    }
    out.set(t, ordonnees);
  }
  return out;
}

/** Écrit la distribution d'une équipe pour un tour (remplace l'ancienne). */
async function ecrireRolesTx(tx, { gameId, roundNumber, teamId, lignes }) {
  await tx.execute(
    'DELETE FROM gl_game_team_roles WHERE game_id = ? AND round_number = ? AND team_id = ?',
    [gameId, roundNumber, teamId],
  );
  const parEleve = new Map();
  for (const l of lignes) {
    const id = Number(l.playerId);
    if (!parEleve.has(id)) parEleve.set(id, []);
    parEleve.get(id).push(l.role);
  }
  for (const [playerId, roles] of parEleve) {
    await tx.execute(
      `INSERT INTO gl_game_team_roles (game_id, round_number, team_id, user_id, role, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [gameId, roundNumber, teamId, playerId, roles.join(',')],
    );
  }
}

/**
 * Calcule et garde les rôles du jour de toutes les équipes (ou d'une seule) : membres présents
 * (absents du tour écartés), séance du chapitre `k` = numéro du tour − 1 (une partie « Tenir à
 * deux » couvre un seul chapitre). Une équipe sans présent n'a aucune ligne.
 *
 * @returns {Promise<number>} nombre d'équipes distribuées (0 si la table manque)
 */
async function calculerRolesDuJourTx(tx, { gameId, roundNumber, teamId = null }) {
  if (!(Number(roundNumber) > 0)) return 0;
  const membres = await tx.queryAll(
    `SELECT m.team_id, m.player_id FROM gl_team_members m
      WHERE m.game_id = ?${teamId != null ? ' AND m.team_id = ?' : ''}
        AND NOT EXISTS (
          SELECT 1 FROM gl_game_round_absences a
           WHERE a.game_id = m.game_id AND a.round_number = ? AND a.player_id = m.player_id)
      ORDER BY m.team_id ASC, m.player_id ASC`,
    teamId != null ? [gameId, teamId, roundNumber] : [gameId, roundNumber],
  );
  const teams =
    teamId != null
      ? [{ id: Number(teamId) }]
      : await tx.queryAll('SELECT id FROM gl_teams WHERE game_id = ? ORDER BY id ASC', [gameId]);
  const k = core.seanceDuChapitre(roundNumber);
  try {
    for (const t of teams) {
      const presents = membres
        .filter((m) => Number(m.team_id) === Number(t.id))
        .map((m) => Number(m.player_id));
      await ecrireRolesTx(tx, {
        gameId,
        roundNumber,
        teamId: Number(t.id),
        lignes: core.distribuerRoles(presents, k),
      });
    }
  } catch (err) {
    if (tableAbsente(err)) return 0;
    throw err;
  }
  return teams.length;
}

/**
 * Les absences ont changé : pendant l'ouverture seulement, la distribution est refaite (un
 * échange fait à la console avant est oublié). En jeu, rien ne bouge : les rôles du jour sont
 * posés.
 */
async function recalculerSiOuvertureTx(tx, { gameId, roundNumber, teamId = null }) {
  if (!(Number(roundNumber) > 0)) return false;
  const row = await tx.queryOne(
    'SELECT phase FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1',
    [gameId, roundNumber],
  );
  if (String(row?.phase || '') !== 'ouverture') return false;
  await calculerRolesDuJourTx(tx, { gameId, roundNumber, teamId });
  return true;
}

/**
 * Le prof échange deux membres d'une équipe : chacun prend les rôles de l'autre, pour ce tour.
 * Évènement `roles_echanges` (l'équipe, jamais un nom) : les écrans se relisent.
 *
 * @throws 409 `AUCUN_TOUR` ; 400 `ROLES_ECHANGE_INVALIDE` (même élève, ou l'un des deux ne
 *   porte aucun rôle dans cette équipe)
 */
async function echangerRolesTx(tx, { gameId, roundNumber, teamId, playerIds, actorId }) {
  if (!(Number(roundNumber) > 0)) throw httpError(409, 'AUCUN_TOUR');
  const [a, b] = Array.isArray(playerIds) ? playerIds.map(Number) : [];
  let lignes;
  try {
    const rows = await tx.queryAll(
      `SELECT user_id, role FROM gl_game_team_roles
        WHERE game_id = ? AND round_number = ? AND team_id = ? FOR UPDATE`,
      [gameId, roundNumber, teamId],
    );
    lignes = rows.flatMap((r) =>
      lireRoles(r.role).map((role) => ({ playerId: Number(r.user_id), role })),
    );
  } catch (err) {
    if (tableAbsente(err)) throw httpError(400, 'ROLES_ECHANGE_INVALIDE');
    throw err;
  }
  const echange = core.echangerRoles(lignes, a, b);
  if (!echange) throw httpError(400, 'ROLES_ECHANGE_INVALIDE');
  await ecrireRolesTx(tx, { gameId, roundNumber, teamId, lignes: echange });
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: 'mj',
    actorId: String(actorId),
    eventType: 'roles_echanges',
    payload: { roundNumber: Number(roundNumber), teamId: Number(teamId) },
  });
  return { teamId: Number(teamId), lignes: echange, event };
}

module.exports = {
  loadRolesDuJour,
  calculerRolesDuJourTx,
  recalculerSiOuvertureTx,
  echangerRolesTx,
};
