import { phraseQuiRepond } from '../../../utils/glProjectionColonne.js';

/** Les titres de la carte neutre (`sources/textes.md`, section 3). */
export const TITRE_QUESTION_NEUTRE = Object.freeze({
  zone: (equipe) => `Question de la zone · ${equipe}`,
  lecture: (equipe) => `Lecture d'une page · ${equipe}`,
});

/** La phrase de la carte neutre, pour les deux sortes de question. */
export const TEXTE_QUESTION_NEUTRE =
  "L'équipe répond sur sa tablette. Parlez-en ensemble, puis choisissez.";

/**
 * Projection en lecture seule, pendant une question de zone ou de lecture posée sur une tablette
 * (lot projection-4, `DEC-141`) : par-dessus le plateau flouté, une carte neutre — qui répond, et
 * rien d'autre. **Jamais l'énoncé ni les choix** : une question de zone dirait où dort la page.
 * Une question de case ouverte sur une tablette se dit en une ligne (`repondent`), sans carte.
 *
 * @param {object} p
 * @param {Array<{ teamId: number, kind: 'zone'|'lecture' }>} p.questions
 *   `questionsHorsCaseEnProjection`
 * @param {number[]} [p.repondent] équipes à qui une question de case est posée ; celle qui a déjà
 *   sa carte n'est pas redite
 * @param {Array<{ id: number, name: string }>} [p.teams] équipes (noms)
 */
export function GLProjectionQuestionNeutre({ questions = [], repondent = [], teams = [] }) {
  const nomDe = (id) =>
    (Array.isArray(teams) ? teams : []).find((t) => Number(t.id) === Number(id))?.name || '';
  const cartes = (Array.isArray(questions) ? questions : [])
    .map((q) => ({ ...q, equipe: nomDe(q.teamId) }))
    .filter((q) => q.equipe && TITRE_QUESTION_NEUTRE[q.kind]);
  const phrase = phraseQuiRepond(
    [...new Set(repondent.map(Number))]
      .filter((id) => !cartes.some((c) => Number(c.teamId) === id))
      .map(nomDe)
      .filter(Boolean),
  );
  if (!cartes.length && !phrase) return null;
  return (
    <div
      className="gl-projection__neutres gl-projection__surcouche"
      data-testid="gl-projection-neutres"
    >
      {phrase ? (
        <p
          className="gl-projection__neutre gl-projection__repond"
          role="status"
          data-testid="gl-projection-repond"
        >
          {phrase}
        </p>
      ) : null}
      {cartes.map((q) => (
        <section
          key={`${q.kind}:${q.teamId}`}
          className="gl-projection__neutre"
          data-testid="gl-projection-question-neutre"
          data-kind={q.kind}
          aria-live="polite"
        >
          <h2>{TITRE_QUESTION_NEUTRE[q.kind](q.equipe)}</h2>
          <p>{TEXTE_QUESTION_NEUTRE}</p>
        </section>
      ))}
    </div>
  );
}
