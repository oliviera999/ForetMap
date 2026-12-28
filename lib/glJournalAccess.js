'use strict';

/**
 * Qui peut lire « Mon journal » d'un joueur G&L (texte et illustrations).
 *
 * Le joueur lit le sien. Le prof lit, comme pour le carnet ForêtMap
 * (`lib/fmUserJournal.js` › `assertCanReadUserJournal`), celui des élèves de son périmètre :
 *   a) tous, avec une vue globale — `gl_admins.role = 'admin'`, ou compte ForêtMap lié dont le
 *      profil a la vue globale (`canBypassGroupScope`) ;
 *   b) ceux des classes reliées (`gl_classes.foretmap_group_id`) à un groupe dont son compte
 *      ForêtMap est membre, sous-groupes compris ;
 *   c) ceux des classes qu'il a créées (`gl_classes.created_by`).
 *
 * Limité au **journal** : les autres écrans du prof gardent leur règle (`canAccessGlClass`).
 * Toute route qui rend le texte ou les images d'un journal passe par ici. Hors périmètre, elle
 * répond comme pour un joueur inconnu.
 */

const { queryOne } = require('../database');
const { canBypassGroupScope, getUserAccessibleGroupIds } = require('./groupScope');
const { buildAuthzPayload } = require('./rbac');

/**
 * Portée de lecture d'un membre du personnel. Le rôle et le compte lié sont relus en base :
 * `glAuth` ne porte pas le compte ForêtMap.
 *
 * @param {{ userType?: string, userId?: string|number }|null} auth
 * @returns {Promise<{ all: true } | { all: false, adminId: number, groupIds: string[] } | null>}
 *   `null` : pas un membre actif du personnel G&L.
 */
async function loadStaffJournalScope(auth) {
  if (String(auth?.userType || '') !== 'gl_admin') return null;
  const staff = await queryOne(
    `SELECT a.id, a.role, u.id AS teacher_id
       FROM gl_admins a
       LEFT JOIN users u
         ON u.id = a.foretmap_user_id AND u.user_type = 'teacher' AND u.is_active = 1
      WHERE a.id = ? AND a.is_active = 1 LIMIT 1`,
    [Number(auth.userId)],
  );
  if (!staff) return null;
  if (staff.role === 'admin') return { all: true };
  const adminId = Number(staff.id);
  if (!staff.teacher_id) return { all: false, adminId, groupIds: [] };
  const teacherAuth = await buildAuthzPayload('teacher', staff.teacher_id);
  if (canBypassGroupScope(teacherAuth)) return { all: true };
  const groupIds = await getUserAccessibleGroupIds({ userId: staff.teacher_id });
  return { all: false, adminId, groupIds };
}

/**
 * Condition SQL « classe dont le journal est lisible », sur l'alias donné de `gl_classes`.
 * @returns {{ sql: string, params: Array<string|number> }}
 */
function journalClassWhere(scope, alias = 'c') {
  if (!scope) return { sql: '1 = 0', params: [] };
  if (scope.all) return { sql: '1 = 1', params: [] };
  const parts = [`${alias}.created_by = ?`];
  const params = [scope.adminId];
  if (scope.groupIds.length > 0) {
    parts.push(`${alias}.foretmap_group_id IN (${scope.groupIds.map(() => '?').join(', ')})`);
    params.push(...scope.groupIds);
  }
  return { sql: `(${parts.join(' OR ')})`, params };
}

/** Le personnel peut-il lire les journaux de cette classe ? */
async function canStaffReadClassJournals(auth, classId) {
  const where = journalClassWhere(await loadStaffJournalScope(auth));
  const row = await queryOne(
    `SELECT c.id FROM gl_classes c WHERE c.id = ? AND ${where.sql} LIMIT 1`,
    [Number(classId), ...where.params],
  );
  return !!row;
}

/** Le personnel peut-il lire le journal de ce joueur ? (joueur actif seulement) */
async function canStaffReadPlayerJournal(auth, playerId) {
  const where = journalClassWhere(await loadStaffJournalScope(auth));
  const row = await queryOne(
    `SELECT p.id
       FROM gl_players p
       INNER JOIN gl_classes c ON c.id = p.class_id
      WHERE p.id = ? AND p.is_active = 1 AND ${where.sql} LIMIT 1`,
    [Number(playerId), ...where.params],
  );
  return !!row;
}

/**
 * Pendant une prise de contrôle, `glAuth` est l'identité du **joueur** : la règle s'applique au
 * prof qui la tient, sinon emprunter un compte ouvrirait tous les journaux.
 */
async function canReadPlayerJournal(auth, playerId) {
  if (String(auth?.userType || '') !== 'gl_player')
    return canStaffReadPlayerJournal(auth, playerId);
  if (Number(auth.userId) !== Number(playerId)) return false;
  return auth.impersonating ? canStaffReadPlayerJournal(auth.impersonatedBy, playerId) : true;
}

module.exports = {
  loadStaffJournalScope,
  journalClassWhere,
  canStaffReadClassJournals,
  canReadPlayerJournal,
};
