import { getGlSession } from './apiGL.js';

/** Brouillons de « Mon journal » : clé à part, la déconnexion en a besoin sans charger la file. */
export const GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY = 'gl_player_journal_draft_queue';

/** Joueur connecté ; chaîne vide pour une équipe, une projection, un invité ou un prof. */
export function connectedPlayerId() {
  const auth = getGlSession()?.auth;
  return auth?.userType === 'gl_player' && auth.userId != null ? String(auth.userId) : '';
}
