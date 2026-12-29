/**
 * Mode borne : ce qui sert une fois la borne demandée. À part de `kioskMode.js`, que l'écran de
 * connexion lit à chaque ouverture.
 */
import {
  safeLocalStorageRemoveItem,
  safeSessionStorageGetItem,
  safeSessionStorageSetItem,
} from '../platform/browserStorage.js';

/** Adresse d'accueil de la borne, retenue pour l'onglet. */
const KIOSK_HOME_STORAGE_KEY = 'foretmap_borne_accueil';

/**
 * Remet l'adresse d'accueil de la borne après un rechargement : le visiteur a pu ouvrir un lieu
 * ou changer de plan (`?lieu=`, `?map_id=`). Une adresse ouverte à la main devient l'accueil.
 * @param {{ sansParametres?: string[], typeDeNavigation?: string }} [options] paramètres à ne
 *   pas retenir (code d'accès) ; type de navigation (lu du navigateur par défaut)
 */
export function restaurerAccueilBorne({ sansParametres = [], typeDeNavigation } = {}) {
  const type =
    typeDeNavigation ?? window.performance?.getEntriesByType?.('navigation')?.[0]?.type ?? '';
  const { pathname, search } = window.location;
  const accueil = String(safeSessionStorageGetItem(KIOSK_HOME_STORAGE_KEY, '') || '');
  if (type === 'reload' && accueil.split('?')[0] === pathname) {
    if (accueil !== `${pathname}${search}`) {
      window.history.replaceState(window.history.state, '', accueil);
    }
    return;
  }
  const params = new URLSearchParams(search);
  for (const nom of sansParametres) params.delete(nom);
  safeSessionStorageSetItem(KIOSK_HOME_STORAGE_KEY, `${pathname}?${params.toString()}`);
}

/** Retire du stockage local les clés qui commencent par l'un de ces préfixes. */
export function retirerClesLocales(prefixes) {
  let cles = [];
  try {
    cles = Object.keys(window.localStorage);
  } catch {
    return;
  }
  for (const cle of cles) {
    if (prefixes.some((prefixe) => cle.startsWith(prefixe))) safeLocalStorageRemoveItem(cle);
  }
}
