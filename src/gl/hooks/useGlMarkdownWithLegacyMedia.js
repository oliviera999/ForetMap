import { useMemo } from 'react';
import { applyGlLegacyMediaRefs } from '../utils/glLegacyMediaUrl.js';
import { img, GL_ASSET_PLACEHOLDER_URL } from '../assets/index.js';
import { useGlAssetsReady } from '../components/GLFeuilletIllustration.jsx';

/** Markdown GL avec réécriture des URLs legacy `gl-*` vers la médiathèque ; irrésolue, l'image est retirée. */
export function useGlMarkdownWithLegacyMedia(markdown) {
  const assetsReady = useGlAssetsReady();
  return useMemo(() => {
    const raw = String(markdown ?? '');
    if (!raw) return raw;
    return applyGlLegacyMediaRefs(raw, (stableKey) => {
      // Le manifeste n'est pas lu : l'image attend, plutôt que d'afficher une icône cassée.
      if (!assetsReady) return null;
      const url = img(stableKey);
      return url && url !== GL_ASSET_PLACEHOLDER_URL ? url : null;
    });
  }, [markdown, assetsReady]);
}
