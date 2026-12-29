import { api } from '../services/api';
import { useFoodWebSelection as useSharedFoodWebSelection } from '../shared/food-web/useFoodWebSelection.js';

/** Espèces phares d'une carte (`GET /api/maps/:id/species`), en tête des candidats. */
async function loadFeaturedOfMap(mapId) {
  const data = await api(`/api/maps/${encodeURIComponent(mapId)}/species`);
  const list = Array.isArray(data?.species) ? data.species : [];
  return list.filter((s) => s?.is_featured).map((s) => Number(s.plant_id));
}

/**
 * Sélection d'espèces du réseau trophique de ForetMap : le hook commun, dont le périmètre est la
 * carte. Conservée au changement de carte (une espèce absente de la nouvelle carte reste, grisée).
 *
 * @param {{ enabled: boolean, mapId: string, requested: number[], requestKey?: unknown,
 *   profileItems: object[], plants?: object[] }} options
 */
export function useFoodWebSelection({ mapId, ...options }) {
  return useSharedFoodWebSelection({
    ...options,
    scopeId: mapId,
    loadFeatured: loadFeaturedOfMap,
  });
}
