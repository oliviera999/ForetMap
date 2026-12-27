const normalizeName = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

/**
 * Matcher unique élève ↔ inscription, même règle que le serveur
 * (`lib/tasks/assignmentIdentityMatch.js`) : une ligne qui porte un identifiant n'est reconnue
 * que par lui ; le nom ne sert qu'aux lignes héritées. Deux homonymes ne se confondent plus.
 *
 * Dans la liste d'un élève, le serveur tait l'identifiant des camarades : il dit alors
 * lui-même si la ligne est la sienne (`is_mine`).
 */
export function assignmentMatchesStudent(assignment, student) {
  if (!assignment || !student) return false;
  if (typeof assignment.is_mine === 'boolean') return assignment.is_mine;
  const rowId = String(assignment.student_id ?? '').trim();
  if (rowId) return rowId === String(student.id ?? '').trim();
  const first = normalizeName(student.first_name);
  const last = normalizeName(student.last_name);
  if (!first || !last) return false;
  return (
    normalizeName(assignment.student_first_name) === first &&
    normalizeName(assignment.student_last_name) === last
  );
}

/** L'élève est-il inscrit à la tâche ? */
export function isStudentAssignedToTask(task, student) {
  if (!task || !student) return false;
  const list = Array.isArray(task.assignments) ? task.assignments : [];
  return list.some((a) => assignmentMatchesStudent(a, student));
}
