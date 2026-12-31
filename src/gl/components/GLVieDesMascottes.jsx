import { useGLMascottesVivantes } from '../hooks/useGLMascottesVivantes.js';

/**
 * Le moteur des petits gestes, sans rien à l'écran : chargé juste après le plateau
 * (`glMorceauxADemande`), il ne retarde pas son affichage. D'ici là, les mascottes respirent.
 */
export function GLVieDesMascottes(props) {
  useGLMascottesVivantes(props);
  return null;
}
