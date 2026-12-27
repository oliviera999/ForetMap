'use strict';

/**
 * Suppression d'un compte de PERSONNEL (`users.user_type = 'teacher'`) — point d'entrée unique
 * de la route `DELETE /api/rbac/users/teacher/:userId` et de la purge planifiée
 * (`lib/retention/categories/staff.js`).
 *
 * Les contenus créés restent (les clés étrangères passent à NULL, les journaux gardent
 * l'identifiant) ; le compte, ses jetons de réinitialisation, l'IP et le navigateur de ses
 * événements de sécurité, les libellés d'audit qui le nomment, son avatar, les fichiers de son
 * carnet et les photos de ses observations disparaissent
 * (mêmes règles que l'effacement d'un élève, `eraseAccountJournalTraces`).
 *
 * Jamais le dernier administrateur actif (un administrateur désactivé, lui, se supprime). `allowAdmin: false` (purge planifiée) refuse tout
 * compte administrateur.
 */

const { queryOne, withTransaction } = require('../database');
const { getPrimaryRoleForUser } = require('./rbac');
const { countPrimaryAdmins } = require('./rbacRoleAssignment');
const { eraseAccountJournalTraces } = require('./accounts/identityAccountCleaners');
const userJournalCleaner = require('./accounts/userJournalAccountCleaners');
const observationsCleaner = require('./observations/accountCleaners');
const { deleteFile } = require('./uploads');

/** Domaines qui gardent des **fichiers** d'un compte : même relevé que l'effacement d'un élève. */
const FILE_CLEANERS = [observationsCleaner, userJournalCleaner];

/**
 * @param {string} userId
 * @param {{ allowAdmin?: boolean }} [options]
 * @returns {Promise<{ ok: true, teacherId: string } |
 *   { ok: false, reason: 'missing_id'|'not_found'|'admin'|'last_admin' }>}
 */
async function deleteTeacherById(userId, { allowAdmin = true } = {}) {
  const id = String(userId || '').trim();
  if (!id) return { ok: false, reason: 'missing_id' };
  const teacher = await queryOne(
    "SELECT id, avatar_path, is_active FROM users WHERE id = ? AND user_type = 'teacher' LIMIT 1",
    [id],
  );
  if (!teacher) return { ok: false, reason: 'not_found' };
  const role = await getPrimaryRoleForUser('teacher', id);
  if (role?.slug === 'admin') {
    if (!allowAdmin) return { ok: false, reason: 'admin' };
    // Un administrateur désactivé n'est pas compté parmi les actifs : la garde « dernier
    // administrateur actif » ne joue que pour une cible active (audit du 19/11/2026, A6).
    const targetIsActive = Number(teacher.is_active) !== 0;
    if (targetIsActive && (await countPrimaryAdmins()) <= 1) {
      return { ok: false, reason: 'last_admin' };
    }
  }
  const contributions = {};
  await withTransaction(async (tx) => {
    // Chemins relevés avant la suppression : les lignes partent en cascade avec le compte.
    for (const cleaner of FILE_CLEANERS) {
      Object.assign(contributions, await cleaner.studentDelete.run(tx, teacher));
    }
    await tx.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [id]);
    // IP et navigateur de ses événements de sécurité, libellés d'audit qui le nomment —
    // mêmes règles que l'effacement d'un élève.
    await eraseAccountJournalTraces(tx, id, 'teacher');
    await tx.execute("DELETE FROM users WHERE id = ? AND user_type = 'teacher'", [id]);
  });
  // Avatar : supprimé du disque après validation (il restait servi sous /uploads).
  if (teacher.avatar_path) deleteFile(teacher.avatar_path);
  for (const cleaner of FILE_CLEANERS) {
    await cleaner.afterStudentDelete.run({ ok: true }, contributions);
  }
  return { ok: true, teacherId: id };
}

module.exports = { deleteTeacherById };
