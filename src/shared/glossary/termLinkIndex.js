import { useEffect, useReducer, useState } from 'react';

const NO_ITEMS = Object.freeze([]);

/**
 * Index des termes d'un glossaire, gardé en mémoire pour les auto-liens (audit du 20/12/2026, E3).
 *
 * - Plusieurs écrans montés ensemble ne lancent qu'une requête.
 * - Un échec n'est ni gardé ni partagé : qui attendait la requête d'un autre refait la sienne,
 *   une fois.
 * - Un seul compte à la fois : l'index peut dépendre de qui le lit (termes secrets du lore). Au
 *   changement de compte comme à l'invalidation, la table est remplacée ; une réponse encore en
 *   vol écrit dans l'ancienne, que plus personne ne lit.
 *
 * Chaque glossaire crée son cache : rien ne passe d'un produit à l'autre.
 *
 * @param {(key: string) => Promise<{ items?: object[] }>} fetchIndex requête de l'index
 */
export function createTermLinkIndexCache(fetchIndex) {
  let currentAccount;
  /** Clé → termes chargés, ou promesse de la requête en vol. */
  let entries = new Map();
  const listeners = new Set();

  function peek(account, key) {
    const entry = account === currentAccount ? entries.get(key) : null;
    return Array.isArray(entry) ? entry : null;
  }

  async function load(account, key, retry = true) {
    if (account !== currentAccount) {
      currentAccount = account;
      entries = new Map();
    }
    const table = entries;
    const entry = table.get(key);
    if (Array.isArray(entry)) return entry;
    if (entry) {
      try {
        return await entry;
      } catch (err) {
        if (!retry || table !== entries) throw err;
        return load(account, key, false);
      }
    }
    const request = (async () => {
      try {
        const data = await fetchIndex(key);
        const items = Array.isArray(data?.items) ? data.items : [];
        table.set(key, items);
        return items;
      } catch (err) {
        table.delete(key);
        throw err;
      }
    })();
    table.set(key, request);
    return request;
  }

  /** Vide le cache sans prévenir les écrans montés (tests). */
  function clear() {
    entries = new Map();
  }

  /** Le glossaire a été modifié : vide le cache, les écrans montés rechargent leur index. */
  function invalidate() {
    clear();
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { peek, load, clear, invalidate, subscribe };
}

/**
 * Termes de l'index, ou tableau vide tant qu'il n'est pas chargé. L'échec est silencieux : pas
 * d'auto-lien, jamais d'écran cassé.
 *
 * @param {ReturnType<typeof createTermLinkIndexCache>} cache
 * @param {{ account?: string|null, key?: string, enabled?: boolean }} [options]
 *   `account` : qui lit l'index ; les termes d'un autre compte ne sont jamais rendus.
 *   `key` : périmètre demandé (biomes…). `enabled: false` n'effectue aucun appel.
 * @returns {object[]}
 */
export function useTermLinkIndex(cache, { account = null, key = '', enabled = true } = {}) {
  const [loaded, setLoaded] = useState(() => ({ account, items: cache.peek(account, key) }));
  const [revision, reload] = useReducer((value) => value + 1, 0);

  useEffect(() => cache.subscribe(reload), [cache]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const show = (items) => {
      if (!cancelled) setLoaded({ account, items });
    };
    const cached = cache.peek(account, key);
    if (cached) show(cached);
    else cache.load(account, key).then(show, () => show(NO_ITEMS));
    return () => {
      cancelled = true;
    };
  }, [cache, account, key, enabled, revision]);

  return (loaded.account === account && loaded.items) || NO_ITEMS;
}
