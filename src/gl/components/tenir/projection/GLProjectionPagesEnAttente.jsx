import { pagesEnAttenteDeLecteur } from '../../../utils/glProjectionColonne.js';

/** Titre du bloc, sous les pages de la caravane. */
export const TITRE_PAGES_EN_ATTENTE = 'Pages qui attendent un lecteur';

/**
 * Projection, mode tableau — sous les pages de la caravane (lot L4b, audit § 5.2) : les pages
 * trouvées par un peuple qui attendent qu'une équipe de l'autre peuple les lise. La coopération
 * se voit au tableau. Le titre que le carnet montre, jamais l'indice ; rien quand aucune page
 * n'attend.
 *
 * @param {{ carnet: { pages?: Array<object> }|null }} p `GET /chasse`
 */
export function GLProjectionPagesEnAttente({ carnet = null }) {
  const pages = pagesEnAttenteDeLecteur(carnet);
  if (!pages.length) return null;
  return (
    <section className="gl-projection__attente" data-testid="gl-projection-pages-en-attente">
      <h2>{TITRE_PAGES_EN_ATTENTE}</h2>
      <ul className="gl-projection__attente-liste">
        {pages.map((p, i) => (
          <li key={`${i}-${p.titre}`}>
            <strong>{p.titre}</strong> : une équipe des {p.peupleQuiLit} peut la lire.
          </li>
        ))}
      </ul>
    </section>
  );
}
