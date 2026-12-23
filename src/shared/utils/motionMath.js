/** Calcule la progression de scroll (0–1) pour une fenêtre ou un élément scrollable. */
export function computeScrollProgress({ scrollTop, scrollHeight, clientHeight }) {
  const max = scrollHeight - clientHeight;
  if (max <= 0) return 0;
  return Math.min(1, Math.max(0, scrollTop / max));
}

/** Valeur interpolée pour un compteur animé (ease-out cubique). */
export function easeOutCubic(t) {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

/** Valeur arrondie d'un compteur animé entre start et end. */
export function countUpValue(start, end, progress) {
  const from = Number(start);
  const to = Number(end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return end;
  const eased = easeOutCubic(progress);
  return Math.round(from + (to - from) * eased);
}

/** Parse rootMargin IntersectionObserver (1 à 4 valeurs, unités px, ordre du raccourci CSS). */
export function parseRootMargin(rootMargin = '0px') {
  const [top = 0, right = top, bottom = top, left = right] = (
    String(rootMargin).match(/\S+/g) || []
  )
    .slice(0, 4)
    .map((value) => Number(/^(-?\d+(?:\.\d+)?)(px)?$/.exec(value)?.[1] || 0));
  return { top, right, bottom, left };
}

/**
 * Ratio d'intersection cible / zone utile (aligné sur IntersectionObserver + rootMargin).
 * @param {Element} el
 * @param {{ rootMargin?: string, threshold?: number, viewport?: { top?: number, left?: number, width: number, height: number } }} [options]
 */
export function isElementScrollRevealVisible(el, options = {}) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const { rootMargin = '0px 0px -80px 0px', threshold = 0.08, viewport = null } = options;
  // Sans cadre fourni, celui de la fenêtre : un élément mesurable suppose un navigateur.
  const {
    top = 0,
    left = 0,
    width,
    height,
  } = viewport || { width: window.innerWidth, height: window.innerHeight };
  const margin = parseRootMargin(rootMargin);
  const rootTop = top - margin.top;
  const rootLeft = left - margin.left;
  const rootBottom = top + height + margin.bottom;
  const rootRight = left + width + margin.right;
  const rect = el.getBoundingClientRect();
  const intersectTop = Math.max(rect.top, rootTop);
  const intersectLeft = Math.max(rect.left, rootLeft);
  const intersectBottom = Math.min(rect.bottom, rootBottom);
  const intersectRight = Math.min(rect.right, rootRight);
  const w = Math.max(0, intersectRight - intersectLeft);
  const h = Math.max(0, intersectBottom - intersectTop);
  const intersectArea = w * h;
  const targetArea = Math.max(1, rect.width * rect.height);
  const ratio = intersectArea / targetArea;
  const minRatio = Math.max(0, Math.min(1, Number(threshold) || 0));
  return ratio >= minRatio;
}
