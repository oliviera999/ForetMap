/**
 * Statut effectif d'une tâche (projet et date de départ compris). Module sans dépendance, à
 * garder léger : les notifications le chargent dès l'écran de connexion (`check:bundle`).
 */

export function normalizeDateOnly(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function currentLocalDateOnly() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isBeforeTaskStartDate(task) {
  const startDate = normalizeDateOnly(task?.start_date);
  if (!startDate) return false;
  return startDate > currentLocalDateOnly();
}

export function taskEffectiveStatus(task) {
  const baseStatus = task?.status || 'available';
  if (baseStatus === 'done' || baseStatus === 'validated' || baseStatus === 'proposed')
    return baseStatus;
  if (task?.project_status === 'validated') return 'project_validated';
  if (task?.project_status === 'completed') return 'project_completed';
  if (
    baseStatus === 'on_hold' ||
    task?.project_status === 'on_hold' ||
    task?.is_before_start_date ||
    isBeforeTaskStartDate(task)
  ) {
    return 'on_hold';
  }
  return baseStatus;
}

/**
 * La tâche prend-elle des inscriptions ? Même règle que `POST /api/tasks/:id/assign` : ni
 * proposée, ni faite, ni validée, ni en attente, et son projet n'est pas clos.
 */
export function taskAcceptsEnrollment(task) {
  const status = taskEffectiveStatus(task);
  return status === 'available' || status === 'in_progress';
}
