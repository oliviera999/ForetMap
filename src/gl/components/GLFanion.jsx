import { couleursDuFanion } from '../utils/glFanion.js';

/**
 * Le fanion d'une équipe (`DEC-195`), le même partout : une pointe pour les Gnomes, une queue
 * fendue pour les Licornes, à la couleur de l'équipe, liseré d'1 px. Son contenu (un nom, un
 * médaillon) est posé dessus ; vide, c'est un petit signe de couleur. Décoratif : qui le montre
 * dit le nom de l'équipe à côté. `vers` : le côté où il flotte.
 */
export function GLFanion({
  type,
  couleur,
  vers = 'droite',
  className = '',
  children = null,
  ...rest
}) {
  const { fond, encre, lisere } = couleursDuFanion(couleur);
  const style = {
    '--gl-fanion-fond': fond,
    '--gl-fanion-encre': encre,
    '--gl-fanion-lisere': lisere,
  };
  return (
    <span
      className={[
        'gl-fanion',
        `gl-fanion--${type === 'unicorn' ? 'fendu' : 'pointe'}`,
        vers === 'gauche' ? 'gl-fanion--gauche' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      {...rest}
    >
      {children}
    </span>
  );
}
