import React, { Suspense, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { lazyScreen } from '../shared/lazyScreen.jsx';

import {
  api,
  AccountDeletedError,
  getAuthUserId,
  isLikelyNetworkTransportFailure,
} from '../services/api';
import { getRoleTerms } from '../utils/n3-terminology';
import { useHelp } from '../hooks/useHelp';
import { useQuickAssign } from '../hooks/useQuickAssign';
import { useTaskDragReorder } from '../hooks/useTaskDragReorder';
import { computeStepInfoByTaskId, groupProjectTasksById } from '../utils/taskProjectSteps.js';
import { assignProjectColors } from '../utils/projectColors.js';
import { useTaskFilters } from '../hooks/useTaskFilters';
import { useTaskModals } from '../hooks/useTaskModals';
import { useTaskTileVolatileProps } from '../hooks/useTaskTileVolatileProps';
import { useTeacherTaskData } from '../hooks/useTeacherTaskData';
import { useTutorialReadIds } from '../hooks/useTutorialReadIds';

import { resolveHelpChrome, resolveHelpQuickTip, resolveTooltipKey } from '../utils/helpResolve';
import { TutorialPreviewModal, tutorialPreviewPayload } from './TutorialPreviewModal';
import { TasksEmptyState } from './TasksEmptyState.jsx';
import { TasksTeacherSections } from './TasksTeacherSections.jsx';
import { TasksStudentSections } from './TasksStudentSections.jsx';

import {
  safeLocalStorageGetItem,
  safeLocalStorageSetItem,
} from '../shared/platform/browserStorage.js';
import { resolveInitialTaskViewMode } from '../utils/taskViewMode.js';
import { TimedToast } from '../shared/components/TimedToast.jsx';
import { useAppDialogs } from '../shared/components/AppDialogsProvider.jsx';
import { TEACHER_STATUS_ACTIONS } from './tasks/taskViewHelpers.js';
import {
  isTaskUrgentPending,
  isTaskValidated,
  filterStatusShowsValidated,
  partitionTasksByValidated,
  applyTaskFilters,
  sortedVisibleProjects,
  partitionTasksByEffectiveStatus,
  prioritizeTasksAwaitingValidation,
} from '../utils/taskSectioning.js';
import {
  hasActiveStudentFilters,
  studentOwnProposals,
  studentActiveAssignedTasks,
  excludeTasksById,
  recentlyValidatedAssignedTasks,
} from '../utils/taskStudentSections.js';
import { TaskTileCard } from './tasks/TaskTileCard.jsx';
import { TaskTileSection } from './tasks/TaskTileSection.jsx';
import { TaskUrgencyBanner } from './tasks/TaskUrgencyBanner.jsx';
import { RecurringSeriesOverview } from './tasks/RecurringSeriesOverview.jsx';
import { TaskConfirmDialog } from './tasks/TaskConfirmDialog.jsx';
import { TaskProjectsBlock, compareProjectsForDisplay } from './tasks/TaskProjectsBlock.jsx';
import { TaskImportPanel } from './tasks/TaskImportPanel.jsx';
import { TaskTutorialsAtFocusBlock } from './tasks/TaskTutorialsAtFocusBlock.jsx';
import { TaskFiltersBar } from './tasks/TaskFiltersBar.jsx';
import { TasksViewHeader } from './tasks/TasksViewHeader.jsx';
import { TasksValidatedHiddenNotice } from './tasks/TasksValidatedHiddenNotice.jsx';
import {
  prepareTaskSavePayload,
  executeInitialAssignments,
  initialAssignmentsToast,
} from '../utils/taskSaveAssignments.js';
import {
  taskEffectiveMapId,
  taskMapIdMatchesFilter,
  collectUsedLocationIds,
} from '../utils/taskLocationPicker.js';

import { formatTaskActionError, filterTeacherStatusActions } from '../utils/taskActionErrors.js';
import {
  queuedTaskDoneIds,
  refusedTaskDoneItems,
  taskDoneAlreadyClosedMessage,
} from '../utils/taskDoneQueue.js';
import {
  OUTBOX_CHANGED_EVENT,
  OUTBOX_KINDS,
  dismissOutboxEntry,
  flushOutbox,
} from '../services/offlineOutbox.js';
import { isDeviceOffline } from '../shared/networkStatus.js';
import { TaskDoneRefusedNotice } from './tasks/TaskDoneRefusedNotice.jsx';
import { useEditConflictConfirm } from '../shared/hooks/useEditConflictConfirm.js';
import { createEditRevisionSession, withExpectedRevision } from '../shared/editRevision.js';
import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { useSession } from '../contexts/SessionContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import {
  compareTasksByImportanceThenDueDate,
  taskEffectiveStatus,
  normalizeProjectUiStatus,
} from '../utils/taskListHelpers.js';
import { teacherCollectiveAssigneeLoadKey } from '../utils/taskDisplayHelpers.js';
import { IconCheck, IconPuzzle, IconSearch, IconUrgent } from '../shared/icons.jsx';

/** Formulaire création/édition : hors chunk liste (éditeur riche + Markdown). */
const LazyTaskFormModal = lazyScreen(() =>
  import('./tasks/TaskFormModal.jsx').then((m) => ({ default: m.TaskFormModal })),
);
/** Projet / journal : chunks séparés, montés seulement quand la modale s’ouvre. */
const LazyTaskProjectFormModal = lazyScreen(() =>
  import('./tasks/TaskProjectFormModal.jsx').then((m) => ({ default: m.TaskProjectFormModal })),
);
const LazyLogModal = lazyScreen(() =>
  import('./tasks/TaskLogModals.jsx').then((m) => ({ default: m.LogModal })),
);
const LazyTaskLogsViewer = lazyScreen(() =>
  import('./tasks/TaskLogModals.jsx').then((m) => ({ default: m.TaskLogsViewer })),
);

/**
 * Précharge les chunks du formulaire tâche (+ projet / journal) au survol du bouton
 * « + Nouvelle tâche », pour que l’ouverture soit immédiate.
 */
export function prefetchTaskFormChunks() {
  void import('./tasks/TaskFormModal.jsx');
  void import('./tasks/TaskProjectFormModal.jsx');
  void import('./tasks/TaskLogModals.jsx');
}

/** Référence stable pour « aucun projet validé à rendre » (évite un tableau neuf par rendu). */
const EMPTY_PROJECT_LIST = Object.freeze([]);

/**
 * Messages quand une action élève NON mise en file échoue faute de réseau (piste D) : on dit
 * pourquoi elle attend le réseau, au lieu du message générique. Seul « Marquer terminée »
 * est gardé sur l'appareil (`utils/taskDoneQueue.js`, qui explique ces choix).
 */
const OFFLINE_ASSIGN_MESSAGE =
  'Pas de réseau : pour t’inscrire, il faut le réseau (les places sont comptées). Réessaie dans un moment.';
const OFFLINE_UNASSIGN_MESSAGE =
  'Pas de réseau : ta place n’est pas encore libérée. Réessaie quand le réseau revient.';
export const TASK_DONE_QUEUED_TOAST =
  'Pas de réseau : ta tâche est notée faite et partira toute seule.';

/** Remplace une panne réseau par un message d'élève (affiché tel quel, sans « Oups »). */
function offlineActionError(err, message) {
  if (!isLikelyNetworkTransportFailure(err)) return err;
  return Object.assign(new Error(message), { offline: true, cause: err });
}

/** Un tutoriel lié reste à lire : le serveur refuserait le « fait » (hors ligne, pas de file). */
function hasUnreadLinkedTutorials(task, readIds) {
  return (task?.tutorials_linked || []).some(
    (tu) => tu.is_active !== false && !(readIds && readIds.has(Number(tu.id))),
  );
}

function TasksViewImpl({
  maps = [],
  onMapChange = null,
  isTeacher,
  student,
  canSelfAssignTasks = true,
  canEnrollOnTasks,
  canViewOtherUsersIdentity = true,
  onRefresh,
  onForceLogout,
  onTaskFormOverlayOpenChange = null,
  mapLocationFocus = null,
  onMapLocationFocusChange = null,
  onOpenPlantCatalogPreview = null,
  hasPermissionInRole = () => false,
  onStartPedagoSession = null,
  focusRequest = null,
  onFocusRequestHandled = null,
}) {
  const publicSettings = usePublicSettings();
  const { prompt } = useAppDialogs();
  const confirmTaskOverwrite = useEditConflictConfirm();
  const { isN3Affiliated = false, canParticipateContextComments = true } = useSession();
  const {
    tasks = [],
    taskProjects = [],
    archivedTasks = [],
    archivedTaskProjects = [],
    zones = [],
    markers = [],
    tutorials = [],
    plants = [],
    activeMapId = 'foret',
    loadArchivedTasks = null,
  } = useData();
  const canEnrollNewTask = canEnrollOnTasks !== undefined ? canEnrollOnTasks : canSelfAssignTasks;
  const roleTerms = getRoleTerms(isN3Affiliated);
  const teacherTaskPerms = useMemo(
    () => ({
      canManageTasks: hasPermissionInRole('tasks.manage'),
      canValidateTasks: hasPermissionInRole('tasks.validate'),
    }),
    [hasPermissionInRole],
  );
  const teacherStatusActions = useMemo(
    () => filterTeacherStatusActions(TEACHER_STATUS_ACTIONS, teacherTaskPerms),
    [teacherTaskPerms],
  );
  const {
    showForm,
    setShowForm,
    showProjectForm,
    setShowProjectForm,
    editProject,
    setEditProject,
    showProposalForm,
    setShowProposalForm,
    editTask,
    setEditTask,
    duplicateTask,
    setDuplicateTask,
    logTask,
    setLogTask,
    logsTask,
    setLogsTask,
    confirmTask,
    setConfirmTask,
  } = useTaskModals(onTaskFormOverlayOpenChange);
  const [loading, setLoading] = useState({});
  const [toast, setToast] = useState(null);
  const {
    filterText,
    setFilterText,
    filterZone,
    setFilterZone,
    filterStatus,
    setFilterStatus,
    hasTouchedStatusFilter,
    setHasTouchedStatusFilter,
    filterMap,
    setFilterMap,
    filterProject,
    setFilterProject,
    filterGroupId,
    setFilterGroupId,
    filterUrgentCategory,
    setFilterUrgentCategory,
    filterRecurrence,
    setFilterRecurrence,
    taxonomyFilters,
    setTaxonomyFilters,
  } = useTaskFilters(activeMapId, mapLocationFocus);
  // Sans préférence mémorisée, les petits écrans démarrent en « condensé » : une tâche
  // y tient en ~48 px, donc la liste reste visible sans défiler (O6bis).
  const [viewMode, setViewMode] = useState(() =>
    resolveInitialTaskViewMode(safeLocalStorageGetItem('foretmap:tasks:viewMode', '')),
  );
  const { teacherStudents, groupOptions, referentCandidates, loadingTeacherStudents } =
    useTeacherTaskData(isTeacher, filterGroupId, setToast, {
      loadReferents: !!(showForm || editTask || duplicateTask || showProposalForm),
    });
  /** Préremplit le sélecteur « Projet » à l’ouverture de « Nouvelle tâche » (y compris projet en attente). */
  const [newTaskDefaultProjectId, setNewTaskDefaultProjectId] = useState(null);
  const {
    isHelpEnabled,
    showContextHints,
    pulseUnseenPanels,
    hasSeenSection,
    markSectionSeen,
    trackPanelOpen,
    trackPanelDismiss,
  } = useHelp({ publicSettings, isTeacher });
  const contextCommentsEnabled = publicSettings?.modules?.context_comments_enabled !== false;
  const tutorialsModuleEnabled = publicSettings?.modules?.tutorials_enabled !== false;
  const helpChrome = resolveHelpChrome(publicSettings);
  const helpHintPrefix = helpChrome.hintPrefix;
  const helpPanelTitlePrefix = helpChrome.panelTitlePrefix;
  const helpPanelCloseCta = helpChrome.panelCloseCta;
  const helpPanelDismissCta = helpChrome.panelDismissCta;
  const tasksQuickTip = resolveHelpQuickTip('tasks', publicSettings);
  const tooltipText = useCallback(
    (path) => resolveTooltipKey(path, publicSettings, isTeacher),
    [isTeacher, publicSettings],
  );
  const [tasksTutorialPreview, setTasksTutorialPreview] = useState(null);
  // Fetch + abonnement `foretmap_session_changed` mutualisés ; clé stable (ids joints)
  // au lieu de la référence `tutorials`, qui refetchait à chaque poll global.
  const { readIds: tasksTutorialReadIds, markRead: markTasksTutorialRead } =
    useTutorialReadIds(tutorials);
  const openTasksTutorialPreview = useCallback(
    (tu) => {
      // Liste tâches allégée : pas de source_url/source_file_path — compléter via catalogue.
      const fromCatalog = (tutorials || []).find((t) => Number(t.id) === Number(tu?.id));
      setTasksTutorialPreview(tutorialPreviewPayload({ ...(fromCatalog || {}), ...(tu || {}) }));
    },
    [tutorials],
  );

  useEffect(() => {
    safeLocalStorageSetItem('foretmap:tasks:viewMode', viewMode);
  }, [viewMode]);

  // « Tâche faite » gardée sans réseau (piste D) : la file est propre au compte connecté,
  // rejouée à l'ouverture de la vue et au retour du réseau.
  const offlineAccountId = isTeacher ? '' : getAuthUserId();
  const [queuedDoneIds, setQueuedDoneIds] = useState(() => queuedTaskDoneIds(offlineAccountId));
  const [refusedDone, setRefusedDone] = useState(() => refusedTaskDoneItems(offlineAccountId));
  const refreshQueuedDone = useCallback(() => {
    setQueuedDoneIds(queuedTaskDoneIds(offlineAccountId));
    setRefusedDone(refusedTaskDoneItems(offlineAccountId));
  }, [offlineAccountId]);
  const dismissRefusedDone = useCallback(
    (clientUuid) => {
      void dismissOutboxEntry(OUTBOX_KINDS.taskDone, clientUuid);
      refreshQueuedDone();
    },
    [refreshQueuedDone],
  );
  // Le rejeu (et ses messages) appartient à la boîte d'envoi commune, montée par l'application
  // pour tous les écrans (`services/offlineOutbox.js`, `useOfflineOutbox`) ; la vue la sollicite
  // à son ouverture et suit ses changements pour l'état des cartes.
  useEffect(() => {
    refreshQueuedDone();
    if (!offlineAccountId || typeof window === 'undefined') return undefined;
    const flush = () => void flushOutbox({ userId: offlineAccountId });
    window.addEventListener(OUTBOX_CHANGED_EVENT, refreshQueuedDone);
    window.addEventListener('online', flush);
    if (!isDeviceOffline()) flush();
    return () => {
      window.removeEventListener(OUTBOX_CHANGED_EVENT, refreshQueuedDone);
      window.removeEventListener('online', flush);
    };
  }, [offlineAccountId, refreshQueuedDone]);
  const tasksForLocationPicker = useMemo(
    () =>
      tasks.filter((t) => taskMapIdMatchesFilter(taskEffectiveMapId(t), filterMap, activeMapId)),
    [tasks, filterMap, activeMapId],
  );

  const withLoad = useCallback(
    async (id, fn) => {
      setLoading((l) => ({ ...l, [id]: true }));
      try {
        await fn();
        await onRefresh();
      } catch (e) {
        if (e instanceof AccountDeletedError) onForceLogout();
        else setToast(e?.offline ? e.message : 'Oups : ' + formatTaskActionError(e.message));
      }
      setLoading((l) => ({ ...l, [id]: false }));
    },
    [onRefresh, onForceLogout],
  );

  const {
    taskDragPayload,
    taskDropHint,
    clearTaskDragState,
    startTaskDrag,
    registerProjectDropHint,
    dropTaskToProject,
    moveTaskInProject,
    moveTaskInSection,
  } = useTaskDragReorder({
    isTeacher,
    canReorder: isTeacher && teacherTaskPerms.canManageTasks,
    tasks,
    activeMapId,
    filterMap,
    withLoad,
    setToast,
  });

  /** Marque `done_at` pour un assigné (tâche en mode collectif) — `POST /api/tasks/:id/done` côté n3boss. */
  const teacherMarkCollectiveAssignmentDone = useCallback(
    (task, assignment) => {
      const who =
        `${assignment?.student_first_name || ''} ${assignment?.student_last_name || ''}`.trim() ||
        'cet élève';
      const loadKey = teacherCollectiveAssigneeLoadKey(task.id, assignment);
      void withLoad(loadKey, async () => {
        // L'API n'accepte une action n3boss « pour le compte d'un n3beur » que sur un
        // `studentId` (identité vérifiable dans le périmètre de groupe) : un appel « par nom »
        // est rejeté en 400. Les inscriptions héritées sans `student_id` ne sont donc pas
        // marquables ici — le bouton n'est plus proposé (TaskTileCard), ce test reste un
        // garde-fou. Cf. audit B5, docs/AUDIT_BUGS_2026-07.md.
        const sidRaw = assignment?.student_id ?? assignment?.studentId;
        const studentId = sidRaw != null ? String(sidRaw).trim() : '';
        if (!studentId) {
          setToast(
            'Inscription héritée (aucun compte n3beur rattaché) : rattache le compte avant de marquer sa part.',
          );
          return;
        }
        await api(`/api/tasks/${task.id}/done`, 'POST', { studentId });
        setToast(
          who !== 'cet élève' ? `Part de ${who} marquée terminée ✓` : 'Part marquée terminée ✓',
        );
      });
    },
    [withLoad],
  );

  const assign = useCallback(
    (t) =>
      withLoad(t.id + 'assign', async () => {
        await api(`/api/tasks/${t.id}/assign`, 'POST', {
          firstName: student.first_name,
          lastName: student.last_name,
          studentId: student.id,
        }).catch((err) => {
          throw offlineActionError(err, OFFLINE_ASSIGN_MESSAGE);
        });
        setToast('C’est noté, tu t’en occupes — merci ! 🌱');
      }),
    [withLoad, student],
  );

  const assignGroupToTask = useCallback(
    async (task) => {
      const status = taskEffectiveStatus(task);
      if (status === 'proposed') {
        setToast('Idée encore en discussion : inscriptions pas encore ouvertes');
        return;
      }
      if (status === 'done') {
        setToast('C’est déjà plié pour celle-ci');
        return;
      }
      if (['on_hold', 'project_completed', 'project_validated', 'validated'].includes(status)) {
        setToast('Affectation groupe indisponible pour ce statut.');
        return;
      }
      if (!Array.isArray(groupOptions) || groupOptions.length === 0) {
        setToast('Aucun groupe disponible pour une affectation en masse.');
        return;
      }
      const suggested = String(filterGroupId || groupOptions[0]?.id || '').trim();
      const hint = groupOptions
        .slice(0, 12)
        .map((g) => `${g.id} : ${g.name}`)
        .join('\n');
      const raw = await prompt({
        message: `ID du groupe à affecter sur « ${task.title} » :\n${hint}`,
        defaultValue: suggested,
      });
      if (raw == null) return;
      const groupId = String(raw).trim();
      if (!groupId) return;
      const groupMatch = groupOptions.find((g) => String(g.id) === groupId);
      void withLoad(`${task.id}assign-group`, async () => {
        await api(`/api/tasks/${task.id}/assign-group`, 'POST', { group_id: groupId });
        setToast(
          groupMatch
            ? `Groupe « ${groupMatch.name} » affecté à la tâche ✓`
            : 'Affectation groupe enregistrée ✓',
        );
      });
    },
    [groupOptions, filterGroupId, withLoad, prompt],
  );

  const unassign = useCallback(
    (t) => {
      setConfirmTask({
        task: t,
        label: `Tu lâches la main sur « ${t.title} » ?`,
        action: async () => {
          await withLoad(t.id + 'unassign', async () => {
            await api(`/api/tasks/${t.id}/unassign`, 'POST', {
              firstName: student.first_name,
              lastName: student.last_name,
              studentId: student.id,
            }).catch((err) => {
              throw offlineActionError(err, OFFLINE_UNASSIGN_MESSAGE);
            });
            setToast('OK, place libérée pour quelqu’un d’autre — merci d’avoir prévenu.');
          });
        },
      });
    },
    [withLoad, student, setConfirmTask],
  );

  const setTaskStatus = useCallback(
    (task, nextStatus) =>
      withLoad(`${task.id}status${nextStatus}`, async () => {
        if (nextStatus === 'validated') {
          await api(`/api/tasks/${task.id}/validate`, 'POST');
        } else {
          await api(`/api/tasks/${task.id}`, 'PUT', { status: nextStatus });
        }
        setToast(
          `C’est noté : statut « ${TEACHER_STATUS_ACTIONS.find((s) => s.value === nextStatus)?.label || nextStatus} ».`,
        );
      }),
    [withLoad],
  );

  const deleteTask = useCallback(
    (t) => {
      setConfirmTask({
        task: t,
        label: `Supprimer "${t.title}" ?`,
        action: async () => {
          await withLoad(t.id + 'del', async () => {
            await api(`/api/tasks/${t.id}`, 'DELETE');
            setToast('Tâche supprimée — c’est nettoyé.');
          });
        },
      });
    },
    [withLoad, setConfirmTask],
  );

  const archiveTask = useCallback(
    (t, archive = true) =>
      withLoad(t.id + 'archive', async () => {
        await api(`/api/tasks/${t.id}/${archive ? 'archive' : 'unarchive'}`, 'POST');
        setToast(archive ? 'Tâche archivée — rangée de côté ✓' : 'Tâche désarchivée — de retour ✓');
      }),
    [withLoad, setToast],
  );

  // Une session de révision par ouverture du formulaire (l'objet `editTask` est figé tant
  // qu'il reste ouvert) : enregistrements automatiques et bouton partagent la même révision.
  const taskEditSessionRef = useRef({ task: null, session: null });
  const taskEditSession = (task) => {
    if (taskEditSessionRef.current.task !== task) {
      taskEditSessionRef.current = {
        task,
        session: createEditRevisionSession(task.edit_revision, {
          confirmOverwrite: confirmTaskOverwrite,
        }),
      };
    }
    return taskEditSessionRef.current.session;
  };

  const saveTask = async (form) => {
    const { taskPayload, assignStudentIds } = prepareTaskSavePayload(form);
    if (editTask && !duplicateTask) {
      const taskId = editTask.id;
      await taskEditSession(editTask).save((expected) =>
        api(`/api/tasks/${taskId}`, 'PUT', withExpectedRevision(taskPayload, expected)),
      );
      await onRefresh();
      return;
    }
    const created = await api('/api/tasks', 'POST', {
      ...taskPayload,
      ...(isTeacher && filterGroupId && !taskPayload.group_id ? { group_id: filterGroupId } : {}),
    });
    if (assignStudentIds.length > 0 && created?.id) {
      const ok = await executeInitialAssignments(
        api,
        created.id,
        assignStudentIds,
        teacherStudents,
      );
      setToast(initialAssignmentsToast(ok, assignStudentIds, teacherStudents));
    }
    await onRefresh();
  };

  const proposeTask = async (form) => {
    const { referent_user_ids: _referentDrop, ...taskFields } = form || {};
    await api('/api/tasks/proposals', 'POST', {
      ...taskFields,
      firstName: student.first_name,
      lastName: student.last_name,
      studentId: student.id,
    });
    setToast('Envoyé ! Les n3boss peuvent consulter ta proposition. ✓');
    await onRefresh();
  };

  const saveProject = async (form) => {
    if (editProject?.id) {
      await api(`/api/task-projects/${editProject.id}`, 'PUT', form);
      setToast('Projet mis à jour — tout est à jour ✓');
    } else {
      await api('/api/task-projects', 'POST', form);
      setToast('Nouveau projet dans la boîte — bienvenue à lui ✓');
    }
    await onRefresh();
  };

  const setProjectStatus = (project, nextStatus) =>
    withLoad(`${project.id}project${nextStatus}`, async () => {
      await api(`/api/task-projects/${project.id}`, 'PUT', { status: nextStatus });
      setToast(
        `Projet « ${project.title} » : ${nextStatus === 'on_hold' ? 'en pause (inscriptions fermées)' : 'de retour en action'}.`,
      );
    });

  const validateProject = (project) =>
    withLoad(`${project.id}projectvalidate`, async () => {
      await api(`/api/task-projects/${project.id}/validate`, 'POST');
      setToast(`Projet « ${project.title} » validé ✓`);
    });

  const duplicateProject = (project) =>
    withLoad(`${project.id}projectduplicate`, async () => {
      const result = await api(`/api/task-projects/${project.id}/duplicate`, 'POST', {});
      const copied = Number(result?.tasks_copied || 0);
      setToast(
        `Projet dupliqué : ${copied} tâche${copied > 1 ? 's' : ''} recopiée${copied > 1 ? 's' : ''} ✓`,
      );
    });

  const deleteProject = (project) => {
    setConfirmTask({
      task: project,
      label: `Supprimer le projet « ${project.title} » ? Les tâches resteront conservées sans projet.`,
      action: async () => {
        await withLoad(`${project.id}projectdelete`, async () => {
          await api(`/api/task-projects/${project.id}`, 'DELETE');
          setToast(`Projet « ${project.title} » supprimé ✓`);
        });
      },
    });
  };

  const archiveProject = (project, archive = true) =>
    withLoad(`${project.id}projectarchive`, async () => {
      await api(`/api/task-projects/${project.id}/${archive ? 'archive' : 'unarchive'}`, 'POST');
      setToast(
        archive
          ? `Projet « ${project.title} » archivé (tâches incluses) ✓`
          : `Projet « ${project.title} » désarchivé ✓`,
      );
    });

  // Vue « Archivés » (prof) : bascule la source vers les listes archivées isolées.
  // Le filtre statut « archived » ne correspond à aucun statut effectif de tâche : on ne
  // le transmet donc pas à applyTaskFilters (les autres filtres restent actifs).
  const isArchivedView = isTeacher && filterStatus === 'archived';
  const sourceTasks = isArchivedView ? archivedTasks : tasks;
  const sourceProjects = isArchivedView ? archivedTaskProjects : taskProjects;
  const effectiveFilterStatus = isArchivedView ? '' : filterStatus;

  /**
   * Éléments validés : masqués par défaut, exactement comme les archives.
   *
   * Une tâche validée (ou rattachée à un projet validé) et un projet validé n'attendent
   * plus rien : ils encombraient le bas de l'écran à chaque ouverture. Ils redeviennent
   * visibles quand l'utilisateur choisit le statut « Validée » / « Projet validé » dans
   * le filtre — la vue « Archivés » les montre elle aussi (c'est tout son contenu).
   */
  const showValidated = isArchivedView || filterStatusShowsValidated(filterStatus);

  // Charge les archives à l'ouverture de la vue (hors poll pour limiter la pression LVE).
  useEffect(() => {
    if (!isArchivedView || typeof loadArchivedTasks !== 'function') return;
    loadArchivedTasks();
  }, [isArchivedView, activeMapId, loadArchivedTasks]);

  // Chaîne mémoïsée : allFiltered/visibleProjects recalculés à chaque rendu
  // invalidaient tous les useMemo en aval (chaque frappe de filtre, chaque toast
  // re-filtrait 8 fois la liste complète avec parsing de dates).
  const visibleProjects = useMemo(
    () => sortedVisibleProjects(sourceProjects, filterMap, activeMapId),
    [sourceProjects, filterMap, activeMapId],
  );
  // Tri d'affichage des projets calculé une seule fois ici (P2) : TaskProjectsBlock
  // (rendu jusqu'à 3×) re-triait sa liste à chaque rendu. En vue archivée, tous les
  // projets archivés sont regroupés dans le bloc principal (pas de scission validés).
  const activeProjects = useMemo(
    () =>
      (isArchivedView
        ? visibleProjects.slice()
        : visibleProjects.filter((p) => normalizeProjectUiStatus(p.status) !== 'validated')
      ).sort(compareProjectsForDisplay),
    [visibleProjects, isArchivedView],
  );
  // Projets validés du périmètre courant : rendus seulement quand `showValidated`
  // (le compte alimente sinon l'invite « … masqués » en bas de vue).
  const validatedProjectsInScope = useMemo(
    () =>
      isArchivedView
        ? []
        : visibleProjects
            .filter((p) => normalizeProjectUiStatus(p.status) === 'validated')
            .sort(compareProjectsForDisplay),
    [visibleProjects, isArchivedView],
  );
  const validatedProjects = showValidated ? validatedProjectsInScope : EMPTY_PROJECT_LIST;
  const filteredTasks = useMemo(
    () =>
      applyTaskFilters(sourceTasks, {
        filterMap,
        activeMapId,
        filterText,
        filterZone,
        filterStatus: effectiveFilterStatus,
        filterProject,
        filterGroupId,
        filterUrgentCategory,
        filterRecurrence,
        taxonomyFilters,
      }),
    [
      sourceTasks,
      filterMap,
      activeMapId,
      filterText,
      filterZone,
      effectiveFilterStatus,
      filterProject,
      filterGroupId,
      filterUrgentCategory,
      filterRecurrence,
      taxonomyFilters,
    ],
  );
  /**
   * Scission « à traiter » / « validées » (ordre d'origine conservé de part et d'autre).
   * `allFiltered` — source de toutes les sections, du compteur de résultats et de l'état
   * vide — ne reprend les validées que si elles sont demandées ; sinon leur nombre
   * alimente l'invite « … masquées » en bas de vue.
   */
  const { visible: nonValidatedFiltered, validated: validatedFiltered } = useMemo(
    () => partitionTasksByValidated(filteredTasks),
    [filteredTasks],
  );
  const allFiltered = showValidated ? filteredTasks : nonValidatedFiltered;
  const hiddenValidatedTasksCount = showValidated ? 0 : validatedFiltered.length;
  const hiddenValidatedProjectsCount = showValidated ? 0 : validatedProjectsInScope.length;
  /** Bouton de l'invite « … masqués » : bascule le filtre de statut sur « Validée ». */
  const showValidatedItems = useCallback(() => {
    setFilterStatus('validated');
    setHasTouchedStatusFilter(true);
  }, [setFilterStatus, setHasTouchedStatusFilter]);
  /**
   * Notification / lien direct « tâche » : filtres remis à plat (plus le statut demandé —
   * « à valider », « en retard »), puis la carte de la tâche est amenée à l'écran et mise
   * en évidence. Sans tâche précise, seul le filtre est posé. Consommée une fois (nonce).
   */
  const [highlightTaskId, setHighlightTaskId] = useState('');
  const handledFocusRequestRef = useRef(null);
  useEffect(() => {
    if (!focusRequest?.nonce || handledFocusRequestRef.current === focusRequest.nonce) return;
    const wantedTaskId = focusRequest.taskId != null ? String(focusRequest.taskId) : '';
    const task = wantedTaskId ? tasks.find((t) => String(t.id) === wantedTaskId) : null;
    if (wantedTaskId && !task) return;
    handledFocusRequestRef.current = focusRequest.nonce;
    let status = '';
    if (focusRequest.filter === 'to_validate') status = 'done';
    else if (focusRequest.filter === 'overdue') status = 'overdue';
    else if (task && isTaskValidated(task)) status = 'validated';
    setFilterText('');
    setFilterZone('');
    setFilterProject('');
    setFilterGroupId('');
    setFilterUrgentCategory('');
    setFilterRecurrence('');
    setFilterMap('all');
    setFilterStatus(status);
    setHasTouchedStatusFilter(!!status);
    if (task) setHighlightTaskId(wantedTaskId);
    onFocusRequestHandled?.(focusRequest.nonce);
  }, [
    focusRequest,
    tasks,
    onFocusRequestHandled,
    setFilterText,
    setFilterZone,
    setFilterProject,
    setFilterGroupId,
    setFilterUrgentCategory,
    setFilterRecurrence,
    setFilterMap,
    setFilterStatus,
    setHasTouchedStatusFilter,
  ]);
  useEffect(() => {
    if (!highlightTaskId) return undefined;
    let attempts = 0;
    let cardEl = null;
    let timer = null;
    const tick = () => {
      attempts += 1;
      cardEl = Array.from(document.querySelectorAll('[data-task-id]')).find(
        (node) => node.getAttribute('data-task-id') === highlightTaskId,
      );
      if (cardEl) {
        cardEl.classList.add('task-card--highlight');
        cardEl.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (attempts < 20) timer = setTimeout(tick, 100);
    };
    timer = setTimeout(tick, 50);
    const clearTimer = setTimeout(() => setHighlightTaskId(''), 4000);
    return () => {
      clearTimeout(timer);
      clearTimeout(clearTimer);
      cardEl?.classList.remove('task-card--highlight');
    };
  }, [highlightTaskId]);
  // La section « 🚨 Urgent ! » ne retient que les tâches urgentes ENCORE en cours de vie :
  // une tâche urgente validée doit repartir dans « ✅ Validées » / « ✅ Récemment validées »
  // (avant, elle restait piégée dans l'encart urgence, retirée de toutes les autres sections).
  const validationFirst = teacherTaskPerms.canValidateTasks;
  const prioritizeForValidator = useCallback(
    (list) => (validationFirst ? prioritizeTasksAwaitingValidation(list) : list),
    [validationFirst],
  );
  const urgentCategoryTasks = useMemo(
    () =>
      prioritizeForValidator(
        allFiltered.filter(isTaskUrgentPending).sort(compareTasksByImportanceThenDueDate),
      ),
    [allFiltered, prioritizeForValidator],
  );
  const allFilteredWithoutUrgent = useMemo(
    () => allFiltered.filter((t) => !isTaskUrgentPending(t)),
    [allFiltered],
  );
  /**
   * Étapes numérotées des projets (« 1 … », « 2 … » en tête de titre) : calculées sur la
   * liste COMPLÈTE (non filtrée) pour que « en parallèle » ne dépende pas des filtres.
   */
  const stepInfoByTaskId = useMemo(() => computeStepInfoByTaskId(tasks), [tasks]);
  /** Une couleur par projet (cartes de tâches + case du projet), indépendante des filtres. */
  const projectColorById = useMemo(() => assignProjectColors(sourceProjects), [sourceProjects]);
  // Groupement projet → tâches (P2) : ordre manuel / étapes, sans priorize « à valider ».
  // Source = `allFiltered` (pas `allFilteredWithoutUrgent`) : une tâche « Urgent ! » quitte
  // les sections de statut pour l'encart du haut, mais reste visible dans la case de son
  // projet (sinon compteur à 0 et message « Aucune tâche liée… » alors que le lien existe).
  const projectTasksById = useMemo(
    () => groupProjectTasksById(allFiltered, stepInfoByTaskId),
    [allFiltered, stepInfoByTaskId],
  );
  /**
   * Sections par statut (« À faire », « En cours », « Mes tâches »…) : incluent aussi les
   * tâches rattachées à un projet visible. Avant, elles n'apparaissaient que dans le bloc
   * projets — un élève inscrit sur une tâche de projet ne la voyait pas dans « Mes tâches ».
   * Le bloc projets (replié par défaut) reste le regroupement dédié.
   */
  const regularFiltered = allFilteredWithoutUrgent;
  const myProposals = useMemo(
    () => (isTeacher ? [] : studentOwnProposals(allFiltered, student)),
    [isTeacher, allFiltered, student],
  );
  const myTasks = useMemo(
    () => prioritizeForValidator(studentActiveAssignedTasks(regularFiltered, student)),
    [regularFiltered, student, prioritizeForValidator],
  );
  const studentFilteredResults = useMemo(
    () => prioritizeForValidator(regularFiltered),
    [regularFiltered, prioritizeForValidator],
  );
  const { available, inProgress, done, validated, proposed, onHold } = useMemo(
    () => partitionTasksByEffectiveStatus(regularFiltered),
    [regularFiltered],
  );
  const showStudentFilteredResults =
    !isTeacher &&
    hasActiveStudentFilters({
      filterText,
      filterZone,
      filterProject,
      filterStatus,
      filterUrgentCategory,
      hasTouchedStatusFilter,
      filterMap,
    });
  const availableNotMine = useMemo(
    () => excludeTasksById(available, myTasks),
    [available, myTasks],
  );
  const inProgressNotMine = useMemo(
    () => excludeTasksById(inProgress, myTasks),
    [inProgress, myTasks],
  );
  const doneNotMine = useMemo(() => excludeTasksById(done, myTasks), [done, myTasks]);
  const onHoldNotMine = useMemo(() => excludeTasksById(onHold, myTasks), [onHold, myTasks]);
  const recentlyValidatedForStudent = useMemo(
    () => recentlyValidatedAssignedTasks(regularFiltered, student),
    [regularFiltered, student],
  );

  const { usedZones, usedMarkers } = useMemo(
    () =>
      collectUsedLocationIds({
        tasksForLocationPicker,
        tutorials,
        zones,
        markers,
        filterMap,
        activeMapId,
        tutorialsModuleEnabled,
        isTeacher,
      }),
    [
      tasksForLocationPicker,
      tutorials,
      zones,
      markers,
      filterMap,
      activeMapId,
      tutorialsModuleEnabled,
      isTeacher,
    ],
  );

  const sectionListClass =
    viewMode === 'tiles'
      ? 'tasks-grid'
      : viewMode === 'condensed'
        ? 'tasks-condensed'
        : 'tasks-list';
  const {
    quickAssignTaskId,
    setQuickAssignTaskId,
    quickAssignStudentIds,
    setQuickAssignStudentIds,
    quickAssignUserEditedRef,
    teacherQuickAssignDelta,
    teacherQuickAssignCanApply,
    quickAssignHint,
    runTeacherQuickAssign,
  } = useQuickAssign({
    isTeacher,
    tasks,
    teacherStudents,
    loadingTeacherStudents,
    withLoad,
    setToast,
  });

  const onOpenBiodiversityFromTaskName = useCallback(
    (name) => {
      if (typeof onOpenPlantCatalogPreview !== 'function') return;
      const p = (plants || []).find(
        (x) => String(x?.name || '').trim() === String(name || '').trim(),
      );
      if (p) onOpenPlantCatalogPreview(p.id);
      else
        setToast('Pas de fiche « Biodiversité » pour ce nom. Un prof peut compléter le catalogue.');
    },
    [onOpenPlantCatalogPreview, plants, setToast],
  );

  /**
   * Props stables des tuiles (P1) : tout sauf le volatile (`loading`, sélection
   * d'affectation rapide, drag en cours). Ce useMemo n'est donc plus invalidé par
   * `setLoading` à chaque action : un clic sur la tuile 42 ne le recalcule pas.
   */
  const taskTilePropsStable = useMemo(
    () => ({
      viewMode,
      isN3Affiliated,
      student,
      plants,
      isTeacher,
      canViewOtherUsersIdentity,
      canEnrollNewTask,
      canSelfAssignTasks,
      canParticipateContextComments,
      contextCommentsEnabled,
      roleTerms,
      teacherStudents,
      loadingTeacherStudents,
      quickAssignUserEditedRef,
      teacherQuickAssignDelta,
      teacherQuickAssignCanApply,
      quickAssignHint,
      assign,
      assignGroupToTask,
      groupOptions,
      unassign,
      setLogTask,
      setLogsTask,
      setTaskStatus,
      deleteTask,
      archiveTask,
      setEditTask,
      setDuplicateTask,
      setShowForm,
      setShowProposalForm,
      setNewTaskDefaultProjectId,
      setQuickAssignTaskId,
      setQuickAssignStudentIds,
      runTeacherQuickAssign,
      teacherMarkCollectiveAssignmentDone,
      teacherStatusActions,
      teacherTaskPerms,
      tooltipText,
      openTasksTutorialPreview,
      tutorialReadIds: tasksTutorialReadIds,
      queuedDoneTaskIds: queuedDoneIds,
      enableTaskDrag: isTeacher && teacherTaskPerms.canManageTasks,
      onTaskDragStart: startTaskDrag,
      onTaskDragEnd: clearTaskDragState,
      onOpenBiodiversityFromTaskName,
      onStartPedagoSession,
      stepInfoByTaskId,
      projectColorById,
    }),
    [
      viewMode,
      isN3Affiliated,
      student,
      plants,
      isTeacher,
      canViewOtherUsersIdentity,
      canEnrollNewTask,
      canSelfAssignTasks,
      canParticipateContextComments,
      contextCommentsEnabled,
      roleTerms,
      teacherStudents,
      loadingTeacherStudents,
      quickAssignUserEditedRef,
      teacherQuickAssignDelta,
      teacherQuickAssignCanApply,
      quickAssignHint,
      assign,
      assignGroupToTask,
      groupOptions,
      unassign,
      setLogTask,
      setLogsTask,
      setTaskStatus,
      deleteTask,
      archiveTask,
      setEditTask,
      setDuplicateTask,
      setShowForm,
      setShowProposalForm,
      setQuickAssignTaskId,
      setQuickAssignStudentIds,
      runTeacherQuickAssign,
      teacherMarkCollectiveAssignmentDone,
      teacherStatusActions,
      teacherTaskPerms,
      tooltipText,
      openTasksTutorialPreview,
      tasksTutorialReadIds,
      queuedDoneIds,
      startTaskDrag,
      clearTaskDragState,
      onOpenBiodiversityFromTaskName,
      onStartPedagoSession,
      stepInfoByTaskId,
      projectColorById,
    ],
  );

  /**
   * Getter par tuile des props volatiles : `TaskTileSection` / `TaskProjectsBlock`
   * l'appellent pour chaque tuile ; seule la tuile dont la tranche `loading[…]`,
   * la sélection d'affectation rapide ou le drag change reçoit de nouvelles
   * références → un changement de `loading[42…]` ne re-réconcilie que la tuile 42.
   */
  const getTaskTileVolatileProps = useTaskTileVolatileProps({
    loading,
    quickAssignTaskId,
    quickAssignStudentIds,
    draggingTaskId: taskDragPayload?.taskId ?? null,
  });

  const taskTileProps = useMemo(
    () => ({ ...taskTilePropsStable, getTaskTileVolatileProps }),
    [taskTilePropsStable, getTaskTileVolatileProps],
  );

  /** Props communes aux quatre rendus de TaskProjectsBlock (projets actifs ×3 + projets validés). */
  const taskProjectsBlockProps = {
    projectTasksById,
    sectionListClass,
    isTeacher,
    maps,
    contextCommentsEnabled,
    canParticipateContextComments,
    setEditProject,
    setShowProjectForm,
    setNewTaskDefaultProjectId,
    setEditTask,
    setDuplicateTask,
    setShowForm,
    setShowProposalForm,
    setProjectStatus,
    validateProject,
    duplicateProject,
    deleteProject,
    archiveProject,
    isArchivedView,
    loading,
    taskTileProps,
    openTasksTutorialPreview,
    taskDragPayload,
    taskDropHint,
    onProjectTaskDragOver: registerProjectDropHint,
    onDropTaskToProject: dropTaskToProject,
    stepInfoByTaskId,
    canReorderProjectTasks: teacherTaskPerms.canManageTasks,
    onMoveProjectTask: moveTaskInProject,
    projectColorById,
  };

  return (
    <div className="tasks-view fade-in">
      {toast && <TimedToast msg={toast} onDone={() => setToast(null)} />}
      {tasksTutorialPreview && (
        <TutorialPreviewModal
          tutorial={tasksTutorialPreview}
          onClose={() => setTasksTutorialPreview(null)}
          readAcknowledge={{
            isRead: tasksTutorialReadIds.has(Number(tasksTutorialPreview.id)),
            onAcknowledged: markTasksTutorialRead,
            onForceLogout,
          }}
        />
      )}
      {(showForm || editTask || duplicateTask || showProposalForm) && (
        <Suspense fallback={null}>
          <LazyTaskFormModal
            key={editTask?.id || duplicateTask?.id || (showProposalForm ? 'proposal' : 'new')}
            zones={zones}
            markers={markers}
            maps={maps}
            taskProjects={taskProjects}
            tutorials={tutorials}
            plants={plants}
            referentCandidates={referentCandidates}
            students={teacherStudents}
            activeMapId={activeMapId}
            editTask={editTask || duplicateTask}
            isDuplicate={!!duplicateTask}
            isProposal={!isTeacher && (showProposalForm || editTask?.status === 'proposed')}
            enableInitialAssignment={isTeacher}
            roleTerms={roleTerms}
            defaultProjectId={!editTask && !duplicateTask ? newTaskDefaultProjectId : null}
            onClose={() => {
              setShowForm(false);
              setEditTask(null);
              setDuplicateTask(null);
              setShowProposalForm(false);
              setNewTaskDefaultProjectId(null);
            }}
            onSave={showProposalForm && !isTeacher ? proposeTask : saveTask}
          />
        </Suspense>
      )}
      {showProjectForm && (
        <Suspense fallback={null}>
          <LazyTaskProjectFormModal
            maps={maps}
            zones={zones}
            markers={markers}
            tutorials={tutorials}
            activeMapId={activeMapId}
            editProject={editProject}
            onClose={() => {
              setShowProjectForm(false);
              setEditProject(null);
            }}
            onSave={saveProject}
          />
        </Suspense>
      )}
      {logTask && (
        <Suspense fallback={null}>
          <LazyLogModal
            task={logTask}
            student={student}
            onClose={() => setLogTask(null)}
            onDone={async (response) => {
              await onRefresh();
              setToast(
                taskDoneAlreadyClosedMessage(logTask.title, response?.already_closed) ||
                  'Merci pour le retour — ça aide toute l’équipe ✓',
              );
            }}
            onForceLogout={onForceLogout}
            offlineAllowed={
              !!offlineAccountId && !hasUnreadLinkedTutorials(logTask, tasksTutorialReadIds)
            }
            onQueued={() => {
              refreshQueuedDone();
              setToast(TASK_DONE_QUEUED_TOAST);
            }}
          />
        </Suspense>
      )}
      {logsTask && (
        <Suspense fallback={null}>
          <LazyTaskLogsViewer task={logsTask} onClose={() => setLogsTask(null)} />
        </Suspense>
      )}

      <TaskConfirmDialog confirmTask={confirmTask} onClose={() => setConfirmTask(null)} />

      <TasksViewHeader
        isTeacher={isTeacher}
        canSelfAssignTasks={canSelfAssignTasks}
        student={student}
        isHelpEnabled={isHelpEnabled}
        showContextHints={showContextHints}
        pulseUnseenPanels={pulseUnseenPanels}
        hasSeenSection={hasSeenSection}
        markSectionSeen={markSectionSeen}
        trackPanelOpen={trackPanelOpen}
        trackPanelDismiss={trackPanelDismiss}
        helpPanelTitlePrefix={helpPanelTitlePrefix}
        helpPanelCloseCta={helpPanelCloseCta}
        helpPanelDismissCta={helpPanelDismissCta}
        helpHintPrefix={helpHintPrefix}
        tasksQuickTip={tasksQuickTip}
        setEditProject={setEditProject}
        setShowProjectForm={setShowProjectForm}
        setNewTaskDefaultProjectId={setNewTaskDefaultProjectId}
        setEditTask={setEditTask}
        setDuplicateTask={setDuplicateTask}
        setShowForm={setShowForm}
        setShowProposalForm={setShowProposalForm}
        onPrefetchNewTask={prefetchTaskFormChunks}
      />
      {isTeacher && <TaskImportPanel setToast={setToast} onRefresh={onRefresh} />}
      {!isTeacher && (
        <TaskDoneRefusedNotice
          items={refusedDone}
          onDismiss={dismissRefusedDone}
          onToast={setToast}
        />
      )}

      <TaskFiltersBar
        viewMode={viewMode}
        setViewMode={setViewMode}
        filterMap={filterMap}
        setFilterMap={setFilterMap}
        onMapChange={onMapChange}
        maps={maps}
        activeMapId={activeMapId}
        filterText={filterText}
        setFilterText={setFilterText}
        filterZone={filterZone}
        setFilterZone={setFilterZone}
        onMapLocationFocusChange={onMapLocationFocusChange}
        usedZones={usedZones}
        usedMarkers={usedMarkers}
        zones={zones}
        markers={markers}
        filterProject={filterProject}
        setFilterProject={setFilterProject}
        taskProjects={taskProjects}
        isTeacher={isTeacher}
        filterGroupId={filterGroupId}
        setFilterGroupId={setFilterGroupId}
        groupOptions={groupOptions}
        isHelpEnabled={isHelpEnabled}
        pulseUnseenPanels={pulseUnseenPanels}
        hasSeenSection={hasSeenSection}
        markSectionSeen={markSectionSeen}
        trackPanelOpen={trackPanelOpen}
        trackPanelDismiss={trackPanelDismiss}
        helpPanelTitlePrefix={helpPanelTitlePrefix}
        helpPanelCloseCta={helpPanelCloseCta}
        helpPanelDismissCta={helpPanelDismissCta}
        filterUrgentCategory={filterUrgentCategory}
        setFilterUrgentCategory={setFilterUrgentCategory}
        filterStatus={filterStatus}
        setFilterStatus={setFilterStatus}
        setHasTouchedStatusFilter={setHasTouchedStatusFilter}
        filterRecurrence={filterRecurrence}
        setFilterRecurrence={setFilterRecurrence}
        taxonomyFilters={taxonomyFilters}
        setTaxonomyFilters={setTaxonomyFilters}
        resultCount={allFiltered.length}
      />

      {isTeacher && (
        <RecurringSeriesOverview
          isTeacher={isTeacher}
          tasks={sourceTasks}
          isRecurringFilterActive={filterRecurrence === 'recurring'}
          onToggleRecurringFilter={() =>
            setFilterRecurrence(filterRecurrence === 'recurring' ? '' : 'recurring')
          }
        />
      )}

      {filterZone && tutorialsModuleEnabled && (
        <TaskTutorialsAtFocusBlock
          isTeacher={isTeacher}
          filterZone={filterZone}
          tutorialsModuleEnabled={tutorialsModuleEnabled}
          tutorials={tutorials}
          tasks={tasks}
          zones={zones}
          markers={markers}
          activeMapId={activeMapId}
          loading={loading}
          withLoad={withLoad}
          setToast={setToast}
          openTasksTutorialPreview={openTasksTutorialPreview}
        />
      )}

      <TaskUrgencyBanner isTeacher={isTeacher} tasks={regularFiltered} />

      <TaskTileSection
        title={
          <>
            <IconUrgent size={16} /> {`Urgent ! (${urgentCategoryTasks.length})`}
          </>
        }
        tasks={urgentCategoryTasks}
        sectionListClass={sectionListClass}
        taskTileProps={taskTileProps}
      />

      {!isTeacher && (
        <TaskTileSection
          title={
            <>
              <IconPuzzle size={16} /> Mes tâches
            </>
          }
          tasks={myTasks}
          sectionListClass={sectionListClass}
          taskTileProps={taskTileProps}
        />
      )}

      {isTeacher ? (
        <TasksTeacherSections
          inProgress={inProgress}
          available={available}
          proposed={proposed}
          done={done}
          onHold={onHold}
          validated={validated}
          activeProjects={activeProjects}
          validationFirst={validationFirst}
          roleTerms={roleTerms}
          sectionListClass={sectionListClass}
          taskTileProps={taskTileProps}
          taskProjectsBlockProps={taskProjectsBlockProps}
          canReorderTasks={isTeacher && teacherTaskPerms.canManageTasks && !isArchivedView}
          onMoveTaskInSection={moveTaskInSection}
        />
      ) : (
        <>
          {showStudentFilteredResults ? (
            <>
              <TaskTileSection
                title={
                  <>
                    <IconSearch size={16} /> {`Résultats filtrés (${regularFiltered.length})`}
                  </>
                }
                tasks={studentFilteredResults}
                sectionListClass={sectionListClass}
                taskTileProps={taskTileProps}
                showWhenEmpty
              />
              <TaskProjectsBlock {...taskProjectsBlockProps} visibleProjects={activeProjects} />
            </>
          ) : (
            <TasksStudentSections
              inProgressNotMine={inProgressNotMine}
              availableNotMine={availableNotMine}
              myProposals={myProposals}
              doneNotMine={doneNotMine}
              onHoldNotMine={onHoldNotMine}
              recentlyValidatedForStudent={recentlyValidatedForStudent}
              activeProjects={activeProjects}
              validationFirst={validationFirst}
              sectionListClass={sectionListClass}
              taskTileProps={taskTileProps}
              taskProjectsBlockProps={taskProjectsBlockProps}
            />
          )}
        </>
      )}

      <TaskProjectsBlock
        {...taskProjectsBlockProps}
        visibleProjects={validatedProjects}
        sectionTitle={
          <>
            <IconCheck size={16} /> {`Projets validés (${validatedProjects.length})`}
          </>
        }
      />

      <TasksValidatedHiddenNotice
        tasksCount={hiddenValidatedTasksCount}
        projectsCount={hiddenValidatedProjectsCount}
        onShowValidated={showValidatedItems}
      />

      <TasksEmptyState count={allFiltered.length} />
    </div>
  );
}

/** Mémoïsation (comparaison shallow par défaut) : évite le re-render de cette vue lourde
 *  à chaque tick du polling global d'App.jsx quand ses props ne changent pas. */
const TasksView = React.memo(TasksViewImpl);
TasksView.displayName = 'TasksView';

export { TaskFormModal } from './tasks/TaskFormModal.jsx';
export { LogModal, TaskLogsViewer } from './tasks/TaskLogModals.jsx';
export { TasksView, TaskTileCard };
