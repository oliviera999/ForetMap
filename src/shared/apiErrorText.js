/**
 * Identifiant de requête dans un message d'erreur (« … [requête 4f2a-…] »), posé par
 * `buildApiHttpErrorMessage` (`apiTransport.js`, à côté). Il sert au diagnostic, pas à la
 * lecture : ForêtMap et les plans le retirent du message et le gardent sur l'erreur ; G&L fait de
 * même pour un élève, et la console du prof le montre en petit, à part de la phrase.
 */
const SUFFIXE_REQUETE = /\s*\[requête ([^\]]+)\]\s*$/;

/**
 * @param {unknown} message
 * @returns {{ texte: string, requete: string | null }}
 */
export function separerIdRequete(message) {
  const brut = String(message ?? '');
  const trouve = SUFFIXE_REQUETE.exec(brut);
  if (!trouve) return { texte: brut, requete: null };
  return { texte: brut.slice(0, trouve.index), requete: trouve[1].trim() || null };
}

/** Le message sans son identifiant de requête (texte dit à un élève, à une équipe). */
export function sansIdRequete(message) {
  return separerIdRequete(message).texte;
}

/**
 * Erreur HTTP dont le message se lit tel quel : l'identifiant passe dans `requestId`. Une panne
 * du serveur (5xx, la seule que ses journaux détaillent) le laisse aussi dans la console du
 * navigateur, où le support le retrouve.
 * @param {{ errMsg: string, reqId?: string, status: number, body?: object }} ctx
 * @returns {Error & { status: number, body?: object, requestId?: string }}
 */
export function erreurHttpLisible({ errMsg, reqId = '', status, body }) {
  const err = new Error(sansIdRequete(errMsg));
  err.status = status;
  err.body = body;
  if (reqId) {
    err.requestId = reqId;
    if (status >= 500) console.warn(`Erreur ${status} du serveur [requête ${reqId}]`);
  }
  return err;
}
