import { useEffect, useSyncExternalStore } from 'react';

/**
 * « Mode séance » de la console du prof (écrans de séance, K7) : tant que l'écran « Jouer le
 * tour » est ouvert, la barre du haut de l'application laisse la place au bandeau du tour, qui
 * porte « Menu ». L'écran du tour vit dans un morceau chargé à la demande, loin de la
 * barre : il se **déclare** ici, et la barre **lit** — ni contexte à faire descendre, ni prop à
 * faire remonter.
 *
 * Le menu (`menu`) vit ici aussi : replié, l'application ne montre que le bandeau du tour ;
 * « Menu » rend la barre du haut, le titre de la console, la carte de la partie et ses onglets
 * (corrections visuelles, étape 14). Il ne survit pas à l'écran du tour.
 *
 * Rien n'est gardé d'une page à l'autre : l'état vit le temps de l'écran du tour.
 */
let etat = null;
let menu = false;
// « Menu » et « Réduire le menu » sont deux boutons de deux composants : celui qu'on touche
// disparaît, le focus passe à celui qui le remplace.
let focusARendre = false;
let dernierId = 0;
const ecouteurs = new Set();

function publier(suivant) {
  etat = suivant;
  ecouteurs.forEach((prevenir) => prevenir());
}

function abonner(prevenir) {
  ecouteurs.add(prevenir);
  return () => ecouteurs.delete(prevenir);
}

function lire() {
  return etat;
}

/**
 * Déclare le mode séance ; rend la fonction qui le referme. Une fermeture tardive (écran déjà
 * remplacé par un autre) ne referme pas la déclaration suivante.
 * @param {{ partie?: string, tour?: string }} info
 * @returns {() => void}
 */
export function declarerModeSeance(info) {
  dernierId += 1;
  const id = dernierId;
  publier({ id, partie: String(info?.partie || ''), tour: String(info?.tour || ''), menu });
  return () => {
    if (etat?.id === id) publier(null);
  };
}

/** Déplie ou replie le menu de la séance ; le bouton qui paraît prend le focus. */
export function basculerMenuSeance(deplie) {
  menu = !!deplie;
  focusARendre = true;
  if (etat) publier({ ...etat, menu });
}

/** Donne le focus à `ref` si le menu vient d'être basculé et que ce bouton remplace l'autre. */
export function useFocusDuMenuSeance(ref, menuDeplie) {
  useEffect(() => {
    if (!focusARendre || !ref.current) return;
    focusARendre = false;
    ref.current.focus();
  }, [ref, menuDeplie]);
}

/** À poser dans l'écran du tour : le mode séance dure tant que le composant est monté. */
export function useDeclarerModeSeance({ actif = true, partie = '', tour = '' } = {}) {
  useEffect(() => {
    if (!actif) return undefined;
    return declarerModeSeance({ partie, tour });
  }, [actif, partie, tour]);
  // Le menu déplié ne survit pas à l'écran du tour : la séance suivante repart d'une ligne.
  useEffect(
    () => () => {
      menu = false;
      focusARendre = false;
    },
    [actif],
  );
}

/** `{ partie, tour, menu }` tant qu'un écran du tour est ouvert, `null` sinon. */
export function useGlModeSeance() {
  return useSyncExternalStore(abonner, lire, lire);
}
