import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedAutoSave } from '../../shared/hooks/useDebouncedAutoSave.js';
import {
  findNearestEdgeInsertion,
  insertPctPointAt,
  normalizePctPoint,
  normalizePctPoints,
  removePctPointAt,
} from '../../shared/pct-map/pctPolygon.js';
import { usePctPolygonEditSession } from '../../shared/pct-map/usePctPolygonEditSession.js';
import { duplicateMapLabel, offsetPctPoints } from '../utils/glMapDuplicate.js';

export const GL_KINGDOM_ZONE_DEFAULT_COLOR = '#22c55e';
const DEFAULT_MUSIC_VOLUME = 0.7;

export function readZoneMusicUrls(zone) {
  const urls = zone?.musicUrls ?? zone?.music_urls;
  if (Array.isArray(urls)) {
    return urls.map((url) => String(url || '').trim()).filter(Boolean);
  }
  const legacy = zone?.musicUrl ?? zone?.music_url ?? null;
  if (legacy == null) return [];
  const s = String(legacy).trim();
  return s.length > 0 ? [s] : [];
}

export function readZoneMusicVolume(zone) {
  const raw = zone?.musicVolume ?? zone?.music_volume;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_MUSIC_VOLUME;
  return Math.max(0, Math.min(1, n));
}

export function readZonePopoverMarkdown(zone) {
  return String(zone?.popoverMarkdown ?? zone?.popover_markdown ?? '');
}

export function readZonePopoverImages(zone) {
  const images = zone?.popoverImages ?? zone?.popover_images;
  return Array.isArray(images)
    ? images
        .map((img, index) => ({
          url: String(img?.url || '').trim(),
          caption: img?.caption != null ? String(img.caption) : '',
          sortOrder: Number.isFinite(Number(img?.sortOrder ?? img?.sort_order))
            ? Number(img.sortOrder ?? img.sort_order)
            : index,
        }))
        .filter((img) => img.url)
    : [];
}

export function zoneHasPopoverDraft(markdown, images) {
  if (String(markdown || '').trim()) return true;
  return Array.isArray(images) && images.some((img) => String(img?.url || '').trim());
}

/** Payload de création pour dupliquer une zone royaume (contenu + contour décalés). */
export function zoneDuplicateCreatePayloadFromZone(zone, { offset } = {}) {
  if (!zone) return null;
  return {
    label: duplicateMapLabel(zone.label),
    color: zone.color || GL_KINGDOM_ZONE_DEFAULT_COLOR,
    points: offsetPctPoints(zone.points, offset),
    musicUrls: readZoneMusicUrls(zone),
    musicVolume: readZoneMusicVolume(zone),
    popoverMarkdown: readZonePopoverMarkdown(zone) || null,
    popoverImages: readZonePopoverImages(zone),
    description: zone.description ?? null,
  };
}

/**
 * État UI édition zones royaume (polygones %).
 * @param {object} options
 * @param {Array} options.zones
 * @param {boolean} [options.canManage=true]
 * @param {boolean} [options.zoneMusicEnabled=false]
 * @param {function} [options.onCreateZone]
 * @param {function} [options.onUpdateZone]
 * @param {function} [options.onDeleteZone]
 * @param {function} [options.onPreviewZoneMusic]
 */
export function useGLKingdomZoneEditor({
  zones = [],
  canManage = true,
  zoneMusicEnabled = false,
  onCreateZone,
  onUpdateZone,
  onDeleteZone,
  onPreviewZoneMusic,
}) {
  const [mode, setMode] = useState('view');
  const [drawPoints, setDrawPoints] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftColor, setDraftColor] = useState(GL_KINGDOM_ZONE_DEFAULT_COLOR);
  const [draftMusicUrls, setDraftMusicUrls] = useState([]);
  const [draftMusicVolumePct, setDraftMusicVolumePct] = useState(70);
  const [draftPopoverMarkdown, setDraftPopoverMarkdown] = useState('');
  const [draftPopoverImages, setDraftPopoverImages] = useState([]);
  const [selectedVertexIndex, setSelectedVertexIndex] = useState(null);
  const [insertVertexMode, setInsertVertexMode] = useState(false);

  const selectedZone = useMemo(
    () =>
      (Array.isArray(zones)
        ? zones.find((zone) => Number(zone.id) === Number(selectedZoneId))
        : null) || null,
    [zones, selectedZoneId],
  );

  const shapeSession = usePctPolygonEditSession({
    onSave: async (points) => {
      if (!selectedZoneId) return;
      await onUpdateZone?.(selectedZoneId, { points });
    },
  });

  const isEditingShape = shapeSession.active && mode === 'edit-shape';
  const zoneEditActive = mode === 'draw' || isEditingShape;

  // Mémorise la zone dont les brouillons sont actuellement chargés afin de NE PAS
  // les recharger lorsqu'un simple `reload()` post-autosave recrée l'objet zone
  // (nouvelle référence, même id). Sans cette garde, l'autovalidation écrasait
  // l'édition en cours : la piste audio ajoutée disparaissait et le MediaLibraryMenu
  // ouvert se démontait (« le menu se replie trop vite »).
  const loadedZoneIdRef = useRef(null);
  const loadDraftsFromZone = useCallback((zone) => {
    if (!zone) {
      loadedZoneIdRef.current = null;
      setDraftLabel('');
      setDraftColor(GL_KINGDOM_ZONE_DEFAULT_COLOR);
      setDraftMusicUrls([]);
      setDraftMusicVolumePct(Math.round(DEFAULT_MUSIC_VOLUME * 100));
      setDraftPopoverMarkdown('');
      setDraftPopoverImages([]);
      return;
    }
    loadedZoneIdRef.current = Number(zone.id);
    setDraftLabel(zone.label || '');
    setDraftColor(zone.color || GL_KINGDOM_ZONE_DEFAULT_COLOR);
    setDraftMusicUrls(readZoneMusicUrls(zone));
    setDraftMusicVolumePct(Math.round(readZoneMusicVolume(zone) * 100));
    setDraftPopoverMarkdown(readZonePopoverMarkdown(zone));
    setDraftPopoverImages(readZonePopoverImages(zone));
  }, []);

  useEffect(() => {
    if (!selectedZone) {
      loadDraftsFromZone(null);
      return;
    }
    if (loadedZoneIdRef.current === Number(selectedZone.id)) return;
    loadDraftsFromZone(selectedZone);
  }, [selectedZone, loadDraftsFromZone]);

  const displayZones = useMemo(() => {
    if (!Array.isArray(zones)) return [];
    if (!isEditingShape || !selectedZoneId) return zones;
    return zones.map((zone) => {
      if (Number(zone.id) !== Number(selectedZoneId)) return zone;
      return { ...zone, points: shapeSession.points };
    });
  }, [zones, isEditingShape, selectedZoneId, shapeSession.points]);

  // E17 — l'autosave des métadonnées est déclarée plus bas (elle dépend des brouillons) :
  // `selectZone` la joint par ref pour envoyer la zone quittée avant d'en changer.
  const flushZoneSaveRef = useRef(null);

  /**
   * Envoie la saisie en attente de la zone quittée, sans attendre (E17, puis audit G&L du 01/12,
   * E27 a) : tout geste qui quitte la zone passe par ici, sinon le changement de clé de
   * l'autosave effaçait son minuteur et les frappes des 800 dernières millisecondes.
   */
  const quitterZone = useCallback(() => {
    void flushZoneSaveRef.current?.();
  }, []);

  const selectZone = useCallback(
    (zoneId) => {
      if (isEditingShape) return;
      // E17 — changer de zone dans les 800 ms de l'autosave perdait les frappes de la zone
      // quittée, puis réenregistrait la zone suivante (la ligne de base de l'autosave était
      // posée sur les anciens brouillons). On envoie d'abord la zone en cours, puis on pose
      // les brouillons de la zone cible dans le même geste : nouvelle clé et nouvelle valeur
      // arrivent ensemble, la ligne de base est celle de la zone cible.
      if (Number(zoneId) !== Number(selectedZoneId)) {
        quitterZone();
        const target = Array.isArray(zones)
          ? zones.find((zone) => Number(zone.id) === Number(zoneId)) || null
          : null;
        loadDraftsFromZone(target);
      }
      setSelectedZoneId(zoneId);
      setMode('edit');
      setSelectedVertexIndex(null);
      setInsertVertexMode(false);
    },
    [isEditingShape, selectedZoneId, zones, loadDraftsFromZone, quitterZone],
  );

  const startShapeEdit = useCallback(() => {
    if (!selectedZone?.points?.length) return;
    shapeSession.start(selectedZone.points);
    setMode('edit-shape');
    setSelectedVertexIndex(null);
    setInsertVertexMode(false);
  }, [selectedZone, shapeSession]);

  const cancelShapeEdit = useCallback(() => {
    shapeSession.discard();
    setMode('edit');
    setSelectedVertexIndex(null);
    setInsertVertexMode(false);
  }, [shapeSession]);

  const saveShapeEdit = useCallback(async () => {
    await shapeSession.save();
    setMode('edit');
    setSelectedVertexIndex(null);
    setInsertVertexMode(false);
  }, [shapeSession]);

  const createZone = useCallback(async () => {
    if (!canManage) return;
    if (drawPoints.length < 3) return;
    await onCreateZone?.({
      label: draftLabel.trim() || 'Zone',
      color: draftColor || GL_KINGDOM_ZONE_DEFAULT_COLOR,
      points: normalizePctPoints(drawPoints),
    });
    setDrawPoints([]);
    setDraftLabel('');
    setMode('view');
  }, [canManage, drawPoints, draftLabel, draftColor, onCreateZone]);

  const saveZoneMeta = useCallback(async () => {
    if (!selectedZoneId) return;
    const payload = {
      label: draftLabel.trim() || 'Zone',
      color: draftColor || GL_KINGDOM_ZONE_DEFAULT_COLOR,
    };
    if (zoneMusicEnabled) {
      const urls = draftMusicUrls.map((url) => String(url || '').trim()).filter(Boolean);
      payload.musicUrls = urls;
      payload.musicVolume = Math.max(0, Math.min(1, Number(draftMusicVolumePct) / 100));
    }
    payload.popoverMarkdown = draftPopoverMarkdown.trim() || null;
    payload.popoverImages = draftPopoverImages
      .filter((img) => String(img?.url || '').trim())
      .map((img, index) => ({
        url: String(img.url).trim(),
        caption: String(img.caption || '').trim() || null,
        sortOrder: index,
      }));
    await onUpdateZone?.(selectedZoneId, payload);
  }, [
    selectedZoneId,
    draftLabel,
    draftColor,
    zoneMusicEnabled,
    draftMusicUrls,
    draftMusicVolumePct,
    draftPopoverMarkdown,
    draftPopoverImages,
    onUpdateZone,
  ]);

  const zoneMetaDraft = useMemo(
    () => ({
      label: draftLabel,
      color: draftColor,
      draftMusicUrls,
      draftMusicVolumePct,
      draftPopoverMarkdown,
      draftPopoverImages,
    }),
    [
      draftLabel,
      draftColor,
      draftMusicUrls,
      draftMusicVolumePct,
      draftPopoverMarkdown,
      draftPopoverImages,
    ],
  );

  /**
   * E41 (audit G&L du 03/12) — nom et réouverture de la zone ouverte, figés par l'autosave avec
   * chaque envoi : si l'envoi échoue une fois la zone quittée, le message la nomme et « Rouvrir »
   * y revient. `selectZone` est relue par ref : celle du rendu de l'envoi croirait la zone
   * encore ouverte et ne rechargerait pas ses brouillons.
   */
  const selectZoneRef = useRef(selectZone);
  selectZoneRef.current = selectZone;
  const zoneEntryLabel =
    String(draftLabel || '').trim() ||
    String(selectedZone?.label || '').trim() ||
    (selectedZoneId ? `Zone ${selectedZoneId}` : '');
  const onReopenZone = useMemo(
    () => (selectedZoneId ? () => selectZoneRef.current(selectedZoneId) : undefined),
    [selectedZoneId],
  );

  const {
    status: zoneSaveStatus,
    error: zoneSaveError,
    flush: flushZoneSave,
    leftError: zoneSaveLeftError,
  } = useDebouncedAutoSave({
    value: zoneMetaDraft,
    resetKey: selectedZoneId,
    enabled: Boolean(selectedZoneId) && mode === 'edit' && !isEditingShape,
    onSave: saveZoneMeta,
    // `saveZoneMeta` est une fermeture pure (zone et brouillon de son rendu) : la saisie en file
    // d'une zone quittée part pour elle (audit G&L du 02/12, E31).
    keepQueuedOnReset: true,
    entryLabel: zoneEntryLabel,
    onReopen: onReopenZone,
  });
  flushZoneSaveRef.current = flushZoneSave;

  const clearZoneMusic = useCallback(async () => {
    if (!selectedZoneId) return;
    setDraftMusicUrls([]);
    await onUpdateZone?.(selectedZoneId, { musicUrls: [] });
  }, [selectedZoneId, onUpdateZone]);

  const previewDraftMusic = useCallback(() => {
    const urls = draftMusicUrls.map((url) => String(url || '').trim()).filter(Boolean);
    if (urls.length === 0) return;
    onPreviewZoneMusic?.(urls, Math.max(0, Math.min(1, Number(draftMusicVolumePct) / 100)));
  }, [draftMusicUrls, draftMusicVolumePct, onPreviewZoneMusic]);

  const removeSelectedVertex = useCallback(() => {
    if (!isEditingShape || selectedVertexIndex == null) return;
    const next = removePctPointAt(shapeSession.points, selectedVertexIndex);
    if (next.length === shapeSession.points.length) return;
    shapeSession.setPoints(next);
    shapeSession.scheduleRecordHistory();
    setSelectedVertexIndex(null);
  }, [isEditingShape, selectedVertexIndex, shapeSession]);

  const handleMapClick = useCallback(
    (pct, event) => {
      if (!canManage) return;
      if (
        event.target.closest('.gl-pct-edit-pt') ||
        event.target.closest('.gl-pct-edit-zone-translate')
      )
        return;

      if (isEditingShape) {
        if (insertVertexMode) {
          const hit = findNearestEdgeInsertion(shapeSession.points, pct, 4);
          if (hit) {
            shapeSession.setPoints(
              insertPctPointAt(shapeSession.points, hit.insertIndex, hit.point),
            );
            shapeSession.scheduleRecordHistory();
            setSelectedVertexIndex(hit.insertIndex);
          } else {
            const next = [...shapeSession.points, normalizePctPoint(pct)];
            shapeSession.setPoints(next);
            shapeSession.scheduleRecordHistory();
            setSelectedVertexIndex(next.length - 1);
          }
          setInsertVertexMode(false);
        }
        return;
      }

      if (event.target.closest('.gl-kingdom-zone-polygon')) return;

      if (mode === 'draw') {
        setDrawPoints((prev) => [...prev, normalizePctPoint(pct)]);
      }
    },
    [canManage, isEditingShape, insertVertexMode, shapeSession, mode],
  );

  const editStrokeColor = draftColor || selectedZone?.color || GL_KINGDOM_ZONE_DEFAULT_COLOR;
  const mapCursor = mode === 'draw' || insertVertexMode ? 'crosshair' : 'default';

  const cancelDrawMode = useCallback(() => {
    quitterZone();
    setMode('view');
    setSelectedZoneId(null);
    setDrawPoints([]);
  }, [quitterZone]);

  const toggleDrawMode = useCallback(() => {
    quitterZone();
    const nextMode = mode === 'draw' ? 'view' : 'draw';
    setMode(nextMode);
    setSelectedZoneId(null);
    setDrawPoints([]);
  }, [mode, quitterZone]);

  return {
    mode,
    setMode,
    drawPoints,
    setDrawPoints,
    selectedZoneId,
    selectedZone,
    draftLabel,
    setDraftLabel,
    draftColor,
    setDraftColor,
    draftMusicUrls,
    setDraftMusicUrls,
    draftMusicVolumePct,
    setDraftMusicVolumePct,
    draftPopoverMarkdown,
    setDraftPopoverMarkdown,
    draftPopoverImages,
    setDraftPopoverImages,
    selectedVertexIndex,
    setSelectedVertexIndex,
    insertVertexMode,
    setInsertVertexMode,
    shapeSession,
    isEditingShape,
    zoneEditActive,
    displayZones,
    selectZone,
    startShapeEdit,
    cancelShapeEdit,
    saveShapeEdit,
    createZone,
    saveZoneMeta,
    clearZoneMusic,
    previewDraftMusic,
    removeSelectedVertex,
    handleMapClick,
    editStrokeColor,
    mapCursor,
    cancelDrawMode,
    toggleDrawMode,
    zoneSaveStatus,
    zoneSaveError,
    zoneSaveLeftError,
  };
}
