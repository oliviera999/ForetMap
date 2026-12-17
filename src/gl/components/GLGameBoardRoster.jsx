import { useMemo } from 'react';
import { GLVitalityCounts } from './GLVitalityDisplay.jsx';
import { buildMapRosterGroups, formatPlayerLabel } from '../utils/glSpellCastRules.js';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

// Ensemble unifié (M1) : une partie « Tenir » ne sert que des gemmes — `health` reste `null`
// et l'affichage ne montre aucun cœur.
function resolvePlayerVitality(player, vitalityEnabled, vitalityByPlayerId) {
  if (!vitalityEnabled) return null;
  if (player?.healthPoints != null || player?.powerPoints != null) {
    return {
      health: player.healthPoints != null ? Number(player.healthPoints) || 0 : null,
      power: Number(player.powerPoints) || 0,
    };
  }
  const fromGame = vitalityByPlayerId?.[Number(player?.playerId)];
  if (fromGame) {
    return {
      health: fromGame.health != null ? Number(fromGame.health) || 0 : null,
      power: Number(fromGame.power) || 0,
    };
  }
  // « Tenir à deux » : un solde absent de la réponse n'est pas un zéro — c'est une bourse
  // d'une autre équipe, que l'élève ne voit pas.
  return null;
}

export function GLGameBoardRoster({
  teams = [],
  roster = [],
  vitalityEnabled = false,
  vitalityByPlayerId = null,
  currentTeamId = null,
  selectedTeamId = null,
  playerId = null,
  turnsEnabled = false,
  onSelectTeam = null,
}) {
  const groups = useMemo(() => buildMapRosterGroups(teams, roster), [teams, roster]);

  if (!groups.length) return null;

  return (
    <aside
      className="gl-map-layout__roster gl-map-roster"
      data-testid="gl-map-roster"
      aria-label="Équipes et joueurs"
    >
      <h3 className="gl-map-roster__title">Équipes</h3>
      <div className="gl-map-roster__groups">
        {groups.map((group) => {
          const isCurrentTurn =
            currentTeamId != null && Number(currentTeamId) === Number(group.teamId);
          const isSelected =
            selectedTeamId != null && Number(selectedTeamId) === Number(group.teamId);
          const teamRow = teams.find((team) => Number(team.id) === Number(group.teamId));
          const hasRolledDice = turnsEnabled && teamRow?.hasRolledDiceThisRound === true;
          const groupClasses = ['gl-map-roster-group'];
          if (isCurrentTurn) groupClasses.push('is-current-turn');
          if (isSelected) groupClasses.push('is-selected');
          if (onSelectTeam) groupClasses.push('gl-map-roster-group--selectable');

          const groupProps = onSelectTeam
            ? {
                role: 'button',
                tabIndex: 0,
                'aria-pressed': isSelected,
                'aria-label': `Sélectionner ${group.teamName} pour le jet de dés`,
                onClick: () => onSelectTeam(Number(group.teamId)),
                onKeyDown: (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectTeam(Number(group.teamId));
                  }
                },
              }
            : {};

          return (
            <section
              key={group.teamId}
              className={groupClasses.join(' ')}
              data-testid={`gl-map-roster-team-${group.teamId}`}
              {...groupProps}
            >
              <header className="gl-map-roster-group__head">
                <span
                  className="gl-map-roster-group__color"
                  style={{ '--gl-team-color': group.teamColor || 'var(--ink-dim)' }}
                  aria-hidden
                />
                <h4 className="gl-map-roster-group__title">{group.teamName}</h4>
                {isCurrentTurn ? (
                  <span className="gl-map-roster-group__turn-badge">Tour</span>
                ) : null}
                {hasRolledDice ? (
                  <span className="gl-map-roster-group__turn-badge gl-map-roster-group__dice-badge">
                    <GLPicto {...GL_PICTOS.de} />
                  </span>
                ) : null}
              </header>
              {group.players.length === 0 ? (
                // Effectif non communiqué (tablette d'équipe, projection) : rien à en dire.
                roster.length === 0 ? null : (
                  <p className="gl-map-roster-group__empty gl-hint">
                    Aucun joueur dans cette équipe
                  </p>
                )
              ) : (
                <ul className="gl-map-roster-group__players">
                  {group.players.map((player) => {
                    const isSelf = playerId != null && Number(playerId) === Number(player.playerId);
                    const vitality = resolvePlayerVitality(
                      player,
                      vitalityEnabled,
                      vitalityByPlayerId,
                    );
                    return (
                      <li
                        key={player.playerId}
                        className={`gl-map-roster-player${isSelf ? ' is-self' : ''}`}
                      >
                        <span className="gl-map-roster-player__name">
                          {formatPlayerLabel(player)}
                          {isSelf ? (
                            <span className="gl-map-roster-player__you"> (vous)</span>
                          ) : null}
                        </span>
                        {vitality ? (
                          <GLVitalityCounts
                            health={vitality.health}
                            power={vitality.power}
                            gemmesSeules={vitality.health == null}
                            className="gl-map-roster-player__vitality"
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
