import { MEDIA } from '../../shared/breakpoints.js';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery.js';

/**
 * Les onglets passent-ils en bas de l'écran ? Compte d'un élève, dont la barre tient en une ligne
 * (`eleve`) : jusqu'à 900 px de large. Prof, visiteur : au téléphone seulement, leur barre du haut
 * passe à la ligne.
 *
 * @param {boolean} eleve la barre en une ligne d'un compte d'élève (table de jeu) est affichée
 * @returns {boolean}
 */
export function useGlBarreDuBas(eleve = false) {
  const telephone = useMediaQuery(MEDIA.phone);
  const sousLesOnglets = useMediaQuery(MEDIA.glBarreDuBasEleve);
  return eleve ? sousLesOnglets : telephone;
}
