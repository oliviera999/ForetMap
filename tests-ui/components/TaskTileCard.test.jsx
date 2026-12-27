import { useRef, useState } from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TaskTileCard } from '../../src/components/tasks-views.jsx';

vi.mock('../../src/services/api.js', () => ({
  withAppBase: (path) => path,
  api: vi.fn(async () => ({})),
}));

/** Construit un jeu de props minimal mais complet pour TaskTileCard (handlers no-op). */
function makeProps(overrides = {}) {
  const base = {
    t: {
      id: 'task-1',
      title: 'Arroser les tomates',
      description: 'Arrosoir rouge, 2L par plant',
      status: 'available',
      required_students: 2,
      assignments: [],
    },
    index: 0,
    viewMode: 'full',
    isN3Affiliated: false,
    student: null,
    plants: [],
    isTeacher: true,
    canViewOtherUsersIdentity: true,
    canEnrollNewTask: false,
    canSelfAssignTasks: false,
    canParticipateContextComments: false,
    contextCommentsEnabled: false,
    roleTerms: { studentSingular: 'élève', studentPlural: 'élèves' },
    loading: {},
    quickAssignTaskId: null,
    quickAssignStudentIds: [],
    teacherStudents: [],
    loadingTeacherStudents: false,
    quickAssignUserEditedRef: { current: false },
    teacherQuickAssignDelta: () => ({ toAdd: [], toRemove: [] }),
    teacherQuickAssignCanApply: () => false,
    quickAssignHint: () => '',
    assign: vi.fn(),
    assignGroupToTask: vi.fn(),
    groupOptions: [],
    unassign: vi.fn(),
    setLogTask: vi.fn(),
    setLogsTask: vi.fn(),
    setTaskStatus: vi.fn(),
    deleteTask: vi.fn(),
    setEditTask: vi.fn(),
    setDuplicateTask: vi.fn(),
    setShowForm: vi.fn(),
    setShowProposalForm: vi.fn(),
    setNewTaskDefaultProjectId: vi.fn(),
    setQuickAssignTaskId: vi.fn(),
    setQuickAssignStudentIds: vi.fn(),
    runTeacherQuickAssign: vi.fn(),
    teacherMarkCollectiveAssignmentDone: vi.fn(),
    tooltipText: () => '',
    openTasksTutorialPreview: vi.fn(),
    onOpenBiodiversityFromTaskName: vi.fn(),
  };
  return { ...base, ...overrides };
}

describe('TaskTileCard', () => {
  test('affiche le titre de la tâche', () => {
    render(<TaskTileCard {...makeProps()} />);
    expect(screen.getByText('Arroser les tomates')).toBeInTheDocument();
  });

  test.each([
    ['available', 1],
    ['proposed', 0],
    ['done', 0],
  ])('« Je m’en occupe » suit le statut (%s)', (status, attendu) => {
    const props = makeProps({
      isTeacher: false,
      canEnrollNewTask: true,
      canSelfAssignTasks: true,
      student: { id: '7', first_name: 'Léa', last_name: 'Martin' },
    });
    render(<TaskTileCard {...props} t={{ ...props.t, status }} />);
    expect(screen.queryAllByRole('button', { name: /m'en occupe/i })).toHaveLength(attendu);
  });

  test('propose une icône pour copier le lien direct de la tâche', () => {
    render(<TaskTileCard {...makeProps()} />);
    expect(screen.getByTestId('copy-deep-link-footer')).toBeInTheDocument();
    expect(screen.getByLabelText('Copier le lien de cette tâche')).toBeInTheDocument();
  });

  test('côté n3boss : expose les actions de gestion (modifier / supprimer)', () => {
    render(<TaskTileCard {...makeProps({ isTeacher: true })} />);
    expect(screen.getByLabelText('Modifier la tâche')).toBeInTheDocument();
    expect(screen.getByLabelText('Supprimer la tâche')).toBeInTheDocument();
  });

  test('côté n3boss : « Affecter groupe » est fermé sur une tâche déjà faite', () => {
    const groups = [{ id: 'g1', name: '6e A' }];
    const { rerender } = render(
      <TaskTileCard {...makeProps({ isTeacher: true, groupOptions: groups })} />,
    );
    expect(screen.getByRole('button', { name: /Affecter groupe/ })).toBeEnabled();
    rerender(
      <TaskTileCard
        {...makeProps({
          isTeacher: true,
          groupOptions: groups,
          t: {
            id: 'task-1',
            title: 'Arroser les tomates',
            status: 'done',
            required_students: 1,
            assignments: [],
          },
        })}
      />,
    );
    expect(screen.getByRole('button', { name: /Affecter groupe/ })).toBeDisabled();
  });

  test('côté n3beur : pas de bouton de suppression de tâche', () => {
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: false,
          student: { id: 's1', first_name: 'Léa', last_name: 'Martin' },
          canSelfAssignTasks: true,
        })}
      />,
    );
    expect(screen.getByText('Arroser les tomates')).toBeInTheDocument();
    expect(screen.queryByLabelText('Supprimer la tâche')).not.toBeInTheDocument();
  });

  test('est mémoïsé (React.memo) pour éviter les re-rendus de liste à chaque tick', () => {
    // TaskTileCard doit être un composant mémoïsé : garde-fou contre une régression de la
    // mémoïsation (un composant React.memo expose $$typeof react.memo / un type objet).
    expect(typeof TaskTileCard).toBe('object');
    expect(TaskTileCard.$$typeof).toBeDefined();
  });
});

describe('TaskTileCard — interactions (les handlers passés en props restent câblés)', () => {
  test('côté n3boss : cliquer Modifier / Dupliquer / Supprimer appelle les handlers', () => {
    const setEditTask = vi.fn();
    const setDuplicateTask = vi.fn();
    const setShowForm = vi.fn();
    const setNewTaskDefaultProjectId = vi.fn();
    const deleteTask = vi.fn();
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: true,
          setEditTask,
          setDuplicateTask,
          setShowForm,
          setNewTaskDefaultProjectId,
          deleteTask,
        })}
      />,
    );

    fireEvent.click(screen.getByLabelText('Modifier la tâche'));
    expect(setEditTask).toHaveBeenCalledTimes(1);
    expect(setEditTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));
    expect(setShowForm).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByLabelText('Dupliquer la tâche'));
    expect(setDuplicateTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));

    fireEvent.click(screen.getByLabelText('Supprimer la tâche'));
    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(deleteTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));
  });

  test('côté n3boss : cliquer un bouton de statut appelle setTaskStatus(task, value)', () => {
    const setTaskStatus = vi.fn();
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: true,
          setTaskStatus,
          teacherStatusActions: [{ value: 'validated', label: 'Valider', icon: '✅' }],
          teacherTaskPerms: null,
        })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Valider/ }));
    expect(setTaskStatus).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'task-1' }),
      'validated',
    );
  });

  test('côté n3beur : « Je m’en occupe » appelle assign ; « Me retirer » appelle unassign', () => {
    const assign = vi.fn();
    const student = { id: 's1', first_name: 'Léa', last_name: 'Martin' };

    const { unmount } = render(
      <TaskTileCard
        {...makeProps({
          isTeacher: false,
          student,
          canEnrollNewTask: true,
          canSelfAssignTasks: true,
          assign,
        })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Je m.en occupe/ }));
    expect(assign).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));
    unmount();

    // Tâche déjà prise par l’élève → boutons « Marquer terminée » et « Me retirer ».
    const unassign = vi.fn();
    const setLogTask = vi.fn();
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: false,
          student,
          canSelfAssignTasks: true,
          unassign,
          setLogTask,
          t: {
            id: 'task-1',
            title: 'Arroser les tomates',
            status: 'in_progress',
            required_students: 2,
            assignments: [
              {
                id: 'a1',
                student_id: 's1',
                student_first_name: 'Léa',
                student_last_name: 'Martin',
              },
            ],
          },
        })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Marquer termin/ }));
    expect(setLogTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));
    fireEvent.click(screen.getByRole('button', { name: /Me retirer/ }));
    expect(unassign).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-1' }));
  });

  test('côté n3beur : tâche notée faite sans réseau → état d’attente, plus de double envoi', () => {
    // Piste D : tant que le « fait » gardé hors ligne n'est pas parti, la carte le dit et
    // retire « Marquer terminée » / « Me retirer » (un second marquage ou un retrait
    // contrediraient celui qui attend).
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: false,
          student: { id: 's1', first_name: 'Léa', last_name: 'Martin' },
          canSelfAssignTasks: true,
          queuedDoneTaskIds: new Set(['task-1']),
          t: {
            id: 'task-1',
            title: 'Arroser les tomates',
            status: 'in_progress',
            required_students: 2,
            assignments: [
              {
                id: 'a1',
                student_id: 's1',
                student_first_name: 'Léa',
                student_last_name: 'Martin',
              },
            ],
          },
        })}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/partira au retour du réseau/);
    expect(screen.queryByRole('button', { name: /Marquer termin/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Me retirer/ })).toBeNull();
  });
});

describe('TaskTileCard — geste de fin à portée (lot 5)', () => {
  const mine = {
    id: 'task-1',
    title: 'Arroser les tomates',
    status: 'in_progress',
    required_students: 2,
    assignments: [
      { id: 'a1', student_id: 's1', student_first_name: 'Léa', student_last_name: 'Martin' },
    ],
  };
  const studentProps = (overrides = {}) =>
    makeProps({
      isTeacher: false,
      student: { id: 's1', first_name: 'Léa', last_name: 'Martin' },
      canSelfAssignTasks: true,
      viewMode: 'condensed',
      t: mine,
      ...overrides,
    });

  test('carte condensée repliée : « Marquer terminée » visible sans dépliage', () => {
    const props = studentProps();
    render(<TaskTileCard {...props} />);
    expect(screen.getByRole('button', { name: /Afficher les détails/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const quick = screen.getByTestId('task-quick-done');
    fireEvent.click(quick.querySelector('button'));
    expect(props.setLogTask).toHaveBeenCalledWith(mine);
  });

  test('pas de bouton rapide si la tâche n’est pas à moi, déjà faite ou en attente d’envoi', () => {
    const { rerender } = render(
      <TaskTileCard {...studentProps({ t: { ...mine, assignments: [] } })} />,
    );
    expect(screen.queryByTestId('task-quick-done')).toBeNull();
    rerender(<TaskTileCard {...studentProps({ t: { ...mine, status: 'done' } })} />);
    expect(screen.queryByTestId('task-quick-done')).toBeNull();
    rerender(<TaskTileCard {...studentProps({ queuedDoneTaskIds: new Set(['task-1']) })} />);
    expect(screen.queryByTestId('task-quick-done')).toBeNull();
  });

  test('carte dépliée : un seul « Marquer terminée », dans les actions', () => {
    render(<TaskTileCard {...studentProps()} />);
    fireEvent.click(screen.getByRole('button', { name: /Afficher les détails/ }));
    expect(screen.queryByTestId('task-quick-done')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Marquer terminée/ })).toHaveLength(1);
  });
});

describe('TaskTileCard — React.memo (pas de re-rendu quand l’état parent non lié change)', () => {
  test('un changement d’état parent sans rapport ne re-rend pas la tuile (props stables)', () => {
    // tooltipText est appelé pendant le rendu (tooltips Modifier/Dupliquer/Supprimer côté n3boss) :
    // on s’en sert comme sonde fiable du nombre de rendus de TaskTileCard.
    const renderProbe = vi.fn(() => '');

    function Harness() {
      const [unrelated, setUnrelated] = useState(0);
      // taskTileProps stable : référence figée pour toute la durée du test (comme le useMemo réel).
      const stablePropsRef = useRef(null);
      if (stablePropsRef.current === null) {
        stablePropsRef.current = makeProps({ isTeacher: true, tooltipText: renderProbe });
      }
      return (
        <div>
          <button type="button" onClick={() => setUnrelated((n) => n + 1)}>
            bump-parent ({unrelated})
          </button>
          <TaskTileCard {...stablePropsRef.current} />
        </div>
      );
    }

    render(<Harness />);
    const initialRenders = renderProbe.mock.calls.length;
    expect(initialRenders).toBeGreaterThan(0);

    // Re-rendu du parent via un état non lié à la tuile.
    fireEvent.click(screen.getByRole('button', { name: /bump-parent/ }));
    fireEvent.click(screen.getByRole('button', { name: /bump-parent/ }));

    // Le parent a bien changé (compteur visible mis à jour)…
    expect(screen.getByRole('button', { name: /bump-parent \(2\)/ })).toBeInTheDocument();
    // …mais la tuile mémoïsée n’a PAS été re-rendue (sonde inchangée).
    expect(renderProbe.mock.calls.length).toBe(initialRenders);
  });

  test('mode collectif : bouton « marquer la part » proposé pour une inscription rattachée', () => {
    const teacherMarkCollectiveAssignmentDone = vi.fn();
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: true,
          teacherMarkCollectiveAssignmentDone,
          t: {
            id: 'task-collectif',
            title: 'Désherbage collectif',
            description: '',
            status: 'in_progress',
            required_students: 2,
            completion_mode: 'all_assignees_done',
            assignments: [
              {
                id: 1,
                student_id: 'stu-1',
                student_first_name: 'Ada',
                student_last_name: 'Lovelace',
                done_at: null,
              },
            ],
          },
        })}
      />,
    );
    const btn = screen.getByRole('button', { name: /Ada Lovelace/ });
    fireEvent.click(btn);
    expect(teacherMarkCollectiveAssignmentDone).toHaveBeenCalledTimes(1);
  });

  // Audit B5 : sans `student_id`, l'API rejette l'action n3boss en 400 — on n'affiche donc
  // pas un bouton qui ne peut qu'échouer.
  test('mode collectif : pas de bouton pour une inscription héritée sans student_id', () => {
    const teacherMarkCollectiveAssignmentDone = vi.fn();
    render(
      <TaskTileCard
        {...makeProps({
          isTeacher: true,
          teacherMarkCollectiveAssignmentDone,
          t: {
            id: 'task-collectif-legacy',
            title: 'Désherbage collectif hérité',
            description: '',
            status: 'in_progress',
            required_students: 2,
            completion_mode: 'all_assignees_done',
            assignments: [
              {
                id: 2,
                student_id: null,
                student_first_name: 'Grace',
                student_last_name: 'Hopper',
                done_at: null,
              },
            ],
          },
        })}
      />,
    );
    // Le nom reste affiché…
    expect(screen.getByText(/Grace Hopper/)).toBeInTheDocument();
    // …mais pas sous forme de bouton cliquable.
    expect(screen.queryByRole('button', { name: /Grace Hopper/ })).toBeNull();
    expect(teacherMarkCollectiveAssignmentDone).not.toHaveBeenCalled();
  });
  test('affectation rapide : les inscrits apparaissent en tête de la liste sélectionnable', () => {
    render(
      <TaskTileCard
        {...makeProps({
          t: {
            id: 'task-1',
            title: 'Arroser les tomates',
            description: '',
            status: 'available',
            required_students: 3,
            assignments: [
              { id: 1, student_id: 3, student_first_name: 'Zoé', student_last_name: 'Petit' },
            ],
          },
          quickAssignTaskId: 'task-1',
          quickAssignStudentIds: ['3'],
          teacherStudents: [
            { id: 1, first_name: 'Léa', last_name: 'Martin' },
            { id: 2, first_name: 'Tom', last_name: 'Roy' },
            { id: 3, first_name: 'Zoé', last_name: 'Petit' },
          ],
        })}
      />,
    );
    const noms = screen
      .getAllByRole('checkbox')
      .map((cb) => cb.closest('label')?.textContent?.trim());
    expect(noms).toEqual(['Zoé Petit', 'Léa Martin', 'Tom Roy']);
    // L'inscrit remonté en tête est bien celui qui est coché.
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
  });

  test('tâche de projet : carte teintée + bandeau « projet · étape »', () => {
    const t = {
      ...makeProps().t,
      id: 'p-2',
      title: '2 semer',
      project_id: 'proj-1',
      project_title: 'Récupérer la terre du compost',
    };
    const { container } = render(
      <TaskTileCard
        {...makeProps({
          t,
          stepInfoByTaskId: new Map([['p-2', { step: 2, sub: '', parallel: true }]]),
        })}
      />,
    );
    expect(container.querySelector('.task-card')).toHaveClass('task-card--project');
    // Une teinte par projet : classe `project-color-N`.
    expect(container.querySelector('.task-card').className).toMatch(/\bproject-color-\d\b/);
    const ribbon = screen.getByTestId('task-project-ribbon');
    expect(ribbon).toHaveTextContent('Récupérer la terre du compost');
    expect(ribbon).toHaveTextContent('Étape 2 · en parallèle');
    // Le nom du projet n'est pas répété dans la rangée de puces.
    expect(screen.getAllByText('Récupérer la terre du compost')).toHaveLength(1);
  });

  test('tâche hors projet : ni teinte ni bandeau', () => {
    const { container } = render(<TaskTileCard {...makeProps()} />);
    expect(container.querySelector('.task-card')).not.toHaveClass('task-card--project');
    expect(screen.queryByTestId('task-project-ribbon')).toBeNull();
  });

  test('dans la carte du projet : bandeau réduit à l’étape (nom du projet non répété)', () => {
    const t = {
      ...makeProps().t,
      id: 'p-1',
      title: '1 préparer',
      project_id: 'proj-1',
      project_title: 'Compost',
    };
    const step = new Map([['p-1', { step: 1, sub: '', parallel: false }]]);
    const { rerender } = render(
      <TaskTileCard {...makeProps({ t, stepInfoByTaskId: step, insideProjectBlock: true })} />,
    );
    expect(screen.getByTestId('task-project-ribbon')).toHaveTextContent('Étape 1');
    expect(screen.queryByText('Compost')).toBeNull();
    // Sans étape : pas de bandeau du tout, la teinte suffit.
    rerender(<TaskTileCard {...makeProps({ t, insideProjectBlock: true })} />);
    expect(screen.queryByTestId('task-project-ribbon')).toBeNull();
  });
});

describe('TaskTileCard — référents élèves (élèves référents automatiques)', () => {
  const referents = [
    { id: 't1', user_type: 'teacher', label: 'Mme Adulte', role_slug: 'prof', source: 'manual' },
    { id: 's1', user_type: 'student', label: 'Élève Exemple', role_slug: null, source: 'auto' },
  ];

  test('un élève référent est présenté comme tel (pastille « élève »)', () => {
    const base = makeProps();
    render(<TaskTileCard {...base} t={{ ...base.t, referents_linked: referents }} />);
    expect(screen.getByText('Élève Exemple')).toBeTruthy();
    const pills = document.querySelectorAll('.task-referent-auto-pill');
    expect(pills).toHaveLength(1);
    expect(pills[0].textContent).toBe('élève');
  });

  test('référents élèves masqués par le serveur : nombre seul, jamais de nom', () => {
    const base = makeProps({ isTeacher: false });
    render(
      <TaskTileCard
        {...base}
        t={{ ...base.t, referents_linked: [referents[0]], referents_hidden_count: 2 }}
      />,
    );
    expect(screen.getByText(/et 2 autres élèves référents/)).toBeTruthy();
    expect(screen.queryByText('Élève Exemple')).toBeNull();
  });

  test('seulement des référents masqués : le bloc reste affiché avec le nombre', () => {
    const base = makeProps({ isTeacher: false });
    render(<TaskTileCard {...base} t={{ ...base.t, referents_hidden_count: 1 }} />);
    expect(screen.getByText(/1 élève référent/)).toBeTruthy();
  });
});
