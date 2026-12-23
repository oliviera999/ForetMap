import { useEffect, useSyncExternalStore } from 'react';

/**
 * Un tour est-il ouvert dans la partie que montre l'écran ? L'écran qui le sait (le shell du
 * compte, l'écran d'équipe) le **déclare** ; ce qui s'ouvre par-dessus le **lit** : la sortie dit
 * « Revenir au jeu » pendant un tour, « Fermer » ailleurs (`DEC-163`). Même patron que
 * `glModeSeance.js` : ni contexte à faire descendre, ni prop à faire remonter.
 */
let declares = 0;
const ecouteurs = new Set();

function changer(pas) {
  declares += pas;
  ecouteurs.forEach((prevenir) => prevenir());
}

function abonner(prevenir) {
  ecouteurs.add(prevenir);
  return () => ecouteurs.delete(prevenir);
}

const lire = () => declares > 0;

/** @param {{ phase?: string }|null|undefined} round `tenir.round` de la partie */
export function useDeclarerTourOuvert(round) {
  const ouvert = Boolean(round?.phase) && round.phase !== 'clos';
  useEffect(() => {
    if (!ouvert) return undefined;
    changer(1);
    return () => changer(-1);
  }, [ouvert]);
}

export function useTourOuvert() {
  return useSyncExternalStore(abonner, lire, lire);
}
