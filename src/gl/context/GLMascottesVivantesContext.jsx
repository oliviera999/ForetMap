import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { rythmeDeLaMascotte } from '../utils/glGestesDuPlateau.js';

/** `{ graine, abonner(id, rappel), geste(id) }`, ou `null` hors d'un plateau vivant. */
const VieContext = createContext(null);
/** Vrai pendant une question, une lecture, une page : les mascottes ne font que respirer. */
const CalmeContext = createContext(false);

export const GLMascottesVivantesProvider = VieContext.Provider;
export const GLMascottesCalmeProvider = CalmeContext.Provider;

export function useGLMascottesCalme() {
  return useContext(CalmeContext);
}

/**
 * Le magasin des gestes en cours : chaque mascotte ne s'abonne qu'au sien, un geste ne redessine
 * donc ni le plateau ni les autres pions.
 */
export function creerMagasinDeGestes() {
  const gestes = new Map();
  const abonnes = new Map();
  return {
    geste: (id) => gestes.get(String(id)) || null,
    poser(id, etat) {
      const cle = String(id);
      if ((gestes.get(cle) || null) === (etat || null)) return;
      if (etat) gestes.set(cle, etat);
      else gestes.delete(cle);
      abonnes.get(cle)?.forEach((rappel) => rappel());
    },
    abonner(id, rappel) {
      const cle = String(id);
      if (!abonnes.has(cle)) abonnes.set(cle, new Set());
      abonnes.get(cle).add(rappel);
      return () => abonnes.get(cle)?.delete(rappel);
    },
  };
}

/**
 * La vie d'un plateau, valeur de `GLMascottesVivantesProvider` : les pions s'y abonnent dès le
 * premier affichage, `GLVieDesMascottes` y pose les gestes une fois chargé.
 * @param {string|number|null} partie même partie, mêmes gestes sur tous les écrans
 */
export function useVieDuPlateau(partie) {
  const graine = String(partie ?? 'vitrine');
  return useMemo(() => ({ graine, magasin: creerMagasinDeGestes() }), [graine]);
}

const SANS_ABONNEMENT = () => () => {};

/**
 * Ce que vit une mascotte du plateau : `geste`, l'état à jouer quand elle est au repos (`null` :
 * elle respire), et `rythme`, son départ et sa vitesse propres (`null` hors d'un plateau vivant).
 */
export function useMascotteVivante(id) {
  const vie = useContext(VieContext);
  const abonner = useMemo(
    () => (vie ? (rappel) => vie.magasin.abonner(id, rappel) : SANS_ABONNEMENT),
    [vie, id],
  );
  const geste = useSyncExternalStore(abonner, () => vie?.magasin.geste(id) ?? null);
  const graine = vie?.graine;
  const rythme = useMemo(
    () => (graine == null ? null : rythmeDeLaMascotte(graine, id)),
    [graine, id],
  );
  return { geste, rythme };
}
