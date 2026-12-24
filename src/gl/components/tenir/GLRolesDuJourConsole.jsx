import { useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';
import { NOMS_DES_ROLES, rolesParEleve } from '../../../shared/glRolesDuJourCore.js';

/** Titre de la ligne repliable (console du prof, lot roles-1). */
export const TITRE_ROLES_CONSOLE = 'Rôles du jour';

/**
 * Les rôles du jour à la console du prof (chantier G&L « projection », lot `roles-1`,
 * `DEC-159`) : un seul volet, les équipes côte à côte. Le geste « Échanger » se
 * fait en deux touchers : « Échanger » sur un membre, puis sur un autre de la même équipe — les
 * deux échangent leurs rôles pour ce tour (le tour suivant repart du calcul). Rien n'est
 * contrôlé : un élève sans le rôle peut toujours faire le geste.
 *
 * @param {object} p
 * @param {number} p.gameId
 * @param {Array<object>} [p.equipes] `tour.teams` dans l'ordre du tour (avec `rolesDuJour`)
 * @param {boolean} [p.busy]
 * @param {(message: string) => void} [p.onRefus] un échange refusé (message du serveur)
 * @param {() => Promise<void>|void} [p.onChanged] relire le tour après l'échange
 * @param {Function} [p.api] appel (tests)
 */
export function GLRolesDuJourConsole({
  gameId,
  equipes = [],
  busy = false,
  onRefus = null,
  onChanged = null,
  api = apiGL,
}) {
  // Le premier toucher : `{ teamId, playerId }`, ou `null`.
  const [choisi, setChoisi] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const avecRoles = (Array.isArray(equipes) ? equipes : []).filter(
    (t) => Array.isArray(t?.rolesDuJour) && t.rolesDuJour.length > 0,
  );
  if (!avecRoles.length) return null;

  const toucher = async (teamId, playerId) => {
    if (choisi && Number(choisi.teamId) === Number(teamId)) {
      if (Number(choisi.playerId) === Number(playerId)) {
        setChoisi(null);
        return;
      }
      setEnCours(true);
      try {
        await api(`/api/gl/games/${gameId}/tenir/tour/roles/echanger`, 'POST', {
          teamId,
          playerIds: [Number(choisi.playerId), Number(playerId)],
        });
        await onChanged?.();
      } catch (err) {
        onRefus?.(err?.message || 'Échange impossible');
      } finally {
        setChoisi(null);
        setEnCours(false);
      }
      return;
    }
    setChoisi({ teamId: Number(teamId), playerId: Number(playerId) });
  };

  return (
    <details
      className="gl-gameplay-block gl-tour-volet gl-tour-roles"
      data-testid="gl-tour-roles-du-jour"
    >
      <summary>
        <strong>{TITRE_ROLES_CONSOLE}</strong>
      </summary>
      <div className="gl-tour-roles__equipes">
        {avecRoles.map((t) => {
          const eleves = rolesParEleve(t.rolesDuJour);
          const enEchange = !!choisi && Number(choisi.teamId) === Number(t.id);
          return (
            <section key={t.id} className="gl-tour-roles__equipe" data-team-id={t.id}>
              <h4 data-testid="gl-tour-roles-equipe">{t.name}</h4>
              <ul className="gl-tour-roles__liste">
                {eleves.map((e) => {
                  const presse = enEchange && Number(choisi.playerId) === e.playerId;
                  return (
                    <li
                      key={e.playerId}
                      className={`gl-tour-roles__eleve${presse ? ' is-choisi' : ''}`}
                      data-player-id={e.playerId}
                    >
                      <span className="gl-tour-roles__role">
                        {e.roles.map((r) => NOMS_DES_ROLES[r]).join(' et ')}
                      </span>
                      <strong className="gl-tour-roles__prenom">{e.prenom || '—'}</strong>
                      <GLButton
                        type="button"
                        size="sm"
                        variant={presse ? 'primary' : 'secondary'}
                        aria-pressed={presse}
                        disabled={busy || enCours}
                        onClick={() => toucher(t.id, e.playerId)}
                        data-testid="gl-tour-roles-echanger"
                      >
                        Échanger
                      </GLButton>
                    </li>
                  );
                })}
              </ul>
              {enEchange ? (
                <p className="gl-hint" role="status" data-testid="gl-tour-roles-aide">
                  Touchez « Échanger » sur un autre membre de l’équipe.
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
    </details>
  );
}
