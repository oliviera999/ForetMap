import { useEffect, useState } from 'react';

/** Rapport largeur / hauteur des peintures de plateau (1376 × 768), tant que l'image n'est pas lue. */
export const RATIO_PLATEAU_DEFAUT = Object.freeze({ largeur: 1376, hauteur: 768 });

/**
 * Le rapport de l'image du plateau de la projection (lot projection-4, étape 1) : lu sur l'image
 * chargée (`img.gl-board-image`, `naturalWidth` / `naturalHeight`), 1376 / 768 sinon. La boîte du
 * plateau prend ce rapport une fois pour toutes : sa taille ne change plus pendant le tour.
 *
 * @param {{ current: HTMLElement|null }} ref la cellule du plateau
 * @param {unknown} [cle] relit l'image quand elle change (le plateau a été remonté)
 * @returns {{ largeur: number, hauteur: number }}
 */
export function useRatioDuPlateau(ref, cle = null) {
  const [ratio, setRatio] = useState(RATIO_PLATEAU_DEFAUT);
  useEffect(() => {
    const cellule = ref?.current;
    if (!cellule) return undefined;
    const lire = (img) => {
      const largeur = Number(img?.naturalWidth) || 0;
      const hauteur = Number(img?.naturalHeight) || 0;
      // Une image de repli d'un point (ou pas encore décodée) ne dit rien du plateau.
      if (largeur > 1 && hauteur > 1) {
        setRatio((r) =>
          r.largeur === largeur && r.hauteur === hauteur ? r : { largeur, hauteur },
        );
      }
    };
    const deja = cellule.querySelector('img.gl-board-image');
    if (deja?.complete) lire(deja);
    // `load` ne remonte pas : on l'écoute à la capture.
    const surCharge = (event) => {
      const img = event.target;
      if (img instanceof HTMLImageElement && img.classList.contains('gl-board-image')) lire(img);
    };
    cellule.addEventListener('load', surCharge, true);
    return () => cellule.removeEventListener('load', surCharge, true);
  }, [ref, cle]);
  return ratio;
}
