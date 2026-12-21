'use strict';

/**
 * Cache mémoire à clé, invalidé par une **version d'écriture** (compteur de `database.js`) —
 * socle commun des caches de droits : RBAC (`lib/rbac.js`, `getRbacWriteVersion`), périmètre
 * de groupes (`lib/groupScope.js`) et périmètre de cartes (`lib/mapAccess.js`), ces deux
 * derniers sur `getGroupScopeWriteVersion`.
 *
 * Course corrigée (audit du 20/12/2026, B5 / E1) : la version était relevée au moment du
 * `set`, donc **après** l'`await` de la requête. Une écriture validée pendant le SELECT
 * (rétrogradation d'un compte, retrait d'un groupe) faisait mettre en cache l'ancienne ligne
 * sous la nouvelle version : elle restait servie comme fraîche jusqu'à la prochaine écriture
 * quelconque. Désormais `getOrLoad` relève la version **avant** d'appeler le chargeur, et ne
 * stocke le résultat que si elle n'a pas bougé pendant la lecture — même patron que
 * `lib/shared/settingsStore.js` (`loadFromSource`).
 *
 * Garantie : `database.js` n'incrémente les versions qu'**après** l'écriture (après
 * `pool.execute` hors transaction, après `commit()` en transaction). Une lecture commencée
 * avant qu'une écriture soit visible relève donc une version strictement antérieure à
 * l'incrément : son résultat ne peut plus être servi après cette écriture (il n'est pas
 * stocké, ou il est stocké sous une version déjà périmée). Une lecture commencée après
 * l'incrément voit l'écriture (InnoDB, lecture cohérente ouverte après le commit).
 *
 * Hors périmètre : les compteurs sont **par processus**. Si deux processus Node servent en
 * même temps (chevauchement Passenger, cf. `docs/EXPLOITATION.md`), une écriture faite dans
 * l'un n'invalide pas le cache de l'autre.
 *
 * L'API n'expose pas de `set` : un appelant ne peut pas oublier de relever la version.
 * Les valeurs cachées sont partagées entre appelants : ne jamais les muter.
 */

/**
 * @param {object} options
 * @param {() => number} options.version Version d'écriture courante.
 * @param {number} [options.maxEntries] Au-delà, le cache est vidé (pas de politique LRU).
 * @param {string} [options.name] Nom (messages d'erreur).
 */
function createVersionedLookupCache({
  version,
  maxEntries = 500,
  name = 'createVersionedLookupCache',
} = {}) {
  if (typeof version !== 'function') {
    throw new TypeError(`${name} : version (fonction) est requis`);
  }
  /** @type {Map<string, { version: number, value: unknown }>} */
  const entries = new Map();

  return {
    /**
     * Valeur en cache si aucune écriture n'a eu lieu depuis sa lecture, sinon `loader()`.
     * `undefined` et `null` sont des valeurs cachables (« aucune ligne »).
     * @template T
     * @param {string} key
     * @param {() => Promise<T>|T} loader
     * @returns {Promise<T>}
     */
    async getOrLoad(key, loader) {
      const hit = entries.get(key);
      if (hit && hit.version === version()) return hit.value;
      // Relevée AVANT la requête : c'est l'état que la lecture est sûre de refléter.
      const versionAtRead = version();
      const value = await loader();
      // Une écriture est passée pendant la lecture : le résultat est peut-être antérieur à
      // elle. On le rend à l'appelant (ce qu'aurait fait une requête non cachée) sans le
      // stocker — ni écraser une entrée plus fraîche posée entre-temps par un autre appelant.
      if (versionAtRead !== version()) return value;
      if (!entries.has(key) && entries.size >= maxEntries) entries.clear();
      entries.set(key, { version: versionAtRead, value });
      return value;
    },
    clear() {
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}

module.exports = { createVersionedLookupCache };
