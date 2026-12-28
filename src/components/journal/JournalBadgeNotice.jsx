import { useEffect, useState } from 'react';
import { JOURNAL_BADGE_EVENT } from '../../services/journalBadgeEvents.js';

/** Articles déjà signalés depuis l'ouverture de la page : un texte retouché ne le redit pas. */
const announcedArticles = new Set();

/**
 * Message discret du carnet : « Cet article compte pour ton badge Plume verte (2 sur 5). »
 * La zone est toujours présente (vide) pour que les lecteurs d'écran annoncent son contenu.
 * Palier atteint : rien ici, la célébration s'en charge (`RewardsCelebrationHost`).
 */
export function JournalBadgeNotice() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const onProgress = ({ detail }) => {
      if (detail.tierReached || !detail.nextThreshold) return;
      if (announcedArticles.has(detail.articleId)) return;
      announcedArticles.add(detail.articleId);
      setMessage(
        `Cet article compte pour ton badge ${detail.title} (${detail.value} sur ${detail.nextThreshold}).`,
      );
    };
    window.addEventListener(JOURNAL_BADGE_EVENT, onProgress);
    return () => window.removeEventListener(JOURNAL_BADGE_EVENT, onProgress);
  }, []);
  return (
    <p className="hint fm-journal__badge-notice" role="status" aria-live="polite">
      {message}
    </p>
  );
}
