import { useLayoutEffect } from 'react';

/** Le plus petit corps d'un texte lu du fond de la salle (px). */
export const CORPS_PLANCHER = 16;

/**
 * Le plus grand corps, d'un pixel en un pixel, auquel le texte tient ; le plancher si aucun.
 * Fonction pure : `tient(px)` mesure.
 *
 * @param {number} depart corps voulu par la feuille de style, en px
 * @param {(px: number) => boolean} tient
 * @returns {number}
 */
export function corpsQuiTient(depart, tient) {
  let px = depart;
  while (px > CORPS_PLANCHER && !tient(px)) px = Math.max(CORPS_PLANCHER, px - 1);
  return px;
}

/**
 * Fait tenir un texte dans sa boîte : le corps de la feuille de style, réduit seulement s'il
 * déborde. Au plancher, la boîte défile (au doigt ou au clavier). Mesuré de nouveau quand la
 * fenêtre change de taille et quand les polices arrivent.
 *
 * @param {{ current: HTMLElement|null }} ref la boîte, de hauteur bornée
 * @param {string} cle le texte montré
 */
export function useTexteQuiTient(ref, cle) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ajuster = () => {
      el.style.fontSize = '';
      const depart = parseFloat(getComputedStyle(el).fontSize);
      const deborde = () => el.scrollHeight > el.clientHeight;
      if (deborde()) {
        const px = corpsQuiTient(depart, (essai) => {
          el.style.fontSize = `${essai}px`;
          return !deborde();
        });
        el.style.fontSize = `${px}px`;
      }
      if (deborde()) el.tabIndex = 0;
      else el.removeAttribute('tabindex');
    };
    let monte = true;
    ajuster();
    document.fonts?.ready?.then(() => {
      if (monte) ajuster();
    });
    window.addEventListener('resize', ajuster);
    return () => {
      monte = false;
      window.removeEventListener('resize', ajuster);
    };
  }, [ref, cle]);
}
