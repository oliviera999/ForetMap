import { App } from '../../App.jsx';
import { useVisitLinkEntry } from '../../hooks/useVisitLinkEntry.jsx';

/**
 * L'application ouverte par `?visite=1`, choisie par `src/main.jsx` avant le premier rendu : rien
 * de cette entrée n'est téléchargé par les autres.
 */
export function AppVisite() {
  return <App useBorne={useVisitLinkEntry} />;
}
