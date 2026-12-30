import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePctMapViewport } from '../../shared/pct-map/usePctMapViewport.js';

/** Cibles qui ne démarrent pas un pan du plateau : repères, poignées d'édition, boutons. */
function isGlBoardGestureTarget(target) {
  return Boolean(
    target?.closest?.(
      '.gl-board-marker, .gl-pct-edit-overlay, .gl-board-zoom-controls, button, a, [data-pct-no-pan]',
    ),
  );
}

/**
 * Gestes des plateaux Gnomes & Licornes — adaptateur mince du moteur de carte partagé
 * `usePctMapViewport` (lot 2 du plan de convergence). Jusqu'ici les plateaux ne connaissaient
 * que le clic (`toImagePct`) ; ils gagnent pan, molette, pinch + déplacement, double-tap et
 * inertie, en mode « scène » (calque monde = cadre, image en `object-fit: contain`).
 *
 * L'API historique est conservée : `containerRef`, `imageRef`, `toImagePct(clientX, clientY)`
 * → `{ x, y }` bornés 0–100 (ou `null` hors cadre mesurable). Le moteur complet est exposé
 * sous `viewport` et ses membres utiles sont aplatis (`worldRef`, `fitRect`, `fitMap`, …).
 *
 * @param {object} [options]
 * @param {string} [options.imageSrc] source de l'image (remesure quand elle change).
 * @param {boolean} [options.enabled=true] pan/zoom actifs (à couper pendant un glisser d'édition).
 * @param {boolean} [options.panEnabled=true] pan au pointeur seul (molette/pinch restent actifs).
 * @param {(target: Element) => boolean} [options.isGestureTarget] cibles exclues du pan.
 * @param {string} [options.resetKey] changement de plateau : réajustement.
 * @param {boolean} [options.doubleTapZoom=true]
 * @param {Function|null} [options.homeView] vue de repos du plateau (`useGlCadrageDuPlateau`) ;
 *   sans elle, l'image entière.
 */
export function useGlPctMapGestures({
  imageSrc = '',
  enabled = true,
  panEnabled = true,
  isGestureTarget = isGlBoardGestureTarget,
  resetKey = '',
  doubleTapZoom = true,
  homeView = null,
} = {}) {
  const viewport = usePctMapViewport({
    imageSrc,
    contentMode: 'stage',
    enabled,
    panEnabled,
    onResize: 'clamp',
    // Les pions et leurs fanions grossissent moins que le plateau (`gl-pions.css`).
    scaleProperty: '--gl-zoom',
    resetKey,
    doubleTapZoom,
    homeView,
    isGestureTarget,
  });

  const { containerRef, worldRef, imgRef, toImagePct: viewportToImagePct } = viewport;

  /** Pointeur (client) → `{ x, y }` en % du rectangle image, bornés 0–100 (contrat GL). */
  const toImagePct = useCallback(
    (clientX, clientY) => {
      const p = viewportToImagePct(clientX, clientY, { clamp: true });
      if (!p || p.xp == null || p.yp == null) return null;
      return { x: p.xp, y: p.yp };
    },
    [viewportToImagePct],
  );

  return useMemo(
    () => ({
      containerRef,
      imageRef: imgRef,
      worldRef,
      toImagePct,
      viewport,
      fitRect: viewport.fitRect,
      imgSize: viewport.imgSize,
      committed: viewport.committed,
      touchAction: viewport.touchAction,
      fitMap: viewport.fitMap,
      fitMapAnimated: viewport.fitMapAnimated,
      zoomBy: viewport.zoomBy,
      focusOnPct: viewport.focusOnPct,
      flyToPctBounds: viewport.flyToPctBounds,
      restoreViewAnimated: viewport.restoreViewAnimated,
      getViewSnapshot: viewport.getViewSnapshot,
      consumeSkipClick: viewport.consumeSkipClick,
    }),
    [containerRef, imgRef, worldRef, toImagePct, viewport],
  );
}

export { isGlBoardGestureTarget };

/** Loupe de précision (lot ecrans-10) : appui long avant que le plateau ne grossisse. */
export const LOUPE_DELAI_MS = 450;
/** Grossissement de la loupe. */
export const LOUPE_ZOOM = 2;
/** Un doigt qui bouge plus que cela avant la loupe fait un pan, pas un appui long. */
const LOUPE_TOLERANCE_PX = 10;
/** Le clic que le navigateur envoie après le relâcher de la loupe est avalé dans ce délai. */
const LOUPE_CLIC_AVALE_MS = 700;

/**
 * La loupe de précision de la fouille (table de jeu, lot ecrans-10, étape 5). En mode fouille,
 * sur écran tactile : un doigt posé 450 ms grossit le paysage × 2 sous lui (transformation CSS
 * locale du calque de l'image : classe `is-loupe` et origine `--gl-loupe-ox/oy` sur le cadre) ;
 * relâcher fouille **une fois** au point sous le doigt ; glisser hors du plateau, ou un second
 * doigt, annule. Un toucher bref fouille comme avant (le clic du plateau, que la loupe ne touche
 * pas). Aucun texte.
 *
 * Le pan et le pincement du plateau : un doigt qui bouge avant 450 ms fait un pan, comme avant,
 * et la loupe ne s'ouvre pas ; un second doigt (pincement) l'annule. Pendant la loupe, le doigt
 * vise : ses mouvements ne déplacent plus le plateau (ils sont retenus avant le moteur de la
 * carte). Au relâcher, la vue revient telle qu'elle était.
 *
 * @param {object} options
 * @param {boolean} options.enabled fouille armée, table allumée, hors projection
 * @param {{ current: HTMLElement|null }} options.containerRef le cadre du plateau
 * @param {(pct: { x: number, y: number }) => void} options.onFouille point en % du plateau
 */
export function useGlLoupeDePrecision({ enabled = false, containerRef, onFouille }) {
  const onFouilleRef = useRef(onFouille);
  onFouilleRef.current = onFouille;

  useEffect(() => {
    const cadre = containerRef?.current;
    if (!enabled || !cadre?.addEventListener) return undefined;
    let geste = null;
    let avaler = null;
    const calque = () => cadre.querySelector('.gl-board-fit-layer');

    const fermer = () => {
      cadre.classList.remove('is-loupe');
      cadre.style.removeProperty('--gl-loupe-ox');
      cadre.style.removeProperty('--gl-loupe-oy');
    };
    const avalerLeClic = () => {
      clearTimeout(avaler);
      avaler = setTimeout(() => {
        avaler = null;
      }, LOUPE_CLIC_AVALE_MS);
    };
    const annuler = () => {
      if (!geste) return;
      clearTimeout(geste.minuteur);
      if (geste.loupe) {
        fermer();
        avalerLeClic();
      }
      geste = null;
    };
    const ouvrir = () => {
      if (!geste) return;
      const c = calque();
      const rect = c?.getBoundingClientRect?.();
      if (!rect || !(rect.width > 0)) {
        geste = null;
        return;
      }
      // Origine dans le repère propre du calque (le moteur peut déjà l'avoir agrandi).
      const echelle = c.offsetWidth > 0 ? rect.width / c.offsetWidth : 1;
      cadre.style.setProperty('--gl-loupe-ox', `${(geste.x - rect.left) / echelle}px`);
      cadre.style.setProperty('--gl-loupe-oy', `${(geste.y - rect.top) / echelle}px`);
      cadre.classList.add('is-loupe');
      geste.loupe = true;
    };

    const onDown = (event) => {
      if (event.pointerType !== 'touch') return;
      if (geste) {
        // Un second doigt : c'est un pincement, la loupe s'efface.
        annuler();
        return;
      }
      geste = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        x0: event.clientX,
        y0: event.clientY,
        loupe: false,
        minuteur: setTimeout(ouvrir, LOUPE_DELAI_MS),
      };
    };
    const onMove = (event) => {
      if (!geste || event.pointerId !== geste.id) return;
      geste.x = event.clientX;
      geste.y = event.clientY;
      if (!geste.loupe) {
        if (Math.hypot(geste.x - geste.x0, geste.y - geste.y0) > LOUPE_TOLERANCE_PX) {
          clearTimeout(geste.minuteur);
          geste = null;
        }
        return;
      }
      // Le doigt vise : le plateau ne bouge pas sous lui.
      event.stopImmediatePropagation();
      if (event.cancelable) event.preventDefault();
    };
    const onUp = (event) => {
      if (!geste || event.pointerId !== geste.id) return;
      clearTimeout(geste.minuteur);
      const { loupe, x, y } = geste;
      geste = null;
      if (!loupe) return;
      const c = calque();
      const rect = c?.getBoundingClientRect?.();
      const bord = cadre.getBoundingClientRect?.();
      fermer();
      avalerLeClic();
      const dedans = bord && x >= bord.left && x <= bord.right && y >= bord.top && y <= bord.bottom;
      if (!dedans || !rect || !(rect.width > 0) || !(rect.height > 0)) return;
      const pct = {
        x: ((x - rect.left) / rect.width) * 100,
        y: ((y - rect.top) / rect.height) * 100,
      };
      if (pct.x < 0 || pct.x > 100 || pct.y < 0 || pct.y > 100) return;
      onFouilleRef.current?.(pct);
    };
    const onCancel = (event) => {
      if (geste && event.pointerId === geste.id) annuler();
    };
    const onClick = (event) => {
      if (!avaler) return;
      clearTimeout(avaler);
      avaler = null;
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    const onTouchMove = (event) => {
      if (!geste?.loupe) return;
      event.stopImmediatePropagation();
      if (event.cancelable) event.preventDefault();
    };
    const onContextMenu = (event) => {
      if (geste) event.preventDefault();
    };

    const capture = { capture: true };
    const captureActive = { capture: true, passive: false };
    cadre.addEventListener('pointerdown', onDown, capture);
    cadre.addEventListener('pointermove', onMove, captureActive);
    cadre.addEventListener('pointerup', onUp, capture);
    cadre.addEventListener('pointercancel', onCancel, capture);
    cadre.addEventListener('click', onClick, capture);
    cadre.addEventListener('touchmove', onTouchMove, captureActive);
    cadre.addEventListener('contextmenu', onContextMenu, capture);
    return () => {
      cadre.removeEventListener('pointerdown', onDown, capture);
      cadre.removeEventListener('pointermove', onMove, captureActive);
      cadre.removeEventListener('pointerup', onUp, capture);
      cadre.removeEventListener('pointercancel', onCancel, capture);
      cadre.removeEventListener('click', onClick, capture);
      cadre.removeEventListener('touchmove', onTouchMove, captureActive);
      cadre.removeEventListener('contextmenu', onContextMenu, capture);
      if (geste) clearTimeout(geste.minuteur);
      clearTimeout(avaler);
      fermer();
    };
  }, [enabled, containerRef]);
}
