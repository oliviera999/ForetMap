import { useEffect, useMemo, useState } from 'react';
import { IconNotebook, IconWarning } from '../../shared/icons.jsx';
import { JournalStaffFeedPanel } from '../../shared/journal/JournalStaffFeedPanel.jsx';
import { UserJournalReadModal } from '../journal/UserJournalReadModal.jsx';
import { FM_JOURNAL_UI } from '../journal/journalUi.js';
import { renderMarkdownToSafeHtml } from '../../shared/platform/markdown.js';

function previewOf(entry) {
  const body = String(entry.bodyMarkdown || entry.content || '').trim();
  const html = body
    ? renderMarkdownToSafeHtml(body.slice(0, 400), {
        allowImages: false,
        allowJournalEmbeds: false,
      })
    : '';
  return html ? (
    <div className="fm-journal-markdown" dangerouslySetInnerHTML={{ __html: html }} />
  ) : null;
}

/**
 * Panneau « Carnets des élèves » : fil d’articles récents regroupés par élève + lecture / livre.
 */
export function TeacherObservationsPanel({
  roleTerms,
  observations = [],
  obsLoading = false,
  obsError = '',
  onLoad,
  autoLoad = true,
}) {
  const [readUserId, setReadUserId] = useState(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    if (!autoLoad || !onLoad || hasLoaded) return undefined;
    setHasLoaded(true);
    onLoad();
    return undefined;
  }, [autoLoad, onLoad, hasLoaded]);

  const entries = useMemo(
    () =>
      observations.map((entry) => ({
        id: entry.id,
        subjectId: entry.userId || entry.user_id || entry.student_id || null,
        subjectLabel:
          `${entry.firstName || entry.first_name || ''} ${entry.lastName || entry.last_name || ''}`.trim() ||
          'n3beur',
        title: String(entry.title || '').trim(),
        details: [String(entry.zoneName || entry.zone_name || '').trim()],
        createdAt: entry.createdAt || entry.created_at,
        preview: previewOf(entry),
      })),
    [observations],
  );

  return (
    <JournalStaffFeedPanel
      className="plant-more teacher-observations-panel"
      open
      ui={FM_JOURNAL_UI}
      summary={
        <>
          <IconNotebook size={16} /> Carnets des {roleTerms.studentPlural} (max 100 articles)
        </>
      }
      entries={entries}
      loading={obsLoading}
      error={obsError}
      errorIcon={<IconWarning size={14} />}
      emptyText={
        hasLoaded ? 'Aucun article dans le périmètre pour le moment.' : 'Chargement des carnets…'
      }
      onRefresh={() => onLoad?.()}
      onRead={setReadUserId}
    >
      <UserJournalReadModal
        userId={readUserId}
        open={!!readUserId}
        onClose={() => setReadUserId(null)}
      />
    </JournalStaffFeedPanel>
  );
}
