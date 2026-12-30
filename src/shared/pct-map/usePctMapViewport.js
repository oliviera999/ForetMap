import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  getPrefersReducedMotion,
  subscribePrefersReducedMotion,
} from '../hooks/usePrefersReducedMotion.js';
import { pointToContainedRectPct } from './pctMapPointer.js';
import { mapOrientationStyle } from './pctMapOrientation.js';
import {
  PCT_MAP_INERTIA_MIN_VELOCITY,
  PCT_MAP_SCALE_MAX_DEFAULT,
  PCT_MAP_SCALE_MIN_DEFAULT,
  centerPctMapTransformOnPct,
  clampPctMapScale,
  clampPctMapTransform,
  elasticPctMapTransform,
  fitPctBoundsView,
  fitPctMapTransform,
  pctMapImageRect,
  pctMapInertiaStep,
  pctMapReleaseVelocity,
  pctMapTransformEquals,
  pctMapTransformForImageRect,
  pctMapTransformFromViewSnapshot,
  pctMapViewSnapshot,
  pinchPctMapTransform,
  zoomPctMapTransformToScale,
} from './pctMapTransform.js';
import { wheelZoomScaleFactor } from './pctMapWheelZoom.js';
import { computeContainRect } from './pctMapFit.js';

/**
 * Moteur de vue d'une carte « % image » — noyau carte partagé (lot 2 du plan de convergence,
 * `docs/AUDIT_CONVERGENCE_APPS_2026-09.md` §5.2 « Noyau carte »).
 *
 * Fusionne le meilleur des trois moteurs historiques :
 *   - `useMapGestures` (carte de travail ForetMap) : valeur vive dans une ref + un seul commit
 *     React par geste, `will-change` retiré au repos, molette normalisée, animation des boutons
 *     +/−, pan clavier, verrou tactile « la page défile d'abord » sur pointeur grossier ;
 *   - `useVisitMapTransform` + `visitMapTransform.js` (Visite) : bornes, `ResizeObserver`,
 *     re-clamp au redimensionnement ;
 *   - `useGlPctMapGestures` (plateaux G&L) : conversion clic → % du rectangle image « contain ».
 * Et ajoute ce qu'aucun n'avait : double-tap, pinch à médian vivant (pinch + déplacement),
 * inertie, retour élastique en butée.
 *
 * Deux modes de contenu :
 *   - `contentMode: 'image'` — le calque monde mesure l'image en px naturels ; l'ajustement est
 *     porté par la transformation (carte de travail : SVG en px image) ;
 *   - `contentMode: 'stage'` — le calque monde mesure le cadre ; l'image est en `object-fit:
 *     contain` dans un calque « fit » (`fitRect`) que les couches en % épousent (Visite, G&L).
 *
 * Aucune écriture réseau ici : le glisser d'un repère est un pilote externe
 * (`beginExternalDrag`) dont le produit décide de la persistance.
 *
 * @param {object} options
 * @param {string} [options.imageSrc] source de l'image (remesure quand elle change).
 * @param {'image'|'stage'} [options.contentMode='image']
 * @param {boolean} [options.enabled=true] gestes pan/zoom actifs.
 * @param {boolean} [options.panEnabled=true] pan au pointeur (un doigt / souris) ; à `false`, la
 *   molette, le pinch et les pilotes externes restent actifs (modes d'édition de la carte).
 * @param {number|((fitScale: number) => number)} [options.minScale] échelle minimale (absolue ou
 *   dérivée de l'échelle d'ajustement). Défaut : 0,15 en mode image, 0,5 × ajustement en mode scène.
 * @param {string} [options.scaleProperty] propriété CSS (`--…`) où le calque monde porte son échelle,
 *   image par image : ce qui est dedans peut grossir moins que la carte. Sans elle, rien n'est posé.
 * @param {number} [options.maxScale=8]
 * @param {boolean} [options.bounds=true] bornes « contain » (+ élastique pendant le geste).
 * @param {{ top?: number, right?: number, bottom?: number, left?: number }|null}
 *   [options.viewportInsets] bords du cadre **recouverts** par une surcouche (feuille basse,
 *   barre d'étape) : le contenu est autorisé à glisser dessous, de sorte qu'un point situé
 *   dans la partie masquée puisse être amené dans la bande encore visible
 *   (`docs/AUDIT_PLAN_NAVIGATION_2026-09-16-bis.md` B2).
 * @param {boolean} [options.doubleTapZoom=true]
 * @param {number} [options.doubleTapZoomFactor=2.5] échelle cible = ajustement × facteur.
 * @param {boolean} [options.inertia=true]
 * @param {boolean} [options.keyboardPan=false] flèches clavier (hors champs de saisie).
 * @param {boolean} [options.coarsePointerScrollLock=false] sur pointeur grossier, un doigt fait
 *   défiler la page tant que la carte n'est pas « activée » (pinch, bouton) ni zoomée.
 * @param {'fit'|'clamp'|'preserve'} [options.onResize='fit'] au redimensionnement du cadre :
 *   réajuster, seulement re-borner la vue courante, ou garder le même point du plan au centre
 *   et le même zoom relatif à l'ajustement.
 * @param {{ xp: number, yp: number, zoom: number }|null} [options.initialView] vue à restituer
 *   au premier ajustement une fois le contenu mesuré (lue au montage seulement), au lieu de la
 *   carte entière — cf. `pctMapViewSnapshot`.
 * @param {(frame: { stage: { w: number, h: number }, fitRect: object }) =>
 *   ({ xp: number, yp: number, zoom: number }|null)} [options.homeView] la vue « maison », quand ce
 *   n'est pas la carte entière : celle du premier ajustement, de `fitMap`, du retour au double
 *   toucher. Relue à chaque appel (elle peut suivre un pion). Tant que personne n'a touché la carte
 *   (`atHome`), un redimensionnement y revient ; ensuite il garde le même point au centre. Avec
 *   elle, la butée se fait sur l'image et le dézoom s'arrête à la carte entière. Sans elle, rien ne
 *   change.
 * @param {(target: Element) => boolean} [options.isGestureTarget] cibles qui ne démarrent pas de pan
 *   (boutons superposés, poignées d'édition…).
 * @param {(container: HTMLElement) => ({ w: number, h: number }|null)} [options.resolveStageBox]
 *   mesure du cadre imposée au conteneur (largeur/hauteur écrites en style) ; défaut : client box.
 * @param {number} [options.contentInsetPx=0] mode `stage` : marge intérieure (px) entre le cadre
 *   et le rectangle du contenu au cadrage d'ouverture — 0 conserve le comportement historique
 *   (G&L, plan, carte de travail).
 * @param {Array<{ current: Element|null }>} [options.observeRefs] éléments supplémentaires observés.
 * @param {string} [options.resetKey] changement de carte : réajustement.
 * @param {(fit: { fitScale: number, fitRect: object, stage: object }) => void} [options.onFit]
 * @param {(kind: string) => void} [options.onGestureStart]
 * @param {() => void} [options.onGestureEnd]
 */
/**
 * Ref « de rappel » à identité stable, lisible comme un objet (`ref.current`) et qui expose
 * l'élément en état React : les écouteurs et la mesure se (ré)attachent quand l'élément
 * apparaît après le montage (vue derrière un loader) ou change de nœud (portail plein écran).
 */
function useElementRef() {
  const [el, setEl] = useState(null);
  const ref = useMemo(() => {
    const fn = (node) => {
      fn.current = node;
      setEl(node);
    };
    fn.current = null;
    return fn;
  }, []);
  return [ref, el];
}

/**
 * Constante de temps (ms) du suivi continu de position. Trop courte, la caméra colle au bruit
 * du capteur ; trop longue, elle traîne derrière la personne. ~380 ms : le point reste au
 * centre à l'allure d'un piéton, sans transmettre les tremblements du GPS.
 */
export const PCT_MAP_FOLLOW_TAU_MS = 380;

/** Courbes d'animation de `animateTo`. */
/**
 * Lance `animateTo` et rend son issue : booléen si elle est déjà connue (pas d'animation),
 * promesse sinon — `true` à l'arrivée, `false` si un geste l'interrompt.
 */
function animateSettled(animateTo, target, { duration, easing, resolveTarget = null }) {
  let settled = null;
  let resolveLater = null;
  const finish = (value) => {
    if (resolveLater) resolveLater(value);
    else settled = value;
  };
  animateTo(target, {
    duration,
    easing,
    resolveTarget,
    onDone: () => finish(true),
    onCancel: () => finish(false),
  });
  if (settled !== null) return settled;
  return new Promise((resolve) => {
    resolveLater = resolve;
  });
}

const EASINGS = Object.freeze({
  out: (u) => 1 - (1 - u) ** 3,
  inOut: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
});

/** Annulation d'un rAF tolérante aux environnements sans `cancelAnimationFrame` (SSR, jsdom nu). */
function cancelRaf(id) {
  if (id != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
}

export function usePctMapViewport({
  imageSrc = '',
  contentMode = 'image',
  enabled = true,
  panEnabled = true,
  minScale,
  maxScale = PCT_MAP_SCALE_MAX_DEFAULT,
  scaleProperty = '',
  bounds = true,
  viewportInsets = null,
  doubleTapZoom = true,
  doubleTapZoomFactor = 2.5,
  inertia = true,
  keyboardPan = false,
  coarsePointerScrollLock = false,
  onResize = 'fit',
  isGestureTarget = null,
  resolveStageBox = null,
  contentInsetPx = 0,
  observeRefs = null,
  resetKey = '',
  initialView = null,
  homeView = null,
  onFit = null,
  onGestureStart = null,
  onGestureEnd = null,
} = {}) {
  const [containerRef, containerEl] = useElementRef();
  const [worldRef, worldEl] = useElementRef();
  const [imgRef, imgEl] = useElementRef();

  const tx = useRef({ x: 0, y: 0, s: 1 });
  const [committed, setCommitted] = useState({ x: 0, y: 0, s: 1 });
  const [imgSize, setImgSize] = useState({ w: 1, h: 1 });
  const imgSizeRef = useRef({ w: 1, h: 1 });
  const stageRef = useRef({ w: 0, h: 0 });
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const fitRectRef = useRef({ offsetX: 0, offsetY: 0, width: 0, height: 0 });
  const [fitRect, setFitRect] = useState({ offsetX: 0, offsetY: 0, width: 0, height: 0 });
  const [fitScale, setFitScale] = useState(1);
  const fitScaleRef = useRef(1);

  /** Vue à restituer au prochain ajustement où le contenu est mesuré (consommée une fois). */
  const pendingViewRef = useRef(initialView);
  const measuredResetKeyRef = useRef(resetKey);
  const measuredContainerRef = useRef(null);

  const moved = useRef(false);
  const skipClickRef = useRef(false);
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });
  const panSamples = useRef([]);
  const pinching = useRef(false);
  const pinchStart = useRef(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const animRafRef = useRef(null);
  /** Animation en vol, relue à chaque image : un redimensionnement peut la rediriger. */
  const animRef = useRef(null);
  /** Rappel d'annulation de l'animation ponctuelle en vol (`animateTo({ onCancel })`). */
  const animCancelRef = useRef(null);
  const followRafRef = useRef(null);
  const followRef = useRef(null);
  /** La vue courante est la vue « maison » (option `homeView`) : aucun geste depuis. */
  const homeRef = useRef(false);
  const [atHome, setAtHome] = useState(false);
  const applyRafRef = useRef(null);
  const commitRafRef = useRef(null);
  const commitTimerRef = useRef(null);
  const reducedMotionRef = useRef(false);
  const externalDragRef = useRef(null);
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [interactionEnabled, setInteractionEnabled] = useState(true);
  /** Orientation de vue (heading-up) : angle CSS + pivot en % contenu. */
  const [mapOrientation, setMapOrientationState] = useState({ deg: 0, originPct: null });
  const mapOrientationRef = useRef(mapOrientation);
  mapOrientationRef.current = mapOrientation;

  const setMapOrientation = useCallback((next) => {
    const deg = Number(next?.deg) || 0;
    const originPct =
      next?.originPct &&
      Number.isFinite(Number(next.originPct.xp)) &&
      Number.isFinite(Number(next.originPct.yp))
        ? { xp: Number(next.originPct.xp), yp: Number(next.originPct.yp) }
        : null;
    setMapOrientationState((prev) => {
      const sameOrigin =
        (prev.originPct == null && originPct == null) ||
        (prev.originPct &&
          originPct &&
          Math.abs(prev.originPct.xp - originPct.xp) < 1e-3 &&
          Math.abs(prev.originPct.yp - originPct.yp) < 1e-3);
      if (Math.abs((prev.deg || 0) - deg) < 0.05 && sameOrigin) return prev;
      return { deg, originPct };
    });
  }, []);

  /**
   * Le cap n'est publié que quelques fois par seconde (`useMapPosition`) : la transition CSS
   * relie deux angles successifs sur le compositeur, sans le moindre rendu React. C'est ce qui
   * remplace la rotation « par à-coups » d'un calque re-rendu à la cadence de la boussole.
   */
  const orientStyle = useMemo(
    () =>
      mapOrientationStyle(mapOrientation.deg, mapOrientation.originPct, {
        animated: !reducedMotionRef.current,
      }) || undefined,
    [mapOrientation],
  );

  const optionsRef = useRef({});
  optionsRef.current = {
    enabled,
    panEnabled,
    minScale,
    maxScale,
    scaleProperty,
    bounds,
    viewportInsets,
    doubleTapZoom,
    doubleTapZoomFactor,
    inertia,
    coarsePointerScrollLock,
    onResize,
    homeView,
    isGestureTarget,
    resolveStageBox,
    contentInsetPx,
    onFit,
    onGestureStart,
    onGestureEnd,
    contentMode,
    interactionEnabled,
    isCoarsePointer,
  };

  /** Taille du contenu à l'échelle 1 selon le mode. */
  const contentSize = useCallback(() => {
    if (optionsRef.current.contentMode === 'stage') {
      const st = stageRef.current;
      return { w: Math.max(1, st.w), h: Math.max(1, st.h) };
    }
    return { w: Math.max(1, imgSizeRef.current.w), h: Math.max(1, imgSizeRef.current.h) };
  }, []);

  const resolveMinScale = useCallback(() => {
    const opt = optionsRef.current;
    const fit = fitScaleRef.current || 1;
    if (typeof opt.minScale === 'function') return Number(opt.minScale(fit)) || 0.15;
    if (Number.isFinite(Number(opt.minScale)) && Number(opt.minScale) > 0)
      return Number(opt.minScale);
    if (opt.homeView) return fit;
    return opt.contentMode === 'stage' ? fit * 0.5 : PCT_MAP_SCALE_MIN_DEFAULT;
  }, []);

  /** Bornes courantes pour la géométrie pure (`{ content, stage, min, max }`). */
  const currentBounds = useCallback(() => {
    const opt = optionsRef.current;
    const st = stageRef.current;
    return {
      content: contentSize(),
      stage: opt.bounds && st.w > 0 && st.h > 0 ? { w: st.w, h: st.h } : null,
      insets: opt.viewportInsets || null,
      ...(opt.homeView && opt.contentMode === 'stage' ? { rect: fitRectRef.current } : null),
      min: resolveMinScale(),
      max: Number(opt.maxScale) > 0 ? Number(opt.maxScale) : PCT_MAP_SCALE_MAX_DEFAULT,
    };
  }, [contentSize, resolveMinScale]);

  const setHome = useCallback((on) => {
    const next = Boolean(on && optionsRef.current.homeView);
    if (homeRef.current === next) return;
    homeRef.current = next;
    setAtHome(next);
  }, []);

  /** La transformation de la vue « maison » dans le cadre courant ; `null` sans elle ou sans mesure. */
  const resolveHome = useCallback(() => {
    const st = stageRef.current;
    if (!optionsRef.current.homeView || !(st.w > 0) || !(st.h > 0)) return null;
    if (!(imgSizeRef.current.w > 1) || !(imgSizeRef.current.h > 1)) return null;
    const view = optionsRef.current.homeView({ stage: { ...st }, fitRect: fitRectRef.current });
    return pctMapTransformFromViewSnapshot(view, currentBounds(), {
      fitScale: fitScaleRef.current,
      fitRect: fitRectRef.current,
    });
  }, [currentBounds]);

  const lastAppliedRef = useRef('');
  /** Écrit `style.transform` sur le monde — seulement si la valeur change (aucune mutation DOM à vide). */
  const applyTransform = useCallback(() => {
    const el = worldRef.current;
    if (!el) return;
    const { x, y, s } = tx.current;
    const next = `translate(${x}px,${y}px) scale(${s})`;
    if (lastAppliedRef.current === next && el.style.transform === next) return;
    lastAppliedRef.current = next;
    el.style.transform = next;
    const { scaleProperty } = optionsRef.current;
    if (scaleProperty && el.style.getPropertyValue(scaleProperty) !== String(s)) {
      el.style.setProperty(scaleProperty, String(s));
    }
  }, [worldRef]);

  const setWorldWillChange = useCallback(
    (on) => {
      const el = worldRef.current;
      if (el) el.style.willChange = on ? 'transform' : 'auto';
    },
    [worldRef],
  );

  const scheduleApply = useCallback(() => {
    if (applyRafRef.current != null) return;
    applyRafRef.current = requestAnimationFrame(() => {
      applyRafRef.current = null;
      applyTransform();
    });
  }, [applyTransform]);

  /** Fin de geste : fige la valeur vive dans l'état React (un re-render par geste, aucun sans changement). */
  const commit = useCallback(
    (next = null) => {
      if (next) tx.current = { ...next };
      if (commitTimerRef.current != null) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      const snap = { ...tx.current };
      setCommitted((prev) => (pctMapTransformEquals(prev, snap, { epsilon: 1e-6 }) ? prev : snap));
      setWorldWillChange(false);
      cancelRaf(commitRafRef.current);
      commitRafRef.current = requestAnimationFrame(() => {
        commitRafRef.current = null;
        applyTransform();
      });
    },
    [applyTransform, setWorldWillChange],
  );

  const scheduleCommit = useCallback(
    (delayMs = 80) => {
      if (commitTimerRef.current != null) clearTimeout(commitTimerRef.current);
      commitTimerRef.current = setTimeout(() => {
        commitTimerRef.current = null;
        commit();
      }, delayMs);
    },
    [commit],
  );

  /**
   * Annule tout mouvement automatique en cours — animation ponctuelle **et** suivi continu.
   * Appelée à chaque entrée de geste : la main a toujours la priorité sur la caméra.
   */
  const cancelAnimation = useCallback(() => {
    let cancelled = false;
    if (followRafRef.current != null) {
      cancelRaf(followRafRef.current);
      followRafRef.current = null;
      cancelled = true;
    }
    followRef.current = null;
    if (animRafRef.current != null) {
      cancelRaf(animRafRef.current);
      animRafRef.current = null;
      cancelled = true;
    }
    animRef.current = null;
    const onCancel = animCancelRef.current;
    animCancelRef.current = null;
    onCancel?.();
    return cancelled;
  }, []);

  /**
   * Animation courte entre deux transformations, puis commit. `onCancel` est appelé si un
   * geste (ou une autre animation) l'interrompt avant la fin — jamais en plus de `onDone`.
   * `easing` : `'out'` (défaut, ease-out cubique) ou `'inOut'` (ease-in-out cubique).
   * `resolveTarget` : recalcule la cible dans le cadre courant. Avec elle, un redimensionnement en
   * plein vol redirige l'animation (`measure`) ; sans elle, il l'interrompt.
   */
  const animateTo = useCallback(
    (
      target,
      { duration = 200, onDone = null, onCancel = null, easing = 'out', resolveTarget = null } = {},
    ) => {
      cancelAnimation();
      const start = { ...tx.current };
      const end = { ...target };
      if (pctMapTransformEquals(start, end, { epsilon: 0.01 })) {
        commit(end);
        onDone?.();
        return;
      }
      const ms = reducedMotionRef.current ? 0 : duration;
      if (ms <= 0) {
        commit(end);
        onDone?.();
        return;
      }
      setWorldWillChange(true);
      animCancelRef.current = onCancel;
      const anim = {
        start,
        end,
        ms,
        t0: performance.now(),
        ease: EASINGS[easing] || EASINGS.out,
        resolveTarget,
      };
      animRef.current = anim;
      const step = (now) => {
        const t = Math.min(1, (now - anim.t0) / anim.ms);
        const u = anim.ease(t);
        tx.current = {
          x: anim.start.x + (anim.end.x - anim.start.x) * u,
          y: anim.start.y + (anim.end.y - anim.start.y) * u,
          s: anim.start.s + (anim.end.s - anim.start.s) * u,
        };
        applyTransform();
        if (t < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = null;
          animRef.current = null;
          animCancelRef.current = null;
          commit(anim.end);
          onDone?.();
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
    [applyTransform, cancelAnimation, commit, setWorldWillChange],
  );

  /** Le vol change de cible en route : il repart d'où il est, pour le temps qu'il lui restait. */
  const redirigerLeVol = useCallback((vol, cible) => {
    const now = performance.now();
    vol.ms = Math.max(1, vol.ms - (now - vol.t0));
    vol.t0 = now;
    vol.start = { ...tx.current };
    vol.end = cible;
    vol.ease = EASINGS.out;
  }, []);

  /** Retour en butée après un geste élastique (ou commit direct si déjà dans les bornes). */
  const settle = useCallback(() => {
    const clamped = clampPctMapTransform(tx.current, currentBounds());
    if (pctMapTransformEquals(clamped, tx.current, { epsilon: 0.01 })) commit();
    else animateTo(clamped, { duration: 160 });
  }, [animateTo, commit, currentBounds]);

  /**
   * Les bords recouverts changent (une feuille basse s'ouvre puis se referme) : les bornes
   * redeviennent strictes, et la vue peut se retrouver dehors — on la ramène en butée.
   */
  const insetsKey = viewportInsets
    ? `${viewportInsets.top || 0},${viewportInsets.right || 0},${viewportInsets.bottom || 0},${viewportInsets.left || 0}`
    : '';
  const settledInsetsRef = useRef(insetsKey);
  useEffect(() => {
    if (settledInsetsRef.current === insetsKey) return;
    settledInsetsRef.current = insetsKey;
    // Une animation en vol (cadrage d'un lieu, retour à la vue d'avant) vise déjà une vue
    // valable : la remettre en butée ici l'interromprait à mi-course.
    if (bounds && animRafRef.current == null) settle();
  }, [insetsKey, bounds, settle]);

  /** Vue courante indépendante du cadre (`pctMapViewSnapshot`) ; `null` tant que rien n'est mesuré. */
  const getViewSnapshot = useCallback(() => {
    const view = pctMapViewSnapshot({
      transform: tx.current,
      stage: stageRef.current,
      fitRect: fitRectRef.current,
      fitScale: fitScaleRef.current,
    });
    // Une vue « maison » se restitue comme telle : elle a pu bouger entre-temps avec son pion.
    return view && homeRef.current ? { ...view, home: true } : view;
  }, []);

  /**
   * Mesure du cadre + ajustement. `mode: 'fit'` réajuste ; `'clamp'` conserve la vue et la
   * re-borne (redimensionnement pendant la consultation) ; `'preserve'` garde le point central
   * et le zoom relatif ; `'home'` réajuste sans couper un vol ni un suivi en cours. Une vue en attente (`initialView`, `restoreView`) l'emporte sur tout,
   * dès que le contenu est mesuré.
   */
  const measure = useCallback(
    (mode = 'fit') => {
      const c = containerRef.current;
      if (!c) return;
      const opt = optionsRef.current;
      const previousView = mode === 'preserve' ? getViewSnapshot() : null;
      let box = null;
      if (typeof opt.resolveStageBox === 'function') {
        box = opt.resolveStageBox(c);
        if (box && box.w > 0 && box.h > 0) {
          c.style.width = `${box.w}px`;
          c.style.height = `${box.h}px`;
        }
      }
      if (!box || !(box.w > 0) || !(box.h > 0)) {
        box = { w: Math.max(1, c.clientWidth), h: Math.max(1, c.clientHeight) };
      }
      const prevStage = stageRef.current;
      const stageChanged =
        Math.abs(prevStage.w - box.w) > 0.5 || Math.abs(prevStage.h - box.h) > 0.5;
      stageRef.current = { w: box.w, h: box.h };
      if (stageChanged) setStageSize({ w: box.w, h: box.h });

      const { w: iw, h: ih } = imgSizeRef.current;
      let nextFitScale = 1;
      let nextFitRect;
      if (opt.contentMode === 'stage') {
        // Marge intérieure (`contentInsetPx`) : le plan ne touche plus les bords du cadre, et les
        // noms posés près d'un bord restent lisibles au cadrage d'ouverture (audit UI/UX du
        // 19/11/2026, U5). Jamais plus d'un quart du cadre par côté.
        const inset = Math.max(0, Math.min(Number(opt.contentInsetPx) || 0, box.w / 4, box.h / 4));
        const inner = computeContainRect(
          iw > 1 ? iw : 0,
          ih > 1 ? ih : 0,
          box.w - 2 * inset,
          box.h - 2 * inset,
        );
        nextFitRect = { ...inner, offsetX: inner.offsetX + inset, offsetY: inner.offsetY + inset };
      } else {
        nextFitRect = { offsetX: 0, offsetY: 0, width: iw, height: ih };
        nextFitScale = fitPctMapTransform({ w: iw, h: ih }, box).s;
      }
      const rectChanged =
        Math.abs(fitRectRef.current.width - nextFitRect.width) > 0.5 ||
        Math.abs(fitRectRef.current.height - nextFitRect.height) > 0.5 ||
        Math.abs(fitRectRef.current.offsetX - nextFitRect.offsetX) > 0.5 ||
        Math.abs(fitRectRef.current.offsetY - nextFitRect.offsetY) > 0.5;
      fitRectRef.current = nextFitRect;
      if (rectChanged) setFitRect(nextFitRect);
      fitScaleRef.current = nextFitScale;
      setFitScale((prev) => (Math.abs(prev - nextFitScale) < 1e-4 ? prev : nextFitScale));

      // Vol en cours vers un lieu ou vers la vue d'avant : le cadre change souvent à cause du geste
      // même qui l'a lancé (la fiche se referme, le bandeau revient). Le couper laisserait la carte
      // à mi-chemin : il continue vers sa cible, recalculée, pendant le temps qu'il lui restait.
      const vol = mode !== 'fit' && !pendingViewRef.current ? animRef.current : null;
      const cible = vol?.resolveTarget?.();
      if (cible) {
        redirigerLeVol(vol, cible);
        applyTransform();
        opt.onFit?.({
          fitScale: nextFitScale,
          fitRect: nextFitRect,
          stage: { ...box },
          transform: { ...tx.current },
        });
        return;
      }
      // Le suivi de la vue « maison » relit sa cible à chaque image : il continue de lui-même.
      if (mode === 'home' && followRef.current?.home) return;

      const homeTx = resolveHome();
      const fitTx =
        homeTx ||
        (opt.contentMode === 'stage'
          ? { x: 0, y: 0, s: 1 }
          : fitPctMapTransform({ w: iw, h: ih }, box));
      const contentMeasured = iw > 1 && ih > 1;
      const restoreFrom = (snapshot) =>
        snapshot
          ? pctMapTransformFromViewSnapshot(snapshot, currentBounds(), {
              fitScale: nextFitScale,
              fitRect: nextFitRect,
            })
          : null;
      let next = null;
      let home = homeRef.current;
      if (pendingViewRef.current && contentMeasured) {
        home = Boolean(homeTx && pendingViewRef.current.home);
        next = home ? homeTx : restoreFrom(pendingViewRef.current);
        pendingViewRef.current = null;
      }
      if (!next && mode === 'preserve') next = restoreFrom(previousView);
      if (!next) {
        if (mode === 'clamp') next = clampPctMapTransform(tx.current, currentBounds());
        else {
          next = fitTx;
          home = Boolean(homeTx);
        }
      }
      setHome(home);
      cancelAnimation();
      tx.current = next;
      applyTransform();
      setWorldWillChange(false);
      setCommitted((prev) => (pctMapTransformEquals(prev, next) ? prev : next));
      opt.onFit?.({
        fitScale: nextFitScale,
        fitRect: nextFitRect,
        stage: { ...box },
        transform: next,
      });
    },
    [
      applyTransform,
      cancelAnimation,
      containerRef,
      currentBounds,
      getViewSnapshot,
      redirigerLeVol,
      resolveHome,
      setHome,
      setWorldWillChange,
    ],
  );

  const fitMap = useCallback(() => {
    pendingViewRef.current = null;
    measure('fit');
  }, [measure]);
  const remeasure = useCallback(() => {
    const onResizeMode = optionsRef.current.onResize;
    if (optionsRef.current.homeView) {
      measure(homeRef.current || imgSizeRef.current.w <= 1 ? 'home' : 'preserve');
      return;
    }
    measure(onResizeMode === 'clamp' || onResizeMode === 'preserve' ? onResizeMode : 'fit');
  }, [measure]);

  /**
   * Restitue une vue capturée ailleurs (autre moteur, autre cadre) : appliquée tout de suite si
   * le contenu est mesuré, sinon au premier ajustement qui suivra sa mesure.
   */
  const restoreView = useCallback(
    (snapshot) => {
      pendingViewRef.current = snapshot || null;
      // Cadre qui vient d'apparaître : sa première mesure (effet ci-dessous) consommera la vue ;
      // l'appliquer ici serait aussitôt écrasé par cet ajustement initial.
      const c = containerRef.current;
      if (snapshot && c && measuredContainerRef.current === c) measure('fit');
    },
    [containerRef, measure],
  );

  /** Réajustement animé (bouton « recentrer ») : même cible que `fitMap`, en douceur. */
  const fitMapAnimated = useCallback(() => {
    const st = stageRef.current;
    if (!(st.w > 0) || !(st.h > 0)) return fitMap();
    const home = resolveHome();
    const target =
      home ||
      (optionsRef.current.contentMode === 'stage'
        ? { x: 0, y: 0, s: 1 }
        : fitPctMapTransform(contentSize(), st));
    animateTo(target, home ? { duration: 260, resolveTarget: resolveHome } : undefined);
    setHome(Boolean(home));
    return undefined;
  }, [animateTo, contentSize, fitMap, resolveHome, setHome]);

  /* Préférences système : mouvement réduit (source partagée ANIM-21), pointeur grossier. */
  useEffect(() => {
    const applyMotion = (reduced) => {
      reducedMotionRef.current = !!reduced;
    };
    applyMotion(getPrefersReducedMotion());
    const unsubMotion = subscribePrefersReducedMotion(applyMotion);
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return () => unsubMotion();
    }
    const coarse = window.matchMedia('(pointer: coarse)');
    const applyCoarse = () => setIsCoarsePointer(!!coarse.matches);
    applyCoarse();
    if (typeof coarse.addEventListener === 'function')
      coarse.addEventListener('change', applyCoarse);
    else coarse.addListener?.(applyCoarse);
    return () => {
      unsubMotion();
      if (typeof coarse.removeEventListener === 'function')
        coarse.removeEventListener('change', applyCoarse);
      else coarse.removeListener?.(applyCoarse);
    };
  }, []);

  useEffect(() => {
    setInteractionEnabled(true);
  }, [resetKey]);

  /* Dimensions naturelles de l'image (re-écoute si l'élément image change). */
  useEffect(() => {
    const img = imgEl;
    if (!img) return undefined;
    const onLoad = () => {
      const w = Math.max(1, img.naturalWidth || 0);
      const h = Math.max(1, img.naturalHeight || 0);
      imgSizeRef.current = { w, h };
      setImgSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    if (img.complete && img.naturalWidth > 0) onLoad();
    // Toujours à l'écoute : l'appelant peut changer l'image sans le dire (`imageSrc`) — l'image de
    // repli d'un plateau, puis la vraie, d'un autre format. Sans relecture, les couches en %
    // gardaient le format de la première et ne tombaient plus sur le dessin.
    img.addEventListener('load', onLoad);
    return () => img.removeEventListener('load', onLoad);
  }, [imageSrc, imgEl]);

  /* Mesure du cadre : au montage, à chaque image, à chaque carte, et sur redimensionnement. */
  const observeRefsList = observeRefs || null;
  useLayoutEffect(() => {
    const c = containerEl;
    if (!c) return undefined;
    if (measuredResetKeyRef.current !== resetKey) {
      measuredResetKeyRef.current = resetKey;
      pendingViewRef.current = null;
    }
    measure('fit');
    measuredContainerRef.current = c;
    let debounce = null;
    const schedule = () => {
      if (debounce != null) clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        debounce = null;
        remeasure();
      }, 120);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro) {
      ro.observe(c);
      for (const ref of observeRefsList || []) {
        if (ref?.current) ro.observe(ref.current);
      }
    }
    window.addEventListener('resize', schedule);
    const vv = window.visualViewport;
    if (vv) vv.addEventListener('resize', schedule);
    return () => {
      if (measuredContainerRef.current === c) measuredContainerRef.current = null;
      if (debounce != null) clearTimeout(debounce);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', schedule);
      if (vv) vv.removeEventListener('resize', schedule);
      if (typeof optionsRef.current.resolveStageBox === 'function') {
        c.style.width = '';
        c.style.height = '';
      }
    };
    // `imgSize` et `resetKey` : remesure quand l'image ou la carte change.
  }, [containerEl, imgSize, resetKey, contentMode, measure, remeasure, observeRefsList]);

  // Un re-render pendant un geste ne doit pas réécrire le style avec l'état commité en retard ;
  // un nouveau nœud monde (portail plein écran) reçoit la transformation courante.
  useLayoutEffect(() => {
    applyTransform();
  });
  useLayoutEffect(() => {
    lastAppliedRef.current = '';
    applyTransform();
  }, [worldEl, applyTransform]);

  useEffect(
    () => () => {
      cancelAnimation();
      cancelRaf(applyRafRef.current);
      cancelRaf(commitRafRef.current);
      cancelRaf(followRafRef.current);
      if (commitTimerRef.current != null) clearTimeout(commitTimerRef.current);
    },
    [cancelAnimation],
  );

  /** Pointeur (client) → % du rectangle image ; `clamp: false` par défaut (édition hors cadre). */
  const toImagePct = useCallback(
    (clientX, clientY, options = {}) => {
      const c = containerRef.current;
      if (!c) return null;
      const fr = fitRectRef.current;
      const fit =
        optionsRef.current.contentMode === 'stage'
          ? fr
          : { offsetX: 0, offsetY: 0, width: imgSizeRef.current.w, height: imgSizeRef.current.h };
      const orient = mapOrientationRef.current;
      return pointToContainedRectPct({ clientX, clientY }, c, tx.current, fit, {
        clamp: options.clamp === true,
        decimals: options.decimals ?? null,
        orientationDeg: orient?.deg || 0,
        orientationOriginPct: orient?.originPct || null,
      });
    },
    [containerRef],
  );

  const localPoint = useCallback(
    (clientX, clientY) => {
      const c = containerRef.current;
      const r = c ? c.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: clientX - r.left, y: clientY - r.top };
    },
    [containerRef],
  );

  /** Zoom animé vers une échelle autour d'un pivot (px cadre) — boutons +/−, double-tap, focus. */
  const animateZoomTowardScale = useCallback(
    (targetScale, pivotX, pivotY) => {
      setHome(false);
      const b = currentBounds();
      const target = zoomPctMapTransformToScale(tx.current, pivotX, pivotY, targetScale, b);
      animateTo(target);
    },
    [animateTo, currentBounds, setHome],
  );

  /** Zoom par facteur (boutons +/−) depuis le centre du cadre, animé. */
  const zoomBy = useCallback(
    (factor) => {
      const st = stageRef.current;
      animateZoomTowardScale(tx.current.s * (Number(factor) || 1), st.w / 2, st.h / 2);
    },
    [animateZoomTowardScale],
  );

  /** Centre un point % image dans le cadre (résultat de recherche, lien profond), animé. */
  const focusOnPct = useCallback(
    (pct, { targetScale = null, zoomFactor = 1.35, insets = null } = {}) => {
      const b = currentBounds();
      const fit = fitScaleRef.current || 1;
      const desired =
        targetScale != null
          ? Number(targetScale)
          : Math.max(tx.current.s, fit * (Number(zoomFactor) || 1.35));
      const s = clampPctMapScale(desired, b);
      const fr = optionsRef.current.contentMode === 'stage' ? fitRectRef.current : null;
      setHome(false);
      animateTo(centerPctMapTransformOnPct(pct, s, b, fr, insets));
    },
    [animateTo, currentBounds, setHome],
  );

  /**
   * Cadre un ensemble de points (% image) — contour d'une zone, repère seul — dans la partie
   * visible du cadre, animé. Les zooms sont **relatifs à l'échelle d'ajustement** (1 = carte
   * entière). Un point seul prend `maxZoom`.
   *
   * @returns {boolean|Promise<boolean>} `true` une fois la vue posée, `false` si rien n'est
   *   mesuré ou si un geste a interrompu l'animation : la suite (ouverture d'une fiche) ne doit
   *   pas dépendre de ce que la main fait de la carte. Booléen immédiat quand il n'y a rien à
   *   animer (cadre non mesuré, mouvement réduit) : la fiche s'ouvre alors dans le même tour.
   */
  /**
   * Annonce un vol **qui va réellement s'animer** (`onPlan({ fromScale, toScale, durationMs })`),
   * avant sa première image : les effets visuels qui l'accompagnent (emoji, projecteur) se
   * calent sur les échelles de départ et d'arrivée. Rien n'est annoncé sans animation (vue déjà
   * en place, mouvement réduit, durée nulle).
   */
  const announcePlan = useCallback((onPlan, target, duration) => {
    if (typeof onPlan !== 'function') return;
    if (reducedMotionRef.current || !(Number(duration) > 0)) return;
    const from = tx.current;
    if (pctMapTransformEquals(from, target, { epsilon: 0.01 })) return;
    onPlan({ fromScale: from.s, toScale: target.s, durationMs: Number(duration) });
  }, []);

  const flyToPctBounds = useCallback(
    (
      points,
      {
        insets = null,
        paddingPx = 48,
        minZoom = 1,
        maxZoom = 4,
        duration = 350,
        easing = 'inOut',
        onPlan = null,
      } = {},
    ) => {
      const resolveTarget = () => {
        const st = stageRef.current;
        if (!(st.w > 0) || !(st.h > 0)) return null;
        const isStage = optionsRef.current.contentMode === 'stage';
        const fr = isStage
          ? fitRectRef.current
          : { offsetX: 0, offsetY: 0, width: imgSizeRef.current.w, height: imgSizeRef.current.h };
        const fit = fitScaleRef.current || 1;
        const visibleW = Math.max(
          1,
          st.w - Math.max(0, Number(insets?.left) || 0) - Math.max(0, Number(insets?.right) || 0),
        );
        const visibleH = Math.max(
          1,
          st.h - Math.max(0, Number(insets?.top) || 0) - Math.max(0, Number(insets?.bottom) || 0),
        );
        const lo = Math.max(0.1, Number(minZoom) || 1);
        const view = fitPctBoundsView(points, {
          visibleW,
          visibleH,
          fitRect: fr,
          paddingPx,
          minScale: fit * lo,
          maxScale: fit * Math.max(lo, Number(maxZoom) || lo),
        });
        if (!view) return null;
        // Les bords que va recouvrir la fiche (pas encore ouverte) comptent déjà dans les
        // bornes : sinon un lieu du bas du plan ne pourrait pas remonter au-dessus d'elle.
        const b = currentBounds();
        const merged = insets
          ? {
              top: Math.max(Number(b.insets?.top) || 0, Number(insets.top) || 0),
              right: Math.max(Number(b.insets?.right) || 0, Number(insets.right) || 0),
              bottom: Math.max(Number(b.insets?.bottom) || 0, Number(insets.bottom) || 0),
              left: Math.max(Number(b.insets?.left) || 0, Number(insets.left) || 0),
            }
          : b.insets;
        return centerPctMapTransformOnPct(
          view.centerPct,
          view.scale,
          { ...b, insets: merged },
          isStage ? fr : null,
          insets,
        );
      };
      const target = resolveTarget();
      if (!target) return false;
      setHome(false);
      announcePlan(onPlan, target, duration);
      return animateSettled(animateTo, target, { duration, easing, resolveTarget });
    },
    [animateTo, currentBounds, announcePlan, setHome],
  );

  /**
   * Retour animé à une vue capturée par `getViewSnapshot` (même cadre ou non).
   * @returns {boolean|Promise<boolean>} cf. `flyToPctBounds`.
   */
  const restoreViewAnimated = useCallback(
    (snapshot, { duration = 350, easing = 'inOut', onPlan = null } = {}) => {
      if (!snapshot) return false;
      const resolveTarget = () =>
        (snapshot.home && resolveHome()) ||
        pctMapTransformFromViewSnapshot(snapshot, currentBounds(), {
          fitScale: fitScaleRef.current,
          fitRect: fitRectRef.current,
        });
      const target = resolveTarget();
      if (!target) return false;
      setHome(snapshot.home);
      announcePlan(onPlan, target, duration);
      return animateSettled(animateTo, target, { duration, easing, resolveTarget });
    },
    [animateTo, currentBounds, announcePlan, resolveHome, setHome],
  );

  /**
   * Suivi **continu** d'un point mobile (navigation GPS) : la caméra glisse en permanence vers
   * la cible, façon ressort amorti, au lieu de jouer une animation de 200 ms à chaque mesure
   * puis de s'arrêter net jusqu'à la suivante — c'est ce « stop-and-go », une saccade par point
   * reçu, que voyait la personne qui marche avec le plan à la main.
   *
   * Appeler `followPct` à chaque nouvelle mesure ne relance rien : cela **déplace la cible**
   * d'une boucle déjà en vol. La boucle s'arrête d'elle-même une fois la cible atteinte (donc
   * dès que la personne s'arrête), et n'écrit son état dans React qu'à ce moment-là : marcher
   * ne coûte aucun rendu.
   *
   * @param {{ xp: number, yp: number }} pct point à garder au centre.
   * @param {{ targetScale?: number|null, insets?: object|null, tauMs?: number }} [options]
   *   `tauMs` est la constante de temps du rattrapage : ~63 % de l'écart est comblé en `tauMs`.
   */
  const startFollow = useCallback(
    (spec) => {
      followRef.current = spec;
      const resolveTarget = (f) => {
        if (f.home) return resolveHome() || tx.current;
        const b = currentBounds();
        const desired = f.targetScale != null ? Number(f.targetScale) : tx.current.s;
        const fr = optionsRef.current.contentMode === 'stage' ? fitRectRef.current : null;
        return centerPctMapTransformOnPct(f.pct, clampPctMapScale(desired, b), b, fr, f.insets);
      };
      // Mouvement réduit : pas de glissé du tout, la carte se pose sur la cible.
      if (reducedMotionRef.current) {
        const target = resolveTarget(followRef.current);
        followRef.current = null;
        if (followRafRef.current != null) {
          cancelRaf(followRafRef.current);
          followRafRef.current = null;
        }
        commit(target);
        return;
      }
      if (followRafRef.current != null) return;
      // Une animation ponctuelle (recentrage sur un lieu) devient caduque : on prend la main.
      if (animRafRef.current != null) {
        cancelRaf(animRafRef.current);
        animRafRef.current = null;
      }
      animRef.current = null;
      const onCancel = animCancelRef.current;
      animCancelRef.current = null;
      onCancel?.();
      setWorldWillChange(true);
      let last = performance.now();
      const step = (now) => {
        const f = followRef.current;
        if (!f) {
          followRafRef.current = null;
          commit();
          return;
        }
        // Onglet revenu au premier plan : un `dt` d'une minute ferait un saut. Plafonné.
        // Horloge figée (rAF synchrone, sous 1 ms d'écart) : compter une image à 60 Hz, sinon
        // la boucle tournerait sans jamais avancer.
        const elapsed = now - last;
        const dt = elapsed < 1 ? 16 : Math.min(100, elapsed);
        last = now;
        const target = resolveTarget(f);
        const k = 1 - Math.exp(-dt / f.tauMs);
        const cur = tx.current;
        const next = {
          x: cur.x + (target.x - cur.x) * k,
          y: cur.y + (target.y - cur.y) * k,
          s: cur.s + (target.s - cur.s) * k,
        };
        const settled =
          Math.abs(target.x - next.x) < 0.25 &&
          Math.abs(target.y - next.y) < 0.25 &&
          Math.abs(target.s - next.s) < 5e-4;
        tx.current = settled ? target : next;
        applyTransform();
        if (settled) {
          followRafRef.current = null;
          followRef.current = null;
          commit(target);
          return;
        }
        followRafRef.current = requestAnimationFrame(step);
      };
      followRafRef.current = requestAnimationFrame(step);
    },
    [applyTransform, commit, currentBounds, resolveHome, setWorldWillChange],
  );

  const followPct = useCallback(
    (pct, { targetScale = null, insets = null, tauMs = PCT_MAP_FOLLOW_TAU_MS } = {}) => {
      if (!Number.isFinite(Number(pct?.xp)) || !Number.isFinite(Number(pct?.yp))) return;
      setHome(false);
      startFollow({
        pct: { xp: Number(pct.xp), yp: Number(pct.yp) },
        targetScale,
        insets,
        tauMs: Number(tauMs) > 0 ? Number(tauMs) : PCT_MAP_FOLLOW_TAU_MS,
      });
    },
    [setHome, startFollow],
  );

  /**
   * La vue « maison » a bougé (le pion qu'elle suit avance) : la caméra glisse vers elle, sans
   * à-coup d'une case à la suivante. Sans effet si l'on n'y est plus (la main a déplacé la carte).
   */
  const followHome = useCallback(
    ({ tauMs = PCT_MAP_FOLLOW_TAU_MS } = {}) => {
      if (!homeRef.current || isPanning.current || pinching.current) return;
      const target = resolveHome();
      if (!target) return;
      // Un vol vers la vue « maison » est en cours : il change de cible en route.
      const vol = animRef.current;
      if (vol?.resolveTarget === resolveHome) redirigerLeVol(vol, target);
      if (vol) return;
      if (followRafRef.current == null && pctMapTransformEquals(tx.current, target)) return;
      startFollow({ home: true, tauMs });
    },
    [redirigerLeVol, resolveHome, startFollow],
  );

  /** Où est l'image à l'écran, en px dans le cadre ; `null` tant que rien n'est mesuré. */
  const getImageRect = useCallback(
    () => (fitRectRef.current.width > 0 ? pctMapImageRect(tx.current, fitRectRef.current) : null),
    [],
  );

  /**
   * Le cadre vient de changer de taille d'un coup (il s'agrandit jusqu'à l'écran) : l'image reste
   * d'abord où l'œil la voyait (`rect`, px dans le nouveau cadre), puis glisse vers la vue que le
   * nouveau cadre demande.
   */
  const reframeFrom = useCallback(
    (rect, { duration = 320 } = {}) => {
      cancelAnimation();
      remeasure();
      const from = pctMapTransformForImageRect(rect, fitRectRef.current);
      if (!from) return;
      const target = { ...tx.current };
      tx.current = from;
      applyTransform();
      animateTo(target, { duration, resolveTarget: homeRef.current ? resolveHome : null });
    },
    [animateTo, applyTransform, cancelAnimation, remeasure, resolveHome],
  );

  /** L'aller inverse : l'image glisse jusqu'à `rect` avant que le cadre ne reprenne sa taille. */
  const glideToRect = useCallback(
    (rect, { duration = 280 } = {}) => {
      const target = pctMapTransformForImageRect(rect, fitRectRef.current);
      if (target) animateTo(target, { duration, easing: 'inOut' });
    },
    [animateTo],
  );

  const applyLive = useCallback(
    (next) => {
      tx.current = next;
      scheduleApply();
    },
    [scheduleApply],
  );

  /** Pilotes externes de pan (édition de contour : fond glissé, clavier). */
  const beginPan = useCallback(
    (clientX, clientY) => {
      cancelAnimation();
      isPanning.current = true;
      panStart.current = { x: clientX - tx.current.x, y: clientY - tx.current.y };
      panSamples.current = [{ x: clientX, y: clientY, t: performance.now() }];
      setWorldWillChange(true);
      optionsRef.current.onGestureStart?.('pan');
    },
    [cancelAnimation, setWorldWillChange],
  );

  const updatePan = useCallback(
    (clientX, clientY) => {
      if (!isPanning.current) return;
      const raw = {
        x: clientX - panStart.current.x,
        y: clientY - panStart.current.y,
        s: tx.current.s,
      };
      const samples = panSamples.current;
      samples.push({ x: clientX, y: clientY, t: performance.now() });
      if (samples.length > 8) samples.shift();
      applyLive(optionsRef.current.bounds ? elasticPctMapTransform(raw, currentBounds()) : raw);
    },
    [applyLive, currentBounds],
  );

  const runInertia = useCallback(
    (velocity) => {
      const b = currentBounds();
      let v = velocity;
      let last = performance.now();
      setWorldWillChange(true);
      const step = (now) => {
        const dt = now - last;
        last = now;
        const res = pctMapInertiaStep(tx.current, v, dt, b);
        tx.current = res.tx;
        v = res.velocity;
        applyTransform();
        if (res.done) {
          animRafRef.current = null;
          commit();
          optionsRef.current.onGestureEnd?.();
        } else {
          animRafRef.current = requestAnimationFrame(step);
        }
      };
      cancelAnimation();
      animRafRef.current = requestAnimationFrame(step);
    },
    [applyTransform, cancelAnimation, commit, currentBounds, setWorldWillChange],
  );

  const endPan = useCallback(() => {
    if (!isPanning.current) return;
    isPanning.current = false;
    const opt = optionsRef.current;
    const { vx, vy } = pctMapReleaseVelocity(panSamples.current);
    panSamples.current = [];
    const clamped = clampPctMapTransform(tx.current, currentBounds());
    const inBounds = pctMapTransformEquals(clamped, tx.current, { epsilon: 0.01 });
    if (
      opt.inertia &&
      !reducedMotionRef.current &&
      inBounds &&
      opt.bounds &&
      Math.hypot(vx, vy) >= PCT_MAP_INERTIA_MIN_VELOCITY
    ) {
      runInertia({ vx, vy });
      return;
    }
    if (opt.bounds) settle();
    else commit();
    opt.onGestureEnd?.();
  }, [commit, currentBounds, runInertia, settle]);

  const panByScreenDelta = useCallback(
    (dxPx, dyPx) => {
      cancelAnimation();
      setHome(false);
      setWorldWillChange(true);
      const raw = {
        x: tx.current.x + (Number(dxPx) || 0),
        y: tx.current.y + (Number(dyPx) || 0),
        s: tx.current.s,
      };
      applyLive(optionsRef.current.bounds ? clampPctMapTransform(raw, currentBounds()) : raw);
      scheduleCommit(80);
    },
    [applyLive, cancelAnimation, currentBounds, scheduleCommit, setHome, setWorldWillChange],
  );

  /**
   * Glisser externe (repère) : suit le pointeur en % image sans toucher à la vue ; le produit
   * persiste la position finale dans `onEnd`.
   */
  const beginExternalDrag = useCallback(
    (element, pointerId, { onMove = null, onEnd = null } = {}) => {
      externalDragRef.current = { element, onMove, onEnd, last: null };
      try {
        element?.setPointerCapture?.(pointerId);
      } catch (_) {
        /* capture non disponible (jsdom) */
      }
      setInteractionEnabled(true);
    },
    [],
  );

  const consumeSkipClick = useCallback(() => {
    if (!skipClickRef.current) return false;
    skipClickRef.current = false;
    return true;
  }, []);

  const enableInteraction = useCallback(() => setInteractionEnabled(true), []);
  const toggleInteraction = useCallback(() => setInteractionEnabled((v) => !v), []);

  /* Écouteurs natifs (passif: false pour pouvoir prévenir le défilement). */
  useEffect(() => {
    const el = containerEl;
    if (!el) return undefined;

    const gesturesAllowed = () => {
      const opt = optionsRef.current;
      return opt.enabled;
    };

    const singlePointerAllowed = (e) => {
      const opt = optionsRef.current;
      if (!opt.coarsePointerScrollLock) return true;
      const touchLike = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (!touchLike || !opt.isCoarsePointer) return true;
      return opt.interactionEnabled || tx.current.s > fitScaleRef.current * 1.05;
    };

    // Le double toucher se compte depuis la vue de repos : la carte entière, ou la vue « maison ».
    const zoomerAuDoubleToucher = (p) => {
      const repos = resolveHome()?.s || fitScaleRef.current || 1;
      const cible = repos * optionsRef.current.doubleTapZoomFactor;
      if (cible <= repos + 1e-6 || tx.current.s >= cible * 0.9) fitMapAnimated();
      else animateZoomTowardScale(cible, p.x, p.y);
    };

    const onPointerDown = (e) => {
      const opt = optionsRef.current;
      if (typeof opt.isGestureTarget === 'function' && opt.isGestureTarget(e.target)) return;
      cancelAnimation();
      moved.current = false;
      if (!gesturesAllowed()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!singlePointerAllowed(e)) return;
      if (pinching.current) return;
      if (!opt.panEnabled) return;
      isPanning.current = true;
      panStart.current = { x: e.clientX - tx.current.x, y: e.clientY - tx.current.y };
      panSamples.current = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      // Double-tap : deux appuis tactiles rapprochés (< 350 ms, < 24 px). L'horodatage de
      // l'événement (et non l'heure du traitement) rend la détection insensible au temps de
      // rendu entre les deux appuis (le clic du premier appui peut déclencher un gros rendu).
      if (opt.doubleTapZoom && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
        const now =
          Number.isFinite(e.timeStamp) && e.timeStamp > 0 ? e.timeStamp : performance.now();
        const prev = lastTap.current;
        if (now - prev.t < 350 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 24) {
          lastTap.current = { t: 0, x: 0, y: 0 };
          isPanning.current = false;
          skipClickRef.current = true;
          zoomerAuDoubleToucher(localPoint(e.clientX, e.clientY));
          setInteractionEnabled(true);
          return;
        }
        lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      }
    };

    const onPointerMove = (e) => {
      const drag = externalDragRef.current;
      if (drag) {
        const p = toImagePct(e.clientX, e.clientY);
        if (!p) return;
        moved.current = true;
        drag.last = p;
        drag.onMove?.(p, e);
        e.preventDefault();
        return;
      }
      if (!isPanning.current) return;
      if (!moved.current) {
        const dx = e.clientX - (panStart.current.x + tx.current.x);
        const dy = e.clientY - (panStart.current.y + tx.current.y);
        if (Math.hypot(dx, dy) < 4) return;
        moved.current = true;
        skipClickRef.current = true;
        setHome(false);
        setWorldWillChange(true);
        optionsRef.current.onGestureStart?.('pan');
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {
          /* jsdom */
        }
      }
      updatePan(e.clientX, e.clientY);
      e.preventDefault();
    };

    const onPointerUp = (e) => {
      const drag = externalDragRef.current;
      if (drag) {
        externalDragRef.current = null;
        try {
          drag.element?.releasePointerCapture?.(e.pointerId);
        } catch (_) {
          /* jsdom */
        }
        drag.onEnd?.(drag.last, e);
      }
      if (isPanning.current) {
        if (moved.current) {
          endPan();
        } else {
          isPanning.current = false;
          panSamples.current = [];
        }
      }
      setTimeout(() => {
        moved.current = false;
        skipClickRef.current = false;
      }, 0);
    };

    const onWheel = (e) => {
      if (!gesturesAllowed()) return;
      e.preventDefault();
      cancelAnimation();
      setHome(false);
      setWorldWillChange(true);
      const p = localPoint(e.clientX, e.clientY);
      const factor = wheelZoomScaleFactor(e, { containerClientHeight: el.clientHeight });
      const b = currentBounds();
      applyLive(zoomPctMapTransformToScale(tx.current, p.x, p.y, tx.current.s * factor, b));
      scheduleCommit(80);
    };

    const midpoint = (t0, t1) => {
      const r = el.getBoundingClientRect();
      return {
        x: (t0.clientX + t1.clientX) / 2 - r.left,
        y: (t0.clientY + t1.clientY) / 2 - r.top,
        dist: Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY),
      };
    };

    const onTouchStart = (e) => {
      if (!gesturesAllowed() || e.touches.length !== 2) return;
      cancelAnimation();
      isPanning.current = false;
      panSamples.current = [];
      pinching.current = true;
      skipClickRef.current = true;
      moved.current = true;
      setHome(false);
      setWorldWillChange(true);
      pinchStart.current = { tx: { ...tx.current }, mid: midpoint(e.touches[0], e.touches[1]) };
      setInteractionEnabled(true);
      optionsRef.current.onGestureStart?.('pinch');
      e.preventDefault();
    };

    const onTouchMove = (e) => {
      if (!pinching.current || e.touches.length !== 2 || !pinchStart.current) return;
      const mid = midpoint(e.touches[0], e.touches[1]);
      const { tx: start, mid: startMid } = pinchStart.current;
      applyLive(pinchPctMapTransform(start, startMid, mid, currentBounds()));
      e.preventDefault();
    };

    const onTouchEnd = (e) => {
      if (pinching.current && e.touches.length < 2) {
        pinching.current = false;
        pinchStart.current = null;
        if (optionsRef.current.bounds) settle();
        else commit();
        optionsRef.current.onGestureEnd?.();
        setTimeout(() => {
          skipClickRef.current = false;
          moved.current = false;
        }, 0);
      }
    };

    const onDoubleClick = (e) => {
      const opt = optionsRef.current;
      if (!opt.doubleTapZoom || !gesturesAllowed()) return;
      if (typeof opt.isGestureTarget === 'function' && opt.isGestureTarget(e.target)) return;
      e.preventDefault();
      zoomerAuDoubleToucher(localPoint(e.clientX, e.clientY));
    };

    el.addEventListener('pointerdown', onPointerDown, { passive: true });
    el.addEventListener('pointermove', onPointerMove, { passive: false });
    el.addEventListener('pointerup', onPointerUp, { passive: true });
    el.addEventListener('pointercancel', onPointerUp, { passive: true });
    el.addEventListener('pointerleave', onPointerUp, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('dblclick', onDoubleClick);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('pointerleave', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('dblclick', onDoubleClick);
    };
  }, [
    containerEl,
    animateZoomTowardScale,
    applyLive,
    cancelAnimation,
    commit,
    currentBounds,
    endPan,
    fitMapAnimated,
    localPoint,
    resolveHome,
    scheduleCommit,
    setHome,
    setWorldWillChange,
    settle,
    toImagePct,
    updatePan,
  ]);

  /* Flèches clavier (hors champs de saisie). */
  useEffect(() => {
    if (!keyboardPan || !enabled) return undefined;
    const ARROW_DELTA = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const onKey = (e) => {
      const t = e.target;
      if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const dir = ARROW_DELTA[e.key];
      if (!dir) return;
      e.preventDefault();
      const stepPx = e.shiftKey ? 40 : 8;
      panByScreenDelta(dir[0] * stepPx, dir[1] * stepPx);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [keyboardPan, enabled, panByScreenDelta]);

  const prefersPageScroll =
    coarsePointerScrollLock &&
    isCoarsePointer &&
    enabled &&
    committed.s <= fitScale * 1.05 &&
    !interactionEnabled;
  const touchAction = !enabled ? 'auto' : prefersPageScroll ? 'pan-y' : 'none';

  return useMemo(
    () => ({
      containerRef,
      worldRef,
      imgRef,
      tx,
      committed,
      fitScale,
      imgSize,
      imgSizeRef,
      stageSize,
      fitRect,
      moved,
      consumeSkipClick,
      applyTransform,
      commit,
      scheduleCommit,
      fitMap,
      fitMapAnimated,
      remeasure,
      getViewSnapshot,
      restoreView,
      toImagePct,
      animateZoomTowardScale,
      zoomBy,
      focusOnPct,
      flyToPctBounds,
      restoreViewAnimated,
      followPct,
      atHome,
      followHome,
      getImageRect,
      reframeFrom,
      glideToRect,
      animateTo,
      cancelAnimation,
      beginPan,
      updatePan,
      endPan,
      panByScreenDelta,
      beginExternalDrag,
      isCoarsePointer,
      interactionEnabled,
      setInteractionEnabled,
      enableInteraction,
      toggleInteraction,
      prefersPageScroll,
      touchAction,
      mapOrientation,
      setMapOrientation,
      orientStyle,
    }),
    [
      containerRef,
      worldRef,
      imgRef,
      committed,
      fitScale,
      imgSize,
      stageSize,
      fitRect,
      consumeSkipClick,
      applyTransform,
      commit,
      scheduleCommit,
      fitMap,
      fitMapAnimated,
      remeasure,
      getViewSnapshot,
      restoreView,
      toImagePct,
      animateZoomTowardScale,
      zoomBy,
      focusOnPct,
      flyToPctBounds,
      restoreViewAnimated,
      followPct,
      atHome,
      followHome,
      getImageRect,
      reframeFrom,
      glideToRect,
      animateTo,
      cancelAnimation,
      beginPan,
      updatePan,
      endPan,
      panByScreenDelta,
      beginExternalDrag,
      isCoarsePointer,
      interactionEnabled,
      enableInteraction,
      toggleInteraction,
      prefersPageScroll,
      touchAction,
      mapOrientation,
      setMapOrientation,
      orientStyle,
    ],
  );
}
