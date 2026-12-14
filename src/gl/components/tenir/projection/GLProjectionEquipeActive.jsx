import { useEffect, useState } from 'react';
import { GLSablier } from '../GLSablier.jsx';
import {
  PHRASE_ARRIVEE_MS,
  actionDeLEquipeActive,
  equipesQuiSuivent,
  phraseDArrivee,
  sablierDEquipe,
} from '../../../utils/glProjectionColonne.js';

/**
 * Projection, mode tableau — le bandeau de l'équipe active, sous le titre (lot L4b ; T5, T7,
 * D4) : ce qu'elle doit faire (« Licornes A : lancez les dés »), les équipes qui suivent
 * (« Puis : Gnomes B, Licornes B »), son sablier en lecture seule (au tableau seulement), et,
 * six secondes après son jet, la phrase d'arrivée avec l'effet de la case (« Licornes A avance
 * de 5 cases : Brume du col. Case Souffle : … »).
 *
 * Rien n'y agit : la projection est une session de lecture. Rien n'est rendu quand il n'y a
 * rien à dire (hors jeu, aucune équipe active).
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`tour.round`)
 * @param {Array<object>} [p.teams] équipes du tour (`tour.teams`)
 * @param {Array<object>} [p.events] évènements de la partie (`state.events`, dans l'ordre)
 * @param {Array<object>} [p.markers] cases du chapitre (`state.markers`)
 * @param {{ actif?: boolean, equipeSecondes?: number }|null} [p.sablier] `tour.sablier`
 * @param {string|null} [p.surface] `tour.surface`
 * @param {boolean} [p.questionPosee] une question de case est posée à l'équipe active
 */
export function GLProjectionEquipeActive({
  round = null,
  teams = [],
  events = [],
  markers = [],
  sablier = null,
  surface = null,
  questionPosee = false,
}) {
  const active =
    round?.equipeActiveId != null
      ? (teams || []).find((t) => Number(t.id) === Number(round.equipeActiveId)) || null
      : null;
  const action = actionDeLEquipeActive({ round, team: active, questionPosee });
  const suivantes = action ? equipesQuiSuivent(round, teams) : [];
  const temps =
    action && sablier?.actif !== false
      ? sablierDEquipe({ round, events, equipeSecondes: sablier?.equipeSecondes, surface })
      : null;
  const phrase = phraseDArrivee({ events, teams, markers, round });

  // La phrase d'arrivée se lit six secondes, une fois par jet (sa clé), puis s'efface.
  const cle = phrase?.cle || null;
  const [eteinte, setEteinte] = useState(null);
  useEffect(() => {
    if (!cle) return undefined;
    const timer = setTimeout(() => setEteinte(cle), PHRASE_ARRIVEE_MS);
    return () => clearTimeout(timer);
  }, [cle]);
  const phraseVisible = Boolean(phrase) && eteinte !== cle;

  if (!action && !phraseVisible) return null;
  return (
    <section
      className="gl-projection__equipe-active"
      data-testid="gl-projection-equipe-active"
      aria-label="L’équipe qui joue"
    >
      {action ? (
        <div className="gl-projection__action-ligne">
          <p
            className="gl-projection__action"
            data-testid="gl-projection-action"
            aria-live="polite"
          >
            {action.texte}
          </p>
          {suivantes.length ? (
            <p className="gl-projection__ordre" data-testid="gl-projection-ordre">
              Puis : {suivantes.map((t) => t.name).join(', ')}
            </p>
          ) : null}
          {temps ? (
            <GLSablier
              mode="phase"
              secondes={temps.secondes}
              restantSecondes={temps.restantSecondes}
              enPause={false}
              doneHint="le sablier a sonné"
              className="gl-projection__sablier-equipe"
              testId="gl-projection-sablier-equipe"
            />
          ) : null}
        </div>
      ) : null}
      {phraseVisible ? (
        <p
          className="gl-projection__arrivee"
          data-testid="gl-projection-arrivee"
          aria-live="polite"
        >
          {phrase.texte}
        </p>
      ) : null}
    </section>
  );
}
