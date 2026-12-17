import { indicesQuiDorment } from '../../../utils/glTenirMoment.js';

/** Titre de la liste, au tableau (`DEC-148`). */
export const titreDesIndices = (equipe) => `Les indices de ${equipe}`;

/**
 * Projection pilotée, surface tableau — les indices de l'équipe active pendant sa fouille ou sa
 * sonde (lot projection-4, étape 11, `DEC-148`) : au tableau, les équipes n'ont pas forcément de
 * tablette (`DEC-143`) ; sans eux, « lisez un indice, puis touchez le paysage » ne se jouerait
 * pas. La même liste que la carte du moment de la tablette (`DEC-106`) : les indices des pages qui
 * dorment encore, numérotés dans l'ordre du carnet, texte entier (`indicesQuiDorment`). Aucun
 * polygone, aucune zone, aucun « chaud / froid ». La colonne la coupe en fondu si elle est trop
 * longue ; rien ne défile.
 *
 * La vue ne la monte qu'en surface tableau, projection pilotée, pendant la fouille ou la sonde ;
 * en lecture seule, D7 tient (aucun indice au tableau).
 *
 * @param {object} p
 * @param {{ pages?: Array<object> }|null} p.carnet `GET /chasse`
 * @param {string} p.equipe nom de l'équipe active
 */
export function GLProjectionIndices({ carnet = null, equipe = '' }) {
  const indices = indicesQuiDorment(carnet);
  if (!indices.length) return null;
  return (
    <section className="gl-projection__indices" data-testid="gl-projection-indices">
      <h2>{titreDesIndices(equipe)}</h2>
      <ol className="gl-projection__indices-liste">
        {indices.map((i) => (
          <li key={i.cle} className="gl-projection__indice" data-testid="gl-projection-indice">
            <span className="gl-projection__indice-numero">{i.numero}</span>
            <span className="gl-projection__indice-texte">{i.texte}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
