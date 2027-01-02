import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDialogA11y } from '../../shared/platform/useDialogA11y.js';

/** Le cadre s'ouvre jusqu'aux bords de l'écran (ms). */
export const GRAND_OUVERTURE_MS = 340;
/** Il se referme sur sa place (ms). */
export const GRAND_FERMETURE_MS = 300;
/** Le pion arrivé, le grand plateau reste ce temps : on voit sur quelle case il s'est posé (ms). */
export const GRAND_APRES_MARCHE_MS = 700;
/** Le toucher de fouille joué, le temps de voir la plume se poser (ms). */
export const GRAND_APRES_VERDICT_MS = 950;
/** Un verdict plus vieux que cela n'est pas celui du toucher qu'on vient de faire (ms). */
const VERDICT_FRAIS_MS = 1500;

/* Les mêmes courbes que le moteur de la carte (`EASINGS`) : le cadre et l'image avancent d'un pas. */
const COURBE_OUVERTURE = 'cubic-bezier(0.33, 1, 0.68, 1)';
const COURBE_FERMETURE = 'cubic-bezier(0.65, 0, 0.35, 1)';

const FERME = Object.freeze({ phase: 'ferme', motif: null });

const rectDe = (el) => el?.getBoundingClientRect?.() || null;

/**
 * Le grand plateau sans la barre de visée posée à côté de la carte (dessous ou à droite) : les
 * marges entre le cadre de la carte et celui du plateau se comptent sans elle, comme à la petite
 * place, où elle n'existe pas.
 */
function sansLaBarre(element, plein, cadre) {
  const barre = rectDe(element?.querySelector?.('[data-gl-barre-visee]'));
  const zone = { left: plein.left, top: plein.top, right: plein.right, bottom: plein.bottom };
  if (!barre || !(barre.width > 0) || !(barre.height > 0)) return zone;
  if (barre.top >= cadre.bottom - 1) zone.bottom = barre.top;
  else if (barre.left >= cadre.right - 1) zone.right = barre.left;
  return zone;
}

/** La découpe de `plein` qui ne laisse voir que `petit`. */
function decoupe(petit, plein) {
  const px = (n) => `${Math.max(0, Math.round(n * 10) / 10)}px`;
  return `inset(${px(petit.top - plein.top)} ${px(plein.right - petit.right)} ${px(
    plein.bottom - petit.bottom,
  )} ${px(petit.left - plein.left)} round 12px)`;
}

/**
 * Le grand plateau de l'écran d'équipe : le cadre du plateau grandit jusqu'à tout l'écran pendant
 * un déplacement ou une fouille, ou au toucher, puis reprend sa place.
 *
 * Le plateau n'est jamais démonté : c'est le même élément, qui passe en `position: fixed`. Son
 * cadre est à l'écran entier dès la première image et une découpe (`clip-path`) le fait paraître
 * grandir, pendant que le moteur de la carte mène l'image d'une vue à l'autre : ni la mise en page
 * ni la taille des pions ne se recalculent à chaque image.
 *
 * L'état ne vit que dans cet écran : un rechargement retrouve l'écran normal.
 *
 * @param {object} p
 * @param {{ current: object|null }} p.vueRef le moteur du plateau (`GLGameBoard`, `vueRef`)
 * @param {boolean} p.deplacement le pion de l'équipe avance
 * @param {boolean} p.fouille une fouille est armée (jamais la sonde, qui s'arme seule)
 * @param {number|null} p.verdictAt heure du dernier verdict de fouille ou de sonde
 * @param {number} [p.apresVerdictMs] temps gardé après un verdict : plus long quand l'oiseau trouve
 * @param {boolean} p.coupe autre chose demande l'écran (question, péripétie, page…) : le grand
 *   plateau disparaît dans le même rendu, sans animation
 * @param {boolean} p.seul l'écran peut s'agrandir de lui-même (la main n'est pas ailleurs)
 * @param {string} p.situation tour, phase, main : tout changement referme
 * @param {string|number} p.tour refermé à la main, il ne se rouvre plus seul de ce tour
 * @param {boolean} p.reduit mouvement réduit : aucune animation. Un déplacement n'agrandit pas
 *   l'écran (le pion se pose d'un coup : ce serait un clignotement) ; une fouille et le toucher,
 *   si, d'un coup.
 */
export function useGlGrandPlateau({
  vueRef,
  deplacement = false,
  fouille = false,
  verdictAt = null,
  apresVerdictMs = GRAND_APRES_VERDICT_MS,
  coupe = false,
  seul = true,
  situation = '',
  tour = '',
  reduit = false,
}) {
  const [etat, setEtat] = useState(FERME);
  const { phase, motif } = etat;
  const visible = phase !== 'ferme' && !coupe;
  const placeRef = useRef(null);
  /** Où étaient le cadre et l'image juste avant l'agrandissement. */
  const departRef = useRef(null);
  const animationRef = useRef(null);
  const refusRef = useRef(null);

  const fermerALaMainRef = useRef(null);
  const plateauRef = useDialogA11y(() => fermerALaMainRef.current?.(), {
    active: visible,
    // Pendant une marche, le plateau s'agrandit seul : il ne prend ni le focus ni le « retour ».
    manageFocus: motif !== 'marche',
    historyBack: motif !== 'marche',
  });

  const ouvrir = useCallback(
    (pourquoi) => {
      const vue = vueRef.current;
      departRef.current = {
        element: rectDe(plateauRef.current),
        cadre: rectDe(vue?.containerRef?.current),
        image: vue?.getImageRect?.() || null,
      };
      setEtat({ phase: 'ouvert', motif: pourquoi });
    },
    [vueRef, plateauRef],
  );

  const fermer = useCallback(() => {
    setEtat((e) => (e.phase === 'ouvert' ? { ...e, phase: 'fermeture' } : e));
  }, []);

  const auto = deplacement || fouille;
  const fermerALaMain = () => {
    if (auto || motif !== 'main') refusRef.current = tour;
    fermer();
  };
  fermerALaMainRef.current = fermerALaMain;

  // Ouverture : le cadre vient de prendre l'écran, on repart de ce que l'œil voyait.
  // Retour : le cadre a repris sa place, la carte y retrouve sa vue de repos.
  const etaitVisible = useRef(false);
  useLayoutEffect(() => {
    if (etaitVisible.current === visible) return;
    etaitVisible.current = visible;
    const vue = vueRef.current;
    animationRef.current?.cancel?.();
    animationRef.current = null;
    if (!visible) {
      vue?.fitMap?.();
      return;
    }
    const element = plateauRef.current;
    const depart = departRef.current;
    const plein = rectDe(element);
    const cadre = rectDe(vue?.containerRef?.current);
    if (!element || !plein || !depart?.element || !(depart.element.width > 0)) return;
    if (depart.image && depart.cadre && cadre) {
      vue.reframeFrom(
        {
          ...depart.image,
          left: depart.image.left + depart.cadre.left - cadre.left,
          top: depart.image.top + depart.cadre.top - cadre.top,
        },
        { duration: GRAND_OUVERTURE_MS },
      );
    }
    if (reduit || typeof element.animate !== 'function') return;
    animationRef.current = element.animate(
      [{ clipPath: decoupe(depart.element, plein) }, { clipPath: 'inset(0px round 0px)' }],
      { duration: GRAND_OUVERTURE_MS, easing: COURBE_OUVERTURE },
    );
  }, [visible, reduit, vueRef, plateauRef]);

  // Fermeture : l'image glisse d'abord vers la vue qu'elle aura dans son cadre, puis le cadre
  // reprend sa place dans la page. La minuterie, et non la fin de l'animation, rend l'écran : un
  // onglet caché ou une animation annulée ne le laisse pas en grand.
  useEffect(() => {
    if (phase !== 'fermeture') return undefined;
    const element = plateauRef.current;
    const plein = rectDe(element);
    const place = rectDe(placeRef.current);
    const finir = () => setEtat(FERME);
    if (reduit || !place || !(place.width > 0) || typeof element?.animate !== 'function') {
      finir();
      return undefined;
    }
    const vue = vueRef.current;
    const cadre = rectDe(vue?.containerRef?.current);
    if (cadre) {
      const zone = sansLaBarre(element, plein, cadre);
      const bords = {
        left: cadre.left - zone.left,
        top: cadre.top - zone.top,
        right: zone.right - cadre.right,
        bottom: zone.bottom - cadre.bottom,
      };
      const image = vue.rectDeRepos?.({
        w: place.width - bords.left - bords.right,
        h: place.height - bords.top - bords.bottom,
      });
      if (image) {
        vue.glideToRect(
          {
            ...image,
            left: image.left + place.left + bords.left - cadre.left,
            top: image.top + place.top + bords.top - cadre.top,
          },
          { duration: GRAND_FERMETURE_MS },
        );
      }
    }
    animationRef.current?.cancel?.();
    animationRef.current = element.animate(
      [{ clipPath: 'inset(0px round 0px)' }, { clipPath: decoupe(place, plein) }],
      { duration: GRAND_FERMETURE_MS, easing: COURBE_FERMETURE, fill: 'forwards' },
    );
    const minuteur = setTimeout(finir, GRAND_FERMETURE_MS + 20);
    return () => clearTimeout(minuteur);
  }, [phase, reduit, vueRef, plateauRef]);

  // Autre chose demande l'écran : `visible` l'a déjà rendu ; l'état suit.
  useEffect(() => {
    if (coupe) setEtat((e) => (e.phase === 'ferme' ? e : FERME));
  }, [coupe]);

  // Le tour, la phase ou la main ont changé pendant que la carte était en grand.
  const situationRef = useRef(situation);
  useEffect(() => {
    if (situationRef.current === situation) return;
    situationRef.current = situation;
    setEtat((e) => (e.phase === 'ferme' ? e : FERME));
  }, [situation]);

  // S'ouvrir seul : une fouille armée, sinon un pion qui part.
  useEffect(() => {
    if (coupe || !seul || refusRef.current === tour) return;
    if (phase === 'ferme') {
      if (fouille) ouvrir('fouille');
      else if (deplacement && !reduit) ouvrir('marche');
    } else if (phase === 'ouvert' && motif === 'marche' && fouille) {
      setEtat((e) => ({ ...e, motif: 'fouille' }));
    }
  }, [coupe, seul, tour, phase, motif, fouille, deplacement, reduit, ouvrir]);

  // Se refermer seul : le pion est posé.
  useEffect(() => {
    if (phase !== 'ouvert' || motif !== 'marche' || deplacement) return undefined;
    const minuteur = setTimeout(fermer, GRAND_APRES_MARCHE_MS);
    return () => clearTimeout(minuteur);
  }, [phase, motif, deplacement, fermer]);

  // … ou le verdict de la fouille est tombé ; « Arrêter de fouiller », lui, referme aussitôt.
  const verdictVuRef = useRef(verdictAt);
  // Lu quand le verdict tombe : la fin de la scène ne relance pas la minuterie.
  const apresVerdictRef = useRef(apresVerdictMs);
  apresVerdictRef.current = apresVerdictMs;
  useEffect(() => {
    const nouveau = verdictAt != null && verdictVuRef.current !== verdictAt;
    verdictVuRef.current = verdictAt;
    if (phase !== 'ouvert') return undefined;
    if (!nouveau && (motif !== 'fouille' || fouille)) return undefined;
    const frais = verdictAt != null && Date.now() - verdictAt < VERDICT_FRAIS_MS;
    const minuteur = setTimeout(fermer, frais ? apresVerdictRef.current : 0);
    return () => clearTimeout(minuteur);
  }, [phase, motif, fouille, verdictAt, fermer]);

  return {
    visible,
    /** Ce qui l'a ouvert : `main`, `marche` ou `fouille` ; `null` fermé. */
    motif,
    /** Fermé, il va s'ouvrir de lui-même à la fin de ce rendu (une fouille, un pion qui part). */
    vaOuvrir:
      phase === 'ferme' &&
      !coupe &&
      seul &&
      refusRef.current !== tour &&
      (fouille || (deplacement && !reduit)),
    /** Le cadre se referme : ses commandes s'effacent. */
    retour: visible && phase === 'fermeture',
    /** Modal pour un lecteur d'écran et le clavier, sauf pendant une marche (il passe seul). */
    modal: visible && motif !== 'marche',
    plateauRef,
    placeRef,
    ouvrir: () => ouvrir('main'),
    fermer: fermerALaMain,
  };
}
