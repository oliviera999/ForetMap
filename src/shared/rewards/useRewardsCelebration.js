import { useCallback, useMemo, useState } from 'react';
import { isRewardCelebrated, markRewardsCelebrated } from './celebratedRewards.js';

/*
 * L'ensemble des badges fêtés vit dans `celebratedRewards.js` (module pur, vidé à chaque
 * déconnexion ou changement de compte par les services de session). `markRewardsCelebrated` :
 * l'écran qui vient de montrer des badges (fenêtre de fin de séance ForetMap, par exemple)
 * empêche qu'une seconde fenêtre « Nouveau badge ! » les annonce à nouveau.
 */
export { markRewardsCelebrated, resetCelebratedRewards } from './celebratedRewards.js';

/**
 * Badges à célébrer parmi `rewards` (ceux marqués `seen: false`, pas encore fêtés dans la
 * page). `close()` les marque fêtés et appelle `onSeen` (le produit pose `seen_at` par sa
 * route : `POST /api/rewards/me/seen` pour la forêt). Commun ForetMap + Gnomes & Licornes.
 *
 * @param {object[]} rewards badges décrits (`key`, `seen`)
 * @param {{ onSeen?: Function }} [options]
 * @returns {{ pending: object[], close: () => void }}
 */
export function useRewardsCelebration(rewards, { onSeen } = {}) {
  const [closedAt, setClosedAt] = useState(0);
  const pending = useMemo(
    () =>
      (Array.isArray(rewards) ? rewards : []).filter(
        (r) => r && r.seen === false && !isRewardCelebrated(r.key),
      ),
    // `closedAt` relit l'ensemble partagé après une fermeture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rewards, closedAt],
  );
  const close = useCallback(() => {
    markRewardsCelebrated(pending.map((r) => r.key));
    setClosedAt(Date.now());
    onSeen?.();
  }, [pending, onSeen]);
  return { pending, close };
}
