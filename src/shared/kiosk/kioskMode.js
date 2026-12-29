/**
 * Mode **borne** (`?kiosque=1`) : écran du CDI, portes ouvertes, salon. Commun à G&L
 * (`src/gl/utils/glDemoMode.js`), à la Visite sans compte et au Plan.
 *
 * L'inactivité recharge la page ; tout ce qui doit s'effacer d'un visiteur à l'autre s'efface
 * au chargement, avant le premier rendu. Un navigateur rouvert repart donc lui aussi de zéro.
 */
/** Remise à zéro : 2 minutes sans geste, bornée entre 30 s et 30 min. */
export const KIOSK_IDLE_DEFAULT_SECONDS = 120;
export const KIOSK_IDLE_MIN_SECONDS = 30;
export const KIOSK_IDLE_MAX_SECONDS = 1800;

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
