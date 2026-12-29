/** Refus retenu sur l'appareil : l'invitation à installer le jeu ne revient plus. */
export const GL_INSTALL_INVITE_DISMISSED_KEY = 'gl_install_invite_dismissed_v1';

/**
 * Peut-on montrer l'invitation à installer le jeu ? Jamais sans compte (découverte, tablette
 * d'équipe, projection), jamais quand l'adresse demande une démo ou la borne, jamais tant qu'une
 * partie est en cours **ou en pause** : une pause arrive souvent en pleine séance. « Mon profil »
 * garde l'entrée permanente (`GLInstallInvite permanente`). Tant qu'on ne sait pas s'il y en a une, on se tait.
 *
 * @param {object} p
 * @param {boolean} p.sansCompte session invitée, d'équipe ou de projection
 * @param {boolean} p.demoDemandee `?demo=` ou `?kiosque=1` dans l'adresse
 * @param {boolean} p.profilCharge le profil dit quelle partie est celle de l'élève
 * @param {number|null} p.activeGameId
 * @param {object|null} p.game partie affichée (`gameState.game`)
 */
export function installInviteAllowed({
  sansCompte,
  demoDemandee,
  profilCharge,
  activeGameId,
  game,
}) {
  if (sansCompte || demoDemandee || !profilCharge) return false;
  if (activeGameId && !game) return false;
  return !['live', 'paused'].includes(String(game?.status || ''));
}
