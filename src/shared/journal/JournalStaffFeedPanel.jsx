import { useMemo } from 'react';
import { Button } from '../ui/Button.jsx';
import { formatDateTime } from '../utils/formatDateTime.js';

/**
 * Vue d'ensemble du professeur : derniers articles, un bloc par élève (son article le plus récent)
 * et l'accès à la lecture. Présentation commune ForêtMap / G&L ; le produit charge les articles,
 * les nomme et ouvre sa fenêtre de lecture.
 *
 * @param {object} props
 * @param {object} props.ui habillage produit (`FM_JOURNAL_UI` / `GL_JOURNAL_UI`)
 * @param {import('react').ReactNode} props.summary titre du volet
 * @param {Array<{ id: string|number, subjectId: string|number|null, subjectLabel: string,
 *   title?: string, details?: string[], createdAt?: string, preview?: import('react').ReactNode }>} props.entries
 *   articles, du plus récent au plus ancien ; sans `subjectId`, pas de lecture proposée
 * @param {boolean} props.loading
 * @param {string} props.error
 * @param {string} props.emptyText
 * @param {() => void} props.onRefresh
 * @param {(subjectId: string|number) => void} props.onRead
 * @param {import('react').ReactNode} [props.filter]
 * @param {import('react').ReactNode} [props.errorIcon]
 * @param {import('react').ReactNode} [props.children] fenêtre de lecture du produit
 * @param {object} [props.detailsProps] attributs du `<details>` (`open`, `onToggle`, `className`)
 */
export function JournalStaffFeedPanel({
  ui,
  summary,
  entries,
  loading,
  error,
  emptyText,
  onRefresh,
  onRead,
  filter = null,
  errorIcon = null,
  children = null,
  ...detailsProps
}) {
  const Btn = ui.Button || Button;
  const btnProps = { type: 'button', variant: 'secondary', ...(ui.buttonProps || {}) };
  const groups = useMemo(() => {
    const bySubject = new Map();
    for (const entry of entries) {
      const key = entry.subjectId ?? `row-${entry.id}`;
      const group = bySubject.get(key);
      if (group) group.count += 1;
      else bySubject.set(key, { key, latest: entry, count: 1 });
    }
    return [...bySubject.values()];
  }, [entries]);

  return (
    <details {...detailsProps}>
      <summary>{summary}</summary>
      <div className="journal-staff-feed__actions">
        {filter}
        <Btn {...btnProps} onClick={onRefresh} disabled={loading}>
          {loading ? 'Chargement…' : ui.words.refreshAll}
        </Btn>
      </div>
      {error ? (
        <div className={ui.errorClassName || ''} role="alert">
          {errorIcon} {error}
        </div>
      ) : null}
      {!error && !loading && groups.length === 0 ? (
        <p className={ui.hintClassName || ''}>{emptyText}</p>
      ) : null}
      {groups.map(({ key, latest, count }) => (
        <div key={key} className="journal-staff-feed__group">
          <div className="journal-staff-feed__head">
            <strong>{latest.subjectLabel}</strong>
            {[
              latest.title,
              ...(latest.details || []),
              formatDateTime(latest.createdAt),
              count > 1 ? `${count} articles` : '',
            ]
              .filter(Boolean)
              .map((part) => ` · ${part}`)
              .join('')}
          </div>
          <div className="journal-staff-feed__preview">{latest.preview || '—'}</div>
          {latest.subjectId != null ? (
            <Btn
              {...btnProps}
              onClick={() => onRead(latest.subjectId)}
              aria-label={`${ui.words.read} : ${latest.subjectLabel}`}
            >
              {ui.words.read}
            </Btn>
          ) : null}
        </div>
      ))}
      {children}
    </details>
  );
}
