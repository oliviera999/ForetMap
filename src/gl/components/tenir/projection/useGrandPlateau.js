import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGlOverlayActiveKind } from '../../../utils/glOverlayQueue.js';
import {
  GRAND_APRES_LA_FOUILLE_MS,
  GRAND_APRES_LE_PION_MS,
  actionDuPlateau,
  grandPlateau,
  plateauCouvert,
  verdictDuPaysage,
} from '../../../utils/glProjectionGrandPlateau.js';
import '../../../styles/gl-projection-grand.css';

/** Durées de l'agrandissement et du retour (ms). */
export const GRANDIR_MS = 560;
export const RENDRE_MS = 420;
const COURBE = 'cubic-bezier(0.22, 0.7, 0.2, 1)';
/** Le moteur du plateau reprend la taille de son cadre avec un léger retard : au plus (ms). */
const PLATEAU_RECALE_MAX_MS = 1000;
/** Un second appui qui suit un toucher du paysage n'est pas une demande de grand plateau (ms). */
const APRES_UN_TOUCHER_MS = 800;

/**
 * Le dessin intérieur ne reprend sa taille qu'un peu après son cadre (moteur `usePctMapViewport`) :
 * d'ici là, il est agrandi (ou réduit) d'autant, puis relâché dès qu'il a changé de taille.
 *
 * @param {HTMLElement} cellule
 * @param {{ w: number, h: number }} cadre taille du cadre pour laquelle le dessin a été calculé
 * @returns {{ enAttente: () => boolean, arreter: () => void }}
 */
function tenirLeDessin(cellule, cadre) {
  const scene = cellule.querySelector('.gl-board-scene');
  const calque = cellule.querySelector('.gl-board-fit-layer');
  const largeurAvant = calque?.offsetWidth || 0;
  const kx = cellule.offsetWidth / cadre.w;
  const ky = cellule.offsetHeight / cadre.h;
  if (!scene || !largeurAvant || !(cadre.w > 0) || !(cadre.h > 0)) return null;
  if (typeof ResizeObserver !== 'function' || typeof scene.animate !== 'function') return null;
  if (Math.abs(1 - kx) < 0.002 && Math.abs(1 - ky) < 0.002) return null;
  const tenue = { transformOrigin: '0 0', transform: `scale(${kx}, ${ky})` };
  const animation = scene.animate([tenue, tenue], { duration: PLATEAU_RECALE_MAX_MS });
  let attend = true;
  let observateur = null;
  let minuteur = null;
  const arreter = () => {
    attend = false;
    animation.cancel();
    observateur.disconnect();
    clearTimeout(minuteur);
  };
  observateur = new ResizeObserver(() => {
    if (calque.offsetWidth !== largeurAvant) arreter();
  });
  observateur.observe(calque);
  minuteur = setTimeout(arreter, PLATEAU_RECALE_MAX_MS);
  return { enAttente: () => attend, arreter };
}

/**
 * Joue le passage d'une boîte à l'autre : la mise en page finale est déjà posée, le plateau part
 * de son ancienne boîte (`transform`) et finit sans transformation, donc net. Technique FLIP
 * (Paul Lewis, https://aerotwist.com/blog/flip-your-animations/), avec l'API Web Animations.
 */
function jouerLePassage(cellule, depart, duree) {
  const arrivee = cellule.getBoundingClientRect();
  if (!(depart.width > 0) || !(arrivee.width > 0) || typeof cellule.animate !== 'function') {
    return null;
  }
  const dx = depart.left - arrivee.left;
  const dy = depart.top - arrivee.top;
  const kx = depart.width / arrivee.width;
  const ky = depart.height / arrivee.height;
  if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(1 - kx) + Math.abs(1 - ky) < 0.005) return null;
  return cellule.animate(
    [
      { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${kx}, ${ky})` },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { duration: duree, easing: COURBE },
  );
}

/**
 * La mise en page montrée suit la mise en page voulue dans la même image : avant de la poser, la
 * boîte du plateau est mesurée là où on la voit (même en plein mouvement) ; après, le passage se
 * joue. `anime` à faux (mouvement réduit, surcouche qui s'ouvre) : le changement est immédiat.
 */
function useMiseEnPage(cellule, voulue, anime) {
  const [montree, setMontree] = useState(voulue);
  const depart = useRef(null);
  const passage = useRef(null);
  const dessin = useRef(null);
  const animeRef = useRef(anime);
  animeRef.current = anime;
  useLayoutEffect(() => {
    if (montree === voulue) return;
    const el = cellule.current;
    depart.current = el
      ? {
          el,
          boite: el.getBoundingClientRect(),
          // Un dessin pas encore recalé garde la taille du cadre qui l'a calculé.
          cadre: dessin.current?.tenue.enAttente()
            ? dessin.current.cadre
            : { w: el.offsetWidth, h: el.offsetHeight },
        }
      : null;
    setMontree(voulue);
  }, [cellule, montree, voulue]);
  useLayoutEffect(() => {
    const avant = depart.current;
    depart.current = null;
    passage.current?.cancel();
    dessin.current?.tenue.arreter();
    passage.current = null;
    dessin.current = null;
    // Le plateau vient d'être monté, ou la mise en page n'a pas changé : rien à jouer.
    if (!avant || avant.el !== cellule.current) return;
    const tenue = tenirLeDessin(avant.el, avant.cadre);
    if (tenue) dessin.current = { tenue, cadre: avant.cadre };
    if (animeRef.current) {
      passage.current = jouerLePassage(
        avant.el,
        avant.boite,
        montree === 'normale' ? RENDRE_MS : GRANDIR_MS,
      );
    }
  }, [cellule, montree]);
  useEffect(
    () => () => {
      passage.current?.cancel();
      dessin.current?.tenue.arreter();
    },
    [],
  );
  return montree;
}

/**
 * Le grand plateau de la projection (demande du 30/12/2026) : pendant le déplacement et la fouille
 * de l'équipe active, ou fixé par un clic, le plateau occupe tout l'écran sous le bandeau. Les
 * règles sont dans `glProjectionGrandPlateau.js` ; ici, les durées, le clic, Échap et le passage
 * animé. Rien n'est gardé d'un chargement à l'autre, et rien de ce qui était déjà dans la partie
 * n'agrandit le plateau.
 *
 * Aucun geste n'attend l'animation : la mise en page finale est posée d'emblée, et la commande
 * reste à l'écran.
 *
 * @param {object} p
 * @param {{ current: HTMLElement|null }} p.cellule la cellule du plateau
 * @param {number|null} p.base plus grand évènement de la première lecture (`null` : pas encore lu)
 * @param {Array<object>} [p.events]
 * @param {number|string|null} [p.equipeActiveId]
 * @param {string} p.cleMain le tour et l'équipe active : un refus ne vaut que pour cette main
 * @param {boolean} p.auTableau la classe joue au tableau, pendant le jeu
 * @param {boolean} p.jetEnCours les dés roulent ou le pion avance
 * @param {number} p.jetsFinis dernier jet joué en entier
 * @param {boolean} p.jetsAnimes la projection anime les jets
 * @param {boolean} p.pilotee la commande suit elle-même la fouille
 * @param {boolean} p.arme le plateau attend un toucher
 * @param {object|null} [p.verdict] dernier verdict reçu par la commande
 * @param {number} [p.apresLaFouilleMs] temps gardé après un verdict du paysage : plus court quand une
 *   question va s'ouvrir
 * @param {boolean} p.carteOuverte
 * @param {boolean} p.question
 * @param {boolean} p.recit
 * @param {boolean} p.deGris
 * @param {boolean} [p.aLire] la bande de lecture a quelque chose à lire tout de suite
 * @param {boolean} p.reduit mouvement réduit
 * @returns {{ grand: boolean, page: 'pleine'|'bande'|'armee'|null, raison: string|null, basculer: () => void, lacher: () => void }}
 *   `grand`, `page` (la mise en page) et `raison` : ce qui est montré
 */
export function useGrandPlateau({
  cellule,
  base,
  events = [],
  equipeActiveId = null,
  cleMain = '',
  auTableau = false,
  jetEnCours = false,
  jetsFinis = 0,
  jetsAnimes = true,
  pilotee = false,
  arme = false,
  verdict = null,
  apresLaFouilleMs = GRAND_APRES_LA_FOUILLE_MS,
  carteOuverte = false,
  question = false,
  recit = false,
  deGris = false,
  aLire = false,
  reduit = false,
}) {
  const surcouche = useGlOverlayActiveKind();
  const couvert = plateauCouvert({ carteOuverte, question, recit, deGris, surcouche });
  const [fixe, setFixe] = useState(false);
  const [refusA, setRefusA] = useState(null);

  // Ce qui s'est joué sur le plateau reste à lire un moment, puis s'oublie. Une surcouche qui
  // s'ouvre l'oublie aussitôt : le grand plateau ne revient pas derrière elle.
  const [actionsLues, setActionsLues] = useState(0);
  const [jetsLus, setJetsLus] = useState(0);
  const [verdictLu, setVerdictLu] = useState(0);
  // Lu quand le verdict tombe : la fin de la scène ne relance pas la minuterie.
  const apresLaFouilleRef = useRef(apresLaFouilleMs);
  apresLaFouilleRef.current = apresLaFouilleMs;
  const action =
    base == null
      ? null
      : actionDuPlateau(events, {
          depuisId: Math.max(base, actionsLues),
          equipeActiveId,
          jetsAnimes,
          fouilles: !pilotee,
          reduit,
        });
  const verdictAt = verdictDuPaysage(verdict) ? Number(verdict.at) || 0 : 0;
  const verdictALire = verdictAt > verdictLu;
  // Sans animation, l'évènement du jet a déjà donné sa durée (`actionDuPlateau`).
  const pionArrive = jetsAnimes && jetsFinis > jetsLus;
  const actionId = action?.id ?? 0;
  const actionDuree = action?.duree ?? 0;
  useEffect(() => {
    if (!actionId) return undefined;
    const timer = setTimeout(() => setActionsLues(actionId), couvert ? 0 : actionDuree);
    return () => clearTimeout(timer);
  }, [actionId, actionDuree, couvert]);
  useEffect(() => {
    if (!pionArrive) return undefined;
    const timer = setTimeout(() => setJetsLus(jetsFinis), couvert ? 0 : GRAND_APRES_LE_PION_MS);
    return () => clearTimeout(timer);
  }, [pionArrive, jetsFinis, couvert]);
  useEffect(() => {
    if (!verdictALire) return undefined;
    const timer = setTimeout(
      () => setVerdictLu(verdictAt),
      couvert ? 0 : apresLaFouilleRef.current,
    );
    return () => clearTimeout(timer);
  }, [verdictALire, verdictAt, couvert]);

  const avant = useRef(null);
  const voulu = grandPlateau({
    couvert,
    auTableau,
    arme,
    action: verdictALire
      ? 'fouille'
      : (jetsAnimes && jetEnCours) || pionArrive
        ? 'deplacement'
        : action?.type || null,
    surcouche,
    avant: avant.current,
    fixe,
    refuse: refusA === cleMain,
  });
  useEffect(() => {
    avant.current = voulu.raison;
  }, [voulu.raison]);

  // Fouille armée : le bandeau et les indices tiennent en une bande basse. Fixé, avec quelque
  // chose à lire : la bande de lecture. Sinon : tout l'écran sous le bandeau.
  let voulue = 'normale';
  if (voulu.grand) {
    if (arme && voulu.raison === 'fouille') voulue = 'armee';
    else voulue = aLire && voulu.raison === 'fixe' ? 'bande' : 'pleine';
  }
  const montree = useMiseEnPage(cellule, voulue, !reduit && !couvert);
  const grand = montree !== 'normale';

  // Un clic fixe le grand plateau, ou le rend. Rendu pendant une action, il n'y a plus
  // d'agrandissement d'office jusqu'à la main suivante.
  const grandVoulu = voulu.grand;
  const dOffice = grandVoulu && voulu.raison !== 'fixe';
  const rendre = useCallback(() => {
    setFixe(false);
    if (dOffice) setRefusA(cleMain);
  }, [cleMain, dOffice]);
  /** Sortie du plein écran du navigateur : ce qui était fixé se rend, l'action en cours continue. */
  const lacher = useCallback(() => setFixe(false), []);
  const basculer = useCallback(() => {
    if (grandVoulu) {
      rendre();
      return;
    }
    setRefusA(null);
    setFixe(true);
  }, [grandVoulu, rendre]);

  // Échap rend le grand plateau ; sous une surcouche, la touche reste à elle.
  useEffect(() => {
    if (!grandVoulu) return undefined;
    const surTouche = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) rendre();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [grandVoulu, rendre]);

  // Le clic du plateau, jamais pendant une fouille ou une sonde : son toucher part au serveur.
  const desarmeA = useRef(0);
  const armeAvant = useRef(arme);
  useEffect(() => {
    if (armeAvant.current && !arme) desarmeA.current = Date.now();
    armeAvant.current = arme;
  }, [arme]);
  useEffect(() => {
    const el = cellule.current;
    if (!el || couvert) return undefined;
    const surClic = (e) => {
      if (arme || e.detail > 1 || Date.now() - desarmeA.current < APRES_UN_TOUCHER_MS) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, [role="button"]')) {
        return;
      }
      basculer();
    };
    el.addEventListener('click', surClic);
    return () => el.removeEventListener('click', surClic);
  }, [cellule, couvert, arme, basculer]);

  return {
    grand,
    page: grand ? montree : null,
    raison: grand ? voulu.raison || avant.current : null,
    basculer,
    lacher,
  };
}
