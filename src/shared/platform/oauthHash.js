/**
 * Lecture du retour de connexion Google dans le fragment de l'adresse (`#oauth=` ou
 * `#oauth_error=`, posé par `buildOAuthFrontendRedirect`, `lib/authRouteHelpers.js`).
 *
 * Ce module ne fait que **lire** : la charge reste encodée. Chaque appelant la décode
 * (`base64UrlJson.js`) et garde son propre contrat d'erreur — messages de ForêtMap, codes du
 * plan des personnels (audit shared/refacto/bugs 2026-12-20, E9).
 */

/**
 * @param {string} hash `window.location.hash` (chaîne vide, ou fragment avec son `#`).
 * @returns {{ payload: string|null, error: string|null, params: URLSearchParams } | null}
 *   `null` si le fragment ne porte pas de retour OAuth. `params` : tout le fragment, pour un
 *   détail propre à un produit (`role`, le profil vu par le serveur, joint à un refus).
 */
export function parseOauthHash(hash) {
  const params = new URLSearchParams(hash.slice(1));
  const payload = params.get('oauth');
  const error = params.get('oauth_error');
  return payload || error ? { payload, error, params } : null;
}

/**
 * Lit le retour OAuth de l'adresse courante et retire le fragment **avant tout traitement** :
 * un jeton dans la barre d'adresse se retrouve dans un signet, une capture d'écran ou un
 * partage de lien. Un fragment sans rapport avec OAuth est laissé en place.
 */
export function consumeOauthHash() {
  const result = parseOauthHash(window.location.hash);
  if (!result) return null;
  window.history.replaceState(
    {},
    document.title,
    `${window.location.pathname}${window.location.search}`,
  );
  return result;
}
