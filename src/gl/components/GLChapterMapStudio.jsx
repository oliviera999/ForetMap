import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useDebouncedAutoSave } from '../../shared/hooks/useDebouncedAutoSave.js';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { useGlPctMapGestures } from '../hooks/useGlPctMapGestures.js';
import { useGLKingdomZones } from '../hooks/useGLKingdomZones.js';
import { useGLKingdomZoneEditor } from '../hooks/useGLKingdomZoneEditor.js';
import { useGLZoneMusic } from '../hooks/useGLZoneMusic.js';
import { GLPctMapCanvas } from './GLPctMapCanvas.jsx';
import { GLBoardMarkers } from './GLBoardMarkers.jsx';
import { GLKingdomZoneMapOverlay } from './GLKingdomZoneMapOverlay.jsx';
import { GLKingdomZoneSidePanels } from './GLKingdomZoneSidePanels.jsx';
import {
  EMPTY_APPEARANCE_FORM,
  appearanceFormFromMarker,
  appearanceDefaultsForEventType,
} from './GLMarkerAppearanceEditor.jsx';
import {
  glImageFrameToStyle,
  normalizeGlImageFrame,
} from '../../shared/image-frame/glImageFrame.js';
import { defaultEventConfigForQuestion } from '../utils/glMarkerEventConfig.js';
import { GLChapterMarkerList } from './GLChapterMarkerList.jsx';
import { GLChapterMarkerForm } from './GLChapterMarkerForm.jsx';
import {
  EMPTY_MARKER_FORM,
  markerDuplicatePayloadFromMarker,
  effectsDraftFromMarker,
  eventDraftFromMarker,
  toFormFromMarker,
  toMarkerPayload,
} from '../utils/glChapterMapStudioForm.js';
import { zoneDuplicateCreatePayloadFromZone } from '../hooks/useGLKingdomZoneEditor.js';
import { buildMarkerPathNumberMap, sortMarkersByPath } from '../utils/glBoardPath.js';

/** Deux brouillons (évènement ou effets) de même contenu : comparaison par sérialisation. */
function sameDraft(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Avis d'un chemin modifié pendant une partie `live` ou `paused` (audit G&L du 03/12, C29) :
 * 409 `CHEMIN_EN_JEU`, ou `REPERE_OCCUPE` enrichi de `changement` et `parties`.
 * @param {string|null|undefined} changement
 */
function messageCheminEnJeu(changement) {
  switch (changement) {
    case 'camp_ajoute':
      return 'Une partie en cours utilise ce chemin : la nouvelle case deviendra le camp, et les équipes déjà arrivées en repartiront.';
    case 'camp_supprime':
      return 'Une partie en cours utilise ce chemin : la case d’avant deviendra le camp, et les équipes qui y sont y entreront sans arrivée.';
    case 'ordre':
      return 'Une partie en cours utilise ce chemin : l’ordre des cases changera pour les équipes.';
    default:
      return 'Une partie utilise ce chapitre : les équipes plus loin changeront de numéro de case.';
  }
}

/** Le 409 nomme-t-il un changement de structure pendant une partie en jeu ? */
function avisCheminEnJeu(body) {
  const parties = Array.isArray(body?.parties) ? body.parties : [];
  if (!body?.changement || parties.length === 0) return null;
  return messageCheminEnJeu(body.changement);
}

/**
 * Seconde confirmation d'une suppression de repère occupé (audit G&L du 02/12, C26) : nomme les
 * équipes renvoyées au départ, au singulier ou au pluriel. Si la case est aussi un changement de
 * structure d'un chemin en jeu (C29), l'avis s'ajoute dans le même message.
 * @param {Array<{ teamId?: number, teamName?: string, gameId?: number, gameName?: string }>} [equipes]
 * @param {string|null} [avisChemin]
 */
function messageRepereOccupe(equipes, avisChemin = null) {
  const list = Array.isArray(equipes) ? equipes : [];
  const noms = list
    .map((e) => {
      const equipe = String(e?.teamName || '').trim() || `équipe n° ${e?.teamId ?? '?'}`;
      const partie = String(e?.gameName || '').trim() || `n° ${e?.gameId ?? '?'}`;
      return `${equipe}, partie ${partie}`;
    })
    .join(' ; ');
  const detail = noms ? ` (${noms})` : '';
  const occupe =
    list.length > 1
      ? `Des équipes sont sur cette case${detail} : elles repartiront du départ.`
      : `Une équipe est sur cette case${detail} : elle repartira du départ.`;
  return avisChemin
    ? `${occupe} ${avisChemin} Supprimer quand même ?`
    : `${occupe} Supprimer quand même ?`;
}

export function GLChapterMapStudio({
  chapterId,
  chapterSlug,
  chapterTitle,
  chapterBiomes = [],
  mapImageUrl,
  mapImageFrame,
  markers,
  onReload,
  onError,
  onInfo,
  zoneMusicEnabled = false,
}) {
  const { confirm } = useAppDialogs();
  const [isAddMode, setIsAddMode] = useState(false);
  const [selectedMarkerId, setSelectedMarkerId] = useState(null);
  const [markerForm, setMarkerForm] = useState(EMPTY_MARKER_FORM);
  const [appearanceForm, setAppearanceForm] = useState({ ...EMPTY_APPEARANCE_FORM });
  const [eventDraft, setEventDraft] = useState({
    eventType: 'question',
    eventConfig: defaultEventConfigForQuestion(),
  });
  const [effectsDraft, setEffectsDraft] = useState({ effects: null, eventMeta: null });
  // Séance d'ajout (audit G&L du 02/12, E31 c) : incrémentée à chaque bascule du mode ajout.
  // `persistMarker` la capture ; une fois son POST abouti, la séance est marquée « créée » et
  // un second envoi de la même séance (frappe tapée pendant le POST) ne crée pas de doublon.
  const addSessionRef = useRef(0);
  const createdAddSessionRef = useRef(-1);
  // Dernier type d'évènement connu : les défauts d'apparence ne suivent qu'un CHANGEMENT de type.
  const eventTypeRef = useRef('question');
  // Incrémenté à chaque remise à zéro du formulaire : change l'identité des deux rappels
  // ci-dessous, ce qui fait réémettre aux éditeurs (jamais démontés) ce qu'ils affichent.
  const [draftEpoch, setDraftEpoch] = useState(0);
  const [editableMarkers, setEditableMarkers] = useState([]);
  const [dragState, setDragState] = useState(null);
  const [saving, setSaving] = useState(false);
  // Dernière position pointée pendant un glisser-déposer : lue par le `pointerup`
  // sans dépendre d'un re-render React (sinon la fin du déplacement est perdue).
  const dragLatestPctRef = useRef(null);

  const imageStyle = useMemo(
    () => glImageFrameToStyle(normalizeGlImageFrame(mapImageFrame, 'chapter-map')),
    [mapImageFrame],
  );

  const {
    zones,
    error: zonesError,
    createZone,
    updateZone,
    deleteZone,
    fetchMediaLibrary,
    uploadMediaLibrary,
    removeMediaLibrary,
  } = useGLKingdomZones(chapterId, { zoneMusicEnabled });

  const { previewUrl, stopAll } = useGLZoneMusic({
    enabled: zoneMusicEnabled,
    userMuted: false,
    activeZone: null,
  });

  useEffect(() => {
    if (!zoneMusicEnabled) stopAll();
    return () => stopAll();
  }, [zoneMusicEnabled, stopAll]);

  const handlePreviewZoneMusic = useCallback(
    (url, volume) => {
      if (!zoneMusicEnabled || !url) return;
      previewUrl(url, volume);
    },
    [zoneMusicEnabled, previewUrl],
  );

  const zoneEditor = useGLKingdomZoneEditor({
    zones,
    canManage: true,
    zoneMusicEnabled,
    onCreateZone: createZone,
    onUpdateZone: updateZone,
    onDeleteZone: deleteZone,
    onPreviewZoneMusic: handlePreviewZoneMusic,
  });

  const {
    zoneEditActive,
    handleMapClick: handleZoneMapClick,
    mapCursor: zoneMapCursor,
    selectZone,
    mode: zoneMode,
  } = zoneEditor;
  // Pan/zoom du moteur coupés pendant un glisser de repère ou l'édition d'une zone.
  const mapGestures = useGlPctMapGestures({
    imageSrc: mapImageUrl,
    enabled: !dragState && !zoneEditActive,
  });

  const fetchMediaLibraryWithInfo = useCallback(async () => {
    const items = await fetchMediaLibrary();
    return items;
  }, [fetchMediaLibrary]);

  const uploadMediaLibraryWithInfo = useCallback(
    async (mediaData) => {
      await uploadMediaLibrary(mediaData);
      onInfo?.('Média ajouté à la bibliothèque');
    },
    [uploadMediaLibrary, onInfo],
  );

  const removeMediaLibraryWithInfo = useCallback(
    async (relativePath) => {
      await removeMediaLibrary(relativePath);
      onInfo?.('Média supprimé de la bibliothèque');
    },
    [removeMediaLibrary, onInfo],
  );

  useEffect(() => {
    setEditableMarkers(Array.isArray(markers) ? markers : []);
  }, [markers]);

  useEffect(() => {
    if (selectedMarkerId == null) return;
    if (!editableMarkers.some((m) => Number(m.id) === Number(selectedMarkerId))) {
      setSelectedMarkerId(null);
      setMarkerForm(EMPTY_MARKER_FORM);
      setAppearanceForm({ ...EMPTY_APPEARANCE_FORM });
    }
  }, [editableMarkers, selectedMarkerId]);

  const selectedMarker = useMemo(
    () => editableMarkers.find((marker) => Number(marker.id) === Number(selectedMarkerId)) || null,
    [editableMarkers, selectedMarkerId],
  );

  const markersInPathOrder = useMemo(() => sortMarkersByPath(editableMarkers), [editableMarkers]);

  const markerPathNumbers = useMemo(
    () => buildMarkerPathNumberMap(markersInPathOrder, 1),
    [markersInPathOrder],
  );

  useEffect(() => {
    if (!dragState || !mapGestures?.toImagePct || zoneEditActive) return undefined;
    // Réinitialise la position pointée à l'amorce du glisser : un nouveau drag ne
    // doit jamais réutiliser la dernière position d'un drag précédent.
    dragLatestPctRef.current = null;
    const onMove = (event) => {
      const pct = mapGestures.toImagePct(event.clientX, event.clientY);
      if (!pct) return;
      dragLatestPctRef.current = { x: pct.x, y: pct.y };
      setEditableMarkers((prev) =>
        prev.map((marker) =>
          Number(marker.id) === Number(dragState.markerId)
            ? { ...marker, x_pct: pct.x, y_pct: pct.y }
            : marker,
        ),
      );
      setMarkerForm((prev) => ({ ...prev, xPct: pct.x, yPct: pct.y }));
    };
    const onUp = async () => {
      setDragState(null);
      // On lit la dernière position via la ref (et non via la closure
      // `editableMarkers`, qui reflète le dernier re-render committé et peut
      // être en retard sur le point de lâcher → fin du déplacement perdue).
      const pct = dragLatestPctRef.current;
      dragLatestPctRef.current = null;
      if (!pct) return;
      const xPct = Number(pct.x);
      const yPct = Number(pct.y);
      try {
        await apiGL(`/api/gl/chapters/admin/markers/${dragState.markerId}`, 'PUT', {
          xPct,
          yPct,
        });
        onInfo?.('Position du repère mise à jour');
        await onReload?.(chapterSlug);
      } catch (err) {
        onError?.(err.message || 'Déplacement impossible');
        await onReload?.(chapterSlug);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, mapGestures, onError, onInfo, onReload, chapterSlug, zoneEditActive]);

  useEffect(() => {
    if (zoneEditActive) {
      setIsAddMode(false);
      setDragState(null);
    }
  }, [zoneEditActive]);

  function setField(key, value) {
    setMarkerForm((prev) => ({ ...prev, [key]: value }));
  }

  function selectMarker(marker) {
    if (zoneEditActive) return;
    // E39 : sélectionner un repère clôt la séance d'ajout en cours ; un POST encore en vol ne
    // videra pas ce formulaire à sa réponse.
    addSessionRef.current += 1;
    setIsAddMode(false);
    setSelectedMarkerId(Number(marker.id));
    setMarkerForm(toFormFromMarker(marker));
    setAppearanceForm(appearanceFormFromMarker(marker));
    const nextEventDraft = eventDraftFromMarker(marker);
    eventTypeRef.current = nextEventDraft.eventType;
    setEventDraft(nextEventDraft);
    setEffectsDraft(effectsDraftFromMarker(marker));
    // Même repère resélectionné : ses éditeurs ne sont pas recalés, ils réémettent leur état.
    setDraftEpoch((value) => value + 1);
  }

  function resetForm() {
    setSelectedMarkerId(null);
    setMarkerForm(EMPTY_MARKER_FORM);
    setAppearanceForm({ ...EMPTY_APPEARANCE_FORM });
    eventTypeRef.current = 'question';
    setEventDraft({
      eventType: 'question',
      eventConfig: defaultEventConfigForQuestion(),
    });
    // Sans cette remise à zéro, un nouveau repère héritait des effets (cachés pour une case
    // question) du repère sélectionné juste avant.
    setEffectsDraft({ effects: null, eventMeta: null });
    setDraftEpoch((value) => value + 1);
  }

  /**
   * Rappels STABLES, et sans effet quand le brouillon reçu est identique au précédent.
   * Avant : `handleEventDraftChange` était recréée à chaque rendu et posait un nouvel objet ;
   * l'éditeur d'évènement, dont l'effet dépend de ce rappel, réémettait aussitôt — boucle de
   * rendu continue, et minuteur d'enregistrement automatique réarmé sans fin
   * (audit des bugs G&L 2026-11-19, E2).
   */
  const handleEventDraftChange = useCallback(
    (nextDraft) => {
      setEventDraft((prev) => (sameDraft(prev, nextDraft) ? prev : nextDraft));
      const nextType = nextDraft?.eventType;
      if (eventTypeRef.current === nextType) return;
      eventTypeRef.current = nextType;
      // Les défauts d'apparence suivent le type seulement quand l'admin le change : appliqués
      // à chaque émission, ils remplaçaient l'emoji d'un repère dès sa sélection.
      setAppearanceForm((prev) => {
        const defaults = appearanceDefaultsForEventType(nextType, prev);
        if (!defaults) return prev;
        return {
          ...prev,
          displayMode: defaults.displayMode,
          emoji: defaults.emoji ?? prev.emoji,
          iconUrl: defaults.iconUrl ?? '',
        };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftEpoch],
  );

  const handleEffectsDraftChange = useCallback(
    (nextDraft) => {
      setEffectsDraft((prev) => (sameDraft(prev, nextDraft) ? prev : nextDraft));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftEpoch],
  );

  async function submitMarker(event) {
    event?.preventDefault?.();
  }

  const markerDraft = useMemo(
    () => ({ markerForm, eventDraft, appearanceForm, effectsDraft }),
    [markerForm, eventDraft, appearanceForm, effectsDraft],
  );

  /**
   * Écriture d'un repère qui peut changer la structure du chemin d'une partie en jeu (audit G&L
   * du 03/12, C29) : sur 409 `CHEMIN_EN_JEU` (ou `REPERE_OCCUPE` pour une suppression),
   * demande confirmation puis rappelle avec `?confirm=1`. Rend `false` si le prof refuse.
   */
  const writeMarkerConfirmed = useCallback(
    async (path, method, body, confirmLabel = 'Modifier quand même') => {
      try {
        await apiGL(path, method, body);
        return true;
      } catch (err) {
        if (err?.status !== 409) throw err;
        let message;
        if (err.code === 'CHEMIN_EN_JEU') {
          message = `${messageCheminEnJeu(err.body?.changement)} ${confirmLabel} ?`;
        } else if (err.code === 'REPERE_OCCUPE' && method === 'DELETE') {
          message = messageRepereOccupe(err.body?.equipes, avisCheminEnJeu(err.body));
        } else {
          throw err;
        }
        // Toujours un libellé : sans lui, le bouton rouge dirait « Supprimer » (E40).
        if (!(await confirm({ message, danger: true, confirmLabel }))) return false;
        await apiGL(`${path}${path.includes('?') ? '&' : '?'}confirm=1`, method, body);
        return true;
      }
    },
    [confirm],
  );

  const persistMarker = useCallback(async () => {
    if (!chapterId) return markerDraft;
    const payload = toMarkerPayload(markerForm, eventDraft, appearanceForm);
    if (!payload.label) throw new Error('Le label du repère est requis');
    const addSession = addSessionRef.current;
    const isCreation = !(selectedMarkerId != null && !isAddMode);
    // Repère déjà créé par cette séance d'ajout : pas de second POST.
    if (isCreation && createdAddSessionRef.current === addSession) return markerDraft;
    setSaving(true);
    try {
      if (selectedMarkerId != null && !isAddMode) {
        const sent = await writeMarkerConfirmed(
          `/api/gl/chapters/admin/markers/${selectedMarkerId}`,
          'PUT',
          payload,
        );
        if (!sent) {
          // Refus (C29) : rien n'est écrit. L'ordre revient à celui du repère, et la valeur
          // rendue devient la ligne de base du hook : pas d'état d'erreur, pas de second envoi.
          const orderIndex = Number(selectedMarker?.order_index ?? selectedMarker?.orderIndex ?? 0);
          setMarkerForm((prev) => ({ ...prev, orderIndex }));
          return { ...markerDraft, markerForm: { ...markerForm, orderIndex } };
        }
        onInfo?.('Repère mis à jour');
        await onReload?.(chapterSlug);
        return markerDraft;
      }
      const created = await writeMarkerConfirmed(
        `/api/gl/chapters/admin/${chapterId}/markers`,
        'POST',
        payload,
      );
      // Refus (C29) : rien n'est créé, le formulaire reste ouvert, sans état d'erreur.
      if (!created) return markerDraft;
      createdAddSessionRef.current = addSession;
      onInfo?.('Repère ajouté');
      // E39 : la réponse ne referme le formulaire que si la séance d'ajout est toujours la
      // même (le prof a pu sélectionner un repère, ou rouvrir un ajout, pendant le POST).
      if (addSessionRef.current === addSession) {
        setIsAddMode(false);
        resetForm();
      }
      await onReload?.(chapterSlug);
      return markerDraft;
    } catch (err) {
      onError?.(err.message || 'Enregistrement du repère impossible');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [
    chapterId,
    markerForm,
    eventDraft,
    appearanceForm,
    selectedMarkerId,
    selectedMarker,
    isAddMode,
    onInfo,
    onError,
    onReload,
    chapterSlug,
    markerDraft,
    writeMarkerConfirmed,
  ]);

  const { status: markerSaveStatus, error: markerSaveError } = useDebouncedAutoSave({
    value: markerDraft,
    resetKey: selectedMarkerId ?? (isAddMode ? 'add' : 'none'),
    enabled:
      Boolean(chapterId) &&
      !zoneEditActive &&
      (selectedMarkerId != null || isAddMode) &&
      String(markerForm.label || '').trim().length > 0,
    onSave: persistMarker,
  });

  async function deleteMarker() {
    if (selectedMarkerId == null) return;
    if (!(await confirm({ message: 'Supprimer ce repère ?', danger: true }))) return;
    const path = `/api/gl/chapters/admin/markers/${selectedMarkerId}`;
    try {
      // Case occupée par une équipe d'une partie non terminée (audit G&L du 02/12, C26), ou
      // chemin d'une partie en jeu modifié (03/12, C29) : le serveur demande une confirmation.
      const deleted = await writeMarkerConfirmed(path, 'DELETE', null, 'Supprimer quand même');
      if (!deleted) return;
      onInfo?.('Repère supprimé');
      setIsAddMode(false);
      resetForm();
      await onReload?.(chapterSlug);
    } catch (err) {
      onError?.(err.message || 'Suppression du repère impossible');
    }
  }

  async function duplicateMarker(sourceMarker) {
    const marker = sourceMarker || selectedMarker;
    if (!chapterId || !marker) return;
    const payload = markerDuplicatePayloadFromMarker(marker);
    if (!payload?.label) {
      onError?.('Duplication du repère impossible');
      return;
    }
    setSaving(true);
    try {
      const created = await writeMarkerConfirmed(
        `/api/gl/chapters/admin/${chapterId}/markers`,
        'POST',
        payload,
      );
      if (!created) return;
      onInfo?.('Repère dupliqué');
      setIsAddMode(false);
      resetForm();
      await onReload?.(chapterSlug);
    } catch (err) {
      onError?.(err.message || 'Duplication du repère impossible');
    } finally {
      setSaving(false);
    }
  }

  const handleMapClick = useCallback(
    (pct, event) => {
      if (zoneEditActive) {
        handleZoneMapClick(pct, event);
        return;
      }
      if (selectedMarkerId != null && !isAddMode && !event.target.closest('.gl-board-marker')) {
        const x = Number(pct.x.toFixed(2));
        const y = Number(pct.y.toFixed(2));
        setEditableMarkers((prev) =>
          prev.map((marker) =>
            Number(marker.id) === Number(selectedMarkerId)
              ? { ...marker, x_pct: x, y_pct: y }
              : marker,
          ),
        );
        setMarkerForm((prev) => ({ ...prev, xPct: x, yPct: y }));
        (async () => {
          try {
            await apiGL(`/api/gl/chapters/admin/markers/${selectedMarkerId}`, 'PUT', {
              xPct: x,
              yPct: y,
            });
            onInfo?.('Position du repère mise à jour');
            await onReload?.(chapterSlug);
          } catch (err) {
            onError?.(err.message || 'Déplacement impossible');
            await onReload?.(chapterSlug);
          }
        })();
        return;
      }
      if (!isAddMode) return;
      if (event.target.closest('.gl-board-marker')) return;
      setSelectedMarkerId(null);
      setMarkerForm((prev) => ({
        ...prev,
        xPct: Number(pct.x.toFixed(2)),
        yPct: Number(pct.y.toFixed(2)),
      }));
    },
    [
      zoneEditActive,
      handleZoneMapClick,
      isAddMode,
      selectedMarkerId,
      onInfo,
      onError,
      onReload,
      chapterSlug,
    ],
  );

  const mapCursor = zoneEditActive
    ? zoneMapCursor
    : isAddMode || selectedMarkerId != null
      ? 'crosshair'
      : 'default';

  const toggleMarkerAddMode = () => {
    if (zoneMode === 'draw') {
      zoneEditor.cancelDrawMode();
    }
    resetForm();
    addSessionRef.current += 1;
    setIsAddMode((prev) => !prev);
  };

  const handleDeleteZone = useCallback(
    async (zoneId) => {
      try {
        await deleteZone(zoneId);
        onInfo?.('Zone supprimée');
      } catch (err) {
        onError?.(err.message || 'Suppression de la zone impossible');
      }
    },
    [deleteZone, onInfo, onError],
  );

  const handleDuplicateZone = useCallback(
    async (zoneOrId) => {
      const source =
        typeof zoneOrId === 'object' && zoneOrId != null
          ? zoneOrId
          : zones.find((zone) => Number(zone.id) === Number(zoneOrId));
      if (!source) return;
      const payload = zoneDuplicateCreatePayloadFromZone(source);
      if (!payload) {
        onError?.('Duplication de la zone impossible');
        return;
      }
      try {
        await createZone(payload);
        onInfo?.('Zone dupliquée');
      } catch (err) {
        onError?.(err.message || 'Duplication de la zone impossible');
      }
    },
    [zones, createZone, onInfo, onError],
  );

  return (
    <section className="gl-chapter-map-studio">
      {zonesError ? <p className="gl-error">{zonesError}</p> : null}

      <GLKingdomZoneSidePanels
        zoneEditor={zoneEditor}
        zoneMusicEnabled={zoneMusicEnabled}
        onDeleteZone={handleDeleteZone}
        onDuplicateZone={handleDuplicateZone}
        fetchMediaLibrary={fetchMediaLibraryWithInfo}
        uploadMediaLibrary={uploadMediaLibraryWithInfo}
        removeMediaLibrary={removeMediaLibraryWithInfo}
        variant="toolbars"
        showZonesHeading={false}
      />

      <div className="gl-map-editor-toolbar gl-map-editor-toolbar--markers">
        <button
          type="button"
          className={isAddMode ? 'is-active' : ''}
          disabled={zoneEditActive}
          onClick={toggleMarkerAddMode}
        >
          {isAddMode ? 'Annuler ajout' : 'Ajouter un repère'}
        </button>
      </div>

      <GLPctMapCanvas
        imageUrl={mapImageUrl}
        imageAlt={chapterTitle || 'Carte du chapitre (édition)'}
        mapGestures={mapGestures}
        imageStyle={imageStyle}
        className="gl-kingdom-map gl-chapter-map-studio__canvas"
        imageClassName="gl-kingdom-map-image"
        cursor={mapCursor}
        onMapClick={handleMapClick}
      >
        <GLKingdomZoneMapOverlay
          zoneEditor={zoneEditor}
          mapGestures={mapGestures}
          onZonePolygonClick={(zoneId) => selectZone(zoneId)}
        />
        <GLBoardMarkers
          markers={editableMarkers}
          selectedMarkerId={selectedMarkerId}
          markerPathNumbers={markerPathNumbers}
          onMarkerClick={(marker) => selectMarker(marker)}
          onMarkerPointerDown={(event, marker) => {
            if (isAddMode || zoneEditActive) return;
            event.preventDefault();
            selectMarker(marker);
            setDragState({ markerId: marker.id });
          }}
        />
      </GLPctMapCanvas>

      <p className="gl-hint">
        Dessinez une zone par clics successifs (minimum 3 points), ou placez des repères sur la même
        carte. Sélectionnez un repère puis cliquez sur la carte pour le déplacer.
        {zoneMusicEnabled
          ? ' Associez une piste audio par zone pour l’ambiance sur la carte de jeu (onglet Cartes).'
          : ''}
      </p>

      <GLChapterMarkerList
        markersInPathOrder={markersInPathOrder}
        markerPathNumbers={markerPathNumbers}
        selectedMarkerId={selectedMarkerId}
        zoneEditActive={zoneEditActive}
        saving={saving}
        isEmpty={editableMarkers.length === 0}
        onSelectMarker={selectMarker}
        onDuplicateMarker={duplicateMarker}
      />

      <GLChapterMarkerForm
        markerForm={markerForm}
        onFieldChange={setField}
        isAddMode={isAddMode}
        chapterBiomes={chapterBiomes}
        selectedMarker={selectedMarker}
        onSubmit={submitMarker}
        onEventDraftChange={handleEventDraftChange}
        effectsDraft={effectsDraft}
        onEffectsDraftChange={handleEffectsDraftChange}
        appearanceForm={appearanceForm}
        onAppearanceFormChange={setAppearanceForm}
        eventDraft={eventDraft}
        fetchMediaLibrary={fetchMediaLibraryWithInfo}
        uploadMediaLibrary={uploadMediaLibraryWithInfo}
        removeMediaLibrary={removeMediaLibraryWithInfo}
        markerSaveError={markerSaveError}
        markerSaveStatus={markerSaveStatus}
        onDuplicateMarker={duplicateMarker}
        onDeleteMarker={deleteMarker}
        zoneEditActive={zoneEditActive}
        saving={saving}
      />

      <GLKingdomZoneSidePanels
        zoneEditor={zoneEditor}
        zoneMusicEnabled={zoneMusicEnabled}
        onDeleteZone={handleDeleteZone}
        onDuplicateZone={handleDuplicateZone}
        fetchMediaLibrary={fetchMediaLibraryWithInfo}
        uploadMediaLibrary={uploadMediaLibraryWithInfo}
        removeMediaLibrary={removeMediaLibraryWithInfo}
        variant="panels"
      />
    </section>
  );
}
