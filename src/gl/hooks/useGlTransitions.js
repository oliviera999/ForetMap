import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { glOverlayQueue, useGlOverlayActiveKind } from '../utils/glOverlayQueue.js';
import { useMiseEnScene } from './useGlParchemin.js';
import '../styles/gl-transitions.css';

/** Une petite carte ou le tiroir s'en va (ms) : miroir de `gl-transitions.css`. */
export const SORTIE_MS = 220;

/**
 * Ce qui était déjà à l'écran à la première lecture ne vient pas d'arriver : un écran rechargé ne
 * rejoue rien. Vrai pour toute autre clé, apparue depuis.
 *
 * @param {string|number|null} cle ce qui est montré ; `null` : rien
 * @param {boolean} [pret] l'écran a fini sa première lecture
 */
export function useVientDArriver(cle, pret = true) {
  const premiere = useRef(undefined);
  if (pret && premiere.current === undefined) premiere.current = cle ?? null;
  return pret && cle != null && cle !== premiere.current;
}

/**
 * Garde un contenu à l'écran le temps qu'il s'en aille. La place reste au jeu : le contenu est
 * déjà fermé pour tout le reste, et il disparaît d'un coup dès qu'une autre surcouche se montre
 * (jamais rien par-dessus une question). Sans mise en scène, il disparaît tout de suite.
 *
 * @param {object|boolean|null} contenu ce qui est montré ; `null` ou `false` : fermé
 * @param {{ kind?: string|null, ms?: number, queue?: object }} [options] `kind` : son rang dans la
 *   file des surcouches
 * @returns {{ contenu: object|boolean|null, sort: boolean }}
 */
export function useSortieDouce(
  contenu,
  { kind = null, ms = SORTIE_MS, queue = glOverlayQueue } = {},
) {
  const enScene = useMiseEnScene();
  const montree = useGlOverlayActiveKind(queue);
  const dernier = useRef(null);
  const [, relire] = useState(0);
  const present = !!contenu;
  if (present) dernier.current = contenu;
  const reste = !present && enScene && (montree == null || montree === kind) && !!dernier.current;

  useEffect(() => {
    if (present) return undefined;
    if (!reste) {
      dernier.current = null;
      return undefined;
    }
    const minuteur = setTimeout(() => {
      dernier.current = null;
      relire((n) => n + 1);
    }, ms);
    return () => clearTimeout(minuteur);
  }, [present, reste, ms]);

  if (present) return { contenu, sort: false };
  return { contenu: reste ? dernier.current : null, sort: reste };
}

/** Ce que montre la carte du moment paraît en fondu quand elle change d'état (ms). */
export const FONDU_CARTE_MS = 260;

/**
 * La carte du moment passe d'un état à l'autre : le papier reste, ce qui est écrit dessus paraît
 * en fondu. Rien n'est remonté ni retenu : les boutons se touchent tout de suite.
 *
 * @param {{ current: HTMLElement|null }} ref la carte
 * @param {string} cle son état ; le premier ne s'anime pas
 * @param {{ sauf?: boolean }} [options] `sauf` : cet état a sa propre entrée
 */
export function useFonduDeLaCarte(ref, cle, { sauf = false } = {}) {
  const enScene = useMiseEnScene();
  const vue = useRef(cle);
  useLayoutEffect(() => {
    if (vue.current === cle) return;
    vue.current = cle;
    if (!enScene || sauf || !ref.current) return;
    for (const enfant of ref.current.children) {
      enfant.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: FONDU_CARTE_MS, easing: 'ease-out' },
      );
    }
  }, [ref, cle, enScene, sauf]);
}

/** Au tableau, l'équipe suivante prend la main : sa consigne glisse, son fanion se soulève (ms). */
export const MAIN_PASSE_MS = 600;
const GLISSE = [
  { opacity: 0, transform: 'translateX(-1.5em)' },
  { opacity: 1, transform: 'none' },
];
const SOULEVE = [
  { transform: 'none' },
  { transform: 'translateY(-0.3em) scale(1.03)', offset: 0.4 },
  { transform: 'none' },
];

/**
 * La main passe d'une équipe à l'autre, et cela se voit. Rien au premier affichage : un écran
 * rechargé ne rejoue rien. Rien non plus quand la même équipe la garde.
 *
 * @param {{ current: HTMLElement|null }} ref ce qui bouge
 * @param {string|number|null} cle qui a la main ; `null` : rien à dire, la dernière est retenue
 * @param {{ mouvement?: 'glisse'|'souleve', sauf?: boolean }} [options] `sauf` : ce changement-là
 *   ne se montre pas (le fanion qui rend la main)
 */
export function useMainQuiPasse(ref, cle, { mouvement = 'glisse', sauf = false } = {}) {
  const enScene = useMiseEnScene();
  const vue = useRef(null);
  useLayoutEffect(() => {
    if (cle == null || !ref.current || vue.current === cle) return;
    const premiere = vue.current == null;
    vue.current = cle;
    if (premiere || sauf || !enScene) return;
    ref.current.animate(mouvement === 'souleve' ? SOULEVE : GLISSE, {
      duration: MAIN_PASSE_MS,
      easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
    });
  });
}

const adoucir = (p) => 1 - (1 - p) ** 3;

/**
 * Une valeur qui rejoint la nouvelle peu à peu. La première lue s'affiche telle quelle.
 *
 * @param {number} valeur
 * @param {object} [options]
 * @param {number|((ecart: number) => number)} [options.ms] durée, ou durée selon l'écart
 * @param {number} [options.delai] attente avant de bouger (ms)
 * @param {number} [options.depart] d'où part la première valeur
 * @param {boolean} [options.descend] `false` : une valeur plus basse s'affiche tout de suite
 * @returns {number} la valeur à montrer, non arrondie pendant le mouvement
 */
export function useCompteur(valeur, { ms = 800, delai = 0, depart = valeur, descend = true } = {}) {
  const enScene = useMiseEnScene();
  const [vue, setVue] = useState(depart);
  const vueRef = useRef(vue);
  vueRef.current = vue;
  const reglages = useRef(null);
  reglages.current = { ms, delai };

  useEffect(() => {
    const de = vueRef.current;
    if (de === valeur) return undefined;
    if (!enScene || !Number.isFinite(de) || !Number.isFinite(valeur)) {
      setVue(valeur);
      return undefined;
    }
    const { ms: d, delai: attente } = reglages.current;
    const duree = typeof d === 'function' ? d(Math.abs(valeur - de)) : d;
    const debut = performance.now() + attente;
    let image = 0;
    const avancer = () => {
      const p = Math.max(0, Math.min(1, (performance.now() - debut) / duree));
      if (p >= 1) return;
      if (p > 0) setVue(de + (valeur - de) * adoucir(p));
      image = requestAnimationFrame(avancer);
    };
    image = requestAnimationFrame(avancer);
    // La minuterie, et non la dernière image : un onglet caché a quand même le bon nombre.
    const fin = setTimeout(() => setVue(valeur), attente + duree);
    return () => {
      cancelAnimationFrame(image);
      clearTimeout(fin);
    };
  }, [valeur, enScene]);

  if (!enScene || (!descend && vue > valeur)) return valeur;
  return vue;
}
