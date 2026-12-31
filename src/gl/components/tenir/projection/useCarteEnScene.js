import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { PARCHEMIN_FERME_MS, PARCHEMIN_PAGE_MS } from '../../../hooks/useGlParchemin.js';
import { useToucherPourPasser } from '../../../hooks/useToucherPourPasser.js';
import { useGlOverlayActiveKind } from '../../../utils/glOverlayQueue.js';

/** Le plateau s'efface avant la carte, et reparaît après elle (ms) : miroir de la feuille. */
export const CARTE_FONDU_MS = 450;
/** Toute la scène de la fin du tour : le parchemin, les jetons un à un, les défis (ms). */
export const CARTE_SCENE_MS = 3200;
/** Ce qui se lit par-dessus la carte : elle attend dessous, roulée. Chacun se ferme seul. */
const SE_LIT_D_ABORD = new Set(['recit', 'verdict', 'des', 'moment']);

const pose = (montree) => ({ montree, etape: null, complete: false });

/**
 * La carte plein écran de la projection entre et sort en scène : le plateau s'efface, le parchemin
 * se déroule ; il se renroule avant que le plateau revienne. `voulue` est ce que la projection
 * demande, `montree` ce qui est à l'écran.
 *
 * Sans `anime` (première lecture, mouvement réduit), les deux sont toujours pareils : un écran
 * rechargé ne rejoue rien. Un toucher montre aussitôt la carte entière. Chaque étape finit seule.
 *
 * @param {object} p
 * @param {boolean} p.voulue la carte doit être à l'écran
 * @param {boolean} p.anime
 * @param {boolean} [p.complete] fin de tour : les jetons et les défis entrent aussi en scène
 * @param {boolean} [p.renroule] elle se ferme d'un bouton : elle se renroule d'abord
 * @returns {{ montree: boolean, etape: 'vers-carte'|'ouverture'|'fermeture'|'vers-plateau'|null,
 *   attente: boolean, complete: boolean }} `attente` : autre chose se lit par-dessus
 */
export function useCarteEnScene({ voulue, anime, complete = false, renroule = false }) {
  const [etat, setEtat] = useState(() => pose(voulue));
  const surcouche = useGlOverlayActiveKind();

  // Avant la peinture : jamais une image où ni le plateau ni la carte ne suivent la demande.
  useLayoutEffect(() => {
    // Rien à changer : aucun rendu de plus.
    const enRoute = etat.etape === 'vers-carte' || etat.etape === 'fermeture';
    if (etat.montree === voulue && (!etat.etape || (anime && !enRoute))) return;
    setEtat((e) => {
      if (!anime) return pose(voulue);
      if (voulue) {
        // Redemandée pendant qu'elle se renroule : elle reste.
        if (e.montree) return e.etape === 'fermeture' ? pose(true) : e;
        return { montree: false, etape: 'vers-carte', complete };
      }
      if (e.montree) {
        return renroule
          ? { montree: true, etape: 'fermeture', complete: false }
          : { montree: false, etape: 'vers-plateau', complete: false };
      }
      return e.etape === 'vers-carte' ? pose(false) : e;
    });
    // `etat`, `complete` et `renroule` sont lus au moment où la carte est demandée ou rendue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voulue, anime]);

  const { etape } = etat;
  const attente = etape === 'ouverture' && SE_LIT_D_ABORD.has(surcouche);
  const duree = {
    'vers-carte': CARTE_FONDU_MS,
    ouverture: etat.complete ? CARTE_SCENE_MS : PARCHEMIN_PAGE_MS,
    fermeture: PARCHEMIN_FERME_MS,
    'vers-plateau': CARTE_FONDU_MS,
  }[etape];
  useEffect(() => {
    if (!etape || attente) return undefined;
    const timer = setTimeout(
      () =>
        setEtat((e) => {
          if (e.etape === 'vers-carte') return { ...e, montree: true, etape: 'ouverture' };
          if (e.etape === 'fermeture') return { ...e, montree: false, etape: 'vers-plateau' };
          return { ...e, etape: null };
        }),
      duree,
    );
    return () => clearTimeout(timer);
  }, [etape, attente, duree]);

  const finir = useCallback(
    () => setEtat((e) => (e.etape === 'ouverture' ? { ...e, etape: null } : e)),
    [],
  );
  useToucherPourPasser(etape === 'ouverture' && !attente, finir);

  return anime ? { ...etat, attente } : { ...pose(voulue), attente: false };
}
