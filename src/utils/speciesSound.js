import { SPECIES_SOUNDS } from '../constants/speciesSounds.js';

/**
 * « Turdus merula », avec ou sans auteur du nom (« Turdus merula Linnaeus, 1758 ») ? Un auteur
 * commence par une majuscule ou une parenthèse. Tout autre mot de plus désigne autre chose :
 * une sous-espèce, un hybride (« × »), et ne reçoit le son que s'il est écrit au registre.
 */
function nomme(valeur, nom) {
  const v = String(valeur || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (v.toLowerCase() === nom.toLowerCase()) return true;
  if (!v.toLowerCase().startsWith(`${nom.toLowerCase()} `)) return false;
  return /^\(?\p{Lu}/u.test(v.slice(nom.length + 1));
}

/**
 * Enregistrement de l'espèce d'une fiche, ou `null`. La correspondance se fait **par nom
 * scientifique** seulement, d'usage ou accepté : un nom commun ne suffit pas (la « Cigale » de
 * ForetMap est *Cicada orni*, celle de Gnomes & Licornes *Lyristes plebejus* ; elles ne
 * chantent pas pareil).
 *
 * @param {{ scientific_name?: string|null, accepted_scientific_name?: string|null }|null} plant
 */
export function findSpeciesSound(plant) {
  if (!plant) return null;
  const valeurs = [plant.scientific_name, plant.accepted_scientific_name];
  return (
    SPECIES_SOUNDS.find((son) => son.noms.some((nom) => valeurs.some((v) => nomme(v, nom)))) || null
  );
}
