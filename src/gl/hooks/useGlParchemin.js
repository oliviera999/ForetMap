import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { neTouchePasLaSuite } from '../utils/glToucherQuiPasse.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import '../styles/gl-parchemin.css';

/** Le haut du parchemin s'ouvre sur l'énoncé (ms). */
export const PARCHEMIN_ENONCE_MS = 450;
/** L'énoncé se lit seul un instant (ms). */
export const PARCHEMIN_PAUSE_MS = 350;
/** Chaque réponse se déplie ensuite (ms), sans dépasser `PARCHEMIN_REPONSES_MAX_MS` en tout. */
export const PARCHEMIN_REPONSE_MS = 200;
const PARCHEMIN_REPONSES_MAX_MS = 1000;
/** Le parchemin se renroule (ms). */
export const PARCHEMIN_FERME_MS = 300;
/** Un parchemin sans énoncé ni réponses (la carte de fin de tour) s'ouvre d'un geste (ms). */
export const PARCHEMIN_PAGE_MS = 900;
/** Une question ouverte depuis plus longtemps que cela n'arrive pas : elle était déjà là (ms). */
const ARRIVEE_FRAICHE_MS = 1500;

const COURBE = 'cubic-bezier(0.33, 1, 0.68, 1)';
/** Ce que la découpe laisse dépasser sur les côtés : l'ombre de la carte (px). */
const MARGE = 40;
/** Hauteur du rouleau, en bas de ce qui est déjà ouvert (px) : miroir de `gl-parchemin.css`. */
const ROULEAU = 16;

/** Le navigateur sait-il jouer la scène ? Sinon, l'affichage final paraît tout de suite. */
export function parcheminAnimable() {
  return typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
}

/** Vrai pour une question qui vient de s'ouvrir sur cet écran (`ouverteAt`, en ms). */
export function vientDArriver(ouverteAt, maintenant = Date.now()) {
  return Number(ouverteAt) > 0 && maintenant - Number(ouverteAt) < ARRIVEE_FRAICHE_MS;
}

/**
 * Le dépliage, en étapes : jusqu'où le parchemin est ouvert (`y`, en px depuis son haut) et quand
 * (`t`, en ms). D'abord l'énoncé, une pause, puis une réponse à la fois ; sans énoncé, d'un geste.
 * Fonction pure.
 *
 * @param {{ hauteur: number, enonce?: number|null, lignes?: number[] }} p `enonce` et `lignes` :
 *   le bas de l'énoncé et de chaque réponse, en px depuis le haut du parchemin
 * @returns {Array<{ t: number, y: number }>}
 */
export function etapesDuDepliage({ hauteur, enonce = null, lignes = [] }) {
  const borner = (y) => Math.max(0, Math.min(hauteur, y));
  // Encore roulé, le parchemin se voit déjà.
  const roule = borner(ROULEAU);
  if (enonce == null) {
    return [
      { t: 0, y: roule },
      { t: PARCHEMIN_PAGE_MS, y: hauteur },
    ];
  }
  const debut = PARCHEMIN_ENONCE_MS + PARCHEMIN_PAUSE_MS;
  const etapes = [
    { t: 0, y: roule },
    { t: PARCHEMIN_ENONCE_MS, y: borner(enonce) },
    { t: debut, y: borner(enonce) },
  ];
  const n = Math.max(1, lignes.length);
  const pas = Math.min(PARCHEMIN_REPONSE_MS, PARCHEMIN_REPONSES_MAX_MS / n);
  let plusBas = borner(enonce);
  for (let i = 0; i < n; i += 1) {
    // Deux réponses côte à côte ont le même bas : le parchemin ne remonte jamais.
    plusBas = i === n - 1 ? hauteur : Math.max(plusBas, borner(lignes[i]));
    etapes.push({ t: debut + pas * (i + 1), y: plusBas });
  }
  return etapes;
}

/**
 * Joue des étapes sur le parchemin et son rouleau. `dire()` les mesure ; si la carte change de
 * taille en route (elle sort de sa colonne pour couvrir le plateau), elles sont mesurées à nouveau
 * et le mouvement continue. Rend de quoi finir ou annuler.
 */
export function jouerLeParchemin(page, dire, { fill = 'none' } = {}) {
  let etapes = dire();
  let hauteur = page.offsetHeight;
  const duree = etapes[etapes.length - 1].t;
  const rouleau = document.createElement('span');
  rouleau.className = 'gl-parchemin__rouleau';
  rouleau.setAttribute('aria-hidden', 'true');
  page.classList.add('gl-parchemin');
  page.appendChild(rouleau);
  const images = (poser) =>
    etapes.map(({ t, y }) => ({ offset: t / duree, easing: COURBE, ...poser(y) }));
  const decoupe = () =>
    images((y) => ({
      // Le bord du papier suit la baguette : l'ombre du bas revient quand la scène finit.
      clipPath: `inset(-${MARGE}px -${MARGE}px ${Math.round(hauteur - y)}px -${MARGE}px)`,
      // Sans effet visible. Une découpe animée seule est peinte à part par Chromium, trois images en
      // retard sur la baguette ; avec cette propriété, qu'il ne sait pas confier, il les garde ensemble.
      outlineOffset: '0px',
    }));
  // `top`, et non `transform`, pour la même raison : une baguette animée à part prendrait de l'avance
  // et laisserait du texte derrière elle.
  const course = () => images((y) => ({ top: `${Math.round(Math.max(0, y - ROULEAU))}px` }));
  const animations = [
    page.animate(decoupe(), { duration: duree, fill }),
    rouleau.animate(course(), { duration: duree, fill: 'both' }),
  ];
  const observateur =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          if (!(page.offsetHeight > 0)) return;
          hauteur = page.offsetHeight;
          etapes = dire();
          animations[0].effect?.setKeyframes?.(decoupe());
          animations[1].effect?.setKeyframes?.(course());
        })
      : null;
  observateur?.observe(page);
  return {
    duree,
    ranger() {
      observateur?.disconnect();
      animations.forEach((a) => a.cancel());
      rouleau.remove();
      page.classList.remove('gl-parchemin');
    },
  };
}

const basDe = (el, haut) => el.getBoundingClientRect().bottom - haut;

/**
 * Une carte s'ouvre et se referme comme une page de Sélène : le parchemin se déroule du haut,
 * d'abord sur l'énoncé, puis sur chaque réponse ; il se renroule quand la réponse est partie.
 *
 * La mise en page finale est posée d'emblée : seule une découpe (`clip-path`) bouge, rien ne se
 * recalcule. Pendant le dépliage, les réponses ne se touchent pas (`enDepliage`) ; un toucher
 * n'importe où ou une touche du clavier le finit aussitôt.
 *
 * Repères lus dans la carte : `data-parchemin="enonce"` et `data-parchemin="ligne"` ; le parchemin
 * est l'ancêtre `data-parchemin="page"`, sinon l'élément de `ref`.
 *
 * @param {{ current: HTMLElement|null }} ref
 * @param {object} p
 * @param {string} [p.cle] la question montrée : une autre clé peut se déplier à son tour
 * @param {boolean} [p.ouvre] à déplier (lu quand la clé change)
 * @param {boolean} [p.ferme] à renrouler ; la carte reste cachée jusqu'à ce qu'on la retire
 * @returns {{ enDepliage: boolean }}
 */
export function useGlParchemin(ref, { cle = '', ouvre = false, ferme = false } = {}) {
  const [enDepliage, setEnDepliage] = useState(false);
  const scene = useRef(null);
  const ouvreRef = useRef(ouvre);
  ouvreRef.current = ouvre;

  const finir = useCallback(() => {
    const s = scene.current;
    if (!s) return;
    scene.current = null;
    clearTimeout(s.minuteur);
    s.oublier?.();
    s.ranger();
    setEnDepliage(false);
  }, []);

  useLayoutEffect(() => {
    const section = ref.current;
    if (!section || !cle || !ouvreRef.current || !parcheminAnimable()) return undefined;
    const page = section.closest('[data-parchemin="page"]') || section;
    if (!(page.offsetHeight > 0)) return undefined;
    const enonce = section.querySelector('[data-parchemin="enonce"]');
    const s = jouerLeParchemin(page, () => {
      const { top } = page.getBoundingClientRect();
      return etapesDuDepliage({
        hauteur: page.offsetHeight,
        enonce: enonce ? basDe(enonce, top) + ROULEAU : null,
        lignes: [...section.querySelectorAll('[data-parchemin="ligne"]')].map(
          (l) => basDe(l, top) + 4,
        ),
      });
    });
    // En capture : le toucher qui vient d'ouvrir la question ne la finit pas du même coup.
    const surGeste = (e) => {
      neTouchePasLaSuite(e);
      finir();
    };
    window.addEventListener('pointerdown', surGeste, true);
    window.addEventListener('keydown', surGeste, true);
    s.oublier = () => {
      window.removeEventListener('pointerdown', surGeste, true);
      window.removeEventListener('keydown', surGeste, true);
    };
    // La minuterie, et non la fin de l'animation : un onglet caché ne garde rien de replié.
    s.minuteur = setTimeout(finir, s.duree);
    scene.current = s;
    setEnDepliage(true);
    return finir;
  }, [ref, cle, finir]);

  useEffect(() => {
    const section = ref.current;
    if (!ferme || !section || !parcheminAnimable()) return undefined;
    finir();
    const page = section.closest('[data-parchemin="page"]') || section;
    if (!(page.offsetHeight > 0)) return undefined;
    const s = jouerLeParchemin(
      page,
      () => [
        { t: 0, y: page.offsetHeight },
        // La baguette remonte entière jusqu'en haut, puis s'efface.
        { t: PARCHEMIN_FERME_MS * 0.85, y: Math.min(ROULEAU, page.offsetHeight) },
        { t: PARCHEMIN_FERME_MS, y: 0 },
      ],
      { fill: 'forwards' },
    );
    return () => s.ranger();
  }, [ref, ferme, finir]);

  return { enDepliage };
}

/**
 * La fermeture d'une question, côté données : elle se renroule d'abord, puis disparaît.
 * `fermer(marquer, finir)` : `finir` s'exécute une fois le parchemin roulé, tout de suite sans mise
 * en scène. `annuler()` : la question n'a plus cours (tour, phase), son retour non plus.
 */
export function useFermetureDuParchemin(enScene) {
  const minuteur = useRef(null);
  useEffect(() => () => clearTimeout(minuteur.current), []);
  const annuler = useCallback(() => clearTimeout(minuteur.current), []);
  const fermer = useCallback(
    (marquer, finir) => {
      if (!enScene) {
        finir();
        return;
      }
      marquer();
      clearTimeout(minuteur.current);
      minuteur.current = setTimeout(finir, PARCHEMIN_FERME_MS);
    },
    [enScene],
  );
  return { fermer, annuler };
}

/** L'écran joue-t-il les scènes ? Demandé, sans mouvement réduit, et le navigateur le sait. */
export function useMiseEnScene(demandee = true) {
  const reduit = usePrefersReducedMotion();
  return Boolean(demandee) && !reduit && parcheminAnimable();
}
