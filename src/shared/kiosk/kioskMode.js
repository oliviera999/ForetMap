/**
 * Mode **borne** (`?kiosque=1`) : écran du CDI, portes ouvertes, salon. Commun à G&L
 * (`src/gl/utils/glDemoMode.js`), à la Visite sans compte et au Plan.
 *
 * L'inactivité recharge la page ; tout ce qui doit s'effacer d'un visiteur à l'autre s'efface
 * au chargement, avant le premier rendu. Un navigateur rouvert repart donc lui aussi de zéro.
 */
import {
  safeLocalStorageRemoveItem,
  safeSessionStorageGetItem,
  safeSessionStorageSetItem,
} from '../platform/browserStorage.js';

/** Remise à zéro : 2 minutes sans geste, bornée entre 30 s et 30 min. */
export const KIOSK_IDLE_DEFAULT_SECONDS = 120;
export const KIOSK_IDLE_MIN_SECONDS = 30;
export const KIOSK_IDLE_MAX_SECONDS = 1800;

/** Adresse d'accueil de la borne, retenue pour l'onglet. */
const KIOSK_HOME_STORAGE_KEY = 'foretmap_borne_accueil';

const TRUE_VALUES = new Set(['1', 'true', 'oui', 'yes', 'on']);

function isTrue(value) {
  return value != null && TRUE_VALUES.has(String(value).trim().toLowerCase());
}

/**
 * @param {string} search `window.location.search`
 * @returns {{ kiosk: boolean, idleSeconds: number }}
 */
export function readKioskModeFromSearch(search = '') {
  const params = new URLSearchParams(String(search || ''));
  const rawText = String(params.get('inactivite') || '').trim();
  const raw = rawText ? Number(rawText) : NaN;
  return {
    kiosk: isTrue(params.get('kiosque')) || isTrue(params.get('kiosk')),
    idleSeconds: Number.isFinite(raw)
      ? Math.min(KIOSK_IDLE_MAX_SECONDS, Math.max(KIOSK_IDLE_MIN_SECONDS, Math.round(raw)))
      : KIOSK_IDLE_DEFAULT_SECONDS,
  };
}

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

/**
 * Borne : retient un lien qui ferait quitter l'écran (nouvel onglet, autre page). La remise à
 * zéro ne concerne que cet onglet : une borne partie sur Wikipédia y restait (audit G&L du
 * 28/12/2026, D5). À poser en capture, pour atteindre aussi les fenêtres rendues par un portail.
 * @param {{ target: EventTarget, preventDefault: () => void }} event
 * @param {{ memeRecherche?: boolean }} [options] retenir aussi un lien vers la même page avec
 *   d'autres paramètres : il perdrait `?kiosque=1`
 */
export function retenirLienDeSortie(event, { memeRecherche = false } = {}) {
  const lien = event?.target?.closest?.('a[href]');
  if (!lien) return;
  const ici = window.location;
  const memePage =
    lien.target !== '_blank' &&
    lien.origin === ici.origin &&
    lien.pathname === ici.pathname &&
    (!memeRecherche || lien.search === ici.search);
  if (!memePage) event.preventDefault();
}
