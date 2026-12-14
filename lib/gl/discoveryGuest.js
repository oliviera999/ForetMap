'use strict';

/**
 * Invité « de découverte » de Gnomes & Licornes : un `gl_guest` émis par
 * `POST /api/gl/auth/guest` (« Découvrir sans compte »), sans session d'équipe (tablette de
 * classe) ni projection. Son jeton se crée à volonté, sans compte : il ne doit ni ouvrir un
 * compteur de rate limit neuf, ni toucher au flux de validation d'une ressource.
 *
 * Audit « Découvrir sans compte » du 14/12/2026 (O1, O2).
 */

const GL_GUEST_USER_TYPE = 'gl_guest';

/** Vrai pour un invité de découverte (ni tablette d'équipe, ni projection). */
function isGlDiscoveryGuest(glAuth) {
  if (!glAuth || String(glAuth.userType || '').toLowerCase() !== GL_GUEST_USER_TYPE) return false;
  return !glAuth.teamSession && !glAuth.projection;
}

/**
 * Même test, sur les claims d'un JWT vérifié (rate limit : le jeton n'est pas hydraté).
 * Les claims portent `team_session` / `projection` (cf. `lib/auth/glHydration.js`).
 */
function isGlDiscoveryGuestClaims(claims) {
  if (!claims || String(claims.userType || '').toLowerCase() !== GL_GUEST_USER_TYPE) return false;
  if (String(claims.product || '').toLowerCase() !== 'gl') return false;
  const hasObject = (value) => value != null && typeof value === 'object';
  return !hasObject(claims.team_session) && !hasObject(claims.projection);
}

/**
 * Refus d'une présentation ou d'une réponse « avec contexte de ressource » sans compte : même
 * contrat que ForêtMap (`LOGIN_REQUIRED`, audit ForêtMap du 19/11/2026, P1). Le message ne dit
 * ni « token invalide » ni « expiré » : `apiGL` n'y voit pas une session finie et ne vide rien.
 */
const GL_LOGIN_REQUIRED_CODE = 'LOGIN_REQUIRED';
const GL_LOGIN_REQUIRED_BODY = Object.freeze({
  error: 'Cette question se valide avec ton compte : connecte-toi pour la passer.',
  code: GL_LOGIN_REQUIRED_CODE,
});

/** Le corps d'une réponse annonce-t-il un contexte de ressource ? */
function bodyHasResourceContext(body) {
  return body?.resourceType != null || body?.resourceRef != null;
}

module.exports = {
  isGlDiscoveryGuest,
  isGlDiscoveryGuestClaims,
  bodyHasResourceContext,
  GL_LOGIN_REQUIRED_CODE,
  GL_LOGIN_REQUIRED_BODY,
};
