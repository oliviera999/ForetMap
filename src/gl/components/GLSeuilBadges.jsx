import { useEffect, useId, useMemo, useRef, useState } from 'react';
import '../styles/gl-rewards.css';
import { BottomSheet } from '../../shared/ui/BottomSheet.jsx';
import { RewardsPanel } from '../../shared/rewards/RewardsPanel.jsx';
import { RewardCelebration } from '../../shared/rewards/RewardCelebration.jsx';
import { useRewardsCelebration } from '../../shared/rewards/useRewardsCelebration.js';
import { countEarnedEntries, progressLabel } from '../../shared/rewards/rewardsCore.js';
import { GLButton } from './ui/GLButton.jsx';
import { useGlRewardsFete } from './GLRewardsPanel.jsx';

/** Combien de badges la ligne dépliée montre (`DEC-108` : « les trois plus proches »). */
export const BADGES_PROCHES = 3;

/**
 * Les badges les plus proches de leur prochain palier : le moins de pas à faire d'abord, puis
 * la plus grande part déjà faite, puis l'ordre du catalogue. Un badge au bout de ses paliers,
 * ou décerné par le prof (aucune progression servie), n'y figure pas. Fonction pure.
 *
 * @param {{ catalogue?: object[], progress?: object[] }|null} data réponse de `…/rewards/me`
 * @param {number} [n]
 * @returns {Array<{ entry: object, progress: object }>}
 */
export function badgesLesPlusProches(data, n = BADGES_PROCHES) {
  const progres = new Map((data?.progress || []).map((p) => [p.key, p]));
  return (Array.isArray(data?.catalogue) ? data.catalogue : [])
    .map((entry, ordre) => ({ entry, progress: progres.get(entry.key), ordre }))
    .filter(
      ({ progress }) =>
        progress &&
        progress.nextTier != null &&
        progress.nextThreshold != null &&
        Number(progress.remaining) > 0,
    )
    .map((b) => ({
      ...b,
      part: Math.min(1, (Number(b.progress.value) || 0) / Number(b.progress.nextThreshold)),
    }))
    .sort(
      (a, b) =>
        Number(a.progress.remaining) - Number(b.progress.remaining) ||
        b.part - a.part ||
        a.ordre - b.ordre,
    )
    .slice(0, Math.max(0, n))
    .map(({ entry, progress }) => ({ entry, progress }));
}

/**
 * « Mes badges », en bas de « Mon sac » (`DEC-108`, lot compte-2) : **une ligne repliée**,
 * « Mes badges : {k} sur {n} ». Dépliée : les trois badges les plus proches de leur palier (la
 * prochaine marche, pas les vingt), puis « Voir tous mes badges », qui ouvre la vitrine complète
 * dans une feuille. Aucun verrou sur l'écran : un badge à venir se montre par son dessin et par
 * ce qu'il reste à faire.
 *
 * Un badge pas encore vu se fête toujours ici, ligne repliée ou non (célébration privée, file
 * des surcouches). Rien n'est rendu en projection, module éteint, ou sans catalogue.
 *
 * `ouvrir` : déplie la ligne et y descend dès que les badges sont lus (avis de la cloche), puis
 * `onOuvert` est appelé.
 *
 * @param {{ modules?: object|null, ouvrir?: boolean, onOuvert?: (() => void)|null }} props
 */
export function GLSeuilBadges({ modules = null, ouvrir = false, onOuvert = null }) {
  const { data, enAttente, onSeen, narrator, extraPools } = useGlRewardsFete({ modules });
  const [deplie, setDeplie] = useState(false);
  const [vitrine, setVitrine] = useState(false);
  const corpsId = useId();
  const rewards = useMemo(() => (Array.isArray(data?.rewards) ? data.rewards : []), [data]);
  const { pending, close } = useRewardsCelebration(enAttente ? [] : rewards, { onSeen });
  const proches = useMemo(() => badgesLesPlusProches(data), [data]);
  const catalogue = Array.isArray(data?.catalogue) ? data.catalogue : [];
  const sectionRef = useRef(null);
  const aOuvrir = ouvrir && catalogue.length > 0;
  useEffect(() => {
    if (!aOuvrir) return;
    setDeplie(true);
    sectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    onOuvert?.();
  }, [aOuvrir, onOuvert]);
  if (!catalogue.length) return null;
  const obtenus = countEarnedEntries(catalogue, rewards);
  return (
    <section ref={sectionRef} className="gl-seuil-repli gl-rewards" data-testid="gl-rewards">
      {pending.length > 0 ? (
        <RewardCelebration
          rewards={pending}
          narrator={narrator}
          extraPools={extraPools}
          tiers={Array.isArray(data.tiers) ? data.tiers : null}
          onClose={close}
        />
      ) : null}
      <button
        type="button"
        className="gl-seuil-repli__ligne"
        aria-expanded={deplie}
        aria-controls={corpsId}
        onClick={() => setDeplie((v) => !v)}
        data-testid="gl-seuil-badges-ligne"
      >
        <span>
          Mes badges : {obtenus} sur {catalogue.length}
        </span>
        <span className="gl-seuil-repli__chevron" aria-hidden="true" />
      </button>
      {deplie ? (
        <div id={corpsId} className="gl-seuil-repli__corps" data-testid="gl-seuil-badges-proches">
          {proches.length ? (
            <ul className="gl-seuil-proches">
              {proches.map(({ entry, progress }) => (
                <li key={entry.key} className="gl-seuil-proche" data-reward={entry.key}>
                  <span className="gl-seuil-proche__dessin foretmap-emoji-text-mixed" aria-hidden>
                    {entry.emoji}
                  </span>
                  <div>
                    <strong>{entry.title}</strong>
                    <div
                      className="gl-seuil-jauge"
                      role="progressbar"
                      aria-label={`${entry.title} : ${progressLabel(entry, progress)}`}
                      aria-valuemin={0}
                      aria-valuemax={progress.nextThreshold}
                      aria-valuenow={Math.min(progress.value, progress.nextThreshold)}
                      style={{
                        '--gl-seuil-jauge': `${Math.round(
                          Math.min(1, progress.value / progress.nextThreshold) * 100,
                        )}%`,
                      }}
                    >
                      <span />
                    </div>
                    <p className="gl-seuil-proche__reste">{progressLabel(entry, progress)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <GLButton type="button" variant="secondary" size="sm" onClick={() => setVitrine(true)}>
            Voir tous mes badges
          </GLButton>
        </div>
      ) : null}
      <BottomSheet
        open={vitrine}
        onClose={() => setVitrine(false)}
        ariaLabel="Mes badges"
        snapPoints={['half', 'full']}
        initialSnap="full"
        wideAsDialog
        className="gl-rewards gl-seuil-vitrine"
        testId="gl-seuil-vitrine"
      >
        {/*
          La vitrine complète : le panneau commun, en consultation (la fête se joue sur la ligne),
          sans cadenas — un badge à obtenir y montre son dessin.
        */}
        <RewardsPanel
          data={data}
          readOnly
          sansVerrou
          title="Mes badges"
          headingLevel={3}
          testId="gl-rewards-panel"
        />
      </BottomSheet>
    </section>
  );
}
