/**
 * Mode borne de la Visite sans compte (`?kiosque=1`) : ce qu'un visiteur laisse sur l'appareil,
 * effacé avant le suivant. Rien d'un compte n'est touché : ni session, ni textes en attente
 * d'envoi, ni « vu » hors ligne d'un élève. Rien n'est supprimé en base.
 */
import {
  safeLocalStorageReadJson,
  safeLocalStorageRemoveItem,
  safeLocalStorageWriteJson,
  safeSessionStorageRemoveItem,
} from '../shared/platform/browserStorage.js';
import { retirerClesLocales } from '../shared/kiosk/kioskReset.js';
import { MAP_TEXT_SIZE_STORAGE_KEY } from '../shared/typographyTokens.js';
import { GUEST_VISIT_MASCOT_CONFIRMED_KEY } from '../constants/app-runtime';
import { LAST_VIEWED_MAP_STORAGE_KEY } from './lastViewedMap.js';
import { EMBED_CONSENT_STORAGE_KEY } from './embedConsent.js';
import { VISIT_SEEN_ANONYMOUS_OWNER, VISIT_SEEN_QUEUE_STORAGE_KEY } from './visitSeenQueueOwner.js';

/** Clés écrites par la Visite (les littéraux sont ceux de `visit-views.jsx`, `useHelp.js`…). */
export const BORNE_VISITE_KEYS = Object.freeze([
  LAST_VIEWED_MAP_STORAGE_KEY,
  MAP_TEXT_SIZE_STORAGE_KEY,
  GUEST_VISIT_MASCOT_CONFIRMED_KEY,
  'foretmap_visit_mascot_id',
  'foretmap_visit_immersion',
  'foretmap_visit_comfortable_reading',
  'visit:heading-up',
  'visit:scale-compass',
  'foretmap_help_seen',
]);

/** Clés portant l'identifiant d'une carte : position du guide, parcours quitté. */
export const BORNE_VISITE_PREFIXES = Object.freeze([
  'foretmap_visit_mascot_pct_v1:',
  'foretmap:visit:route-resume:',
]);

/** Efface de l'appareil les traces du visiteur précédent. */
export function effacerTracesVisite() {
  for (const cle of BORNE_VISITE_KEYS) safeLocalStorageRemoveItem(cle);
  retirerClesLocales(BORNE_VISITE_PREFIXES);
  safeSessionStorageRemoveItem(EMBED_CONSENT_STORAGE_KEY);
  // File des « vu » hors ligne : seulement ceux du visiteur sans compte.
  const file = safeLocalStorageReadJson(VISIT_SEEN_QUEUE_STORAGE_KEY, null);
  if (!Array.isArray(file)) return;
  const gardes = file.filter((item) => item?.owner !== VISIT_SEEN_ANONYMOUS_OWNER);
  if (gardes.length === 0) safeLocalStorageRemoveItem(VISIT_SEEN_QUEUE_STORAGE_KEY);
  else if (gardes.length !== file.length) {
    safeLocalStorageWriteJson(VISIT_SEEN_QUEUE_STORAGE_KEY, gardes);
  }
}
