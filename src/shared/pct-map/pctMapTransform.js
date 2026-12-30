/**
 * Géométrie pure du pan/zoom d'une carte « % image » (noyau carte partagé, lot 2 du plan de
 * convergence — `docs/AUDIT_CONVERGENCE_APPS_2026-09.md` §5.2 « Noyau carte »).
 *
 * Transform = `{ x, y, s }` : translation écran (px) + échelle appliquées au calque monde
 * (`transform-origin: 0 0`). Le contenu (image en px naturels pour la carte de travail, scène
 * entière pour la Visite et les plateaux G&L) mesure `content.w × content.h` px à l'échelle 1.
 *
 * Généralise l'ancien calcul de la Visite (bornes [1, 8], contenu = scène) :
 *   - bornes « contain » : le contenu ne sort jamais du cadre quand il est plus grand que lui,
 *     et reste entièrement dans le cadre quand il est plus petit (dézoom sous le cadre autorisé) ;
 *   - échelle minimale paramétrable (au-dessous de l'échelle d'ajustement) ;
 *   - élasticité : dépassement amorti pendant le geste, retour en butée en fin de geste.
 * Aucune dépendance DOM : testable en environnement node.
 */

/** Bornes d'échelle par défaut (mêmes valeurs que la carte de travail et la Visite). */
export const PCT_MAP_SCALE_MIN_DEFAULT = 0.15;
export const PCT_MAP_SCALE_MAX_DEFAULT = 8;

/** Part du dépassement restituée pendant un geste (effet « élastique »). */
export const PCT_MAP_ELASTIC_RATIO = 0.35;

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Borne une échelle dans `[min, max]` ; valeur non numérique ou nulle → `min`.
 * @param {number} scale
 * @param {{ min?: number, max?: number }} [limits]
 */
export function clampPctMapScale(
  scale,
  { min = PCT_MAP_SCALE_MIN_DEFAULT, max = PCT_MAP_SCALE_MAX_DEFAULT } = {},
) {
  const lo = Math.max(1e-6, num(min, PCT_MAP_SCALE_MIN_DEFAULT));
  const hi = Math.max(lo, num(max, PCT_MAP_SCALE_MAX_DEFAULT));
  const s = num(scale, 0) > 0 ? Number(scale) : lo;
  return Math.max(lo, Math.min(hi, s));
}

/**
 * Transformation d'ajustement : contenu entier visible, centré dans le cadre, sans agrandir
 * au-delà de `maxFitScale` (1 par défaut : une image plus petite que le cadre n'est pas étirée).
 * @param {{ w: number, h: number }} content taille du contenu à l'échelle 1.
 * @param {{ w: number, h: number }} stage taille du cadre (px).
 * @param {{ maxFitScale?: number }} [options]
 * @returns {{ x: number, y: number, s: number }}
 */
export function fitPctMapTransform(content, stage, { maxFitScale = 1 } = {}) {
  const cw = Math.max(1, num(content?.w, 1));
  const ch = Math.max(1, num(content?.h, 1));
  const sw = Math.max(1, num(stage?.w, 1));
  const sh = Math.max(1, num(stage?.h, 1));
  const s = Math.min(sw / cw, sh / ch, num(maxFitScale, 1) > 0 ? Number(maxFitScale) : 1);
  return { x: (sw - cw * s) / 2, y: (sh - ch * s) / 2, s };
}

/**
 * Intervalle autorisé d'une translation sur un axe : contenu plus grand que le cadre →
 * `[stage − content·s, 0]` (jamais de bord visible) ; plus petit → `[0, stage − content·s]`
 * (entièrement dans le cadre).
 *
 * `before` / `after` retirent de chaque bord la part du cadre **recouverte par autre chose**
 * (une feuille basse posée en bas de l'écran, une barre d'étape). Le contenu est alors autorisé
 * à glisser sous ce qui le recouvre : sans cela, un lieu situé dans le bas du plan ne pouvait
 * **jamais** être amené dans la bande encore visible — la butée « contain » interdisait de
 * dépasser le bord du plan, quel que soit le zoom
 * (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B2). Par défaut (0, 0), l'intervalle est
 * exactement celui d'avant.
 *
 * @param {number} contentPx taille du contenu à l'échelle 1
 * @param {number} stagePx taille du cadre
 * @param {number} scale
 * @param {{ before?: number, after?: number }} [covered] bords recouverts, en px de cadre
 * @returns {{ lo: number, hi: number }}
 */
export function pctMapAxisRange(contentPx, stagePx, scale, covered = null) {
  const stage = num(stagePx, 0);
  const content = num(contentPx, 0) * num(scale, 1);
  const before = Math.max(0, num(covered?.before));
  const after = Math.max(0, num(covered?.after));
  // Le contenu doit couvrir la bande visible `[before, stage − after]`.
  const lowest = stage - after - content;
  return { lo: Math.min(before, lowest), hi: Math.max(before, lowest) };
}

/**
 * Borne une transformation candidate au cadre (« contain »).
 * Sans cadre exploitable, seule l'échelle est bornée.
 * @param {{ x?: number, y?: number, s?: number }} next
 * `bounds.insets` (`{ top, right, bottom, left }`, px de cadre) déclare les bords du cadre
 * recouverts par une surcouche : le contenu peut y glisser (cf. `pctMapAxisRange`).
 * `bounds.rect` (`{ offsetX, offsetY, width, height }`, px à l'échelle 1) : la butée se fait sur ce
 * rectangle (l'image) et non sur tout le contenu. Plus petit que le cadre sur un axe, il y reste
 * centré : aucune bande vide n'est découverte d'un seul côté.
 *
 * @param {{ content: { w: number, h: number }, stage: { w: number, h: number }|null, min?: number, max?: number, insets?: { top?: number, right?: number, bottom?: number, left?: number }|null }} bounds
 * @returns {{ x: number, y: number, s: number }}
 */
export function clampPctMapTransform(next, bounds) {
  const s = clampPctMapScale(next?.s, bounds);
  const stage = bounds?.stage;
  if (!stage || !(num(stage.w) > 0) || !(num(stage.h) > 0)) {
    return { x: num(next?.x), y: num(next?.y), s };
  }
  const rect = bounds.rect;
  if (rect && num(rect.width) > 0 && num(rect.height) > 0) {
    const axis = (value, offset, size, stagePx) => {
      const start = num(value) + num(offset) * s;
      const free = stagePx - size * s;
      return (free >= 0 ? free / 2 : Math.min(0, Math.max(free, start))) - num(offset) * s;
    };
    return {
      x: axis(next?.x, rect.offsetX, num(rect.width), num(stage.w)),
      y: axis(next?.y, rect.offsetY, num(rect.height), num(stage.h)),
      s,
    };
  }
  const content = bounds.content || stage;
  const insets = bounds.insets || null;
  const rx = pctMapAxisRange(content.w, stage.w, s, {
    before: insets?.left,
    after: insets?.right,
  });
  const ry = pctMapAxisRange(content.h, stage.h, s, {
    before: insets?.top,
    after: insets?.bottom,
  });
  return {
    x: Math.min(rx.hi, Math.max(rx.lo, num(next?.x))),
    y: Math.min(ry.hi, Math.max(ry.lo, num(next?.y))),
    s,
  };
}

/**
 * Variante élastique pour les frames de geste : au-delà des butées, seule une fraction du
 * dépassement est restituée (`PCT_MAP_ELASTIC_RATIO`), le retour en butée se faisant en fin
 * de geste via `clampPctMapTransform`.
 */
export function elasticPctMapTransform(next, bounds, ratio = PCT_MAP_ELASTIC_RATIO) {
  const clamped = clampPctMapTransform(next, bounds);
  const k = Math.max(0, Math.min(1, num(ratio, PCT_MAP_ELASTIC_RATIO)));
  return {
    x: clamped.x + (num(next?.x) - clamped.x) * k,
    y: clamped.y + (num(next?.y) - clamped.y) * k,
    s: clamped.s,
  };
}

/**
 * Zoom vers `nextScale` en gardant le point (px, py) — coordonnées cadre en px —
 * visuellement fixe : x' = px − (px − x)·(s'/s). Résultat borné (`clamp`) ou élastique.
 * Sert la molette, le pinch (échelle = s₀·dist/dist₀), le double-tap et chaque pas des
 * animations de zoom.
 * @param {{ x?: number, y?: number, s?: number }} from
 * @param {number} px
 * @param {number} py
 * @param {number} nextScale
 * @param {object} bounds cf. `clampPctMapTransform`
 * @param {{ elastic?: boolean }} [options]
 */
export function zoomPctMapTransformToScale(
  from,
  px,
  py,
  nextScale,
  bounds,
  { elastic = false } = {},
) {
  const fromScale = num(from?.s, 1) > 0 ? Number(from.s) : 1;
  const s = clampPctMapScale(nextScale, bounds);
  const ratio = s / fromScale;
  const candidate = {
    s,
    x: num(px) - (num(px) - num(from?.x)) * ratio,
    y: num(py) - (num(py) - num(from?.y)) * ratio,
  };
  return elastic
    ? elasticPctMapTransform(candidate, bounds)
    : clampPctMapTransform(candidate, bounds);
}

/**
 * Pinch à deux doigts avec point médian vivant : le point du contenu qui était sous le
 * médian initial reste sous le médian courant (pinch + déplacement dans le même geste).
 * @param {{ x: number, y: number, s: number }} start transformation au début du pinch.
 * @param {{ x: number, y: number, dist: number }} startMid médian et écartement initiaux (px cadre).
 * @param {{ x: number, y: number, dist: number }} mid médian et écartement courants.
 * @param {object} bounds
 */
export function pinchPctMapTransform(start, startMid, mid, bounds) {
  const s0 = num(start?.s, 1) > 0 ? Number(start.s) : 1;
  const d0 = Math.max(1, num(startMid?.dist, 1));
  const d1 = Math.max(1, num(mid?.dist, 1));
  const s = clampPctMapScale(s0 * (d1 / d0), bounds);
  const ratio = s / s0;
  return elasticPctMapTransform(
    {
      s,
      x: num(mid?.x) - (num(startMid?.x) - num(start?.x)) * ratio,
      y: num(mid?.y) - (num(startMid?.y) - num(start?.y)) * ratio,
    },
    bounds,
  );
}

/**
 * Transformation qui place le point contenu (`xp`, `yp` en % du rectangle image) au centre
 * de la zone visible du cadre, à l'échelle `scale`, bornée au cadre.
 * @param {{ xp: number, yp: number }} pct
 * @param {number} scale
 * @param {object} bounds `{ content, stage, min, max }`
 * @param {{ offsetX?: number, offsetY?: number, width?: number, height?: number }} [fitRect]
 *   rectangle de l'image dans le contenu (mode « scène » : image en `object-fit: contain`).
 * @param {{ top?: number, right?: number, bottom?: number, left?: number }} [insets]
 *   marges en px scène (ex. hauteur d'une barre basse) pour centrer dans la zone encore visible.
 */
export function centerPctMapTransformOnPct(pct, scale, bounds, fitRect = null, insets = null) {
  const content = bounds?.content || { w: 1, h: 1 };
  const stage = bounds?.stage || { w: 1, h: 1 };
  const s = clampPctMapScale(scale, bounds);
  const fw = fitRect && num(fitRect.width) > 0 ? Number(fitRect.width) : num(content.w, 1);
  const fh = fitRect && num(fitRect.height) > 0 ? Number(fitRect.height) : num(content.h, 1);
  const fox = fitRect && num(fitRect.width) > 0 ? num(fitRect.offsetX) : 0;
  const foy = fitRect && num(fitRect.height) > 0 ? num(fitRect.offsetY) : 0;
  const cx = fox + (num(pct?.xp) / 100) * fw;
  const cy = foy + (num(pct?.yp) / 100) * fh;
  const insetTop = Math.max(0, num(insets?.top));
  const insetRight = Math.max(0, num(insets?.right));
  const insetBottom = Math.max(0, num(insets?.bottom));
  const insetLeft = Math.max(0, num(insets?.left));
  const visibleW = Math.max(1, num(stage.w) - insetLeft - insetRight);
  const visibleH = Math.max(1, num(stage.h) - insetTop - insetBottom);
  const targetX = insetLeft + visibleW / 2;
  const targetY = insetTop + visibleH / 2;
  return clampPctMapTransform({ s, x: targetX - cx * s, y: targetY - cy * s }, bounds);
}

/**
 * Cadrage d'un ensemble de points (% image) dans une zone visible : centre de leur boîte
 * englobante et plus grande échelle qui la fait tenir, marges comprises, bornée par
 * `[minScale, maxScale]`. Un point seul (ou des points confondus) prend `maxScale`.
 *
 * Ne calcule pas de translation : le centrage et la butée sur les bords du plan restent le
 * travail de `centerPctMapTransformOnPct`, appelé ensuite avec cette échelle.
 *
 * @param {Array<{ xp: number, yp: number }>} points
 * @param {{ visibleW: number, visibleH: number, fitRect: { width: number, height: number },
 *   paddingPx?: number, minScale?: number, maxScale?: number }} options
 * @returns {{ centerPct: { xp: number, yp: number }, scale: number }|null}
 */
export function fitPctBoundsView(
  points,
  {
    visibleW,
    visibleH,
    fitRect,
    paddingPx = 48,
    minScale = 1,
    maxScale = PCT_MAP_SCALE_MAX_DEFAULT,
  },
) {
  const pts = (points || []).filter(
    (p) => Number.isFinite(Number(p?.xp)) && Number.isFinite(Number(p?.yp)),
  );
  if (!pts.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    const x = Number(p.xp);
    const y = Number(p.yp);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const fw = Math.max(1, num(fitRect?.width, 1));
  const fh = Math.max(1, num(fitRect?.height, 1));
  const pad = Math.max(0, num(paddingPx));
  const availW = Math.max(1, num(visibleW, 1) - 2 * pad);
  const availH = Math.max(1, num(visibleH, 1) - 2 * pad);
  const boxW = ((maxX - minX) / 100) * fw;
  const boxH = ((maxY - minY) / 100) * fh;
  const sx = boxW > 1e-6 ? availW / boxW : Infinity;
  const sy = boxH > 1e-6 ? availH / boxH : Infinity;
  const lo = num(minScale, 1) > 0 ? Number(minScale) : 1;
  const hi = Math.max(lo, num(maxScale, PCT_MAP_SCALE_MAX_DEFAULT));
  const scale = Math.min(hi, Math.max(lo, Math.min(sx, sy)));
  return { centerPct: { xp: (minX + maxX) / 2, yp: (minY + maxY) / 2 }, scale };
}

/**
 * Vue courante exprimée **indépendamment du cadre** : point du plan au centre du cadre (% du
 * rectangle image) et zoom relatif à l'échelle d'ajustement. C'est ce qui permet de passer la
 * vue d'un moteur à un autre (consultation ↔ édition de la carte de travail) ou d'un cadre à un
 * autre (redimensionnement) sans retomber sur la carte entière.
 * @param {{ transform: { x: number, y: number, s: number }, stage: { w: number, h: number },
 *   fitRect: { offsetX?: number, offsetY?: number, width: number, height: number },
 *   fitScale?: number }} view `fitRect` : rectangle image dans le contenu à l'échelle 1 ;
 *   `fitScale` : échelle d'ajustement (1 en mode scène).
 * @returns {{ xp: number, yp: number, zoom: number }|null} `null` si la vue n'est pas mesurée.
 */
export function pctMapViewSnapshot({ transform, stage, fitRect, fitScale = 1 } = {}) {
  const s = num(transform?.s, 0);
  const sw = num(stage?.w, 0);
  const sh = num(stage?.h, 0);
  const fw = num(fitRect?.width, 0);
  const fh = num(fitRect?.height, 0);
  const fit = num(fitScale, 0);
  if (!(s > 0) || !(sw > 0) || !(sh > 0) || !(fw > 1) || !(fh > 1) || !(fit > 0)) return null;
  const wx = (sw / 2 - num(transform.x)) / s;
  const wy = (sh / 2 - num(transform.y)) / s;
  return {
    xp: ((wx - num(fitRect.offsetX)) / fw) * 100,
    yp: ((wy - num(fitRect.offsetY)) / fh) * 100,
    zoom: s / fit,
  };
}

/**
 * Transformation qui restitue une vue capturée par `pctMapViewSnapshot` dans un cadre donné :
 * même point du plan au centre, même zoom relatif à l'ajustement, bornée au cadre.
 * @param {{ xp: number, yp: number, zoom: number }} snapshot
 * @param {object} bounds `{ content, stage, min, max }` (cf. `clampPctMapTransform`)
 * @param {{ fitScale?: number, fitRect?: object|null }} [options]
 * @returns {{ x: number, y: number, s: number }|null}
 */
export function pctMapTransformFromViewSnapshot(
  snapshot,
  bounds,
  { fitScale = 1, fitRect = null } = {},
) {
  const zoom = num(snapshot?.zoom, 0);
  if (
    !(zoom > 0) ||
    !Number.isFinite(Number(snapshot?.xp)) ||
    !Number.isFinite(Number(snapshot?.yp))
  )
    return null;
  const fit = num(fitScale, 1) > 0 ? Number(fitScale) : 1;
  return centerPctMapTransformOnPct(
    { xp: Number(snapshot.xp), yp: Number(snapshot.yp) },
    zoom * fit,
    bounds,
    fitRect,
  );
}

/**
 * Le rectangle qu'occupe l'image à l'écran (px, dans le cadre) sous une transformation donnée.
 * @returns {{ left: number, top: number, width: number, height: number }}
 */
export function pctMapImageRect(transform, fitRect) {
  const s = num(transform?.s, 1);
  return {
    left: num(transform?.x) + num(fitRect?.offsetX) * s,
    top: num(transform?.y) + num(fitRect?.offsetY) * s,
    width: num(fitRect?.width) * s,
    height: num(fitRect?.height) * s,
  };
}

/** L'inverse : la transformation qui pose l'image sur `rect` (sa largeur commande l'échelle). */
export function pctMapTransformForImageRect(rect, fitRect) {
  const width = num(fitRect?.width);
  if (!(width > 0) || !(num(rect?.width) > 0)) return null;
  const s = num(rect.width) / width;
  return {
    x: num(rect.left) - num(fitRect.offsetX) * s,
    y: num(rect.top) - num(fitRect.offsetY) * s,
    s,
  };
}

/** Accélération de retombée de l'inertie (px/ms²) — décroissance exponentielle de la vitesse. */
export const PCT_MAP_INERTIA_FRICTION = 0.0045;
/** Vitesse (px/ms) sous laquelle un relâchement ne déclenche pas d'inertie. */
export const PCT_MAP_INERTIA_MIN_VELOCITY = 0.05;
/** Vitesse (px/ms) sous laquelle l'inertie s'arrête. */
export const PCT_MAP_INERTIA_STOP_VELOCITY = 0.02;

/**
 * Vitesse (px/ms) estimée à partir des derniers échantillons d'un déplacement.
 * @param {Array<{ x: number, y: number, t: number }>} samples chronologiques.
 * @param {{ windowMs?: number }} [options] fenêtre d'échantillons prise en compte (défaut 100 ms).
 * @returns {{ vx: number, vy: number }}
 */
export function pctMapReleaseVelocity(samples, { windowMs = 100 } = {}) {
  const list = Array.isArray(samples) ? samples.filter(Boolean) : [];
  if (list.length < 2) return { vx: 0, vy: 0 };
  const last = list[list.length - 1];
  let first = list[0];
  for (let i = list.length - 2; i >= 0; i -= 1) {
    if (last.t - list[i].t > windowMs) break;
    first = list[i];
  }
  const dt = num(last.t) - num(first.t);
  if (!(dt > 0)) return { vx: 0, vy: 0 };
  return { vx: (num(last.x) - num(first.x)) / dt, vy: (num(last.y) - num(first.y)) / dt };
}

/**
 * Pas d'inertie : avance la translation selon la vitesse courante puis freine.
 * @param {{ x: number, y: number, s: number }} tx
 * @param {{ vx: number, vy: number }} velocity px/ms.
 * @param {number} dtMs
 * @param {object} bounds
 * @returns {{ tx: { x: number, y: number, s: number }, velocity: { vx: number, vy: number }, done: boolean }}
 */
export function pctMapInertiaStep(tx, velocity, dtMs, bounds) {
  const dt = Math.max(0, Math.min(64, num(dtMs, 16)));
  const decay = Math.exp(-PCT_MAP_INERTIA_FRICTION * dt * 4);
  const vx = num(velocity?.vx) * decay;
  const vy = num(velocity?.vy) * decay;
  const moved = { x: num(tx?.x) + vx * dt, y: num(tx?.y) + vy * dt, s: num(tx?.s, 1) };
  const clamped = clampPctMapTransform(moved, bounds);
  // Butée atteinte sur un axe : la vitesse y est annulée (pas de rebond).
  const nextVx = Math.abs(clamped.x - moved.x) > 1e-6 ? 0 : vx;
  const nextVy = Math.abs(clamped.y - moved.y) > 1e-6 ? 0 : vy;
  const done = Math.hypot(nextVx, nextVy) < PCT_MAP_INERTIA_STOP_VELOCITY;
  return { tx: clamped, velocity: { vx: nextVx, vy: nextVy }, done };
}

/** Égalité approchée de deux transformations (évite un re-render sans changement visible). */
export function pctMapTransformEquals(a, b, { epsilon = 0.5, scaleEpsilon = 1e-4 } = {}) {
  if (!a || !b) return false;
  return (
    Math.abs(num(a.x) - num(b.x)) < epsilon &&
    Math.abs(num(a.y) - num(b.y)) < epsilon &&
    Math.abs(num(a.s, 1) - num(b.s, 1)) < scaleEpsilon
  );
}
