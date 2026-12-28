/**
 * « Cet article compte pour ton badge » : le serveur joint `badgeProgress` à l'enregistrement où
 * un article du carnet devient assez long (`lib/rewards/journalArticles.js`). L'adaptateur du
 * carnet le signale par cet évènement, pour que ni l'éditeur ni le fil n'aient à le connaître.
 */
export const JOURNAL_BADGE_EVENT = 'foretmap_journal_badge';

/** Transmet la réponse telle quelle, après avoir signalé l'avancée du badge s'il y en a une. */
export function announceJournalBadge(response) {
  const progress = response?.badgeProgress;
  if (progress && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(JOURNAL_BADGE_EVENT, {
        detail: { ...progress, articleId: response.article?.id },
      }),
    );
  }
  return response;
}
