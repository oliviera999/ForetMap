import '../../../styles/gl-projection-moments.css';
import { useMemo, useState } from 'react';
import { glOverlayQueue, useGlOverlay } from '../../../utils/glOverlayQueue.js';
import { imageDeLaTable } from '../../../utils/glTableDeJeu.js';
import { carteJobDuRole } from '../../../utils/glCartesEnPapier.js';
import { useGlAssetsReady } from '../../GLFeuilletIllustration.jsx';
import { GLMascotAvatar } from '../../GLMascotAvatar.jsx';
import { NOMS_DES_ROLES, rolesParEleve } from '../../../../shared/glRolesDuJourCore.js';

/** Le titre du moment (lot roles-1, `DEC-159`). */
export const TITRE_ROLES_DU_JOUR = 'Les rôles du jour';

/**
 * Le moment montre-t-il quelque chose ? Pendant l'ouverture du tour seulement, quand au moins une
 * équipe a ses rôles du jour (servis à la projection par `GET /tenir/tour`).
 */
export function rolesDuJourAMontrer({ round = null, equipesDuTour = [] } = {}) {
  if (!round || round.phase !== 'ouverture') return false;
  return (Array.isArray(equipesDuTour) ? equipesDuTour : []).some(
    (t) => Array.isArray(t?.rolesDuJour) && t.rolesDuJour.length > 0,
  );
}

/** Les équipes dans l'ordre du tour (la colonne de la projection), puis les autres. */
function dansLOrdre(equipes, ordre) {
  const liste = (Array.isArray(equipes) ? equipes : []).filter(
    (t) => Array.isArray(t?.rolesDuJour) && t.rolesDuJour.length > 0,
  );
  const rang = new Map((Array.isArray(ordre) ? ordre : []).map((id, i) => [Number(id), i]));
  return [...liste].sort(
    (a, b) =>
      (rang.get(Number(a.id)) ?? 999) - (rang.get(Number(b.id)) ?? 999) ||
      Number(a.id) - Number(b.id),
  );
}

/**
 * « Les rôles du jour », à la projection, quand le tour s'ouvre (chantier G&L « projection », lot
 * `roles-1`, `DEC-159`) : une colonne par équipe (sa mascotte, son nom), puis pour chaque rôle la
 * vignette de la carte Job du peuple de l'équipe, le nom du rôle et le prénom affiché de l'élève
 * (un élève qui en porte deux : ses deux cartes et ses deux rôles ensemble). En 4:3, deux équipes
 * par rangée.
 *
 * Il reste jusqu'au passage en jeu ; en projection pilotée (`fermable`), un toucher le ferme
 * pour ce tour (le geste du prof, dessous, redevient touchable). Hors pilotée, il ne se touche
 * pas. Les rôles sont des conseils : rien ici ne dit qu'un élève doit ou n'a pas fait son rôle.
 * Une seule surcouche à la fois (rang `moment` de la file) ; sans image, le texte seul.
 *
 * @param {object} p
 * @param {object|null} p.round `tour.round`
 * @param {Array<object>} [p.equipesDuTour] `tour.teams` (rôles du jour, effectif)
 * @param {Array<object>} [p.teams] équipes de la partie (mascotte, couleur)
 * @param {boolean} [p.fermable] projection pilotée : un toucher ferme le moment
 * @param {boolean} [p.suspendu] le récit se joue (lot recit-1) : les rôles cèdent la place, puis
 *   reviennent
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionRolesDuJour({
  round = null,
  equipesDuTour = [],
  teams = [],
  fermable = false,
  suspendu = false,
  queue = glOverlayQueue,
}) {
  const assets = useGlAssetsReady();
  const cleTour = round?.number ?? null;
  // Le tour dont le moment a été fermé d'un toucher (ou d'office par la file) : il ne revient pas.
  const [fermeAuTour, setFermeAuTour] = useState(null);
  const actif = rolesDuJourAMontrer({ round, equipesDuTour }) && fermeAuTour !== cleTour;
  const visible = useGlOverlay('moment', actif && !suspendu, {
    onEvict: () => setFermeAuTour(cleTour),
    queue,
  });
  const colonnes = useMemo(
    () =>
      dansLOrdre(equipesDuTour, round?.ordre).map((t) => {
        const fiche = (teams || []).find((e) => Number(e.id) === Number(t.id)) || null;
        return {
          team: t,
          fiche,
          eleves: rolesParEleve(t.rolesDuJour).map((e) => ({
            ...e,
            cartes: e.roles
              .map((role) => ({ role, url: imageDeLaTable(carteJobDuRole(role, t.type)) }))
              .filter((c) => c.url),
          })),
        };
      }),
    // `assets` relit la médiathèque une fois l'index chargé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [equipesDuTour, teams, round?.ordre, assets],
  );

  if (!actif || !visible) return null;
  const fermer = fermable ? () => setFermeAuTour(cleTour) : undefined;
  const contenu = (
    <div className="gl-projection-roles__scene">
      <h2 className="gl-projection-roles__titre">{TITRE_ROLES_DU_JOUR}</h2>
      <ul className="gl-projection-roles__equipes" data-equipes={colonnes.length}>
        {colonnes.map(({ team, fiche, eleves }) => (
          <li
            key={team.id}
            className={`gl-projection-roles__equipe gl-projection-roles__equipe--${team.type}`}
            style={{ '--gl-team-color': fiche?.color || undefined }}
            data-testid="gl-projection-roles-equipe"
            data-team-id={team.id}
          >
            <div className="gl-projection-roles__entete">
              <GLMascotAvatar
                mascotId={fiche?.mascot_id}
                size={44}
                cadrage="buste"
                fallbackType={team.type}
                fallbackPrimaryColor={fiche?.color || undefined}
                fallbackLabel={team.name}
              />
              <strong className="gl-projection-roles__nom">{team.name}</strong>
            </div>
            <ul className="gl-projection-roles__liste">
              {eleves.map((e) => (
                <li
                  key={e.playerId}
                  className="gl-projection-roles__role"
                  data-testid="gl-projection-roles-role"
                  data-roles={e.roles.join(' ')}
                >
                  {e.cartes.length ? (
                    <span className="gl-projection-roles__cartes" aria-hidden="true">
                      {e.cartes.map((c) => (
                        <img
                          key={c.role}
                          src={c.url}
                          alt=""
                          className="gl-carte-papier gl-projection-roles__carte"
                          decoding="async"
                          draggable={false}
                        />
                      ))}
                    </span>
                  ) : null}
                  <span className="gl-projection-roles__texte">
                    <span className="gl-projection-roles__role-nom">
                      {e.roles.map((r) => NOMS_DES_ROLES[r]).join(' et ')}
                    </span>
                    {e.prenom ? (
                      <span className="gl-projection-roles__prenom">{e.prenom}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
  // En pilotée, toute la surcouche se touche (un `div` qui joue le bouton : le contenu, titres et
  // listes, ne peut pas vivre dans un vrai `<button>`).
  const toucher = fermable
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${TITRE_ROLES_DU_JOUR} : revenir au jeu`,
        onClick: fermer,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fermer();
          }
        },
      }
    : { role: 'status' };
  return (
    <div
      className={`gl-projection-roles${fermable ? ' is-fermable' : ''}`}
      data-testid="gl-projection-roles"
      {...toucher}
    >
      {contenu}
    </div>
  );
}
