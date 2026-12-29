import { App } from '../../App.jsx';
import { useBorneVisite } from '../../hooks/useBorneVisite.js';

/**
 * L'application en mode borne (`?kiosque=1`), choisie par `src/main.jsx` avant le premier rendu :
 * rien de la borne n'est téléchargé par les autres.
 */
export function AppBorne() {
  return <App useBorne={useBorneVisite} />;
}
