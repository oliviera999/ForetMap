import { withAppBase } from '../shared/appBase.js';

/**
 * Adresses à distribuer (feuille de QR codes d'un groupe) : l'écran de connexion et la Visite
 * sans compte. Les mêmes pour tous : ni nom ni identifiant de groupe, et rien qui connecte.
 */

const VISIT_PARAM = 'visite';

/** Adresse de l'écran de connexion. */
export function loginPageUrl(origin = window.location.origin) {
  return `${origin}${withAppBase('/')}`;
}

/** Adresse qui ouvre directement la Visite sans compte (`useVisitLinkEntry`). */
export function guestVisitUrl(origin = window.location.origin) {
  return `${loginPageUrl(origin)}?${VISIT_PARAM}=1`;
}

/**
 * Retire `?visite=1` de l'adresse : une fois la Visite ouverte, « Quitter la visite » puis un
 * rechargement ramènent à l'écran de connexion, comme après le bouton « Découvrir le lieu ».
 */
export function clearVisitLinkFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete(VISIT_PARAM);
  window.history.replaceState(window.history.state, '', url);
}
