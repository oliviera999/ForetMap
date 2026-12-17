import { GLSymboleGrave } from '../glSymbolesGraves.jsx';
import { casesAVenirEnProjection, casesAVenirUtiles } from '../../../utils/glProjectionColonne.js';

/**
 * Projection, mode tableau — les cases à venir de l'équipe active, avant son jet (lot L4b, D4) :
 * la légende des pictogrammes, là où elle sert. Chaque case : son numéro, son pictogramme (le
 * symbole gravé du plateau quand la table de jeu est allumée), son libellé, et, quand elle en a
 * un, son effet en une ligne — le texte du noyau `tenirCaseEffetSummary`, jamais un texte écrit
 * ici. Après le jet, ou hors jeu, rien.
 *
 * Lot projection-4 : seulement les cases à effet ou à symbole, cinq au plus (`casesAVenirUtiles`) ;
 * la colonne les coupe en fondu si la place manque, sans jamais défiler.
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`tour.round`)
 * @param {Array<object>} [p.teams] équipes du tour (`tour.teams`, avec `casesAVenir`)
 * @param {Array<object>} [p.markers] cases du chapitre (`state.markers`)
 * @param {boolean} [p.table] table de jeu allumée (symboles gravés)
 */
export function GLProjectionCasesAVenir({ round = null, teams = [], markers = [], table = false }) {
  if (round?.phase !== 'jeu' || round?.equipeActiveId == null) return null;
  const team = (teams || []).find((t) => Number(t.id) === Number(round.equipeActiveId)) || null;
  if (!team || team.hasRolledDiceThisRound) return null;
  const cases = casesAVenirUtiles(casesAVenirEnProjection({ team, markers }));
  if (!cases.length) return null;
  return (
    <section className="gl-projection__a-venir" data-testid="gl-projection-cases-a-venir">
      <h2>Les cases à venir · {team.name}</h2>
      <ol className="gl-projection__a-venir-liste">
        {cases.map((c) => (
          <li key={c.cle} className="gl-projection__a-venir-case" data-symbole={c.symbole}>
            <span className="gl-projection__a-venir-numero">{c.numero ?? '?'}</span>
            <span className="gl-projection__a-venir-icone" aria-hidden="true">
              {table ? <GLSymboleGrave symbole={c.symbole} /> : c.icone}
            </span>
            <span className="gl-projection__a-venir-texte">
              <span className="gl-projection__a-venir-libelle">{c.complet}</span>
              {c.effet ? (
                <span
                  className="gl-projection__a-venir-effet"
                  data-testid="gl-projection-case-effet"
                >
                  {c.effet}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
