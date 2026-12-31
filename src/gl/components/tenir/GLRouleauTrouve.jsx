import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/gl-trouvaille.css';
import { ROULEAU_SORT_A_MS, ROULEAU_VOL_MS } from '../../utils/glTrouvaille.js';
import { GL_TABLE_COULEURS, imageDeLaTable } from '../../utils/glTableDeJeu.js';
import { parcheminAnimable } from '../../hooks/useGlParchemin.js';

/**
 * Repère posé là où la question va s'ouvrir : `carte` (le rouleau se pose en haut de la carte du
 * moment) ou `plateau` (au tableau, la question s'ouvre au milieu du plateau).
 */
export const CIBLE_DU_ROULEAU = 'data-gl-cible-rouleau';

const borner = (v, max) => Math.max(24, Math.min(max - 24, v));

/** La place d'un élément dans la page, sans l'agrandissement ou le retour qui le déplace. */
function boiteSansMouvement(el) {
  let left = 0;
  let top = 0;
  for (let e = el; e; e = e.offsetParent) {
    left += e.offsetLeft;
    top += e.offsetTop;
  }
  return { left, top, width: el.offsetWidth, height: el.offsetHeight };
}

/** Où se pose le rouleau, et sa largeur : la carte qu'il va ouvrir, sans sortir de l'écran. */
function arrivee(cible) {
  const auPlateau = cible?.getAttribute(CIBLE_DU_ROULEAU) === 'plateau';
  // Le grand plateau est peut-être en train de reprendre sa place : c'est elle qu'on vise.
  const boite = auPlateau ? boiteSansMouvement(cible) : cible?.getBoundingClientRect?.();
  if (!boite || !(boite.width > 0)) {
    return { x: window.innerWidth / 2, y: window.innerHeight / 3, largeur: 280 };
  }
  return {
    x: borner(boite.left + boite.width / 2, window.innerWidth),
    y: borner(boite.top + (auPlateau ? boite.height * 0.25 : 12), window.innerHeight),
    largeur: auPlateau ? boite.width * 0.55 : boite.width,
  };
}

/**
 * Le rouleau noué qui sort du point fouillé quand l'oiseau a fini de creuser, puis vole jusqu'à la
 * carte où la question va s'ouvrir. Il ne vole jamais au-dessus d'une question : `trouvaille`
 * s'efface dans le rendu qui l'ouvre. Décoratif (`aria-hidden`), sans texte.
 *
 * @param {object} p
 * @param {{ cle: string, x: number, y: number }|null} [p.trouvaille] point fouillé (0 à 1)
 */
export function GLRouleauTrouve({ trouvaille = null, prefersReducedMotion = false }) {
  const ancreRef = useRef(null);
  const rouleauRef = useRef(null);
  const [parti, setParti] = useState(null);
  const cle = trouvaille?.cle || null;
  const joue = Boolean(cle) && !prefersReducedMotion && parcheminAnimable();

  useEffect(() => {
    if (!joue) return undefined;
    const t = setTimeout(
      () => setParti({ cle, cible: document.querySelector(`[${CIBLE_DU_ROULEAU}]`) }),
      ROULEAU_SORT_A_MS,
    );
    return () => clearTimeout(t);
  }, [joue, cle]);

  const enVol = joue && parti?.cle === cle ? parti : null;
  useLayoutEffect(() => {
    const rouleau = rouleauRef.current;
    const depart = ancreRef.current?.getBoundingClientRect?.();
    if (!enVol || !rouleau || !depart) return undefined;
    const en = (x, y, echelle, tour) =>
      `translate(${x}px, ${y}px) scale(${echelle}) rotate(${tour}deg)`;
    const { left: x0, top: y0 } = depart;
    // Il vole, puis prend la largeur de la carte ; la cible qui bouge en route est suivie.
    const vol = () => {
      const { x, y, largeur } = arrivee(enVol.cible);
      const haut = Math.max(24, Math.min(y0, y) - 50);
      rouleau.style.setProperty('--gl-rouleau-l', `${Math.round(largeur)}px`);
      return [
        { opacity: 0, transform: en(x0, y0, 0.08, -20) },
        { opacity: 1, transform: en(x0, y0 - 44, 0.3, -10), offset: 0.35 },
        { opacity: 1, transform: en((x0 + x) / 2, haut, 0.6, 8), offset: 0.68 },
        { opacity: 1, transform: en(x, y, 1, 0) },
      ];
    };
    const animation = rouleau.animate(vol(), {
      duration: ROULEAU_VOL_MS,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    const observateur =
      enVol.cible && typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => animation.effect?.setKeyframes?.(vol()))
        : null;
    observateur?.observe(enVol.cible);
    return () => {
      observateur?.disconnect();
      animation.cancel();
    };
  }, [enVol]);

  if (!joue) return null;
  const url = imageDeLaTable('GL_page_rouleau');
  return (
    <>
      <span
        ref={ancreRef}
        className="gl-page-arrachee__ancre"
        aria-hidden="true"
        style={{
          '--gl-page-x': `${trouvaille.x * 100}%`,
          '--gl-page-y': `${trouvaille.y * 100}%`,
        }}
      />
      {enVol
        ? createPortal(
            <div
              ref={rouleauRef}
              className="gl-rouleau-trouve"
              data-testid="gl-rouleau-trouve"
              aria-hidden="true"
              style={{ '--gl-rouleau-papier': GL_TABLE_COULEURS.parchemin }}
            >
              {url ? <img src={url} alt="" /> : <div className="gl-rouleau-trouve__repli" />}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
