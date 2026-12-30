import { GLButton } from '../ui/GLButton.jsx';

/**
 * « Le chemin » du prof sans partie ouverte : une phrase et le geste utile, au lieu d'un plateau
 * vide. `chargement` : la partie gardée au rechargement arrive.
 */
export function GLCheminSansPartie({ chargement = false, onOuvrirLaConsole }) {
  if (chargement) {
    return (
      <p className="gl-hint" role="status">
        Chargement de la partie…
      </p>
    );
  }
  return (
    <section className="gl-panel" data-testid="gl-chemin-sans-partie">
      <h2>Le chemin</h2>
      <p>
        Aucune partie n’est ouverte. Ouvrez-en une dans la console du prof : son chemin s’affichera
        ici.
      </p>
      <GLButton type="button" onClick={onOuvrirLaConsole}>
        Ouvrir la console du prof
      </GLButton>
    </section>
  );
}
