'use strict';

/**
 * Cache mémoire à clé, invalidé par la **version d'écriture globale** (lot 4 du plan de
 * convergence — généralisation de `lib/visitContentCache.js`, qui en devient la façade).
 *
 * Usage : les agrégats publics coûteux et éditoriaux (`GET /api/visit/content`,
 * `GET /api/plan/content`) — plusieurs requêtes SQL par affichage, contenu qui change
 * quelques fois par mois. Invalidation : `writeVersion()` (`getDataWriteVersion()` de
 * `database.js`, incrémentée par tout INSERT/UPDATE/DELETE passé par les helpers), donc
 * toute écriture périme le cache instantanément, sans hook par route. Le TTL n'est qu'un
 * garde-fou pour les écritures que le compteur ne voit pas (scripts CLI, SQL direct).
 *
 * Course corrigée (audit du 20/12/2026, B5 / E1-E6) : `set` relevait la version **au moment
 * du stockage**, après les `await` de la construction de la charge utile ; une écriture
 * validée pendant ce temps faisait cacher un contenu antérieur sous la nouvelle version.
 * Les appelants passent désormais par `lookup(key)` (version relevée **avant** la lecture,
 * rendue au `store()` du jeton) ou `getOrLoad(key, loader)`, et une charge utile n'est
 * stockée que si la version n'a pas bougé depuis. `database.js` incrémentant la version
 * après l'écriture (après `commit()` en transaction), une lecture commencée avant une
 * écriture ne peut plus être servie après elle. Même garantie et même limite
 * (compteurs par processus) que `lib/shared/versionedLookupCache.js`.
 */

/** Garde-fou pour les écritures hors process, que la version globale ne voit pas. */
const DEFAULT_TTL_MS = 30000;
/** Peu de clés en pratique ; borne dure pour ne jamais laisser le cache enfler. */
const DEFAULT_MAX_ENTRIES = 8;

/**
 * @param {object} options
 * @param {() => number} options.writeVersion Version d'écriture globale (invalidation).
 * @param {() => number} [options.now] Horloge (tests).
 * @param {number} [options.ttlMs]
 * @param {number} [options.maxEntries]
 * @param {string} [options.name] Nom (messages d'erreur).
 */
function createWriteVersionCache({
  writeVersion,
  now = () => Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
  name = 'createWriteVersionCache',
} = {}) {
  if (typeof writeVersion !== 'function') {
    throw new TypeError(`${name} : writeVersion (fonction) est requis`);
  }
  const entries = new Map();

  function readFresh(k) {
    const hit = entries.get(k);
    if (!hit) return null;
    if (hit.writes !== writeVersion() || now() - hit.storedAt >= ttlMs) {
      entries.delete(k);
      return null;
    }
    return hit.payload;
  }

  /** Stocke si aucune écriture n'a eu lieu depuis `versionAtRead`. @returns {boolean} */
  function storeAt(k, payload, versionAtRead, readAt) {
    if (!k) return false;
    // Écriture passée pendant la lecture : la charge utile lui est peut-être antérieure.
    if (versionAtRead !== writeVersion()) return false;
    // Purge globale plutôt qu'une politique d'éviction : le nombre de clés est petit
    // et une purge coûte moins qu'un suivi d'usage.
    if (!entries.has(k) && entries.size >= maxEntries) entries.clear();
    entries.set(k, { writes: versionAtRead, storedAt: readAt, payload });
    return true;
  }

  /**
   * Lecture en deux temps, pour une charge utile construite par des `await` :
   * `const slot = cache.lookup(key); if (slot.value) …; slot.store(await build());`.
   * La version est relevée ICI, avant la construction.
   * @returns {{ value: unknown|null, store: (payload: unknown) => boolean }}
   */
  function lookup(key) {
    const k = String(key || '');
    const versionAtRead = writeVersion();
    const readAt = now();
    return {
      value: readFresh(k),
      store: (payload) => storeAt(k, payload, versionAtRead, readAt),
    };
  }

  return {
    lookup,
    /** @returns {unknown|null} Charge utile encore valable, ou `null`. */
    get(key) {
      return readFresh(String(key || ''));
    },
    /** Charge utile en cache, sinon `await loader()` stockée si la version n'a pas bougé. */
    async getOrLoad(key, loader) {
      const slot = lookup(key);
      if (slot.value) return slot.value;
      const payload = await loader();
      slot.store(payload);
      return payload;
    },
    /**
     * Stockage **synchrone** uniquement (charge utile calculée sans `await` depuis la
     * lecture, tests) : la version courante fait foi. Pour une construction asynchrone,
     * utiliser `lookup()` / `getOrLoad()`.
     */
    set(key, payload) {
      return storeAt(String(key || ''), payload, writeVersion(), now());
    },
    clear() {
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}

module.exports = {
  DEFAULT_TTL_MS,
  DEFAULT_MAX_ENTRIES,
  createWriteVersionCache,
};
