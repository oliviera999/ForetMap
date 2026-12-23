import { apiGL } from '../services/apiGL.js';
import { createTermLinkIndexCache, useTermLinkIndex } from '../../shared/glossary/termLinkIndex.js';

const loreIndexCache = createTermLinkIndexCache(() => apiGL('/api/gl/lore/glossary/link-index'));

/** Le lexique du lore a été modifié : les écrans montés rechargent leur index. */
export function invalidateGlLoreGlossaryLinkIndex() {
  loreIndexCache.invalidate();
}

/**
 * Index du lexique du lore pour l'auto-lien. Il dépend du compte : le MJ y voit les termes
 * secrets, un joueur ceux de son plateau.
 * @param {string|null|undefined} authToken
 */
export function useGlLoreGlossaryLinkIndex(authToken) {
  return useTermLinkIndex(loreIndexCache, { account: authToken, enabled: Boolean(authToken) });
}
