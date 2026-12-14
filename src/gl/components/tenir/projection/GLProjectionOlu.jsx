import { GLOluBulle } from '../GLOluBulle.jsx';
import { useGlTenirOlu } from '../../../hooks/useGlTenirOlu.js';
import { useGlOverlayActiveKind } from '../../../utils/glOverlayQueue.js';

/**
 * Surcouches pendant lesquelles Olu se tait en projection : le jeu passe (péripétie, question,
 * retour), ou la classe regarde les dés et le verdict — une bulle à côté leur volerait la vedette.
 */
export const OLU_SE_TAIT = new Set(['peripetie', 'question', 'retour', 'des', 'verdict']);

/**
 * Projection, mode tableau — Olu commentateur dans la colonne (lot L4b, audit § 5.5, D5) : une
 * ligne par évènement de la partie, tirée par `useGlTenirOlu` (la projection n'a pas de
 * `teamId` : une ligne propre à une équipe, comme « vos bourses débordent », ne s'y dit jamais).
 * L'erreur du jour garde son bloc au-dessus du plateau : sans `round`, le hook ne la dit pas ici.
 *
 * Olu se tait pendant une question posée (`masquee`) et tant qu'une péripétie, une question, son
 * retour, les dés ou le verdict tient la file des surcouches.
 *
 * @param {object} p
 * @param {number|string} p.gameId
 * @param {Array<object>} [p.events] évènements de la partie (`state.events`, dans l'ordre)
 * @param {Array<{ id: number, name: string }>} [p.teams] `tour.teams` (noms des équipes)
 * @param {boolean} [p.table] table de jeu allumée (médaillon et note épinglée)
 * @param {boolean} [p.enabled] la vue a lu la partie et le tour
 * @param {boolean} [p.masquee] une question de case est posée
 */
export function GLProjectionOlu({
  gameId,
  events = [],
  teams = [],
  table = false,
  enabled = true,
  masquee = false,
}) {
  const olu = useGlTenirOlu({ gameId, events, teams, enabled });
  const surcouche = useGlOverlayActiveKind();
  if (masquee || OLU_SE_TAIT.has(surcouche) || !olu.line) return null;
  return (
    <div className="gl-projection__olu-bulle" data-testid="gl-projection-olu-bulle">
      <GLOluBulle
        line={olu.line}
        speakerName={olu.speakerName}
        frozen={olu.frozen}
        table={table}
        surface="projection"
      />
    </div>
  );
}
