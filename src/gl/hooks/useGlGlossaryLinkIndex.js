import { apiGL } from '../services/apiGL.js';
import { createTermLinkIndexCache, useTermLinkIndex } from '../../shared/glossary/termLinkIndex.js';

const glossaryIndexCache = createTermLinkIndexCache((biomeKey) => {
  const params = new URLSearchParams();
  if (biomeKey) params.set('biomeSlugs', biomeKey);
  return apiGL(`/api/gl/glossary?${params.toString()}`);
});

/** Le glossaire scientifique a été modifié : les écrans montés rechargent leur index. */
export function invalidateGlGlossaryLinkIndex() {
  glossaryIndexCache.invalidate();
}

/**
 * Charge la liste glossaire pour l’auto-lien (tous rôles GL authentifiés).
 * @param {string|null|undefined} authToken
 * @param {string[]} biomeSlugs
 */
export function useGlGlossaryLinkIndex(authToken, biomeSlugs = []) {
  return useTermLinkIndex(glossaryIndexCache, {
    account: authToken,
    key: Array.isArray(biomeSlugs) ? biomeSlugs.filter(Boolean).sort().join(',') : '',
    enabled: Boolean(authToken),
  });
}
