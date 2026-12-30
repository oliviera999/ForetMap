import { indicesQuiDorment } from '../../utils/glTenirMoment.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';

/** Les deux tailles de la liste : dans la carte du moment, ou en liste à relire. */
export const TAILLES_DES_INDICES = Object.freeze(['carte', 'liste']);

/** Nom de la liste pour un lecteur d'écran (elle n'a pas de titre visible à elle). */
export const NOM_DES_INDICES = 'Les indices des pages qui dorment encore';

/**
 * Les indices des pages qui **dorment encore** pour la partie (DEC-106, « Tenir à deux ») : une
 * ligne par page, son chiffre dans une pastille (1, 2, 3…), le texte de l'indice **entier**, sur
 * autant de lignes qu'il lui faut. Lecture seule : rien ne se touche.
 *
 * Mêmes données que le carnet servi à l'équipe (`useGlChasse().carnet`), sans les pages trouvées
 * ni tenues ; le composant n'ajoute ni titre de page, ni réponse, ni nom d'espèce — seulement le
 * texte de l'indice tel qu'il est servi. Aucune page ne dort (ou le carnet n'est pas lu) : rien.
 *
 * Deux tailles :
 * - `carte` : dans la carte du moment de la tablette (fouille, sonde). La liste défile **dans la
 *   carte** si elle dépasse — jamais la page — et se parcourt au clavier ;
 * - `liste` : à relire hors du tour, sous la carte d'attente ; elle prend la place qu'il lui faut.
 *
 * Elle ne se monte pas sur la projection.
 */
export function GLIndicesCaravane({ carnet = null, taille = 'carte', className = '' }) {
  const indices = indicesQuiDorment(carnet);
  if (!indices.length) return null;
  const forme = TAILLES_DES_INDICES.includes(taille) ? taille : 'carte';
  return (
    <ol
      className={`gl-indices gl-indices--${forme}${className ? ` ${className}` : ''}`}
      aria-label={NOM_DES_INDICES}
      // La liste qui défile dans la carte doit pouvoir se parcourir sans souris ni doigt.
      tabIndex={forme === 'carte' ? 0 : undefined}
      data-testid="gl-indices-caravane"
      data-taille={forme}
    >
      {indices.map((i) => (
        <li key={i.cle} className="gl-indices__indice">
          <span className="gl-indices__numero">{i.numero}</span>
          <span className="gl-indices__texte">{typographieInsecable(i.texte)}</span>
        </li>
      ))}
    </ol>
  );
}
