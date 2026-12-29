import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { lireDelaiReflexion } from '../shared/tempsDeReflexionCore.js';

/** Temps de réflexion (secondes) avant de valider une réponse au contrôle de compréhension. */
export function useDelaiReflexion() {
  return lireDelaiReflexion(usePublicSettings()?.learning?.gating?.reflection_seconds);
}
