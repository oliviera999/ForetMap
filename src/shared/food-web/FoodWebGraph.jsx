import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { INTERACTION_TYPES, interactionMatterFlow, interactionTypeLabel } from '../foodWebTypes.js';
import {
  edgeEvidenceClass,
  edgeStyleClass,
  edgeStyleForType,
  resolveEdgeRenderStyle,
} from '../foodWebEdgeStyle.js';
import { FoodWebEdgeLegend } from './FoodWebEdgeLegend.jsx';
import {
  ENV_NODE_ID,
  FOCUS_DEPTHS,
  FOCUS_DEPTH_LABELS,
  FOCUS_DEPTH_TITLES,
  GRAPH_PRESET_LABELS,
  LABEL_CROWD_THRESHOLD,
  buildGraphModel,
  circleLayoutSize,
  computeChainLayout,
  computeCircleLayout,
  computeEnvAnchor,
  computeTrophicLayout,
  computeTrophicLevelLayout,
  computeTrophicLevels,
  elsewhereText,
  creditDuNoeud,
  focusSubset,
  isEnvNodeId,
  itemsForPreset,
  neighborIds,
  parallelEdgeOffset,
  parallelEdgeRanks,
  trophicColumnLabels,
  trophicColumnXs,
  trophicLevelTitle,
  trophicRoleOrder,
  trophicRoleText,
  truncateNodeLabel,
} from './foodWebGraphModel.js';
import { IconAdd, IconClose, IconFoodweb, IconStats, IconTarget } from '../icons.jsx';
import {
  FoodWebEdgeView,
  FoodWebNodeView,
  NODE_R,
  PHOTO_CLIP_ID,
  PHOTO_R,
  rovingTarget,
} from './FoodWebGraphElements.jsx';
import {
  LAYOUT_CHAIN,
  LAYOUT_CIRCLE,
  LAYOUT_LEVELS,
  readStoredLayout,
  storeLayout,
} from './foodWebGraphPrefs.js';
import { exportGraphPng, exportGraphSvg } from './foodWebGraphExport.js';
import { useFoodWebFocus } from './useFoodWebFocus.js';
import { useFoodWebNodeClick } from './useFoodWebNodeClick.js';
import { FoodWebNodePanel } from './FoodWebNodePanel.jsx';
import { FoodWebGraphExportControls, FoodWebGraphZoomSearch } from './FoodWebGraphToolbar.jsx';

const BASE_W = 880;
const BASE_H = 560;
const CLICK_MOVE_THRESHOLD = 4;

/**
 * Graphe SVG interactif du réseau trophique.
 *
 * Flèches orientées selon le sens écologique (« nourrit »), zoom/pan,
 * nœuds déplaçables, mise en évidence au survol, mode focus (réseau simplifié
 * autour d'une espèce), disposition par niveau trophique et export image.
 */
export function FoodWebGraph({
  items,
  onSelectEdge,
  selectedEdgeId,
  highlightPlantId,
  /** Espèces mises en avant sans focus automatique (départ du réseau « collège »). */
  highlightPlantIds = null,
  /**
   * Isolement demandé de l'extérieur (séance qui montre plusieurs espèces) :
   * `{ ids, depth, nonce }`, appliqué une fois par `nonce`.
   */
  focusRequest = null,
  onOpenPlant,
  legendCompact = false,
  /** Libellé d'un type d'interaction pour le profil (verbe au collège). */
  typeLabel = interactionTypeLabel,
  variant = 'foretmap',
  /** Preset contrôlé par le parent (liste + graphe partagent le même cadrage). */
  preset: presetProp = null,
  onPresetChange = null,
  /**
   * Clic simple sur un nœud : `'isolate'` (défaut : isoler son réseau, lycée et G&L) ou
   * `'panel'` (collège : petit panneau « Ajouter à la sélection » / « Voir la fiche »).
   */
  nodeClickMode = 'isolate',
  /** Mode `'panel'` : espèces de la sélection du parent (libellé du bouton du panneau). */
  selectedPlantIds = null,
  /** Mode `'panel'` : ajoute ou retire une espèce de la sélection du parent. */
  onToggleSelection = null,
  /** Mode `'panel'` : étiquette simple d'une espèce (`usage_label`), ou chaîne vide. */
  usageLabelOf = null,
  /**
   * Nombre d'espèces dessinées au-delà duquel les photos laissent la place aux emojis : chaque
   * photo est une image à charger. Isoler ou choisir des espèces les fait revenir.
   */
  photosMax = Infinity,
}) {
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  /** Élément SVG en state (et pas seulement en ref) : l'effet « molette » doit se
   *  relancer au montage réel du SVG, qui suit le premier rendu (cas « aucun nœud »). */
  const [svgEl, setSvgEl] = useState(null);
  const attachSvg = useCallback((node) => {
    svgRef.current = node;
    setSvgEl(node);
  }, []);

  // Disposition : le dernier choix explicite est mémorisé (un prof qui projette
  // en niveaux ne doit pas le redemander à chaque séance). À défaut, le défaut
  // dépend du cadrage — voir `defaultLayout` plus bas.
  const [storedLayout] = useState(() => readStoredLayout(variant));
  const [layout, setLayout] = useState(storedLayout);
  const [internalPreset, setInternalPreset] = useState('alimentaire');
  const presetControlled = presetProp != null;
  const preset = presetControlled ? presetProp : internalPreset;
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const [overrides, setOverrides] = useState(() => new Map());
  const [hoverNode, setHoverNode] = useState(null);
  const [hoverEdge, setHoverEdge] = useState(null);
  const [search, setSearch] = useState('');
  const [hiddenTypes, setHiddenTypes] = useState(() => new Set());
  /** Tabulation itinérante : un seul nœud et une seule flèche portent `tabIndex=0`. */
  const [rovingNodeId, setRovingNodeId] = useState(null);
  const [rovingEdgeId, setRovingEdgeId] = useState(null);

  const changePreset = useCallback(
    (key) => {
      if (!presetControlled) setInternalPreset(key);
      onPresetChange?.(key);
      setOverrides(new Map());
      setHiddenTypes(new Set());
    },
    [presetControlled, onPresetChange],
  );

  const presetItems = useMemo(() => itemsForPreset(items, preset), [items, preset]);
  const { nodes, edges } = useMemo(() => buildGraphModel(presetItems), [presetItems]);

  // Sélection d'espèces isolées, profondeur, contexte estompé, mode « ajouter » ; mise en
  // avant à l'arrivée et demande d'isolement d'une séance (hook `useFoodWebFocus`).
  const {
    focusIds,
    focusDepth,
    setFocusDepth,
    showContext,
    setShowContext,
    addMode,
    setAddMode,
    toggleFocus,
    clearFocus,
  } = useFoodWebFocus({ nodes, highlightPlantId, focusRequest });

  /** Espèces teintées « mise en avant » (lien d'arrivée ou départ du réseau collège). */
  const highlightSet = useMemo(() => {
    const out = new Set();
    for (const raw of highlightPlantIds || []) out.add(Number(raw));
    if (highlightPlantId != null) out.add(Number(highlightPlantId));
    return out;
  }, [highlightPlantId, highlightPlantIds]);

  const visibleEdges = useMemo(
    () => edges.filter((edge) => !hiddenTypes.has(String(edge.type || '').toLowerCase())),
    [edges, hiddenTypes],
  );

  /** Rang de chaque arête parmi ses parallèles, pour les écarter de l'axe. */
  const edgeRanks = useMemo(() => parallelEdgeRanks(visibleEdges), [visibleEdges]);

  const toggleEdgeType = useCallback((type) => {
    const key = String(type || '').toLowerCase();
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const presentTypes = useMemo(
    () => [
      ...new Set((edges || []).map((e) => String(e.type || '').toLowerCase()).filter(Boolean)),
    ],
    [edges],
  );

  /**
   * Position trophique calculée sur le réseau **affiché** (lot F4) : elle change
   * avec la carte, la zone et le cadrage, et l'interface le dit.
   */
  const trophicLevels = useMemo(() => computeTrophicLevels(nodes, edges), [nodes, edges]);

  const focusActive = focusIds.size > 0;
  const soleFocusId = focusIds.size === 1 ? [...focusIds][0] : null;

  const focusNode = useMemo(
    () => (soleFocusId == null ? null : nodes.find((n) => n.id === soleFocusId) || null),
    [nodes, soleFocusId],
  );

  /** Sous-réseau isolé (null hors focus). */
  const subset = useMemo(
    () => (focusActive ? focusSubset(visibleEdges, focusIds, focusDepth) : null),
    [focusActive, visibleEdges, focusIds, focusDepth],
  );

  /**
   * Isoler **recompose** la scène : sans cela, les voisins restaient dispersés
   * aux quatre coins d'un cercle peuplé de fantômes estompés (constat D3).
   * « Garder le reste en fond » rétablit l'ancien comportement à la demande.
   */
  const recomposed = focusActive && !showContext;

  const layoutNodes = useMemo(
    () => (recomposed && subset ? nodes.filter((node) => subset.visibleNodes.has(node.id)) : nodes),
    [recomposed, subset, nodes],
  );

  const layoutEdges = useMemo(
    () =>
      recomposed && subset
        ? visibleEdges.filter((edge) => subset.visibleEdges.has(edge.id))
        : visibleEdges,
    [recomposed, subset, visibleEdges],
  );

  /** Défaut : les niveaux quand le cadrage porte un flux de matière, sinon le cercle. */
  const defaultLayout = trophicLevels.size > 0 ? LAYOUT_LEVELS : LAYOUT_CIRCLE;
  const requestedLayout = layout || defaultLayout;
  /** La « fiche » n'a de sens que sur une espèce isolée. */
  const chainAvailable = soleFocusId != null && !isEnvNodeId(soleFocusId);
  const layoutKind =
    requestedLayout === LAYOUT_CHAIN && !chainAvailable ? defaultLayout : requestedLayout;

  const scene = useMemo(() => {
    if (layoutKind === LAYOUT_CHAIN && chainAvailable) {
      const chain = computeChainLayout(layoutNodes, layoutEdges, soleFocusId, {
        width: BASE_W,
        height: BASE_H,
      });
      return { ...chain, bands: [], lanes: [], kind: LAYOUT_CHAIN };
    }
    if (layoutKind === LAYOUT_LEVELS) {
      const levels = computeTrophicLevelLayout(layoutNodes, trophicLevels, {
        width: BASE_W,
        height: BASE_H,
      });
      // Aucun niveau calculable (cadrage « Autres relations ») : on retombe sur
      // les colonnes de rôles, qui restent justes — il n'y a alors pas de niveau.
      if (levels.bands.length === 0) {
        // La colonne « Détritivores » n'existe que si le réseau en compte : les
        // intitulés suivent les colonnes réellement tracées.
        const order = trophicRoleOrder(layoutNodes);
        const xs = trophicColumnXs({ width: BASE_W, order });
        return {
          positions: computeTrophicLayout(layoutNodes, { width: BASE_W, height: BASE_H }),
          height: BASE_H,
          bands: [],
          lanes: [],
          columns: [],
          roleColumns: trophicColumnLabels(order).map((label, col) => ({ label, x: xs[col] })),
          kind: 'roles',
        };
      }
      return { ...levels, columns: [], kind: LAYOUT_LEVELS };
    }
    // Le cercle réserve la couronne des étiquettes radiales : sa hauteur suit
    // donc le nombre d'espèces, comme celle des bandes suit les rangées.
    const size = circleLayoutSize(layoutNodes.filter((node) => !isEnvNodeId(node.id)).length);
    return {
      positions: computeCircleLayout(layoutNodes, {
        width: BASE_W,
        height: size.height,
        radius: size.radius,
      }),
      height: size.height,
      bands: [],
      lanes: [],
      columns: [],
      kind: LAYOUT_CIRCLE,
    };
  }, [layoutKind, chainAvailable, layoutNodes, layoutEdges, soleFocusId, trophicLevels]);

  const baseLayout = scene.positions;
  const sceneHeight = scene.height || BASE_H;

  /**
   * Ancrage du nœud « environnement » quand la disposition ne le place pas :
   * sur le cercle, il tombait à 2 px du premier nœud, étiquette par-dessus la
   * pastille (constat D4). Il passe au centre, libre par construction.
   */
  const envAnchor = useMemo(
    () => computeEnvAnchor(scene.kind, { width: BASE_W, height: sceneHeight }),
    [scene.kind, sceneHeight],
  );

  const posOf = useCallback(
    (id) => {
      if (id == null) return envAnchor;
      return overrides.get(id) || baseLayout.get(id) || envAnchor;
    },
    [overrides, baseLayout, envAnchor],
  );

  // Ensembles « actifs » (pleine opacité). Le reste est estompé — ou retiré.
  const { activeNodes, activeEdges, hasFilter } = useMemo(() => {
    if (subset) {
      return {
        activeNodes: subset.visibleNodes,
        activeEdges: subset.visibleEdges,
        hasFilter: true,
      };
    }
    if (hoverNode != null) {
      const ns = neighborIds(visibleEdges, hoverNode);
      ns.add(hoverNode);
      const es = new Set(
        visibleEdges
          .filter((e) => e.tailId === hoverNode || e.headId === hoverNode)
          .map((e) => e.id),
      );
      return { activeNodes: ns, activeEdges: es, hasFilter: true };
    }
    if (hoverEdge != null) {
      const edge = visibleEdges.find((e) => e.id === hoverEdge);
      const ns = new Set(edge ? [edge.tailId, edge.headId] : []);
      return { activeNodes: ns, activeEdges: new Set(edge ? [edge.id] : []), hasFilter: true };
    }
    return { activeNodes: null, activeEdges: null, hasFilter: false };
  }, [visibleEdges, subset, hoverNode, hoverEdge]);

  /**
   * Nœuds et arêtes réellement dessinés. En mode recomposé, le hors-sujet n'est
   * pas estompé mais **retiré** : il ne prend plus de place, ne capte plus les
   * clics et sort de la séquence de tabulation.
   */
  const renderedNodes = useMemo(
    () => (recomposed && subset ? nodes.filter((n) => subset.visibleNodes.has(n.id)) : nodes),
    [recomposed, subset, nodes],
  );
  const renderedEdges = useMemo(
    () =>
      recomposed && subset
        ? visibleEdges.filter((e) => subset.visibleEdges.has(e.id))
        : visibleEdges,
    [recomposed, subset, visibleEdges],
  );

  // Tabulation itinérante : sur un réseau de 80 espèces et 180 relations, chaque
  // élément était un arrêt Tab (~260). Désormais : un arrêt pour les espèces, un
  // pour les flèches, et les touches fléchées pour circuler dans chaque famille.
  const renderedNodeIds = useMemo(() => renderedNodes.map((n) => n.id), [renderedNodes]);
  const renderedEdgeIds = useMemo(() => renderedEdges.map((e) => e.id), [renderedEdges]);
  const tabNodeId = renderedNodeIds.includes(rovingNodeId) ? rovingNodeId : renderedNodeIds[0];
  const tabEdgeId = renderedEdgeIds.includes(rovingEdgeId) ? rovingEdgeId : renderedEdgeIds[0];

  const focusGraphElement = useCallback((attr, id) => {
    const svg = svgRef.current;
    if (!svg) return;
    const el = [...svg.querySelectorAll(`[${attr}]`)].find(
      (node) => node.getAttribute(attr) === String(id),
    );
    el?.focus?.();
  }, []);

  // Clic de nœud (isoler ou panneau), fiche, panneau du collège : hook `useFoodWebNodeClick`.
  const panelMode = nodeClickMode === 'panel';
  const focusNodeElement = useCallback(
    (id) => focusGraphElement('data-fw-node', id),
    [focusGraphElement],
  );
  const {
    panelNodeId,
    activate: activateNode,
    openPlant: openNodePlant,
    closePanel,
    onActivateKey: onActivateNodeKey,
    setPanelNodeId,
  } = useFoodWebNodeClick({
    mode: nodeClickMode,
    toggleFocus,
    addMode,
    onOpenPlant,
    focusNode: focusNodeElement,
    nodeIds: renderedNodeIds,
  });

  /**
   * Au-delà du seuil de saturation, seules les étiquettes des nœuds actifs sont
   * tracées : un nom illisible parce qu'empilé sur trois autres n'apprend rien.
   */
  const labelsAlwaysVisible = renderedNodes.length <= LABEL_CROWD_THRESHOLD;
  const labelVisible = useCallback(
    (id) =>
      labelsAlwaysVisible ||
      hoverNode === id ||
      focusIds.has(id) ||
      (activeNodes?.has(id) ?? false),
    [labelsAlwaysVisible, hoverNode, focusIds, activeNodes],
  );

  const nodeLabelById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node.name || 'Espèce'])),
    [nodes],
  );

  const nodeDimmed = useCallback(
    (id) => hasFilter && !(activeNodes && activeNodes.has(id)),
    [hasFilter, activeNodes],
  );
  const edgeDimmed = useCallback(
    (id) => hasFilter && !(activeEdges && activeEdges.has(id)),
    [hasFilter, activeEdges],
  );

  // --- Conversion coordonnées client → repère de base (annule pan/zoom) ---
  const clientToBase = useCallback(
    (evt) => {
      const svg = svgRef.current;
      if (!svg || typeof svg.getBoundingClientRect !== 'function') return null;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const vbX = ((evt.clientX - rect.left) / rect.width) * BASE_W;
      const vbY = ((evt.clientY - rect.top) / rect.height) * sceneHeight;
      return { x: (vbX - view.tx) / view.scale, y: (vbY - view.ty) / view.scale };
    },
    [view, sceneHeight],
  );

  // --- Zoom ---
  const zoomBy = useCallback(
    (factor, center) => {
      setView((v) => {
        const scale = Math.min(4, Math.max(0.4, v.scale * factor));
        const cx = center ? center.x : BASE_W / 2;
        const cy = center ? center.y : sceneHeight / 2;
        // garde le point (cx,cy) fixe à l'écran
        const tx = cx - ((cx - v.tx) * scale) / v.scale;
        const ty = cy - ((cy - v.ty) * scale) / v.scale;
        return { scale, tx, ty };
      });
    },
    [sceneHeight],
  );

  // React enregistre `wheel` en écouteur **passif** sur la racine : un `onWheel`
  // JSX ne peut donc pas annuler le défilement de la page pendant le zoom. On pose
  // l'écouteur à la main, en `passive: false`, sur le SVG lui-même.
  useEffect(() => {
    if (!svgEl?.addEventListener) return undefined;
    const handleWheel = (evt) => {
      evt.preventDefault();
      const rect = svgEl.getBoundingClientRect?.();
      const center =
        rect && rect.width && rect.height
          ? {
              x: ((evt.clientX - rect.left) / rect.width) * BASE_W,
              y: ((evt.clientY - rect.top) / rect.height) * sceneHeight,
            }
          : null;
      zoomBy(evt.deltaY < 0 ? 1.12 : 1 / 1.12, center);
    };
    svgEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => svgEl.removeEventListener('wheel', handleWheel);
  }, [svgEl, zoomBy, sceneHeight]);

  const resetView = useCallback(() => {
    setView({ scale: 1, tx: 0, ty: 0 });
    setOverrides(new Map());
  }, []);

  /** Changer de disposition recompose la scène : les positions déplacées à la
   *  main sont abandonnées, sinon « Niveaux » laissait des nœuds au cercle. */
  const changeLayout = useCallback(
    (next) => {
      setLayout((cur) => {
        if (cur !== next) setOverrides(new Map());
        return next;
      });
      // Seule la « fiche » reste contextuelle : elle dépend d'une espèce isolée
      // et n'a pas à devenir le défaut de la prochaine séance.
      if (next !== LAYOUT_CHAIN) storeLayout(variant, next);
    },
    [variant],
  );

  // --- Zoom au pincement (les élèves travaillent sur tablette) ---
  // `touch-action: none` est nécessaire au déplacement mais neutralise le
  // pincement natif du navigateur : il faut donc le gérer nous-mêmes.
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);

  const clientToViewbox = useCallback(
    (clientX, clientY) => {
      const rect = svgRef.current?.getBoundingClientRect?.();
      if (!rect || !rect.width || !rect.height) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * BASE_W,
        y: ((clientY - rect.top) / rect.height) * sceneHeight,
      };
    },
    [sceneHeight],
  );

  /** Enregistre un doigt ; au deuxième, bascule en pincement et annule tout glissement. */
  const trackPointer = useCallback((evt) => {
    pointersRef.current.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      dragRef.current = null;
    }
  }, []);

  const releasePointer = useCallback((evt) => {
    if (evt?.pointerId != null) pointersRef.current.delete(evt.pointerId);
    else pointersRef.current.clear();
    if (pointersRef.current.size < 2) pinchRef.current = null;
  }, []);

  /** @returns {boolean} vrai si le mouvement a été consommé par un pincement. */
  const handlePinchMove = useCallback(
    (evt) => {
      if (!pointersRef.current.has(evt.pointerId)) return false;
      pointersRef.current.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
      const pinch = pinchRef.current;
      if (!pinch || pointersRef.current.size < 2) return false;
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomBy(dist / pinch.dist, clientToViewbox((a.x + b.x) / 2, (a.y + b.y) / 2));
      pinch.dist = dist;
      return true;
    },
    [clientToViewbox, zoomBy],
  );

  // --- Drag nœud / pan fond ---
  const onNodePointerDown = useCallback(
    (evt, id) => {
      evt.stopPropagation();
      trackPointer(evt);
      if (pinchRef.current) return;
      const start = clientToBase(evt);
      dragRef.current = { kind: 'node', id, moved: false, last: start };
      evt.currentTarget.setPointerCapture?.(evt.pointerId);
    },
    [clientToBase, trackPointer],
  );

  const onBackgroundPointerDown = useCallback(
    (evt) => {
      trackPointer(evt);
      if (pinchRef.current) return;
      dragRef.current = {
        kind: 'pan',
        moved: false,
        startClient: { x: evt.clientX, y: evt.clientY },
        startView: view,
      };
    },
    [view, trackPointer],
  );

  // Commit du drag throttlé à un setState par frame (requestAnimationFrame) :
  // le pointermove ne fait plus qu'un calcul léger et synchrone (seuils inchangés),
  // la position en attente est stockée dans dragRef et appliquée au prochain frame.
  const dragRafRef = useRef(0);

  const commitPendingDrag = useCallback(() => {
    dragRafRef.current = 0;
    const drag = dragRef.current;
    if (!drag || !drag.pending) return;
    const pending = drag.pending;
    drag.pending = null;
    if (drag.kind === 'node') {
      setOverrides((prev) => {
        const next = new Map(prev);
        next.set(drag.id, pending);
        return next;
      });
    } else if (drag.kind === 'pan') {
      setView(pending);
    }
  }, []);

  /** Applique immédiatement le déplacement en attente (fin de drag) pour ne pas perdre le dernier move. */
  const flushPendingDrag = useCallback(() => {
    if (dragRafRef.current) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = 0;
    }
    commitPendingDrag();
  }, [commitPendingDrag]);

  useEffect(
    () => () => {
      if (dragRafRef.current) cancelAnimationFrame(dragRafRef.current);
    },
    [],
  );

  const onPointerMove = useCallback(
    (evt) => {
      if (handlePinchMove(evt)) return;
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.kind === 'node') {
        const p = clientToBase(evt);
        if (!p || !drag.last) return;
        if (Math.hypot(p.x - drag.last.x, p.y - drag.last.y) > CLICK_MOVE_THRESHOLD || drag.moved)
          drag.moved = true;
        drag.pending = { x: p.x, y: p.y };
      } else if (drag.kind === 'pan') {
        const svg = svgRef.current;
        const rect = svg?.getBoundingClientRect?.();
        if (!rect) return;
        const dx = ((evt.clientX - drag.startClient.x) / rect.width) * BASE_W;
        const dy = ((evt.clientY - drag.startClient.y) / rect.height) * sceneHeight;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
        drag.pending = {
          scale: drag.startView.scale,
          tx: drag.startView.tx + dx,
          ty: drag.startView.ty + dy,
        };
      } else {
        return;
      }
      if (!dragRafRef.current) dragRafRef.current = requestAnimationFrame(commitPendingDrag);
    },
    [clientToBase, commitPendingDrag, handlePinchMove, sceneHeight],
  );

  const onPointerUp = useCallback(
    (evt) => {
      releasePointer(evt);
      flushPendingDrag();
      dragRef.current = null;
    },
    [flushPendingDrag, releasePointer],
  );

  const onNodePointerUp = useCallback(
    (evt, id) => {
      const wasPinching = Boolean(pinchRef.current);
      releasePointer(evt);
      flushPendingDrag();
      const drag = dragRef.current;
      const moved = drag?.kind === 'node' && drag.moved;
      dragRef.current = null;
      // Lever un doigt d'un pincement ne doit pas être compris comme un clic.
      if (!moved && !wasPinching) activateNode(id, evt);
    },
    [flushPendingDrag, releasePointer, activateNode],
  );

  // Clavier : touches fléchées entre les espèces ; Entrée/Espace isole le réseau du nœud (ou
  // ouvre son panneau en mode `'panel'`), Maj+Entrée ouvre sa fiche, ⌘/Ctrl+Entrée ajoute (ou
  // retire) l'espèce de la sélection isolée.
  const onNodeKeyDown = useCallback(
    (evt, id) => {
      const target = rovingTarget(evt.key, renderedNodeIds, id);
      if (target != null) {
        evt.preventDefault();
        setRovingNodeId(target);
        focusGraphElement('data-fw-node', target);
        return;
      }
      onActivateNodeKey(evt, id);
    },
    [onActivateNodeKey, renderedNodeIds, focusGraphElement],
  );

  const onEdgeKeyDown = useCallback(
    (evt, id) => {
      const target = rovingTarget(evt.key, renderedEdgeIds, id);
      if (target != null) {
        evt.preventDefault();
        setRovingEdgeId(target);
        focusGraphElement('data-fw-edge', target);
        return;
      }
      if (evt.key !== 'Enter' && evt.key !== ' ' && evt.key !== 'Spacebar') return;
      evt.preventDefault();
      onSelectEdge?.(id);
    },
    [onSelectEdge, renderedEdgeIds, focusGraphElement],
  );

  // Gestionnaires **stables** passés aux nœuds / flèches mémoïsés : ils lisent la
  // dernière version des callbacks via une ref, sans changer d'identité.
  const latestHandlers = useRef(null);
  useLayoutEffect(() => {
    latestHandlers.current = {
      onNodePointerDown,
      onNodePointerUp,
      onNodeKeyDown,
      openNodePlant,
      onEdgeKeyDown,
      onSelectEdge,
    };
  });
  const nodeHandlers = useMemo(
    () => ({
      pointerDown: (evt, id) => latestHandlers.current?.onNodePointerDown(evt, id),
      pointerUp: (evt, id) => latestHandlers.current?.onNodePointerUp(evt, id),
      keyDown: (evt, id) => latestHandlers.current?.onNodeKeyDown(evt, id),
      open: (id) => latestHandlers.current?.openNodePlant(id),
      focus: (id) => {
        setHoverNode(id);
        setRovingNodeId(id);
      },
      blur: () => setHoverNode(null),
      enter: (id) => setHoverNode(id),
      leave: () => setHoverNode(null),
    }),
    [],
  );
  const edgeHandlers = useMemo(
    () => ({
      click: (id) => latestHandlers.current?.onSelectEdge?.(id),
      keyDown: (evt, id) => latestHandlers.current?.onEdgeKeyDown(evt, id),
      focus: (id) => {
        setHoverEdge(id);
        setRovingEdgeId(id);
      },
      blur: () => setHoverEdge(null),
      enter: (id) => setHoverEdge(id),
      leave: () => setHoverEdge(null),
    }),
    [],
  );

  /** Espèces proposées par la recherche (hors nœud environnement). */
  const searchMatches = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return [];
    return nodes
      .filter(
        (node) =>
          !isEnvNodeId(node.id) &&
          String(node.name || '')
            .toLowerCase()
            .includes(needle),
      )
      .slice(0, 8);
  }, [nodes, search]);

  /** Focalise la première espèce trouvée (soumission du champ de recherche). */
  const submitSearch = useCallback(
    (evt) => {
      evt.preventDefault();
      const first = searchMatches[0];
      if (!first) return;
      setSearch('');
      // Collège : la recherche ouvre le panneau de l'espèce, comme un clic.
      if (panelMode) {
        setPanelNodeId(first.id);
        return;
      }
      // Le champ sert aussi à composer une sélection : en mode « Ajouter »,
      // « Isoler » empile au lieu de remplacer.
      toggleFocus(first.id, addMode && !focusIds.has(first.id));
    },
    [searchMatches, toggleFocus, addMode, focusIds, panelMode, setPanelNodeId],
  );

  // --- Intitulés (infobulle souris + nom accessible clavier/lecteur d'écran) ---

  /** Mode `'panel'` : espèces de la sélection du parent. */
  const selectedSet = useMemo(
    () => new Set((selectedPlantIds || []).map(Number)),
    [selectedPlantIds],
  );

  /** Nœud du panneau du collège et position d'ancrage (coordonnées du conteneur). */
  const panelNode = useMemo(
    () => (panelNodeId == null ? null : nodes.find((n) => n.id === panelNodeId) || null),
    [panelNodeId, nodes],
  );
  const panelAnchor = useMemo(() => {
    if (!panelNode || !svgEl?.getBoundingClientRect || !svgEl.parentElement) return null;
    const rect = svgEl.getBoundingClientRect();
    const wrap = svgEl.parentElement.getBoundingClientRect();
    if (!rect.width) return null;
    const k = rect.width / BASE_W;
    const pos = posOf(panelNode.id);
    return {
      left: Math.round(rect.left - wrap.left + (pos.x * view.scale + view.tx) * k),
      top: Math.round(rect.top - wrap.top + (pos.y * view.scale + view.ty + NODE_R) * k + 6),
    };
  }, [panelNode, svgEl, posOf, view]);

  const nodeTitle = useCallback(
    (node) => {
      if (isEnvNodeId(node.id)) {
        return `${node.name} (sol, air, lumière) — clic : isoler ses liens`;
      }
      const scope = node.outOfScope
        ? ` — ${elsewhereText(node.elsewhere) ?? 'hors du périmètre filtré'}`
        : '';
      const level = trophicLevels.get(node.id);
      const levelPart = Number.isFinite(level) ? ` — ${trophicLevelTitle(level)}` : '';
      const role = node.role ? ` (${trophicRoleText(node.role)})` : '';
      const hint = panelMode
        ? 'clic : ajouter ou voir la fiche'
        : 'clic : focus, double-clic : fiche';
      return `${node.name}${role}${levelPart}${scope} — ${hint}`;
    },
    [trophicLevels, panelMode],
  );

  const nodeAriaLabel = useCallback(
    (node) => {
      if (isEnvNodeId(node.id)) {
        return `${node.name} — Entrée : isoler ses liens`;
      }
      const scope = node.outOfScope
        ? `, ${elsewhereText(node.elsewhere) ?? 'hors du périmètre filtré'}`
        : '';
      const level = trophicLevels.get(node.id);
      const levelPart = Number.isFinite(level) ? `, ${trophicLevelTitle(level)}` : '';
      const role = node.role ? `, ${trophicRoleText(node.role)}` : '';
      if (panelMode) {
        const inSelection = selectedSet.has(node.id) ? ', dans ta sélection' : '';
        return `${node.name}${role}${levelPart}${scope}${inSelection} — Entrée : ajouter ou retirer de la sélection, voir la fiche`;
      }
      const selected = focusIds.has(node.id) ? ', sélectionnée' : '';
      return `${node.name}${role}${levelPart}${scope}${selected} — Entrée : isoler son réseau, Ctrl+Entrée : ajouter à la sélection, Maj+Entrée : ouvrir la fiche`;
    },
    [trophicLevels, focusIds, panelMode, selectedSet],
  );

  /** Espèces de la sélection, dans l'ordre d'affichage des puces. */
  const selectedNodes = useMemo(
    () =>
      nodes
        .filter((node) => focusIds.has(node.id))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr')),
    [nodes, focusIds],
  );

  /**
   * Résumé texte de l'espèce isolée (« mange … · nourrit … ») : la
   * phrase que l'élève doit produire, lisible par un lecteur d'écran et
   * recopiable dans un cahier, même quand la scène reste chargée.
   */
  const focusSummary = useMemo(() => {
    if (soleFocusId == null || isEnvNodeId(soleFocusId)) return null;
    const node = nodes.find((n) => n.id === soleFocusId);
    if (!node) return null;
    const eats = [];
    const eatenBy = [];
    const others = [];
    for (const edge of visibleEdges) {
      const trophic = interactionMatterFlow(edge.type) === 'to_from';
      if (edge.headId === soleFocusId) {
        (trophic ? eats : others).push(nodeLabelById.get(edge.tailId) || 'Espèce');
      } else if (edge.tailId === soleFocusId) {
        (trophic ? eatenBy : others).push(nodeLabelById.get(edge.headId) || 'Espèce');
      }
    }
    const uniq = (list) => [...new Set(list)];
    return {
      name: node.name,
      emoji: node.emoji,
      level: trophicLevels.get(node.id),
      eats: uniq(eats),
      eatenBy: uniq(eatenBy),
      others: uniq(others),
    };
  }, [soleFocusId, nodes, visibleEdges, nodeLabelById, trophicLevels]);

  /** Phrase de l'arête : « Prédation : Lapin nourrit Renard ». */
  const edgeSentence = useCallback(
    (edge) => {
      const tail = nodeLabelById.get(edge.tailId) || 'Espèce';
      const head = nodeLabelById.get(edge.headId) || 'Espèce';
      return `${typeLabel(edge.type)} : ${tail} ${edge.relation} ${head}`;
    },
    [nodeLabelById, typeLabel],
  );

  const edgeTitle = useCallback(
    (edge) => `${edgeSentence(edge)}${edge.description ? ` — ${edge.description}` : ''}`,
    [edgeSentence],
  );

  const edgeAriaLabel = useCallback(
    (edge) => `${edgeTitle(edge)}. Entrée : voir les termes de glossaire liés`,
    [edgeTitle],
  );

  // --- Export ---
  const exportSvg = useCallback(() => {
    exportGraphSvg(svgRef.current, { width: BASE_W, height: sceneHeight });
  }, [sceneHeight]);

  const exportPng = useCallback(() => {
    exportGraphPng(svgRef.current, { width: BASE_W, height: sceneHeight });
  }, [sceneHeight]);

  if ((items || []).length === 0) {
    return <p className="section-sub">Aucun nœud à afficher.</p>;
  }

  const avecPhotos = renderedNodes.length <= photosMax && renderedNodes.some((node) => node.photo);
  const creditsPhotos = avecPhotos
    ? [...new Set(renderedNodes.map(creditDuNoeud).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'fr'),
      )
    : [];
  const transform = `translate(${view.tx}, ${view.ty}) scale(${view.scale})`;

  return (
    <div
      className={`pedago-foodweb-graph__wrap${variant === 'gl' ? ' pedago-foodweb-graph__wrap--gl' : ''}`}
    >
      <div className="pedago-foodweb-graph__toolbar" role="toolbar" aria-label="Outils du graphe">
        {!presetControlled ? (
          <div className="pedago-foodweb-graph__tbgroup" role="group" aria-label="Type de graphe">
            {['alimentaire', 'relations', 'all'].map((key) => (
              <button
                key={key}
                type="button"
                className={`pedago-foodweb-graph__tbtn${preset === key ? ' active' : ''}`}
                onClick={() => changePreset(key)}
                aria-pressed={preset === key}
              >
                {GRAPH_PRESET_LABELS[key]}
              </button>
            ))}
          </div>
        ) : null}
        <div className="pedago-foodweb-graph__tbgroup" role="group" aria-label="Disposition">
          <button
            type="button"
            className={`pedago-foodweb-graph__tbtn${layoutKind === LAYOUT_CIRCLE ? ' active' : ''}`}
            onClick={() => changeLayout(LAYOUT_CIRCLE)}
            aria-pressed={layoutKind === LAYOUT_CIRCLE}
            title="Toutes les espèces sur un anneau, groupées par rôle"
          >
            <IconTarget size={14} /> Cercle
          </button>
          <button
            type="button"
            className={`pedago-foodweb-graph__tbtn${layoutKind === LAYOUT_LEVELS || scene.kind === 'roles' ? ' active' : ''}`}
            onClick={() => changeLayout(LAYOUT_LEVELS)}
            aria-pressed={layoutKind === LAYOUT_LEVELS}
            title="Producteurs en bas, consommateurs au-dessus — détritivores et décomposeurs à part"
          >
            <IconStats size={14} /> Niveaux
          </button>
          {chainAvailable ? (
            <button
              type="button"
              className={`pedago-foodweb-graph__tbtn${layoutKind === LAYOUT_CHAIN ? ' active' : ''}`}
              onClick={() => changeLayout(LAYOUT_CHAIN)}
              aria-pressed={layoutKind === LAYOUT_CHAIN}
              title="Ce qu’elle mange à gauche, ce qui la mange à droite"
            >
              <IconFoodweb size={14} /> Fiche
            </button>
          ) : null}
        </div>
        <FoodWebGraphZoomSearch
          onZoom={zoomBy}
          onReset={resetView}
          search={search}
          onSearchChange={setSearch}
          onSubmit={submitSearch}
          matches={searchMatches}
          addMode={addMode}
          submitLabel={panelMode ? 'Ouvrir' : null}
        />
        {panelMode ? null : (
          <button
            type="button"
            className={`pedago-foodweb-graph__tbtn${addMode ? ' active' : ''}`}
            onClick={() => setAddMode((mode) => !mode)}
            aria-pressed={addMode}
            title="Un appui ajoute l’espèce à la sélection au lieu de la remplacer (⌘/Ctrl + clic fait de même)"
          >
            <IconAdd size={14} /> Ajouter à la sélection
          </button>
        )}
        {focusActive ? (
          <div
            className="pedago-foodweb-graph__tbgroup"
            role="group"
            aria-label="Étendue du réseau isolé"
          >
            {FOCUS_DEPTHS.filter((depth) => depth > 0 || focusIds.size > 1).map((depth) => (
              <button
                key={depth}
                type="button"
                className={`pedago-foodweb-graph__tbtn${focusDepth === depth ? ' active' : ''}`}
                onClick={() => setFocusDepth(depth)}
                aria-pressed={focusDepth === depth}
                title={FOCUS_DEPTH_TITLES[depth]}
              >
                {FOCUS_DEPTH_LABELS[depth]}
              </button>
            ))}
          </div>
        ) : null}
        {focusActive ? (
          <button
            type="button"
            className={`pedago-foodweb-graph__tbtn${showContext ? ' active' : ''}`}
            onClick={() => setShowContext((on) => !on)}
            aria-pressed={showContext}
            title="Remettre le reste du réseau en fond, estompé, au lieu de le retirer"
          >
            Reste en fond
          </button>
        ) : null}
        {focusActive ? (
          <button
            type="button"
            className="pedago-foodweb-graph__tbtn pedago-foodweb-graph__tbtn--focus"
            onClick={clearFocus}
          >
            <IconClose size={14} /> Tout afficher
          </button>
        ) : null}
        {focusNode && !isEnvNodeId(focusNode.id) && onOpenPlant ? (
          <button
            type="button"
            className="pedago-foodweb-graph__tbtn"
            onClick={() => openNodePlant(focusNode.id)}
          >
            Voir la fiche
          </button>
        ) : null}
        <FoodWebGraphExportControls onPng={exportPng} onSvg={exportSvg} />
      </div>

      {nodes.length === 0 ? (
        <p className="section-sub">Aucun nœud à afficher dans cette vue.</p>
      ) : null}

      <svg
        ref={attachSvg}
        className="pedago-foodweb-graph"
        viewBox={`0 0 ${BASE_W} ${sceneHeight}`}
        role="group"
        aria-label="Graphe interactif du réseau trophique"
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          {avecPhotos ? (
            <clipPath id={PHOTO_CLIP_ID}>
              <circle r={PHOTO_R} />
            </clipPath>
          ) : null}
          {INTERACTION_TYPES.map((type) => (
            <marker
              key={type}
              id={`fw-arrow-${type}`}
              markerWidth="9"
              markerHeight="9"
              refX="7.5"
              refY="3"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path
                d="M0,0 L8,3 L0,6 Z"
                className={`pedago-foodweb-graph__arrowhead pedago-foodweb-graph__arrowhead--${type}`}
                // La couleur du trait, pour tous les types : sans elle, une pointe reste noire.
                fill={edgeStyleForType(type).color}
              />
            </marker>
          ))}
          <marker
            id="fw-arrow-default"
            markerWidth="9"
            markerHeight="9"
            refX="7.5"
            refY="3"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path
              d="M0,0 L8,3 L0,6 Z"
              className="pedago-foodweb-graph__arrowhead pedago-foodweb-graph__arrowhead--default"
            />
          </marker>
        </defs>

        <g data-fw-viewport transform={transform}>
          {scene.kind === 'roles'
            ? scene.roleColumns.map(({ label, x }) => (
                <text
                  key={label}
                  className="pedago-foodweb-graph__col-label"
                  x={x}
                  y={22}
                  textAnchor="middle"
                >
                  {label}
                </text>
              ))
            : null}
          {/* Bandes de niveau : producteurs en bas, chaque étage nommé. */}
          {scene.bands.map((band) => (
            <g key={`band-${band.level}`}>
              <line
                className="pedago-foodweb-graph__band-rule"
                x1={8}
                y1={band.top}
                x2={scene.laneLeft ?? BASE_W - 8}
                y2={band.top}
                aria-hidden="true"
              />
              <text className="pedago-foodweb-graph__band-label" x={12} y={band.labelY}>
                {band.label}
              </text>
            </g>
          ))}
          {/* Voies latérales : détritivores, décomposeurs, espèces sans niveau connu. */}
          {scene.laneLeft != null ? (
            <line
              className="pedago-foodweb-graph__band-rule"
              x1={scene.laneLeft}
              y1={16}
              x2={scene.laneLeft}
              y2={sceneHeight - 12}
              aria-hidden="true"
            />
          ) : null}
          {scene.lanes.map((lane) => (
            <text
              key={`lane-${lane.key}`}
              className="pedago-foodweb-graph__band-label"
              x={lane.x}
              y={lane.labelY}
              textAnchor="middle"
            >
              {lane.label}
            </text>
          ))}
          {/* Fiche trophique : les trois colonnes de lecture. */}
          {scene.columns.map((column) => (
            <text
              key={`col-${column.key}`}
              className="pedago-foodweb-graph__col-label"
              x={column.x}
              y={28}
              textAnchor="middle"
            >
              {column.label}
            </text>
          ))}
          {scene.othersLabel ? (
            <text
              className="pedago-foodweb-graph__col-label"
              x={BASE_W / 2}
              y={scene.othersY}
              textAnchor="middle"
            >
              {scene.othersLabel}
            </text>
          ) : null}
          {renderedEdges.map((edge) => {
            const from = posOf(edge.tailId);
            const to = posOf(edge.headId);
            if (!from || !to) return null;
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const tailOff = edge.tailId === ENV_NODE_ID ? 8 : NODE_R + 4;
            const headOff = edge.headId === ENV_NODE_ID ? 10 : NODE_R + 8;
            const x1 = from.x + ux * tailOff;
            const y1 = from.y + uy * tailOff;
            const x2 = to.x - ux * headOff;
            const y2 = to.y - uy * headOff;
            // #1 — deux relations entre les mêmes espèces se superposaient trait
            // pour trait : chacune est écartée de l'axe d'un cran.
            const offset = parallelEdgeOffset(edgeRanks.get(edge.id));
            const px = -uy;
            const py = ux;
            const straightMidX = (x1 + x2) / 2;
            const straightMidY = (y1 + y2) / 2;
            const midX = straightMidX + px * offset;
            const midY = straightMidY + py * offset;
            const d = offset
              ? `M ${x1},${y1} Q ${straightMidX + px * offset * 2},${straightMidY + py * offset * 2} ${x2},${y2}`
              : `M ${x1},${y1} L ${x2},${y2}`;
            const active = selectedEdgeId === edge.id;
            const dim = edgeDimmed(edge.id);
            const edgeType = String(edge.type || '').toLowerCase();
            const markerKey = INTERACTION_TYPES.includes(edgeType) ? edgeType : 'default';
            const markerId = `url(#fw-arrow-${markerKey})`;
            const renderStyle = resolveEdgeRenderStyle(edge.type, {
              active,
              evidenceLevel: edge.evidenceLevel,
            });
            const evidenceClass = edgeEvidenceClass(edge.evidenceLevel);
            return (
              <FoodWebEdgeView
                key={edge.id}
                id={edge.id}
                d={d}
                halo={Boolean(renderStyle.halo)}
                haloColor={renderStyle.haloColor}
                haloWidth={renderStyle.haloWidth}
                dash={renderStyle.dash}
                lineClass={`pedago-foodweb-graph__line ${edgeStyleClass(edge.type)}${evidenceClass ? ` ${evidenceClass}` : ''}${active ? ' active' : ''}${dim ? ' dim' : ''}`}
                color={renderStyle.color}
                width={renderStyle.width}
                opacity={renderStyle.opacity}
                markerId={markerId}
                symmetric={Boolean(edge.symmetric)}
                midX={midX}
                midY={midY}
                ariaLabel={edgeAriaLabel(edge)}
                title={edgeTitle(edge)}
                tabIndex={edge.id === tabEdgeId ? 0 : -1}
                handlers={edgeHandlers}
              />
            );
          })}

          {renderedNodes.map((node) => {
            const pos = posOf(node.id);
            if (!pos) return null;
            const isEnv = isEnvNodeId(node.id);
            const highlighted = !isEnv && highlightSet.has(node.id);
            const focused = focusIds.has(node.id);
            const dim = nodeDimmed(node.id);
            const showLabel = labelVisible(node.id);
            // Sur le cercle, l'étiquette part **en rayon** vers l'extérieur : posée
            // sous la pastille, elle n'a que le pas de l'anneau (49 px à 27 espèces)
            // pour ~88 px de large. En rayon, elle n'occupe que sa hauteur.
            const radial = scene.kind === LAYOUT_CIRCLE && !isEnv;
            const angle = radial
              ? (Math.atan2(pos.y - sceneHeight / 2, pos.x - BASE_W / 2) * 180) / Math.PI
              : 0;
            const flip = radial && (angle > 90 || angle < -90);
            return (
              <FoodWebNodeView
                key={node.id}
                id={node.id}
                x={pos.x}
                y={pos.y}
                circleClass={`pedago-foodweb-graph__node${isEnv ? ' pedago-foodweb-graph__node--env' : ''}${node.outOfScope ? ' pedago-foodweb-graph__node--outside' : ''}${highlighted || focused ? ' highlight' : ''}${dim ? ' dim' : ''}`}
                emoji={node.emoji || '🌱'}
                photo={avecPhotos ? node.photo : null}
                photoCredit={creditDuNoeud(node)}
                dim={dim}
                showLabel={showLabel}
                labelClass={`pedago-foodweb-graph__label${dim ? ' dim' : ''}`}
                labelText={truncateNodeLabel(node.name)}
                radial={radial}
                flip={flip}
                angle={angle}
                title={nodeTitle(node)}
                ariaLabel={nodeAriaLabel(node)}
                tabIndex={node.id === tabNodeId ? 0 : -1}
                handlers={nodeHandlers}
              />
            );
          })}
        </g>
      </svg>

      {panelMode && panelNode ? (
        <FoodWebNodePanel
          node={panelNode}
          usageLabel={usageLabelOf ? usageLabelOf(panelNode.id) : ''}
          selected={selectedSet.has(panelNode.id)}
          onToggleSelection={onToggleSelection}
          onOpenPlant={onOpenPlant ? openNodePlant : null}
          onClose={closePanel}
          anchor={panelAnchor}
        />
      ) : null}

      {focusActive ? (
        <div className="pedago-foodweb-graph__selection" aria-label="Espèces isolées">
          <span className="pedago-foodweb-graph__selection-title">
            {focusIds.size === 1 ? 'Espèce isolée' : `${focusIds.size} espèces isolées`}
          </span>
          {selectedNodes.map((node) => (
            <button
              key={node.id}
              type="button"
              className="pedago-foodweb-graph__chip"
              onClick={() => toggleFocus(node.id, true)}
              title={`Retirer ${node.name} de la sélection`}
              aria-label={`Retirer ${node.name} de la sélection`}
            >
              <span aria-hidden="true">{node.emoji || '🌱'}</span> {node.name}
              <IconClose size={12} />
            </button>
          ))}
        </div>
      ) : null}

      {focusSummary ? (
        <p className="pedago-foodweb-graph__summary section-sub">
          <strong>
            {focusSummary.emoji ? `${focusSummary.emoji} ` : ''}
            {focusSummary.name}
          </strong>
          {Number.isFinite(focusSummary.level) ? ` — ${trophicLevelTitle(focusSummary.level)}` : ''}
          {' · '}
          <span>mange&nbsp;: {focusSummary.eats.length ? focusSummary.eats.join(', ') : '—'}</span>
          {' · '}
          <span>
            nourrit&nbsp;: {focusSummary.eatenBy.length ? focusSummary.eatenBy.join(', ') : '—'}
          </span>
          {focusSummary.others.length
            ? ` · autres relations : ${focusSummary.others.join(', ')}`
            : ''}
        </p>
      ) : null}

      <FoodWebEdgeLegend
        presentTypes={presentTypes}
        hiddenTypes={hiddenTypes}
        onToggleType={toggleEdgeType}
        compact={legendCompact}
        typeLabel={typeLabel === interactionTypeLabel ? null : typeLabel}
      />

      {creditsPhotos.length > 0 ? (
        <details className="pedago-foodweb-graph__help" data-testid="foodweb-credits">
          <summary>Crédits des photos</summary>
          <ul className="pedago-foodweb-graph__hint section-sub">
            {creditsPhotos.map((credit) => (
              <li key={credit}>{credit}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <details className="pedago-foodweb-graph__help">
        <summary>Aide : lire et manipuler le graphe</summary>
        <ul className="pedago-foodweb-graph__hint section-sub">
          {panelMode ? (
            <li>
              Touche une espèce : un petit panneau propose de l’ajouter à ta sélection (ou de l’en
              retirer) et d’ouvrir sa fiche. Une espèce grisée vit{' '}
              {variant === 'gl' ? 'dans un autre biome' : 'sur une autre carte'}.
            </li>
          ) : (
            <>
              <li>
                Touche une espèce pour isoler son réseau : la scène se recompose autour d’elle
                (Voisins / Chaîne).
              </li>
              <li>
                ⌘/Ctrl + clic, ou « Ajouter à la sélection », en isole plusieurs ; « Sélection » ne
                garde alors qu’elles.
              </li>
            </>
          )}
          <li>« Voir la fiche » ouvre la fiche espèce. Touche une flèche pour le détail.</li>
          <li>Molette ou pincement : zoom · glisser : déplacer.</li>
          <li>
            Clavier : Tab entre les espèces puis les flèches, touches fléchées pour passer de l’une
            à l’autre, Entrée pour {panelMode ? 'ouvrir le panneau' : 'isoler'}, Maj+Entrée pour la
            fiche.
          </li>
        </ul>
      </details>
    </div>
  );
}
