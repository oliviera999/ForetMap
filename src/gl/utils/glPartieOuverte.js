/**
 * La partie que le prof a ouverte, gardée le temps de l'onglet du navigateur (`sessionStorage`) :
 * un rechargement la rouvre au lieu de ramener à la liste. Elle est notée **avec son compte**
 * (`userType:userId`) : un autre compte sur le même poste ne la lit jamais, et une déconnexion
 * l'oublie.
 */
import { glNotificationAccountKey } from '../hooks/useGLNotificationCenter.js';

export const CLE_PARTIE_OUVERTE = 'gl.console.partieOuverte';

/** Identité du compte, `null` sans compte (ou pour un invité). */
export const compteDeLaPartie = glNotificationAccountKey;

/** Partie notée pour ce compte, ou `null`. */
export function lirePartieOuverte(compte) {
  if (!compte) return null;
  try {
    const note = JSON.parse(window.sessionStorage.getItem(CLE_PARTIE_OUVERTE) || 'null');
    const id = Number(note?.gameId);
    return note?.compte === compte && Number.isInteger(id) && id > 0 ? id : null;
  } catch (_) {
    return null;
  }
}

/** Note la partie ouverte ; sans compte ou sans partie, oublie. */
export function noterPartieOuverte(compte, gameId) {
  try {
    if (!compte || !gameId) window.sessionStorage.removeItem(CLE_PARTIE_OUVERTE);
    else {
      window.sessionStorage.setItem(
        CLE_PARTIE_OUVERTE,
        JSON.stringify({ compte, gameId: Number(gameId) }),
      );
    }
  } catch (_) {
    /* stockage indisponible (navigation privée) : la partie vaut pour ce chargement */
  }
}

export function oublierPartieOuverte() {
  noterPartieOuverte(null, null);
}
