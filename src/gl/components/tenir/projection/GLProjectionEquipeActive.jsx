import { useRef } from 'react';
import { useMainQuiPasse } from '../../../hooks/useGlTransitions.js';
import { GLSablier } from '../GLSablier.jsx';
import { actionDeLEquipeActive, sablierDEquipe } from '../../../utils/glProjectionColonne.js';

/**
 * Projection, mode tableau — dans le bandeau d'une ligne (lot projection-4, `DEC-137`) : ce que
 * l'équipe active doit faire (« Licornes A : lancez les dés », textes de `actionDeLEquipeActive`)
 * et son sablier en lecture seule (au tableau seulement). L'ordre du tour se lit dans la colonne
 * (l'équipe suivante y porte « ensuite ») ; la phrase d'arrivée n'est plus affichée (la carte de
 * la case la remplace, lot `case-1`).
 *
 * Rien n'y agit : la projection est une session de lecture. Rien n'est rendu quand il n'y a rien à
 * dire (hors jeu, aucune équipe active).
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`tour.round`)
 * @param {Array<object>} [p.teams] équipes du tour (`tour.teams`)
 * @param {Array<object>} [p.events] évènements de la partie (`state.events`, dans l'ordre)
 * @param {{ actif?: boolean, equipeSecondes?: number }|null} [p.sablier] `tour.sablier`
 * @param {string|null} [p.surface] `tour.surface`
 * @param {boolean} [p.questionPosee] une question de case est posée à l'équipe active
 * @param {number} [p.pagesALire] pages de l'autre peuple qu'elle peut lire (« lisez une page »)
 * @param {((fin: { decompte: boolean }) => void)|null} [p.onSablierFini] son sablier est à zéro
 */
export function GLProjectionEquipeActive({
  round = null,
  teams = [],
  events = [],
  sablier = null,
  surface = null,
  questionPosee = false,
  pagesALire = 0,
  onSablierFini = null,
}) {
  const active =
    round?.equipeActiveId != null
      ? (teams || []).find((t) => Number(t.id) === Number(round.equipeActiveId)) || null
      : null;
  const action = actionDeLEquipeActive({ round, team: active, questionPosee, events, pagesALire });
  const temps =
    action && sablier?.actif !== false
      ? sablierDEquipe({ round, events, equipeSecondes: sablier?.equipeSecondes, surface })
      : null;
  const consigneRef = useRef(null);
  useMainQuiPasse(consigneRef, action && active ? Number(active.id) : null);
  if (!action) return null;
  return (
    <>
      <p
        ref={consigneRef}
        className="gl-projection__action"
        data-testid="gl-projection-action"
        aria-live="polite"
        // Une seule ligne, jamais coupée : le corps descend de 33 à 20 px selon la longueur.
        style={{ '--gl-pj-action-n': action.texte.length }}
      >
        <span>{action.texte}</span>
      </p>
      {temps ? (
        <GLSablier
          mode="phase"
          secondes={temps.secondes}
          restantSecondes={temps.restantSecondes}
          enPause={false}
          doneHint="le sablier a sonné"
          discret
          className="gl-projection__sablier-equipe"
          testId="gl-projection-sablier-equipe"
          onDone={onSablierFini}
        />
      ) : null}
    </>
  );
}
