import { indicesPresDuPion } from '../../../utils/glProjectionColonne.js';

/** Titre de la bande selon le nombre d'indices (`DEC-191`). */
export const titreDesIndices = (n) =>
  n > 2
    ? 'Trois indices près de votre pion'
    : n === 2
      ? 'Deux indices près de votre pion'
      : 'Le dernier indice';

/**
 * Projection pilotée, surface tableau — les indices des pages les plus proches du pion pendant la
 * fouille ou la sonde de l'équipe active (`DEC-191`, complète `DEC-148`) : trois colonnes dans la
 * bande sous le plateau, texte entier, sans numéro (ce n'est ni un ordre, ni une liste à finir :
 * on fouille toujours partout). Le serveur choisit (`carnet.indicesProches`) ; aucun polygone,
 * aucune zone, aucun « chaud / froid ». La tablette et le compte gardent la liste entière.
 *
 * La vue ne la monte qu'en projection pilotée, pendant la fouille ou la sonde ; en lecture seule,
 * D7 tient (aucun indice au tableau).
 *
 * @param {{ carnet: { pages?: Array<object>, indicesProches?: string[] }|null }} p `GET /chasse`
 */
export function GLProjectionIndices({ carnet = null }) {
  const indices = indicesPresDuPion(carnet);
  if (!indices.length) return null;
  return (
    <section className="gl-projection__indices" data-testid="gl-projection-indices">
      <h2>{titreDesIndices(indices.length)}</h2>
      <ul className="gl-projection__indices-liste" data-nombre={indices.length}>
        {indices.map((i) => (
          <li key={i.cle} className="gl-projection__indice" data-testid="gl-projection-indice">
            {i.texte}
          </li>
        ))}
      </ul>
    </section>
  );
}
