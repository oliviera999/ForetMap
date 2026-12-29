/**
 * Sabliers : durées proposées et affichage. À part du calcul (`glSablierCore.js`), dont les écrans
 * du jeu n'ont pas besoin : leur temps restant vient du serveur.
 */

/** Durées proposées d'un clic, en minutes. */
export const SABLIER_DUREES_MINUTES = Object.freeze([1, 2, 3, 5, 8, 10]);
export const SABLIER_SECONDES_MIN = 10;
export const SABLIER_SECONDES_MAX = 3600;

/** « 3:00 », « 0:07 » : minutes et secondes sur deux chiffres. */
export function formatSablier(secondes) {
  const total = Math.max(0, Math.round(Number(secondes) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
