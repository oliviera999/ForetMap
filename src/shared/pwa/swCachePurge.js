/**
 * Purge des copies gardées par le service worker (Cache API), commune aux produits.
 *
 * Promue de `src/utils/localDataCleanup.js` (ForêtMap) quand le service worker a été activé
 * pour Gnomes & Licornes et les plans (audit du 20/12/2026, B3) : la déconnexion G&L doit
 * retirer les mêmes copies que celle de ForêtMap, sans importer un module ForêtMap.
 * `localDataCleanup.js` réexporte ces fonctions : son contrat ne change pas.
 *
 * Toutes les fonctions sont « meilleur effort » : elles ne rejettent jamais, et renvoient le
 * nombre d'entrées retirées (0 sans Cache API, en navigation privée stricte par exemple).
 */

/**
 * Paramètre que le service worker ajoute à la clé d'une réponse lue avec un jeton
 * (`cacheKeyFor`, src/shared/pwa/swTemplate.js) : la copie appartient à un compte.
 */
export const SW_ACCOUNT_PARTITION_PARAM = '__fm_sw_user';

/** Photos et fichiers déposés par les utilisateurs (`/uploads/…`) gardés par le service worker. */
const USER_MEDIA_PATH_RE = /\/uploads\//;

/**
 * Retire de tous les caches du service worker les entrées dont l'URL vérifie `matches`.
 * @param {(url: URL) => boolean} matches
 * @returns {Promise<number>} nombre d'entrées retirées
 */
export async function purgeSwCacheEntries(matches) {
  try {
    if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return 0;
    let removed = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        let url;
        try {
          url = new URL(request.url);
        } catch {
          continue;
        }
        if (!matches(url)) continue;
        if (await cache.delete(request)) removed += 1;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Retire du cache du service worker les photos déposées par les utilisateurs. Les bundles,
 * icônes et polices restent (rien de personnel).
 * @returns {Promise<number>} nombre d'entrées retirées
 */
export function purgeCachedUserMedia() {
  return purgeSwCacheEntries((url) => USER_MEDIA_PATH_RE.test(url.pathname));
}

/**
 * Retire du cache du service worker les réponses d'API propres à un compte (`__fm_sw_user`).
 * À appeler à **chaque** déconnexion : ces copies portent des données de compte, pas des
 * préférences.
 * @returns {Promise<number>} nombre d'entrées retirées
 */
export function purgeCachedAuthenticatedApi() {
  return purgeSwCacheEntries((url) => url.searchParams.has(SW_ACCOUNT_PARTITION_PARAM));
}
