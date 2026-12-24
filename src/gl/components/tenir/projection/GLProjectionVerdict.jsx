import { useGlOverlay, glOverlayQueue } from '../../../utils/glOverlayQueue.js';
import { retourAAfficher, titreDuVerdict } from '../../../utils/glProjectionMoments.js';

/**
 * Le verdict d'une question de case, en projection (lot L4a ; audit du 14/12/2026, T4) : la
 * classe sait si l'équipe a trouvé, et pourquoi. « {équipe} : bonne réponse ! » ou « {équipe} :
 * pas encore » — jamais « faux » (garde-fou 4) —, puis le retour servi avec la réponse s'il
 * existe (`verdict.retour`, lot L3 ; sans lui, le titre seul). Jamais la bonne réponse avant la
 * réponse : le verdict suit toujours une réponse donnée.
 *
 * Une surcouche de la file (`verdict`) : une question qui s'ouvre la ferme d'office (`onEvict`).
 * Sa durée (`VERDICT_MS`) est tenue par le parent, qui passe `verdict={null}` ensuite.
 *
 * @param {object} p
 * @param {null|{ id: number, correct: boolean, retour: string|null }} p.verdict
 * @param {string} [p.equipe] nom de l'équipe qui a répondu
 * @param {Function} [p.onEvict] la file l'a fermé d'office
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionVerdict({
  verdict = null,
  equipe = '',
  onEvict = null,
  queue = glOverlayQueue,
}) {
  const visible = useGlOverlay('verdict', !!verdict, { onEvict, queue });
  if (!verdict || !visible) return null;
  const retour = retourAAfficher(verdict.retour);
  return (
    <section
      className={`gl-projection-verdict gl-projection-verdict--${
        verdict.correct ? 'juste' : 'pas-encore'
      }`}
      data-testid="gl-projection-verdict"
      data-correct={verdict.correct ? 'true' : 'false'}
      aria-live="polite"
    >
      <h2 className="gl-projection-verdict__titre">
        {titreDuVerdict({ correct: verdict.correct, equipe, aide: verdict.aide })}
      </h2>
      {retour ? (
        <p className="gl-projection-verdict__retour" data-testid="gl-projection-verdict-retour">
          {retour}
        </p>
      ) : null}
    </section>
  );
}
