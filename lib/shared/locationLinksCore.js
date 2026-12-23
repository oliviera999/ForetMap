/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/locationLinksCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Liens documentaires d'un lieu (zone / repère, migration 261) : plafonds et politique d'URL, les
 * mêmes dans le formulaire (`src/shared/ui/LocationLinksFields.jsx`) et dans l'API
 * (`lib/locationLinks.js`), dont le refus fait foi.
 *
 * Module pur ; `lib/shared/locationLinksCore.js` est généré par `npm run sync:shared-cores`.
 */

const LINK_LABEL_MAX_LENGTH = 160;
const LINK_URL_MAX_LENGTH = 2048;
/**
 * Plafond par lieu. Ce n'est pas une contrainte technique : au-delà, la fiche cesse d'être
 * lisible sur un téléphone, et le besoin relève d'une page de ressources, pas d'un lieu.
 */
const LOCATION_LINKS_MAX = 12;

/**
 * `//exemple.org` et `/\exemple.org` sont refusés : les deux valent une origine externe
 * déguisée en chemin (les navigateurs normalisent `\` en `/`).
 * Mêmes motifs que `INTERNAL_HREF_RE` / `CONTACT_HREF_RE` dans `src/shared/platform/markdown.js`.
 */
const INTERNAL_URL_RE = /^\/(?![/\\])[^\s<>"'`]*$/;
const CONTACT_URL_RE = /^(?:mailto|tel):[^\s<>"'`]+$/i;
const EXTERNAL_URL_RE = /^https?:\/\/[^\s<>"'`]+$/i;

/**
 * @param {unknown} url
 * @returns {'external' | 'internal' | 'contact' | null} `null` = cible refusée.
 */
function classifyLocationLinkUrl(url) {
  const raw = String(url ?? '').trim();
  if (!raw) return null;
  if (EXTERNAL_URL_RE.test(raw)) return 'external';
  if (CONTACT_URL_RE.test(raw)) return 'contact';
  if (INTERNAL_URL_RE.test(raw)) return 'internal';
  return null;
}

module.exports = {
  LINK_LABEL_MAX_LENGTH,
  LINK_URL_MAX_LENGTH,
  LOCATION_LINKS_MAX,
  classifyLocationLinkUrl,
};
