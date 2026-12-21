/**
 * Identité du compte de la session ForetMap stockée, pour les états mémorisés **par compte**
 * sur un appareil partagé (tablettes de classe : décision du mainteneur, l'état suit le compte,
 * pas l'appareil).
 *
 * Duplication à résorber : `usePlaceMessagesInbox.js` (PR « stockage par compte sur tablette
 * partagée ») porte sa propre copie de `currentSessionAccountKey` et du même abonnement ; à
 * fusionner ici une fois les deux lots sur `main`.
 */

import { SESSION_STORAGE_KEY, getStoredSessionAccountKey } from '../services/api';

/** Évènement diffusé par `services/api.js` à chaque connexion, déconnexion ou changement de compte. */
export const SESSION_CHANGED_EVENT = 'foretmap_session_changed';

/**
 * `userType:userId` du compte connecté, chaîne vide sans compte. Le repli opaque `token:…` de
 * `sessionAccountKeyFromRaw` n'est pas une identité stable (il change à chaque renouvellement
 * de jeton et recopierait un secret) : il est rendu comme « inconnu » via `null`.
 * @returns {string|null} `''` sans session, `null` si l'identité est illisible
 */
export function currentSessionAccountKey() {
  let key = '';
  try {
    key = String(getStoredSessionAccountKey() || '');
  } catch (_) {
    key = '';
  }
  return key.startsWith('token:') ? null : key;
}

/**
 * Prévient `onChange` quand la session change dans cet onglet (`foretmap_session_changed`) ou
 * dans un autre (`storage` sur la clé de session). Renvoie la fonction de désabonnement.
 * @param {() => void} onChange
 * @returns {() => void}
 */
export function subscribeSessionAccountChanges(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') return () => {};
  const onStorage = (event) => {
    if (event?.key == null || event.key === SESSION_STORAGE_KEY) onChange();
  };
  window.addEventListener(SESSION_CHANGED_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SESSION_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}
