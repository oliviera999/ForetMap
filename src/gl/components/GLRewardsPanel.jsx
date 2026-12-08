import { useState } from 'react';
import '../styles/gl-rewards.css';
import { useGlOverlay } from '../utils/glOverlayQueue.js';
import { RewardsPanel } from '../../shared/rewards/RewardsPanel.jsx';
import { useGlRewards } from '../hooks/useGlRewards.js';
import { useGlNarrator } from '../hooks/useGlNarrator.js';
import { isModuleEnabled } from '../constants/modules.js';
import { GL_REWARDS_OLU_POOLS } from '../constants/glRewardsOlu.js';

/**
 * Les badges de l'élève et leur fête, pour les deux écrans qui les montrent : le panneau entier
 * (`GLRewardsPanel`, tiroir de la tablette) et la ligne repliée de « Mon sac »
 * (`GLSeuilBadges`). Chargés par `GET /api/gl/rewards/me`.
 *
 * File des surcouches (lot ecrans-8) : la célébration d'un badge partage le rang « gain ». Elle
 * attend son tour (`enAttente` : l'écran reste en consultation, sans célébration, tant qu'une
 * autre surcouche est ouverte) et rend la place dès qu'elle se ferme (`onSeen`, qui pose aussi
 * `seen_at` par `POST /api/gl/rewards/me/seen`).
 *
 * `data` vaut `null` (rien à rendre, rien de chargé) en **projection**, module éteint, ou pour
 * un compte qui n'est pas un joueur (403).
 *
 * @param {{ modules?: object|null }} options
 */
export function useGlRewardsFete({ modules = null } = {}) {
  const enabled = modules ? isModuleEnabled(modules, 'rewardsEnabled') : true;
  const { data, markSeen, projection } = useGlRewards({ enabled });
  const { narrator, frozen } = useGlNarrator();
  const [fetes, setFetes] = useState('');
  const nonVus = (data?.rewards || [])
    .filter((r) => r && r.seen === false)
    .map((r) => r.key)
    .join('|');
  const aFeter = enabled && !projection && !!nonVus && nonVus !== fetes;
  const sonTour = useGlOverlay('gain', aFeter);
  return {
    data: !enabled || projection ? null : data,
    enAttente: aFeter && !sonTour,
    onSeen: () => {
      setFetes(nonVus);
      markSeen();
    },
    // Olu se fige tant que l'oiseau témoin joue : la célébration garde sa liste, sans bulle.
    narrator: frozen ? { ...(narrator || {}), enabled: false } : narrator,
    extraPools: GL_REWARDS_OLU_POOLS,
  };
}

/**
 * « Mes badges » Gnomes & Licornes : le panneau commun (`src/shared/rewards/RewardsPanel.jsx`)
 * alimenté par `GET /api/gl/rewards/me`, avec le narrateur G&L (Olu) et les phrases de ses
 * familles. Les badges pas encore vus déclenchent la célébration regroupée ; à sa fermeture,
 * `POST /api/gl/rewards/me/seen`.
 *
 * Privé : rien n'est rendu (ni chargé) en **projection**, module éteint, ou pour un compte
 * qui n'est pas un joueur (403). Aucun classement, aucune ressource.
 *
 * @param {{ modules?: object, title?: string, headingLevel?: 2|3, testId?: string }} props
 */
export function GLRewardsPanel({
  modules = null,
  title = 'Mes badges',
  headingLevel = 3,
  testId = 'gl-rewards',
}) {
  const { data, enAttente, onSeen, narrator, extraPools } = useGlRewardsFete({ modules });
  if (!data) return null;
  return (
    <div className="gl-rewards" data-testid={testId}>
      <RewardsPanel
        data={data}
        readOnly={enAttente}
        onSeen={onSeen}
        title={title}
        headingLevel={headingLevel}
        narrator={narrator}
        extraPools={extraPools}
        testId={`${testId}-panel`}
      />
    </div>
  );
}
