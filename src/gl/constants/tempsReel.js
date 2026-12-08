/**
 * Temps réel de Gnomes & Licornes (audit G&L du 02/12/2026, A26).
 *
 * Quand le serveur sort un écran de la salle de sa partie (ou de sa classe) — élève retiré de son
 * équipe, droit perdu à la revérification périodique —, l'écran ne reçoit plus rien et le
 * client réessaie seul (15 s, 30 s, puis 60 s au plus). Cette phrase le dit, une seule pour tous
 * les écrans (tablette, compte d'élève, poste du prof, projection, Marché, sort), affichée par
 * l'état d'erreur existant de chacun ; elle s'efface au retour dans la salle, quand l'écran se
 * relit. Ni « tu » ni « vous » : elle parle de l'écran, lu par un élève comme par le prof ; « le
 * voyage », jamais « la partie » (mots du voyage, garde-fou 13). Une tablette dont la session est
 * close (401) ne l'affiche pas : elle part sur l'écran de fin existant.
 */
export const GL_TEMPS_REEL_REFUSE =
  'Cet écran ne reçoit plus le voyage pour l’instant. Il réessaie tout seul.';

/**
 * Efface le message du temps réel s'il est encore affiché (retour en salle), sans toucher à une
 * autre erreur posée entre-temps.
 * @param {string} courant
 * @returns {string}
 */
export function effacerRefusTempsReel(courant) {
  return courant === GL_TEMPS_REEL_REFUSE ? '' : courant;
}
