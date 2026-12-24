/**
 * Guidage « Y aller » de la carte de travail : lieu visé depuis sa fiche, ligne droite et
 * distance à vol d'oiseau. Même socle que le Plan et la Visite (`shared/map-guide`), mêmes mots,
 * mêmes gestes : viser un lieu referme sa fiche, et seul « Arrêter » interrompt le guidage.
 *
 * Porte aussi la cible d'un parcours : une seule ligne et une seule barre à la fois, l'étape en
 * cours passe devant le lieu visé.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { MAP_GUIDE_BAR_FOCUS_INSET_PX } from '../../shared/map-guide/MapGuideBar.jsx';
import { mapPlaceKey } from '../../shared/map-guide/mapGuidePlace.js';
import { useMapGuidance } from '../../shared/map-guide/useMapGuidance.js';
import { routeEntryFocusPct } from '../../shared/map-routes/mapRouteSteps.js';
import {
  distanceMetersBetweenPct,
  formatDistanceFr,
} from '../../shared/pct-map/positionGeometry.js';

/** Le temps que la fiche et la liste se replient et que la carte prenne leur place. */
const REFRAME_DELAY_MS = 250;

const GUIDE_BAR_INSETS = Object.freeze({ bottom: MAP_GUIDE_BAR_FOCUS_INSET_PX });

/**
 * @param {object} options
 * @param {string} options.activeMapId carte active (en changer arrête le guidage)
 * @param {boolean} options.enabled consultation : hors d'elle, plus rien n'alimente la direction
 * @param {object[]} options.zonesOnMap
 * @param {object[]} options.markersOnMap
 * @param {object} options.mapPosition position du lecteur (`useMapPosition`)
 * @param {object|null} options.activeRoute parcours en cours
 * @param {object|null} options.currentRouteEntry étape en cours
 * @param {() => void} options.onStart referme la fiche et rend la carte
 * @param {(pct: object, options?: object) => void} options.focusOnPct centre un point de la carte
 */
export function useMapViewGuidance({
  activeMapId,
  enabled,
  zonesOnMap,
  markersOnMap,
  mapPosition,
  activeRoute,
  currentRouteEntry,
  onStart,
  focusOnPct,
}) {
  const places = useMemo(
    () => [
      ...zonesOnMap.map((zone) => ({ ...zone, kind: 'zone' })),
      ...markersOnMap.map((marker) => ({ ...marker, kind: 'marker' })),
    ],
    [zonesOnMap, markersOnMap],
  );
  const reframeTimerRef = useRef(null);
  const cancelReframe = useCallback(() => clearTimeout(reframeTimerRef.current), []);
  const onGoTo = useCallback(
    (place) => {
      if (mapPosition.available && !mapPosition.active) mapPosition.toggle();
      onStart();
      // La carte grandit quand la fiche et la liste se replient : sans recentrage, le lieu
      // visé glisserait sous la barre de guidage.
      cancelReframe();
      const pct = routeEntryFocusPct({ place });
      if (!pct) return;
      reframeTimerRef.current = setTimeout(
        () => focusOnPct(pct, { insets: GUIDE_BAR_INSETS }),
        REFRAME_DELAY_MS,
      );
    },
    [mapPosition, onStart, focusOnPct, cancelReframe],
  );
  const {
    guidedPlace: target,
    goTo,
    stop: stopGuidance,
    isTarget,
    reset,
  } = useMapGuidance({ places, onGoTo });
  useEffect(() => {
    reset();
    return cancelReframe;
  }, [activeMapId, reset, cancelReframe]);

  const guidedPlace = activeRoute || !enabled ? null : target;
  const targetPct = useMemo(
    () => routeEntryFocusPct(activeRoute ? currentRouteEntry : { place: guidedPlace }),
    [activeRoute, currentRouteEntry, guidedPlace],
  );
  const distanceLabel = useMemo(() => {
    if (!mapPosition.positionPct || !targetPct || !mapPosition.planSize) return '';
    const meters = distanceMetersBetweenPct(
      mapPosition.positionPct,
      targetPct,
      mapPosition.planSize,
    );
    return meters != null ? formatDistanceFr(meters) : '';
  }, [targetPct, mapPosition.positionPct, mapPosition.planSize]);

  /** Est-ce le lieu visé, tel que la scène le donne (type porté, ou déduit des coordonnées) ? */
  const isGuidedPlace = useCallback(
    (place) => {
      if (!guidedPlace || !place) return false;
      const kind = place.kind || (place.x_pct != null ? 'marker' : 'zone');
      return mapPlaceKey({ ...place, kind }) === mapPlaceKey(guidedPlace);
    },
    [guidedPlace],
  );
  const canGoTo = enabled && !activeRoute && !!mapPosition.available;
  /** Ce qu'une fiche de lieu doit savoir pour proposer « Y aller » (`null` : rien à proposer). */
  const goToFor = useCallback(
    (kind, item) => {
      if (!canGoTo || !item) return null;
      const place = { ...item, kind };
      const targeted = isTarget(place);
      return {
        onGoTo: () => goTo(place),
        isTarget: targeted,
        distanceLabel: targeted ? distanceLabel : '',
      };
    },
    [canGoTo, isTarget, goTo, distanceLabel],
  );

  return {
    guidedPlace,
    isGuidedPlace,
    targetPct,
    distanceLabel,
    guideInsets: guidedPlace ? GUIDE_BAR_INSETS : null,
    goToFor,
    stopGuidance,
  };
}
