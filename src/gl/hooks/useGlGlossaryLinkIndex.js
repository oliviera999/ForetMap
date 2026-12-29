import { useMemo } from 'react';
import { apiGL } from '../services/apiGL.js';
import { createTermLinkIndexCache, useTermLinkIndex } from '../../shared/glossary/termLinkIndex.js';
import { filterGlossaryItemsByDepth } from '../../shared/glossary/glossaryDepthCore.js';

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
 * Le cache reste complet : `depthMax` ne filtre que les mots soulignés, pas les fiches.
 * @param {string|null|undefined} authToken
 * @param {string[]} biomeSlugs
 * @param {string|null} [depthMax] profondeur maximale (`glGlossaryDepthMax`) ; `null` = tout
 */
export function useGlGlossaryLinkIndex(authToken, biomeSlugs = [], depthMax = null) {
  const items = useTermLinkIndex(glossaryIndexCache, {
    account: authToken,
    key: Array.isArray(biomeSlugs) ? biomeSlugs.filter(Boolean).sort().join(',') : '',
    enabled: Boolean(authToken),
  });
  return useMemo(() => filterGlossaryItemsByDepth(items, depthMax), [items, depthMax]);
}
