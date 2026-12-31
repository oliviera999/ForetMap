/**
 * Lot J (audit du 03/12/2026) — ce que le serveur a compté quand le prof a posé une équipe sur
 * le camp d'une partie « Tenir » (`summary` de `…/events`, `present-arrival`, `apply-effects`).
 * Écran du prof seulement.
 */
export function texteArriveeCamp(summary, nomEquipe = 'L’équipe') {
  if (!summary) return '';
  if (summary.camp && summary.premiereArrivee) {
    return `${nomEquipe} arrive au camp la première : l’Avant-garde est à elle.`;
  }
  if (summary.camp) return `${nomEquipe} arrive au camp.`;
  if (summary.dejaArrivee) {
    return `L’arrivée de ${nomEquipe} était déjà comptée : l’équipe est seulement déplacée.`;
  }
  return `${nomEquipe} n’arrive pas au camp : aucune arrivée n’est comptée.`;
}

/** Lot J : la question posée au prof, et son aide (l'effet d'un oui). */
export const QUESTION_ARRIVEE_CAMP = 'Compter comme arrivée au camp ?';
export const AIDE_ARRIVEE_CAMP =
  'Oui : l’équipe arrive au camp — l’Avant-garde si elle est la première, et « un seul dé » est effacé. La case du camp ne se joue pas. Non : simple correction de position.';
