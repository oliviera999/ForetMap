import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';
import { JOURNAL_BADGE_EVENT } from '../../services/journalBadgeEvents.js';
import { usePublicSettings } from '../../contexts/PublicSettingsContext.jsx';
import { RewardCelebration } from '../../shared/rewards/RewardCelebration.jsx';
import { useRewardsCelebration } from '../../shared/rewards/useRewardsCelebration.js';

/** Relecture au retour sur l'onglet du navigateur, au plus toutes les 2 minutes. */
const REFRESH_MIN_INTERVAL_MS = 2 * 60 * 1000;

/**
 * Sans temps réel, la réponse du carnet annonce un palier atteint : on laisse d'abord au serveur
 * le temps de l'attribuer (évaluation lancée sans attendre) et d'en garder la notification.
 */
const JOURNAL_TIER_DELAY_MS = 1500;

/** L'élève est en train d'écrire : une fenêtre qui s'ouvre lui prendrait la main. */
const isWriting = () =>
  !!document.activeElement?.matches?.('textarea, input, select, [contenteditable="true"]');

/**
 * Célébration à l'arrivée dans l'application (ForetMap) : les badges pas encore vus sont
 * fêtés dans une petite fenêtre, avec une phrase d'OLU, sans attendre que l'élève ouvre
 * « Mes badges ». Relu quand l'élève revient sur l'onglet (au plus toutes les 2 minutes), et
 * dès qu'un badge est annoncé pendant sa visite — une fois sorti du champ où il écrit.
 *
 * `GET /api/rewards/me` évalue aussi les badges sans événement déclencheur (exploration,
 * reportage, collectif) : ils arrivent donc ici. Module éteint (`enabled` faux) : aucun appel.
 * À la fermeture, `POST /api/rewards/me/seen`. Un badge n'est fêté qu'une fois par page
 * (`useRewardsCelebration`), même si « Mes badges » est ouvert juste après.
 */
export function RewardsCelebrationHost({ enabled = false }) {
  const narrator = usePublicSettings()?.content?.help?.narrator || null;
  const [rewards, setRewards] = useState([]);
  const lastLoad = useRef(0);

  const load = useCallback(() => {
    lastLoad.current = Date.now();
    return api('/api/rewards/me')
      .then((data) => setRewards(Array.isArray(data?.rewards) ? data.rewards : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled) {
      setRewards([]);
      return undefined;
    }
    load();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoad.current < REFRESH_MIN_INTERVAL_MS) return;
      load();
    };
    let timer = null;
    let waiting = false;
    /** Relit après `delay`, ou dès que l'élève a quitté le champ de saisie. */
    const loadWhenIdle = (delay = 0) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        waiting = isWriting();
        if (!waiting) load();
      }, delay);
    };
    // Passage d'un champ à l'autre : le nouveau champ n'a le focus qu'après `focusout`.
    const onFocusOut = () => {
      if (waiting) loadWhenIdle();
    };
    const onNotification = (e) => {
      if (e?.detail?.kind === 'reward') loadWhenIdle();
    };
    const onJournalBadge = (e) => {
      if (e?.detail?.tierReached) loadWhenIdle(JOURNAL_TIER_DELAY_MS);
    };
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('foretmap_notifications_new', onNotification);
    window.addEventListener(JOURNAL_BADGE_EVENT, onJournalBadge);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('foretmap_notifications_new', onNotification);
      window.removeEventListener(JOURNAL_BADGE_EVENT, onJournalBadge);
    };
  }, [enabled, load]);

  const onSeen = useCallback(() => {
    api('/api/rewards/me/seen', 'POST').catch(() => {});
  }, []);
  const { pending, close } = useRewardsCelebration(enabled ? rewards : [], { onSeen });
  if (!enabled || !pending.length) return null;
  return (
    <div className="reward-celebration-host" data-testid="reward-celebration-host">
      <RewardCelebration rewards={pending} narrator={narrator} onClose={close} />
    </div>
  );
}
