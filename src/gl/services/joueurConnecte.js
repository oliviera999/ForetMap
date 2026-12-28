import { getGlSession } from './apiGL.js';

/** Brouillons de « Mon journal » : clé à part, la déconnexion en a besoin sans charger la file. */
export const GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY = 'gl_player_journal_draft_queue';

/**
 * Joueur connecté ; chaîne vide pour une équipe, une projection, un invité ou un prof, y compris
 * un prof qui a pris le contrôle du compte : rien n'est gardé sur son appareil au nom de l'élève.
 */
export function connectedPlayerId() {
  const auth = getGlSession()?.auth;
  if (auth?.userType !== 'gl_player' || auth.impersonating || auth.userId == null) return '';
  return String(auth.userId);
}
