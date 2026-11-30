/**
 * Une gemme sur un écran d'élève (lot ecrans-7, étape 3) : l'émoji d'avant **et** un jeton de
 * verre, rendus tous les deux. La feuille de la table (`gl-table.css`), sous `.gl-table`, cache
 * l'émoji et montre le jeton (image `GL_gemme_verre` posée par `useGlTableDeJeu`, sinon le
 * dégradé `--gl-verre`) ; table éteinte, le jeton est caché et l'émoji reste, comme avant.
 *
 * Décoratif des deux côtés (`aria-hidden`) : le nom lisible (« gemmes ») est porté par le texte
 * ou l'étiquette qui l'entoure, et ne change pas. Le composant n'affiche aucun compte : celui-ci
 * reste où il était (bourse de l'équipe, compte de l'élève), sous les règles de la bourse.
 */
export function GLJetonGemme({ className = '' }) {
  return (
    <span className={`gl-jeton-gemme${className ? ` ${className}` : ''}`} aria-hidden="true">
      <span className="gl-jeton-gemme__emoji">💎</span>
      <span className="gl-jeton-gemme__verre" />
    </span>
  );
}
