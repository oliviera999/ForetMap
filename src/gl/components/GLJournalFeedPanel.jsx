import { useCallback, useMemo, useState } from 'react';
import { JournalStaffFeedPanel } from '../../shared/journal/JournalStaffFeedPanel.jsx';
import { useLatestRequest } from '../../shared/hooks/useLatestRequest.js';
import { playerJournalAdapter } from '../services/playerJournalAdapter.js';
import { journalPlayerLabel } from '../utils/glJournalPlayerLabel.js';
import { GL_JOURNAL_UI } from './journalUi.js';
import { GLField } from './ui/GLField.jsx';
import { GLSelect } from './ui/GLSelect.jsx';
import '../../shared/styles/journal-staff-feed.css';
import '../styles/gl-stats-journal.css';

/** Extrait du texte ; un article d'images seules le dit. */
function previewOf(article) {
  if (article.excerpt) return article.excerpt;
  const n = article.assetCount;
  return n > 0 ? `Sans texte · ${n} illustration${n > 1 ? 's' : ''}` : 'Sans texte';
}

/**
 * Derniers articles des journaux que le prof peut lire (le serveur borne aux classes de son
 * périmètre). Fermé à l'arrivée et chargé à l'ouverture : les textes des élèves ne s'affichent
 * pas d'eux-mêmes sur un écran partagé.
 */
export function GLJournalFeedPanel({ onRead }) {
  const latest = useLatestRequest();
  const [classId, setClassId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (nextClassId) => {
      const isCurrent = latest();
      setLoading(true);
      setError('');
      try {
        const payload = await playerJournalAdapter.fetchFeed(
          nextClassId ? `class_id=${encodeURIComponent(nextClassId)}` : '',
        );
        if (isCurrent()) setData(payload);
      } catch (err) {
        if (isCurrent()) setError(err.message || 'Lecture impossible');
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [latest],
  );

  const classes = Array.isArray(data?.classes) ? data.classes : [];
  const entries = useMemo(
    () =>
      (Array.isArray(data?.articles) ? data.articles : []).map((article) => ({
        id: article.id,
        subjectId: article.playerId,
        subjectLabel: journalPlayerLabel(article, article.playerId),
        title: article.title,
        details: [article.className],
        createdAt: article.createdAt,
        preview: previewOf(article),
      })),
    [data],
  );

  return (
    <JournalStaffFeedPanel
      className="gl-stats-journal-feed"
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !loading) load(classId);
      }}
      ui={GL_JOURNAL_UI}
      summary="Derniers articles des journaux (100 au plus)"
      entries={entries}
      loading={loading}
      error={error}
      emptyText={
        data && classes.length === 0
          ? 'Tu lis les journaux des classes que tu as créées ou qui sont reliées à tes groupes. Aucune pour le moment.'
          : 'Aucun article pour le moment.'
      }
      onRefresh={() => load(classId)}
      onRead={onRead}
      filter={
        classes.length > 1 ? (
          <GLField label="Classe des journaux">
            <GLSelect
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                load(e.target.value);
              }}
            >
              <option value="">Toutes mes classes</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </GLSelect>
          </GLField>
        ) : null
      }
    />
  );
}
