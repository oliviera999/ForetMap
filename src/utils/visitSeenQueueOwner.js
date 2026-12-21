/**
 * Clé et propriétaire de la file hors ligne des « vu » de la Visite — module minimal.
 *
 * Séparé de `visitProgressClient.js` parce que l'écran de connexion charge
 * `localDataCleanup.js` (nettoyage à la déconnexion), qui n'a besoin que de la clé et du
 * prédicat d'appartenance : y importer `visitProgressClient.js` y embarquait toute la file
 * (compactage, flush), au-delà du budget `check:bundle`.
 */

export const VISIT_SEEN_QUEUE_STORAGE_KEY = 'foretmap_visit_seen_queue';

/** Propriétaire des entrées produites sans compte connecté (cookie de visite anonyme). */
export const VISIT_SEEN_ANONYMOUS_OWNER = 'anonymous';

/** Borne d'une identité de propriétaire (`userType:userId`) : au-delà, l'entrée est rejetée. */
const VISIT_SEEN_OWNER_MAX_LENGTH = 128;

/**
 * Propriétaire valide (`userType:userId` ou `anonymous`), sinon `null` (absent, trop long, ou
 * repli opaque `token:…` qui n'est pas une identité).
 * @param {unknown} owner
 * @returns {string|null}
 */
export function normalizeVisitSeenOwner(owner) {
  const value = String(owner ?? '').trim();
  if (!value || value.length > VISIT_SEEN_OWNER_MAX_LENGTH || value.startsWith('token:')) {
    return null;
  }
  return value;
}

/**
 * Le compte (identifiant brut, sans type) possède-t-il cette entrée ? Utilisé par le nettoyage
 * à la déconnexion, qui ne connaît que l'identifiant du compte qui sort.
 * @param {{ owner?: unknown }|null|undefined} item
 * @param {string|number|null|undefined} userId
 */
export function visitSeenItemBelongsToUserId(item, userId) {
  const uid = String(userId ?? '').trim();
  const owner = normalizeVisitSeenOwner(item?.owner);
  if (!uid || !owner || owner === VISIT_SEEN_ANONYMOUS_OWNER) return false;
  const sep = owner.indexOf(':');
  return sep >= 0 && owner.slice(sep + 1) === uid;
}
