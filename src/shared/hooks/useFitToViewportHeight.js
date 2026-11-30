import { useLayoutEffect } from 'react';

/**
 * Hauteur disponible pour une carte entre son haut et le bas de l'écran.
 *
 * Fonction pure (testée à part) : toutes les longueurs sont en px.
 *
 * @param {object} p
 * @param {number} p.viewportHeight hauteur de la fenêtre visible.
 * @param {number} p.targetTop haut de l'élément en coordonnées **de document** (indépendant du
 *   défilement en cours).
 * @param {number} [p.tail] ce qui suit l'élément dans sa carte et doit rester visible (légende,
 *   marge intérieure).
 * @param {number} [p.bottomReserve] réserve basse (barre de navigation fixe, marge de `main`).
 * @returns {number} hauteur entière ≥ 0.
 */
export function computeViewportFitHeight({
  viewportHeight,
  targetTop,
  tail = 0,
  bottomReserve = 0,
}) {
  const vh = Number(viewportHeight) || 0;
  const top = Number(targetTop) || 0;
  const rest = (Number(tail) || 0) + (Number(bottomReserve) || 0);
  return Math.max(0, Math.floor(vh - top - rest));
}

/** Somme des défilements des ancêtres (et du document) : ramène un `getBoundingClientRect` au document. */
function scrollOffsetAbove(el) {
  let offset = 0;
  for (let node = el?.parentElement; node; node = node.parentElement) {
    offset += Number(node.scrollTop) || 0;
  }
  if (typeof window !== 'undefined') {
    const root = document.scrollingElement || document.documentElement;
    // `scrollingElement` est déjà compté dans la boucle s'il est un ancêtre ; window.scrollY sinon.
    if (!root || !root.contains(el)) offset += Number(window.scrollY) || 0;
  }
  return offset;
}

/**
 * Cale une carte sur la hauteur d'écran restante : pose la variable CSS `cssVar` (en px) sur
 * `containerRef`, mesurée du haut de `targetRef` au bas de la fenêtre, moins ce qui suit la cible
 * dans le conteneur et le rembourrage bas du `main` englobant (barre de navigation basse incluse).
 *
 * Pourquoi en JS : la hauteur de ce qui précède la carte (en-tête, onglets prof, bandeau Visite,
 * astuce) varie selon le shell et la largeur. Un plafond en `dvh` ne peut pas la connaître —
 * c'est ce qui faisait déborder la Visite connectée sur un écran de portable, alors que la
 * Visite invitée (presque rien au-dessus) tenait dans l'écran.
 *
 * La mesure ne dépend pas de la hauteur de la cible elle-même : la réappliquer après un
 * redimensionnement de la carte redonne la même valeur (pas de boucle avec ResizeObserver).
 *
 * @param {import('react').RefObject<HTMLElement>} containerRef reçoit la variable CSS.
 * @param {import('react').RefObject<HTMLElement>} targetRef élément dont le haut sert d'origine.
 * @param {object} [opts]
 * @param {boolean} [opts.enabled=true]
 * @param {string} [opts.cssVar='--fm-map-fit-h']
 * @param {number} [opts.gapPx=8] marge de confort sous la carte.
 */
export function useFitToViewportHeight(
  containerRef,
  targetRef,
  { enabled = true, cssVar = '--fm-map-fit-h', gapPx = 8 } = {},
) {
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (!enabled || typeof window === 'undefined') {
      container.style.removeProperty(cssVar);
      return undefined;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const box = containerRef.current;
      const target = targetRef.current;
      if (!box || !target || typeof target.getBoundingClientRect !== 'function') return;
      const targetRect = target.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const main = box.closest('main');
      const mainPadBottom = main ? parseFloat(window.getComputedStyle(main).paddingBottom) || 0 : 0;
      const viewportHeight = window.visualViewport?.height || window.innerHeight || 0;
      const next = computeViewportFitHeight({
        viewportHeight,
        targetTop: targetRect.top + scrollOffsetAbove(target),
        tail: Math.max(0, boxRect.bottom - targetRect.bottom),
        bottomReserve: mainPadBottom + gapPx,
      });
      const value = `${next}px`;
      if (box.style.getPropertyValue(cssVar) !== value) box.style.setProperty(cssVar, value);
    };
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener?.('resize', schedule);
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(schedule);
      ro.observe(container);
      // Ce qui précède la carte (en-tête, onglets) change de hauteur sans toucher le conteneur.
      if (document.body) ro.observe(document.body);
    }
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener?.('resize', schedule);
      ro?.disconnect();
    };
  }, [containerRef, targetRef, enabled, cssVar, gapPx]);
}
