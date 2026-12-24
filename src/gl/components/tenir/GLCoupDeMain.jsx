import { useId } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { GLTenirQuestionCard } from './GLTenirQuestionCard.jsx';

/** Textes du coup de main (`DEC-192`), au « vous » de l'équipe et sans gain annoncé. */
export const TEXTE_COUP_DE_MAIN = 'Un coup de main ?';
export const TEXTE_NON_MERCI = 'Non merci';
export const phraseDuCoupDeMain = (equipes = []) =>
  `Une équipe des ${equipes[0]?.type === 'gnome' ? 'Gnomes' : 'Licornes'} peut répondre, une fois.`;

/**
 * Le coup de main, le même à la projection pilotée et au bloc « Équipe active » de la console : un
 * bouton par équipe de l'autre peuple, « Non merci », puis la question pour l'équipe choisie, sans
 * la réponse déjà essayée. « Non merci » reste offert jusqu'à la réponse : jamais d'attente sans
 * sortie.
 *
 * @param {object} p
 * @param {ReturnType<import('../../hooks/useGlCoupDeMain.js').useGlCoupDeMain>} p.coupDeMain
 * @param {number} [p.delaiSecondes] délai de débat, comme pour la question de case
 * @param {boolean} [p.disabled]
 * @param {(fn: () => Promise<any>) => any} [p.agir] enveloppe d'un geste (projection : un seul à
 *   la fois)
 */
export function GLCoupDeMain({
  coupDeMain,
  delaiSecondes = 0,
  disabled = false,
  agir = (fn) => fn(),
}) {
  const titreId = useId();
  const coup = coupDeMain?.coup;
  if (!coup) return null;
  const occupe = disabled || coupDeMain.busy;
  if (coupDeMain.question) {
    return (
      <GLTenirQuestionCard
        question={coupDeMain.question}
        title={`Un coup de main · ${coupDeMain.question.equipe?.name || ''}`}
        submitLabel="Valider"
        delaiSecondes={delaiSecondes}
        disabled={occupe}
        onAnswer={(choiceId) => agir(() => coupDeMain.repondre(choiceId))}
        onClose={() => agir(coupDeMain.refuser)}
        closeLabel={TEXTE_NON_MERCI}
      />
    );
  }
  return (
    <section className="gl-coup-de-main" aria-labelledby={titreId} data-testid="gl-coup-de-main">
      <h4 id={titreId} className="gl-coup-de-main__titre">
        {TEXTE_COUP_DE_MAIN}
      </h4>
      <p className="gl-coup-de-main__phrase">{phraseDuCoupDeMain(coup.equipes)}</p>
      <div className="gl-coup-de-main__equipes">
        {coup.equipes.map((equipe) => (
          <GLButton
            key={equipe.id}
            type="button"
            className="gl-coup-de-main__equipe"
            disabled={occupe}
            onClick={() => agir(() => coupDeMain.poser(equipe.id))}
          >
            {equipe.name}
          </GLButton>
        ))}
      </div>
      <GLButton
        type="button"
        variant="secondary"
        className="gl-coup-de-main__non"
        disabled={occupe}
        onClick={() => agir(coupDeMain.refuser)}
      >
        {TEXTE_NON_MERCI}
      </GLButton>
    </section>
  );
}
