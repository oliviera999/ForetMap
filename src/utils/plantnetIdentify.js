/**
 * Pl@ntNet dans le formulaire de fiche plante de ForetMap. Les emplacements d'images et le nom
 * usuel sont communs avec G&L (`src/shared/biodiv/plantnetIdentify.js`) ; ici, les champs propres
 * à une fiche plante.
 */

import { pickPlantnetVernacularName } from '../shared/biodiv/plantnetIdentify.js';

export {
  filterNonEmptyIdentifySlots,
  buildPlantnetIdentifyImages,
} from '../shared/biodiv/plantnetIdentify.js';

/**
 * Dérive la mise à jour `{ scientific_name, name }` du formulaire à partir d'une prédiction
 * Pl@ntNet : nom scientifique (tronqué à 200) et nom usuel « à consonance française » si dispo
 * (sinon nom scientifique sans auteur). Conserve la valeur courante du formulaire si la
 * prédiction est vide. Retourne `{}` (no-op) pour une prédiction invalide.
 */
export function derivePlantnetNameUpdate(pred, form = {}) {
  if (!pred || typeof pred !== 'object') return {};
  const sci = String(pred.scientificName || pred.scientificNameWithoutAuthor || '').trim();
  const vern = pickPlantnetVernacularName(pred.commonNames);
  const nameGuess = vern || String(pred.scientificNameWithoutAuthor || '').trim();
  return {
    scientific_name: sci.slice(0, 200) || form.scientific_name,
    name: (nameGuess && nameGuess.slice(0, 200)) || form.name,
  };
}
