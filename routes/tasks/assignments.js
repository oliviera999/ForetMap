const express = require('express');
const { queryAll, queryOne, execute, withTransaction } = require('../../database');
const { nowDbTimestamp } = require('../../lib/shared/isoTimestamp');
const {
  assignmentIdentityMatch,
  assignmentRowMatchesStudent,
} = require('../../lib/tasks/assignmentIdentityMatch');
const { requirePermission } = require('../../middleware/requireTeacher');
const { getActor } = require('../../lib/shared/participationGuards');
const { saveBase64ToDisk } = require('../../lib/uploads');
const asyncHandler = require('../../lib/asyncHandler');
const { logAudit } = require('../../lib/auditLog');
const { emitTasksChanged } = require('../../lib/realtime');
const {
  fireAndForget,
  notifyTaskSelfAssigned,
  notifyTaskGroupAssigned,
  notifyTaskDone,
} = require('../../lib/notificationEvents');
const { syncTaskProjectCompletionForProjects } = require('../../lib/syncTaskProjectCompletion');
const {
  countStudentActiveTaskAssignments,
  getEffectiveMaxActiveTaskAssignments,
} = require('../../lib/studentTaskEnrollment');
const {
  normalizeTaskStatusForRead,
  normalizeTaskCompletionMode,
} = require('../../lib/taskStatusRecalc');
const { getScopedStudentIds } = require('../../lib/groupScope');
const { isN3beurStudentId, listN3beurStudents } = require('../../lib/n3beurStudents');
// Helpers du cluster « tasks » mutualisés dans lib/tasks/taskQueries.js (aucun import circulaire).
const {
  recalculateTaskStatus,
  getTaskWithAssignments,
  parseOptionalAuth,
} = require('../../lib/tasks/taskQueries');
const { isTaskInMapScope } = require('../../lib/tasks/taskMapScope');
const { MAP_OUT_OF_SCOPE } = require('../../lib/mapAccess');
const { sanitizeTaskForViewer } = require('../../lib/tasks/assignmentVisibility');
const {
  resolveTaskMapId,
  isTaskBeforeStartDate,
  normalizeOptionalId,
} = require('../../lib/taskRouteHelpers');
const { resolveStudentActionContext } = require('../../lib/tasks/studentActionContext');
const { claimAssignmentSeat, SEAT_REFUSAL } = require('../../lib/tasks/assignmentSeat');
const { assertLinkedTutorialsRead } = require('../../lib/taskTutorialPrerequisites');

const router = express.Router();

/**
 * Clé d'idempotence d'un « tâche faite » (migration 299), même format que celle des
 * observations d'espèce (migration 296) : un renvoi — réponse perdue sur le terrain, file
 * hors ligne rejouée — ne publie pas deux fois le rapport.
 */
const DONE_CLIENT_UUID_RE = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Longueur maximale du commentaire d'un « fait », la même que `POST /:id/logs` (audit du
 * 19/11/2026, T5) : au-delà de la colonne, l'INSERT échouait en 500 et une file hors ligne,
 * qui rejoue sur 5xx, ne passait jamais.
 */
const DONE_COMMENT_MAX_LENGTH = 5000;

/**
 * Refus d'inscription sur une tâche « proposée » ou « faite » (audit du 19/11/2026, T2),
 * mêmes messages que le front (`src/utils/taskQuickAssign.js`).
 */
const ASSIGN_REFUSAL_PROPOSED = {
  error: 'Idée encore en discussion : inscriptions pas encore ouvertes',
  code: 'task_proposed',
};
const ASSIGN_REFUSAL_DONE = { error: 'C’est déjà plié pour celle-ci', code: 'task_done' };

/**
 * Refus d'affectation de groupe alignés sur l'inscription individuelle.
 * Une tâche `done` (collective) recalculée après un ajout repasse `in_progress` :
 * la file de validation se vide. Une tâche `done` (simple) resterait faite, et la
 * validation créditerait ensuite toute la classe. `proposed` n'est pas encore ouverte.
 * @param {string} status statut normalisé
 * @returns {{ http: number, error: string, code?: string } | null}
 */
function assignGroupStatusRefusal(status) {
  if (status === 'validated') return { http: 400, error: 'Tâche déjà validée' };
  if (status === 'on_hold')
    return { http: 400, error: 'Tâche en attente : inscription indisponible' };
  if (status === 'proposed') return { http: 400, ...ASSIGN_REFUSAL_PROPOSED };
  if (status === 'done') return { http: 400, ...ASSIGN_REFUSAL_DONE };
  return null;
}

function sendAssignGroupRefusal(res, refusal) {
  return res.status(refusal.http).json({
    error: refusal.error,
    ...(refusal.code ? { code: refusal.code } : {}),
  });
}

/** Statuts qu'un « fait » ne peut pas faire reculer (garde SQL plus bas). */
const CLOSED_TASK_STATUSES = new Set(['validated', 'on_hold']);

/** Rapport déjà enregistré sous cette clé, pour ce n3beur et cette tâche. */
async function findDoneLogByClientUuid(taskId, studentId, clientUuid) {
  if (!clientUuid || !studentId) return null;
  return queryOne(
    'SELECT id FROM task_logs WHERE task_id = ? AND student_id = ? AND client_uuid = ? LIMIT 1',
    [taskId, studentId, clientUuid],
  );
}

/** Corps du refus « plafond de tâches actives atteint » (contrôle rapide et contrôle sous verrou). */
function enrollmentLimitBody(maxActive, current) {
  return {
    error: `Limite atteinte : tu as déjà ${maxActive} tâche(s) active(s) (non validées par un n3boss). Retire-toi d’une tâche ou attends une validation.`,
    code: 'TASK_ENROLLMENT_LIMIT',
    maxActiveAssignments: maxActive,
    currentActiveAssignments: current,
  };
}

/** Tâche renvoyée à l'acteur : inscriptions filtrées selon `tasks.assignees_visibility`. */
async function taskForRequester(req, task) {
  return sanitizeTaskForViewer(await parseOptionalAuth(req), task);
}

/** Réponse d'un renvoi reconnu : l'état courant de la tâche, sans aucun effet de bord. */
async function replayDoneResponse(req, taskId) {
  const task = await getTaskWithAssignments(taskId);
  const status = normalizeTaskStatusForRead(task?.status);
  return {
    ...(await taskForRequester(req, task)),
    replayed: true,
    ...(CLOSED_TASK_STATUSES.has(status) ? { already_closed: status } : {}),
  };
}

router.post(
  '/:id/assign',
  asyncHandler(async (req, res) => {
    const task = await getTaskWithAssignments(req.params.id);
    if (!task) return res.status(404).json({ error: 'Tâche introuvable' });
    // Une tâche archivée est retirée du jeu : elle a disparu des listes, mais un client
    // resté ouvert garde son id — sans ce garde-fou, l'inscription passait encore et
    // échappait au plafond de tâches actives (qui ignore les archives).
    if (task.archived_at != null)
      return res.status(400).json({ error: 'Tâche archivée : inscription indisponible' });
    if (task.status === 'validated') return res.status(400).json({ error: 'Tâche déjà validée' });
    if (task.status === 'on_hold')
      return res.status(400).json({ error: 'Tâche en attente : inscription indisponible' });
    // Une proposition n'est ouverte qu'une fois acceptée par un adulte ; une tâche « faite »
    // attend sa validation : s'y inscrire créditait un élève qui n'avait rien fait.
    if (task.status === 'proposed') return res.status(400).json(ASSIGN_REFUSAL_PROPOSED);
    if (task.status === 'done') return res.status(400).json(ASSIGN_REFUSAL_DONE);
    if (task.project_status === 'on_hold') {
      return res.status(400).json({ error: 'Projet en attente : inscription indisponible' });
    }
    if (task.project_status === 'completed') {
      return res.status(400).json({ error: 'Projet terminé : inscription indisponible' });
    }
    if (task.project_status === 'validated') {
      return res.status(400).json({ error: 'Projet validé : inscription indisponible' });
    }
    if (isTaskBeforeStartDate(task))
      return res
        .status(400)
        .json({ error: 'Date de départ non atteinte : inscription indisponible' });

    const action = await resolveStudentActionContext(req, req.body || {}, 'tasks.assign_self');
    if (action.error) {
      return res
        .status(action.errorStatus || 400)
        .json({ error: action.error, ...(action.deleted ? { deleted: true } : {}) });
    }

    // Le chemin n3beur est déjà fermé par la permission `tasks.assign_self` ; celui-ci ferme
    // l'inscription faite par un prof sur un compte `student` porteur d'un profil non n3beur
    // (visiteur, personnel, prof de classe, profil GL), qui n'a rien à faire sur une tâche.
    if (action.actorUserType !== 'student' && !(await isN3beurStudentId(action.studentId))) {
      return res
        .status(403)
        .json({ error: 'Ce compte n’a pas de profil n3beur : inscription impossible' });
    }

    const already = task.assignments.find((a) =>
      assignmentRowMatchesStudent(a, {
        studentId: action.studentId,
        firstName: action.firstName,
        lastName: action.lastName,
      }),
    );
    if (already) return res.status(400).json({ error: 'Déjà assigné à cette tâche' });

    // Inscription par l'élève : la tâche doit être sur une carte de son périmètre. Un prof, lui,
    // peut l'inscrire où il veut ; la tâche devient alors lisible pour l'élève.
    if (action.actorUserType === 'student') {
      const reader = await parseOptionalAuth(req);
      if (!(await isTaskInMapScope(reader, task))) return res.status(403).json(MAP_OUT_OF_SCOPE);
    }
    if (action.actorUserType === 'student' && action.studentId) {
      const maxActive = await getEffectiveMaxActiveTaskAssignments(action.studentId);
      if (maxActive > 0) {
        const current = await countStudentActiveTaskAssignments(
          action.studentId,
          action.firstName,
          action.lastName,
        );
        if (current >= maxActive) {
          return res.status(400).json(enrollmentLimitBody(maxActive, current));
        }
      }
    }

    // Capacité `required_students` : opposable à l'auto-inscription n3beur seulement.
    // Un n3boss (ou compte habilité `tasks.validate`) peut inscrire au-delà — les places
    // « prévues » restent le plafond vu des élèves, pas un plafond absolu.
    const bypassCapacity = action.actorUserType !== 'student';
    if (!bypassCapacity && task.assignments.length >= task.required_students) {
      return res.status(400).json({ error: 'Plus de place disponible sur cette tâche' });
    }

    // Prise de place et recalcul de statut sous le verrou de la ligne `tasks`
    // (cf. lib/tasks/assignmentSeat.js pour le détail des deux courses couvertes).
    // Le plafond de tâches actives est recompté sous le verrou (audit du 19/11/2026, T10) :
    // le contrôle ci-dessus, hors verrou, laissait deux inscriptions simultanées le dépasser.
    let newStatus = normalizeTaskStatusForRead(task.status);
    try {
      const enrollmentLimit =
        action.actorUserType === 'student' && action.studentId
          ? await getEffectiveMaxActiveTaskAssignments(action.studentId)
          : 0;
      const outcome = await withTransaction((tx) =>
        claimAssignmentSeat(tx, {
          taskId: task.id,
          studentId: action.studentId,
          firstName: action.firstName,
          lastName: action.lastName,
          assignedAt: nowDbTimestamp(),
          maxActive: enrollmentLimit,
          bypassCapacity,
        }),
      );
      if (!outcome.ok) {
        if (outcome.reason === 'limit') {
          return res.status(400).json(enrollmentLimitBody(outcome.maxActive, outcome.current));
        }
        const refusal = SEAT_REFUSAL[outcome.reason] || SEAT_REFUSAL.full;
        return res
          .status(refusal.status)
          .json({ error: refusal.error, ...(refusal.code ? { code: refusal.code } : {}) });
      }
      newStatus = outcome.status;
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062) {
        return res.status(400).json({ error: 'Déjà assigné à cette tâche' });
      }
      throw err;
    }

    const updated = await getTaskWithAssignments(task.id);
    logAudit('assign_task', 'task', task.id, `${action.firstName} ${action.lastName}`, {
      req,
      actorUserType: action.actorUserType,
      actorUserId: action.actorUserId,
      payload: { student_id: action.studentId || null, status: newStatus },
    });
    emitTasksChanged({ reason: 'assign', taskId: task.id, mapId: resolveTaskMapId(updated) });
    fireAndForget(
      () =>
        notifyTaskSelfAssigned({
          task: updated,
          firstName: action.firstName,
          lastName: action.lastName,
          actorUserId: action.actorUserId,
        }),
      { taskId: task.id },
    );
    await syncTaskProjectCompletionForProjects([updated.project_id]);
    res.json(await taskForRequester(req, updated));
  }),
);

router.post(
  '/:id/assign-group',
  requirePermission('tasks.assign.group'),
  asyncHandler(async (req, res) => {
    const task = await getTaskWithAssignments(req.params.id);
    if (!task) return res.status(404).json({ error: 'Tâche introuvable' });
    if (task.archived_at != null)
      return res.status(400).json({ error: 'Tâche archivée : inscription indisponible' });
    // Mêmes portes que l'inscription individuelle : une tâche faite ou encore proposée
    // n'accepte pas de nouvelle classe. Sans ça, le dépassement de `required_students`
    // inscrivait tout le groupe sur une tâche pleine déjà « faite » — en mode collectif
    // le recalcul la renvoyait « en cours » (sortie de la file de validation), et en mode
    // simple la validation ultérieure créditait des élèves qui n'avaient rien fait.
    const statusRefusal = assignGroupStatusRefusal(normalizeTaskStatusForRead(task.status));
    if (statusRefusal) return sendAssignGroupRefusal(res, statusRefusal);
    if (task.project_status === 'on_hold') {
      return res.status(400).json({ error: 'Projet en attente : inscription indisponible' });
    }
    if (task.project_status === 'completed') {
      return res.status(400).json({ error: 'Projet terminé : inscription indisponible' });
    }
    if (task.project_status === 'validated') {
      return res.status(400).json({ error: 'Projet validé : inscription indisponible' });
    }
    if (isTaskBeforeStartDate(task)) {
      return res
        .status(400)
        .json({ error: 'Date de départ non atteinte : inscription indisponible' });
    }
    const groupId = normalizeOptionalId(req.body?.group_id);
    if (!groupId) return res.status(400).json({ error: 'group_id requis' });
    const scope = await getScopedStudentIds(req.auth, { groupId });
    if (scope.unauthorizedGroup) return res.status(403).json({ error: 'Groupe hors périmètre' });
    if (!scope.studentIds.length)
      return res.status(400).json({ error: 'Aucun n3beur dans ce groupe' });
    // Un groupe mêle souvent des profils : seuls les membres n3beurs sont inscriptibles.
    const students = await listN3beurStudents(scope.studentIds);
    if (!students.length) return res.status(400).json({ error: 'Aucun n3beur dans ce groupe' });
    // Inscription de groupe sous le verrou de la ligne `tasks` (statut relu avant écriture).
    // Réservée à `tasks.assign.group` : on inscrit tous les n3beurs du groupe encore absents,
    // même au-delà de `required_students` (même bypass que l'affectation individuelle n3boss).
    const outcome = await withTransaction(async (tx) => {
      const locked = await tx.queryOne(
        'SELECT id, status, completion_mode, required_students FROM tasks WHERE id = ? FOR UPDATE',
        [task.id],
      );
      if (!locked) return { http: 404, error: 'Tâche introuvable' };
      const lockedStatus = normalizeTaskStatusForRead(locked.status);
      const lockedRefusal = assignGroupStatusRefusal(lockedStatus);
      if (lockedRefusal) return lockedRefusal;

      const assignedRows = await tx.queryAll(
        'SELECT student_id FROM task_assignments WHERE task_id = ?',
        [task.id],
      );
      const already = new Set(assignedRows.map((a) => String(a.student_id || '')));

      const toAssign = [];
      let skipped = 0;
      for (const student of students) {
        if (already.has(String(student.id))) {
          skipped += 1;
          continue;
        }
        toAssign.push(student);
      }
      if (toAssign.length > 0) {
        const assignedAt = nowDbTimestamp();
        const placeholders = toAssign.map(() => '(?, ?, ?, ?, ?)').join(', ');
        const params = [];
        for (const student of toAssign) {
          params.push(
            task.id,
            student.id,
            student.first_name || '',
            student.last_name || '',
            assignedAt,
          );
        }
        // `ON DUPLICATE KEY UPDATE` neutre : filet anti-doublon (index unique migration 170).
        await tx.execute(
          `INSERT INTO task_assignments (task_id, student_id, student_first_name, student_last_name, assigned_at)
       VALUES ${placeholders}
       ON DUPLICATE KEY UPDATE student_first_name = VALUES(student_first_name),
                               student_last_name = VALUES(student_last_name)`,
          params,
        );
      }
      await recalculateTaskStatus(locked, tx);
      return {
        assigned: toAssign.length,
        skipped,
        assignedIds: toAssign.map((student) => String(student.id)),
      };
    });

    if (outcome.http) return sendAssignGroupRefusal(res, outcome);
    const { assigned, skipped, assignedIds } = outcome;
    const updated = await getTaskWithAssignments(task.id);
    emitTasksChanged({ reason: 'assign_group', taskId: task.id, mapId: resolveTaskMapId(updated) });
    const groupActor = getActor(req.auth);
    fireAndForget(
      () =>
        notifyTaskGroupAssigned({
          task: updated,
          studentIds: assignedIds,
          actorUserId: groupActor?.userId || null,
        }),
      { taskId: task.id },
    );
    await syncTaskProjectCompletionForProjects([updated.project_id]);
    return res.json({ task: updated, assigned, skipped, considered: students.length });
  }),
);

router.post(
  '/:id/done',
  asyncHandler(async (req, res) => {
    // `code` : motif stable du refus, lu par la boîte d'envoi hors ligne pour expliquer un
    // « fait » refusé au retour du réseau sans dépendre du texte (voir docs/API.md).
    const task = await queryOne('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Tâche introuvable', code: 'task_not_found' });
    if (task.archived_at != null)
      return res
        .status(400)
        .json({ error: 'Tâche archivée : action indisponible', code: 'task_archived' });
    // Une proposition non acceptée ne passe pas à « faite » par un élève (audit du 19/11/2026,
    // T2) : elle sortait de « proposée » sans qu'un adulte l'accepte.
    if (normalizeTaskStatusForRead(task.status) === 'proposed') {
      return res.status(400).json({
        error: 'Idée encore en discussion : la tâche n’est pas encore ouverte',
        code: 'task_proposed',
      });
    }
    const completionMode = normalizeTaskCompletionMode(task.completion_mode) || 'single_done';

    const { comment: rawComment, imageData } = req.body || {};
    // Commentaire : chaîne de 5 000 caractères au plus (T5). Un objet était enregistré
    // illisible, une chaîne trop longue faisait échouer l'INSERT en 500.
    let comment = '';
    if (rawComment != null && rawComment !== '') {
      if (typeof rawComment !== 'string') {
        return res
          .status(400)
          .json({ error: 'Le commentaire doit être un texte', code: 'comment_invalid' });
      }
      if (rawComment.length > DONE_COMMENT_MAX_LENGTH) {
        return res.status(400).json({
          error: `Commentaire trop long (${DONE_COMMENT_MAX_LENGTH} caractères maximum)`,
          code: 'comment_too_long',
          max_length: DONE_COMMENT_MAX_LENGTH,
        });
      }
      comment = rawComment;
    }
    const rawClientUuid = req.body?.client_uuid;
    let clientUuid = null;
    if (rawClientUuid != null && rawClientUuid !== '') {
      if (typeof rawClientUuid !== 'string' || !DONE_CLIENT_UUID_RE.test(rawClientUuid)) {
        return res.status(400).json({ error: 'client_uuid invalide' });
      }
      clientUuid = rawClientUuid;
    }
    const action = await resolveStudentActionContext(req, req.body || {}, 'tasks.done_self');
    if (action.error) {
      return res
        .status(action.errorStatus || 400)
        .json({ error: action.error, ...(action.deleted ? { deleted: true } : {}) });
    }

    // Rapport déjà écrit sous cette clé (réponse perdue, file rejouée, ou coupure entre
    // l'INSERT du rapport et le marquage). On ne le republie pas. Le marquage, lui, est
    // refait plus bas s'il n'a pas abouti : un renvoi ne doit pas répondre succès en
    // laissant la tâche ouverte. Sans rapport, le marquage est de toute façon idempotent
    // (statut et `done_at` posés une seule fois, notification sur transition).
    let reportStored = !!(await findDoneLogByClientUuid(task.id, action.studentId, clientUuid));

    // Une inscription qui porte un identifiant n'est reconnue que par lui : sans cela,
    // marquer sa part « faite » pouvait cocher la ligne d'un homonyme.
    const identity = assignmentIdentityMatch('');
    const assignment = await queryOne(
      `SELECT id, done_at
         FROM task_assignments
        WHERE task_id = ?
          AND ${identity.clause}
        ORDER BY assigned_at DESC
        LIMIT 1`,
      [task.id, ...identity.params(action.studentId, action.firstName, action.lastName)],
    );
    if (!assignment) {
      if (reportStored) return res.json(await replayDoneResponse(req, task.id));
      return res.status(400).json({
        error: 'Tu dois être inscrit à cette tâche avant de la terminer',
        code: 'not_assigned',
      });
    }

    if (!reportStored) {
      const tutorialsGate = await assertLinkedTutorialsRead(
        { queryAll, queryOne, execute },
        { taskId: task.id, userId: action.studentId },
      );
      if (!tutorialsGate.ok) {
        return res.status(403).json({
          error: 'Lis d’abord les tutoriels liés à cette tâche avant de la marquer comme faite.',
          code: 'tutorials_unread',
          missing_tutorials: tutorialsGate.missing,
        });
      }

      if (comment || imageData) {
        let result;
        try {
          result = await execute(
            'INSERT INTO task_logs (task_id, student_id, student_first_name, student_last_name, comment, image_path, created_at, client_uuid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
              task.id,
              action.studentId || null,
              action.firstName,
              action.lastName,
              comment || '',
              null,
              nowDbTimestamp(),
              clientUuid,
            ],
          );
        } catch (err) {
          // Deux envois simultanés du même « fait » : l'index unique tranche. Le second
          // ne republie pas le rapport, mais poursuit le marquage s'il manque encore.
          if (!clientUuid || !(err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062)) throw err;
          if (!(await findDoneLogByClientUuid(task.id, action.studentId, clientUuid))) throw err;
          reportStored = true;
        }
        if (!reportStored) {
          const logId = result.insertId;
          if (imageData) {
            const relativePath = `task-logs/${task.id}_${logId}.jpg`;
            try {
              await saveBase64ToDisk(relativePath, imageData);
            } catch (fileErr) {
              await execute('DELETE FROM task_logs WHERE id = ?', [logId]);
              throw fileErr;
            }
            await execute('UPDATE task_logs SET image_path = ? WHERE id = ?', [
              relativePath,
              logId,
            ]);
          }
        }
      }
    }

    // `changed` : CET appel a-t-il fait avancer l'état ? Un renvoi sans rapport (réponse
    // perdue, file hors ligne rejouée, double appui) ne doit pas notifier deux fois — la garde
    // de statut lue plus haut ne suffit pas quand deux envois partent ensemble.
    let changed = false;
    if (completionMode === 'all_assignees_done') {
      if (!assignment.done_at) {
        const marked = await execute(
          'UPDATE task_assignments SET done_at = ? WHERE id = ? AND done_at IS NULL',
          [nowDbTimestamp(), assignment.id],
        );
        changed = Number(marked?.affectedRows) > 0;
      }
      await recalculateTaskStatus({
        id: task.id,
        status: task.status,
        completion_mode: completionMode,
      });
    } else {
      // Ne pas faire régresser une tâche validée ou en pause vers « done » (dévalidation), ni
      // faire avancer une proposition repassée « proposée » entre-temps (T2).
      // Garde SQL : le statut lu plus haut peut être périmé si un n3boss valide entre-temps.
      const marked = await execute(
        "UPDATE tasks SET status = 'done' WHERE id = ? AND status NOT IN ('validated', 'on_hold', 'done', 'proposed')",
        [task.id],
      );
      changed = Number(marked?.affectedRows) > 0;
    }
    const updated = await getTaskWithAssignments(task.id);
    // Renvoi d'un marquage déjà effectif : l'état courant, sans second audit ni notification.
    // Si le rapport existait mais que le marquage manquait encore, on notifie cette transition.
    if (!(reportStored && !changed)) {
      logAudit('done_task', 'task', task.id, `${action.firstName} ${action.lastName}`.trim(), {
        req,
        actorUserType: action.actorUserType,
        actorUserId: action.actorUserId,
        payload: {
          student_id: action.studentId || null,
          with_comment: !!comment,
          with_image: !!imageData,
          completion_mode: completionMode,
        },
      });
      emitTasksChanged({ reason: 'done', taskId: task.id, mapId: resolveTaskMapId(updated) });
      if (changed && normalizeTaskStatusForRead(task.status) !== 'done') {
        fireAndForget(
          () =>
            notifyTaskDone({
              task: updated,
              firstName: action.firstName,
              lastName: action.lastName,
              actorUserId: action.actorUserId,
            }),
          { taskId: task.id },
        );
      }
      await syncTaskProjectCompletionForProjects([updated.project_id]);
    }
    const visible = await taskForRequester(req, updated);
    // Validée ou mise en pause par un n3boss avant l'arrivée du « fait » (file hors ligne,
    // écran resté ouvert) : le rapport est gardé, le statut ne recule pas — l'élève doit
    // savoir que son marquage n'a rien changé à l'état de la tâche.
    const finalStatus = normalizeTaskStatusForRead(updated?.status);
    const alreadyClosed = CLOSED_TASK_STATUSES.has(finalStatus) ? finalStatus : null;
    res.json({
      ...visible,
      ...(reportStored ? { replayed: true } : {}),
      ...(alreadyClosed ? { already_closed: alreadyClosed } : {}),
    });
  }),
);

/** Même modèle que POST assign, avec identité n3beur vérifiée (session ou permission n3boss). */
router.post(
  '/:id/unassign',
  asyncHandler(async (req, res) => {
    const task = await getTaskWithAssignments(req.params.id);
    if (!task) return res.status(404).json({ error: 'Tâche introuvable' });
    if (task.status === 'done' || task.status === 'validated') {
      return res.status(400).json({ error: 'Impossible de quitter une tâche déjà terminée' });
    }

    // Relecture avant DELETE : une validation concurrente ne doit pas laisser
    // retirer une inscription d'une tâche déjà terminée / validée.
    const fresh = await queryOne('SELECT id, status FROM tasks WHERE id = ?', [task.id]);
    if (!fresh) return res.status(404).json({ error: 'Tâche introuvable' });
    const freshStatus = normalizeTaskStatusForRead(fresh.status);
    if (freshStatus === 'done' || freshStatus === 'validated') {
      return res.status(400).json({ error: 'Impossible de quitter une tâche déjà terminée' });
    }

    const action = await resolveStudentActionContext(req, req.body || {}, 'tasks.unassign_self');
    if (action.error) {
      return res
        .status(action.errorStatus || 400)
        .json({ error: action.error, ...(action.deleted ? { deleted: true } : {}) });
    }

    // Même règle qu'à l'inscription : se désinscrire ne doit pas retirer l'inscription
    // d'un camarade qui porte le même nom.
    const unassign = assignmentIdentityMatch('');
    await execute(`DELETE FROM task_assignments WHERE task_id = ? AND ${unassign.clause}`, [
      task.id,
      ...unassign.params(action.studentId, action.firstName, action.lastName),
    ]);
    const recalculated = await recalculateTaskStatus(task.id);
    const newStatus = recalculated?.status || normalizeTaskStatusForRead(task.status);

    const updated = await getTaskWithAssignments(task.id);
    logAudit('unassign_task', 'task', task.id, `${action.firstName} ${action.lastName}`, {
      req,
      actorUserType: action.actorUserType,
      actorUserId: action.actorUserId,
      payload: { student_id: action.studentId || null, status: newStatus },
    });
    emitTasksChanged({ reason: 'unassign', taskId: task.id, mapId: resolveTaskMapId(updated) });
    await syncTaskProjectCompletionForProjects([updated.project_id]);
    res.json(await taskForRequester(req, updated));
  }),
);

module.exports = router;
