import { useLayoutEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js';
import '../styles/depart.css';

/** Une fenêtre s'efface (ms). */
export const DEPART_MS = 200;
/** Au-delà, la copie coûterait plus qu'elle n'apporte sur une tablette : départ d'un coup. */
const ELEMENTS_MAX = 2000;

/** Ce qui, dans la copie, se retrouverait par son nom ou parlerait à un lecteur d'écran. */
const REPERES = [
  'id',
  'for',
  'name',
  'role',
  'autofocus',
  'data-testid',
  'aria-label',
  'aria-labelledby',
  'aria-live',
];
/** Ce qui pourrait jouer tout seul. */
const BRUYANTS = 'audio, video, iframe, script';
/** Une fenêtre qui a déjà joué sa propre sortie (`useExitAnimation`, `useAnimatedDialog`). */
const DEJA_SORTIE = '.fm-is-exiting, .is-closing';

/** Les copies à l'écran, et combien de fenêtres se sont ouvertes depuis le début. */
const enPartance = new Map();
let ouvertures = 0;

const toujours = () => true;
const memeSansFile = () => () => {};

/** Une image fidèle de la fenêtre : `cloneNode` oublie défilements, listes et dessins. */
function copier(fenetre) {
  const originaux = [fenetre, ...fenetre.querySelectorAll('*')];
  const copie = fenetre.cloneNode(true);
  const copies = [copie, ...copie.querySelectorAll('*')];
  const defilements = originaux.map((e) => e.scrollTop);
  copies.forEach((e, i) => {
    for (const repere of REPERES) e.removeAttribute(repere);
    if (e.tagName === 'SELECT') e.selectedIndex = originaux[i].selectedIndex;
    if (e.tagName === 'CANVAS' && e.width && e.height) {
      e.getContext('2d')?.drawImage(originaux[i], 0, 0);
    }
  });
  copie.classList.add('fm-depart');
  copie.setAttribute('aria-hidden', 'true');
  copie.setAttribute('inert', '');
  const defiler = () => {
    copies.forEach((e, i) => {
      if (defilements[i]) e.scrollTop = defilements[i];
    });
  };
  return { copie, defiler };
}

/**
 * Une fenêtre qui se ferme s'efface au lieu de disparaître. Rien ne l'attend : la vraie fenêtre est
 * déjà partie, avec son focus, ses touches et ses effets. Une copie inerte de son image s'en va à sa
 * place ; les touchers la traversent.
 *
 * À poser dans la fenêtre, en dernier. D'un coup, sans copie : en mouvement réduit, quand le
 * navigateur ne sait pas animer, quand la fenêtre a déjà joué sa sortie, ou quand une autre
 * fenêtre qui porte ce composant s'ouvre à sa place.
 *
 * @param {object} p
 * @param {string} [p.racine] sélecteur de ce qui s'efface, ancêtre de ce repère (le voile compris)
 * @param {number} [p.ms]
 * @param {string} [p.sans] sélecteur de ce que la copie ne reprend pas
 * @param {() => boolean} [p.permis] `false` : rien ne doit rester à l'écran, pas même en s'effaçant
 * @param {(surChangement: () => void) => () => void} [p.abonner] prévient quand `permis` change
 * @param {(copie: HTMLElement) => boolean} [p.habiller] ajoute un mouvement à la copie ; `true` : le
 *   voile attend la fin de ce mouvement pour s'effacer
 */
export function DepartEnDouceur({
  racine = '[role="presentation"]',
  ms = DEPART_MS,
  sans = '',
  permis = toujours,
  abonner = memeSansFile,
  habiller = null,
}) {
  const repere = useRef(null);
  const reduit = usePrefersReducedMotion();
  const reglages = useRef(null);
  reglages.current = { racine, ms, sans, permis, abonner, habiller, reduit };

  useLayoutEffect(() => {
    const el = repere.current;
    ouvertures += 1;
    [...enPartance.keys()].forEach((retirer) => retirer());
    return () => {
      const r = reglages.current;
      const fenetre = el?.closest(r.racine);
      const parent = fenetre?.parentElement;
      if (!parent || r.reduit || typeof fenetre.animate !== 'function' || !r.permis()) return;
      if (fenetre.matches(DEJA_SORTIE) || fenetre.querySelector(DEJA_SORTIE)) return;
      if (fenetre.getElementsByTagName('*').length > ELEMENTS_MAX) return;
      const { opacity } = getComputedStyle(fenetre);
      const opacite = opacity === '' ? 1 : Number(opacity);
      const { copie, defiler } = copier(fenetre);
      const avant = ouvertures;
      // La fenêtre n'est retirée qu'après ce nettoyage. Encore là ensuite ? Seul son contenu a
      // changé (une autre page, par exemple) : elle ne s'en va pas.
      queueMicrotask(() => {
        if (fenetre.isConnected || !parent.isConnected || ouvertures !== avant) return;
        if (!r.permis()) return;
        const retires = r.sans ? `${BRUYANTS}, ${r.sans}` : BRUYANTS;
        copie.querySelectorAll(retires).forEach((e) => e.remove());
        parent.appendChild(copie);
        defiler();
        const attend = r.habiller?.(copie) === true;
        copie.animate(
          [
            { opacity: opacite },
            ...(attend ? [{ opacity: opacite, offset: 0.7 }] : []),
            { opacity: 0 },
          ],
          { duration: r.ms, easing: 'ease-in', fill: 'forwards' },
        );
        // La minuterie, et non la fin de l'animation : un onglet caché ne garde pas la copie.
        let quitter = () => {};
        const retirer = () => {
          clearTimeout(enPartance.get(retirer));
          enPartance.delete(retirer);
          quitter();
          copie.remove();
        };
        enPartance.set(retirer, setTimeout(retirer, r.ms));
        quitter = r.abonner(() => {
          if (!r.permis()) retirer();
        });
      });
    };
  }, []);

  return <span ref={repere} hidden />;
}
