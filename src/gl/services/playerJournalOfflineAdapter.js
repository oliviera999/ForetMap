import { GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY, connectedPlayerId } from './joueurConnecte.js';
import { playerJournalAdapter } from './playerJournalAdapter.js';
import { createJournalDraftQueue } from '../../shared/journal/journalDraftQueue.js';
import { createOfflineJournalAdapter } from '../../shared/journal/offlineJournalAdapter.js';

/**
 * Brouillons de « Mon journal » écrits sans réseau, propres au joueur. Le monde connu au moment
 * d'écrire part avec le texte ; le serveur le vérifie (`lib/glPlayerJournal.js`). Monde inconnu
 * (partie pas encore chargée) : rien n'est envoyé, et le serveur décide seul.
 */
export const playerJournalDraftQueue = createJournalDraftQueue({
  storageKey: GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY,
  normalizeFields: (raw) =>
    raw.chapterId === undefined
      ? {}
      : {
          chapterId: Number(raw.chapterId) || null,
          chapterTitle: raw.chapterTitle ? String(raw.chapterTitle).slice(0, 180) : null,
          chapterPlateau: Number(raw.chapterPlateau) || null,
        },
  requestFields: ['chapterId'],
});

/** Le serveur n'a pas pu être joint (`apiGL`) : panne de transport ou délai dépassé. */
const isNetworkFailure = (err) => !!(err?.network || err?.offline || err?.timeout);

/**
 * Le monde où se trouve la caravane, d'après l'état de la partie : `{}` tant qu'il est inconnu.
 * @param {object|null|undefined} game `gameState.game`
 */
export function mondeDeLaPartie(game) {
  if (!game) return {};
  const enCours = game.status === 'live' || game.status === 'paused';
  return {
    chapterId: enCours ? Number(game.chapter_id) || null : null,
    chapterTitle: enCours ? game.chapter_title || null : null,
    chapterPlateau: enCours ? Number(game.chapter_plateau_number) || null : null,
  };
}

/**
 * « Mon journal » tolérant l'absence de réseau (mécanique partagée avec ForêtMap).
 * @param {object} options
 * @param {() => object|null} options.getGame partie affichée, lue à l'ouverture d'un article
 * @param {(offline: boolean) => void} [options.onOfflineChange]
 */
export const createPlayerJournalOfflineAdapter = ({ getGame, onOfflineChange }) =>
  createOfflineJournalAdapter({
    base: playerJournalAdapter,
    queue: playerJournalDraftQueue,
    getOwnerId: connectedPlayerId,
    isNetworkFailure,
    newArticleFields: () => mondeDeLaPartie(getGame()),
    onOfflineChange,
  });
