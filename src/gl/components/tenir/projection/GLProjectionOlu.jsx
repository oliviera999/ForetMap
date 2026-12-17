import { GLOluBulle } from '../GLOluBulle.jsx';
import { GLButton } from '../../ui/GLButton.jsx';
import { useGlTenirOlu } from '../../../hooks/useGlTenirOlu.js';
import { useGlOverlayActiveKind } from '../../../utils/glOverlayQueue.js';

/**
 * Surcouches pendant lesquelles Olu se tait en projection : le jeu passe (péripétie, question,
 * retour), ou la classe regarde les dés, le verdict ou la carte de la case (lot case-1) — une bulle
 * à côté leur volerait la vedette.
 */
export const OLU_SE_TAIT = new Set(['peripetie', 'question', 'retour', 'des', 'verdict', 'case']);

/** Projection pilotée, avant que le prof désigne l'équipe (`sources/textes.md`, section 3). */
export const OLU_QUI_LA_TROUVEE = "Qui l'a trouvée ?";

/**
 * Projection, mode tableau — **le seul Olu de l'écran** (lot projection-4, `DEC-139`), sous le
 * plateau : une bulle de deux lignes au plus, absente quand il se tait. Les lignes viennent de
 * `useGlTenirOlu`, comme sur la tablette :
 *
 * - `round` : la bêtise du jour devient sa ligne de fond pendant l'ouverture et le jeu
 *   (`ligneErreurDuJour`, bulle `GLOluBetise`) ; une autre ligne passe devant le temps d'être lue ;
 * - `phaseDAbord` : au changement de phase, la file d'Olu est vidée ;
 * - `enPause` : tant qu'Olu se tait (`masquee`, ou une surcouche de `OLU_SE_TAIT` tient la file),
 *   sa file attend, puis reprend. Les deux conditions finissent seules (dés, question bornée,
 *   surcouche fermée) : aucune attente sans sortie.
 *
 * La projection n'a pas de `teamId` : une ligne propre à une équipe (« vos bourses débordent ») ne
 * s'y dit jamais, et une ligne « première fois » s'y dit une fois d'office.
 *
 * `reflexion` (une fouille armée ou une lecture en cours, au tableau) : la bêtise du jour ne reste
 * pas à l'écran pendant qu'on fouille ou qu'on lit (`DEC-107`) ; les autres lignes, si.
 *
 * `designer` (projection pilotée, bêtise pas encore trouvée) : « Qui l'a trouvée ? » et une équipe
 * par bouton, sous la bulle ; un toucher appelle `designer.onDesigner(teamId)` (`oluCorrige`).
 *
 * @param {object} p
 * @param {number|string} p.gameId
 * @param {Array<object>} [p.events] évènements de la partie (`state.events`, dans l'ordre)
 * @param {Array<{ id: number, name: string }>} [p.teams] `tour.teams` (noms des équipes)
 * @param {object|null} [p.round] tour servi (`tour.round`)
 * @param {number|null} [p.plateau] numéro de plateau du chapitre (médaillon par monde)
 * @param {boolean} [p.table] table de jeu allumée (médaillon et note épinglée)
 * @param {boolean} [p.enabled] la vue a lu la partie et le tour
 * @param {boolean} [p.masquee] une question est posée, ou les dés roulent
 * @param {boolean} [p.reflexion] une fouille ou une lecture est en cours au tableau
 * @param {null|{ equipes: Array<{ id: number, name: string }>, occupe?: boolean,
 *   onDesigner: (teamId: number) => void }} [p.designer]
 */
export function GLProjectionOlu({
  gameId,
  events = [],
  teams = [],
  round = null,
  plateau = null,
  table = false,
  enabled = true,
  masquee = false,
  reflexion = false,
  designer = null,
}) {
  const surcouche = useGlOverlayActiveKind();
  const seTait = masquee || OLU_SE_TAIT.has(surcouche);
  const olu = useGlTenirOlu({
    gameId,
    events,
    teams,
    enabled,
    round,
    phaseDAbord: true,
    enPause: seTait,
  });
  const line = olu.line && !(reflexion && olu.line.moment === 'erreur') ? olu.line : null;
  const bulle = !seTait && line;
  const avecDesigner = !seTait && !!designer && designer.equipes?.length > 0;
  if (!bulle && !avecDesigner) return null;
  return (
    <div className="gl-projection__olu-bulle" data-testid="gl-projection-olu-bulle">
      {bulle ? (
        <GLOluBulle
          line={line}
          speakerName={olu.speakerName}
          frozen={olu.frozen}
          table={table}
          surface="projection"
          plateau={plateau}
        />
      ) : null}
      {avecDesigner ? (
        <div className="gl-projection__olu-designer" data-testid="gl-projection-olu-designer">
          <p className="gl-projection__olu-appel">{OLU_QUI_LA_TROUVEE}</p>
          <div className="gl-projection__olu-equipes">
            {designer.equipes.map((t) => (
              <GLButton
                key={t.id}
                type="button"
                variant="secondary"
                className="gl-projection__olu-equipe"
                disabled={!!designer.occupe}
                onClick={() => designer.onDesigner(t.id)}
              >
                {t.name}
              </GLButton>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
