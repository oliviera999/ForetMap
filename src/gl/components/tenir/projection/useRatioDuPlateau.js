import { useEffect, useMemo, useState } from 'react';
import { plateauBoardImg } from '../../../assets/index.js';
import { useGlAssetsReady } from '../../GLFeuilletIllustration.jsx';
import { rapportUtile, zoneUtile } from '../../../utils/glCadrageDuPlateau.js';

/** Taille des peintures de plateau (1376 × 768), tant que l'image n'est pas lue. */
export const RATIO_PLATEAU_DEFAUT = Object.freeze({ largeur: 1376, hauteur: 768 });

const cheminDe = (url) => {
  try {
    return new URL(String(url), window.location.href).pathname;
  } catch (_) {
    return String(url || '');
  }
};

/**
 * Le rapport largeur / hauteur du cadre du plateau de la projection (lot projection-4, étape 1 ;
 * peinture utile depuis le 30/12/2026).
 *
 * La taille de l'image est lue sur l'image chargée (`img.gl-board-image`), 1376 × 768 sinon ; la
 * bordure peinte est retirée (`zoneUtile`). Rien ne vient du cadre lui-même : il prend cette forme
 * une fois pour toutes, sans boucle de mesure.
 *
 * L'image affichée n'est celle du plateau que si son adresse est celle de la médiathèque
 * (`plateauBoardImg`). Une image déposée par le prof, une couverture ou le repli gardent leur
 * image entière : leurs bords ne sont pas ceux de la bordure peinte.
 *
 * @param {{ current: HTMLElement|null }} ref la cellule du plateau
 * @param {{ plateau?: number|null, markers?: Array<object>, cle?: unknown }} [options] `cle` relit
 *   l'image quand elle change (le plateau a été remonté)
 * @returns {number} largeur / hauteur
 */
export function useRatioDuPlateau(ref, { plateau = null, markers = [], cle = null } = {}) {
  const [image, setImage] = useState({ ...RATIO_PLATEAU_DEFAUT, src: null });
  useEffect(() => {
    const cellule = ref?.current;
    if (!cellule) return undefined;
    const lire = (img) => {
      const largeur = Number(img?.naturalWidth) || 0;
      const hauteur = Number(img?.naturalHeight) || 0;
      // Une image de repli d'un point (ou pas encore décodée) ne dit rien du plateau.
      if (largeur <= 1 || hauteur <= 1) return;
      const src = cheminDe(img.currentSrc || img.src);
      setImage((i) =>
        i.largeur === largeur && i.hauteur === hauteur && i.src === src
          ? i
          : { largeur, hauteur, src },
      );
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
  const medias = useGlAssetsReady();
  return useMemo(() => {
    const convention = medias && plateau ? plateauBoardImg(plateau) : null;
    // Image pas encore lue : la forme attendue, pour que le cadre ne change pas à son arrivée.
    const duPlateau = !image.src || (!!convention && cheminDe(convention) === image.src);
    const zone = zoneUtile({ plateau, imageDeposee: !duPlateau, markers });
    return rapportUtile(zone, image) || image.largeur / image.hauteur;
  }, [medias, plateau, markers, image]);
}
