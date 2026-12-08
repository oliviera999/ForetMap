import { useIconePeinte } from './GLIconePeinte.jsx';

/** Clé de l'image de la gemme dans la médiathèque G&L (`DEC-114`). */
export const GL_GEMME_ICONE = 'GL_icone_gemme';

/**
 * **La** gemme d'un écran d'élève (`DEC-114`, lot compte-1) : une seule représentation, l'image
 * `GL_icone_gemme` de la médiathèque ; tant qu'elle n'y est pas, l'émoji 💎 (décision 38 : le code
 * ne dépend d'aucune image).
 *
 * Toujours décorative (`alt=""`, `aria-hidden`) : le nombre se dit en texte à côté, et le nom
 * lisible (« gemmes ») est porté par le texte ou l'étiquette qui l'entoure. Le composant
 * n'affiche aucun compte : la bourse reste sous ses règles là où elle est montrée.
 *
 * @param {object} props
 * @param {string|number} [props.taille='1em'] côté de l'image (un nombre vaut des pixels)
 * @param {string} [props.className]
 */
export function GLGemme({ taille = '1em', className = '' }) {
  const url = useIconePeinte(GL_GEMME_ICONE);
  const classes = `gl-gemme${className ? ` ${className}` : ''}`;
  const cote = typeof taille === 'number' ? `${taille}px` : taille;
  if (!url) {
    return (
      <span
        className={`${classes} gl-gemme--repli foretmap-emoji-text-mixed`}
        aria-hidden="true"
        data-testid="gl-gemme"
        style={{ '--gl-gemme-cote': cote }}
      >
        💎
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className={classes}
      data-testid="gl-gemme"
      style={{ '--gl-gemme-cote': cote }}
    />
  );
}
