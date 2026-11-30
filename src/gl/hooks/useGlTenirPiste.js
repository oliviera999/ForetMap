import { useCallback, useState } from 'react';

const cle = (piste) => `${piste?.type || ''}:${piste?.code || ''}`;

/**
 * « Tenir à deux » — la piste d'un « pas encore », ouverte en feuille sur l'écran d'équipe
 * (décision I2 du 24/11/2026). La piste dit où lire la réponse (une fiche d'espèce ou un mot du
 * glossaire) ; la tablette d'équipe et le bloc « Équipe active » de la console l'ouvrent
 * par-dessus la carte du moment (`GLTenirPiste`), sans quitter l'écran.
 *
 * - `piste` : la piste ouverte, ou `null` ;
 * - `ouvrir(piste)` : à passer à l'écran d'équipe (`onOuvrirPiste`) ;
 * - `revenir()` : « Revenir au jeu » — l'écran dessous n'a pas bougé ;
 * - `noterIllisible(piste)` : la feuille n'a pas pu se lire (réseau, droit) — elle se referme, et
 *   la carte dit alors où trouver la fiche, sans bouton ;
 * - `estIllisible(piste)` : à passer à l'écran d'équipe (`pisteIllisible`).
 */
export function useGlTenirPiste() {
  const [piste, setPiste] = useState(null);
  const [illisibles, setIllisibles] = useState(() => new Set());

  const ouvrir = useCallback((p) => setPiste(p?.code ? p : null), []);
  const revenir = useCallback(() => setPiste(null), []);
  const noterIllisible = useCallback((p) => {
    setIllisibles((avant) => (avant.has(cle(p)) ? avant : new Set([...avant, cle(p)])));
    setPiste(null);
  }, []);
  const estIllisible = useCallback((p) => illisibles.has(cle(p)), [illisibles]);

  return { piste, ouvrir, revenir, noterIllisible, estIllisible };
}
