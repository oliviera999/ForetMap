/**
 * Purge des charges gardées hors ligne par les plans public et e-nov.
 *
 * Module à part de `swCachePurge.js`, que les écrans de connexion de ForêtMap et de G&L
 * chargent : eux n'ont pas à porter cette liste (budget `check:bundle`).
 */
import { purgeSwCacheEntries } from './swCachePurge.js';

/**
 * Chemins d'API des plans publics/e-nov mis en cache (stale-while-revalidate). Même liste que
 * `PWA_PROFILES.plan` et `.enov` (`scripts/build-pwa.js`), comparée par `tests/build-pwa.test.js`.
 */
export const PLAN_CACHED_API_PATHS = Object.freeze([
  '/api/plan/content',
  '/api/plan/settings',
  '/api/enov/content',
  '/api/enov/settings',
]);

/**
 * Retire du cache les charges des plans publics / e-nov (laissez-passer par code).
 * Le plan des personnels ne met aucune API en cache (`PWA_PROFILES.staff`).
 * @returns {Promise<number>}
 */
export function purgeCachedPlanApi() {
  const pathSet = new Set(PLAN_CACHED_API_PATHS);
  return purgeSwCacheEntries((url) => pathSet.has(url.pathname));
}
