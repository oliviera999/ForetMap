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

/**
 * Nombre de jours (entier) entre AUJOURD'HUI et une échéance, dans le fuseau de
 * l'utilisateur : 0 = aujourd'hui, 1 = demain, -1 = un jour de retard.
 *
 * Comparaison de dates NUES, minuit local à minuit local. La version précédente
 * soustrayait deux instants (`new Date('2026-09-02') - new Date()`) : une date nue est
 * parsée à minuit **UTC**, si bien qu'à l'est de Greenwich une tâche due le jour même
 * s'affichait « Demain » entre minuit et le décalage horaire (2 h l'été à Paris).
 * `Math.round` plutôt qu'un quotient brut : les jours de changement d'heure durent
 * 23 ou 25 h et fausseraient une division sèche.
 */
export function daysUntil(date) {
  if (!date) return null;
  const iso = normalizeDateOnly(date);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}
