import { useState } from 'react';

import { AutoSaveStatus } from '../../../shared/components/AutoSaveStatus.jsx';
import { apiGL } from '../../services/apiGL.js';
import { GLGameRosterPanel } from '../admin/GLGameRosterPanel.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLDataList } from '../ui/GLDataList.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { GLTeamComposeDialog } from './GLTeamComposeDialog.jsx';
import { GLTeamMixingRate } from './GLTeamMixingRate.jsx';

const COMPOSE_LOCKED_HINT =
  'La composition automatique n’est possible que sur une partie en préparation.';
const TYPE_LOCKED_HINT =
  'Partie « Tenir à deux » démarrée : le peuple d’une équipe se fixe au démarrage.';

export default function GLGameMasterConsoleTeams({
  game,
  teams,
  teamForm,
  setTeamForm,
  editingTeamId,
  selectableMascots,
  showAllMascots = false,
  setShowAllMascots = () => {},
  defaultMascotByType,
  addTeam,
  upsertTeam,
  resetTeamEditing,
  teamListRows,
  rosterRefreshKey,
  vitalityEnabled,
  canImpersonate,
  onImpersonationApplied,
  onReloadGame,
  setRosterRefreshKey,
  onGoToParties,
  busy,
  teamSaveStatus = 'idle',
  teamSaveError = '',
  profileRecipesEnabled = false,
  scoringEnabled = false,
}) {
  const [composeOpen, setComposeOpen] = useState(false);
  const [mirrorBusy, setMirrorBusy] = useState(false);
  const [mirrorMessage, setMirrorMessage] = useState('');
  const [mirrorError, setMirrorError] = useState('');
  const isDraft = String(game?.status || '') === 'draft';
  // P13 : en « Tenir à deux », le peuple d'une équipe existante ne change plus hors brouillon
  // (le serveur répond 409 PEUPLE_VERROUILLE). Une nouvelle équipe garde le choix.
  const typeLocked = Boolean(game?.tenir_profil) && !isDraft && editingTeamId != null;

  async function runMirror(dryRun) {
    if (!game?.id || mirrorBusy) return;
    setMirrorBusy(true);
    setMirrorError('');
    setMirrorMessage('');
    try {
      const report = await apiGL(`/api/gl/games/${game.id}/teams/mirror`, 'POST', { dryRun });
      const created = report.created?.length || 0;
      const renamed = report.renamed?.length || 0;
      const deleted = report.deleted?.length || 0;
      const missing = report.missingIdentities?.length || 0;
      const notices = (report.notices || []).join(' ');
      setMirrorMessage(
        `${dryRun ? 'Simulation' : 'Miroir poussé'} : ${created} créé(s), ${renamed} renommé(s), ${deleted} retiré(s), ${missing} joueur(s) sans compte Moodle.${notices ? ` ${notices}` : ''}`,
      );
    } catch (err) {
      setMirrorError(err?.message || 'Miroir Moodle impossible');
    } finally {
      setMirrorBusy(false);
    }
  }

  if (!game?.id) {
    return (
      <div className="gl-empty-state">
        <span className="gl-empty-state-icon foretmap-emoji-text-mixed" aria-hidden="true">
          🎲
        </span>
        <p>Sélectionnez ou créez une partie dans l’onglet « Parties ».</p>
        <GLButton type="button" variant="secondary" onClick={onGoToParties}>
          Aller aux parties
        </GLButton>
      </div>
    );
  }

  return (
    <>
      <div className="gl-gameplay-block">
        <h3>
          Équipes de la partie « {game.name} » (#{game.id})
        </h3>
        <GLTeamMixingRate gameId={game.id} refreshKey={rosterRefreshKey} />
        <div className="gl-inline-actions">
          <GLButton type="button" size="sm" onClick={() => addTeam('gnome')} disabled={busy}>
            Ajouter équipe Gnome
          </GLButton>
          <GLButton
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => addTeam('unicorn')}
            disabled={busy}
          >
            Ajouter équipe Licorne
          </GLButton>
          <span title={isDraft ? undefined : COMPOSE_LOCKED_HINT}>
            <GLButton
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setComposeOpen(true)}
              disabled={busy || !isDraft}
              aria-describedby={isDraft ? undefined : 'gl-compose-locked-hint'}
              data-testid="gl-compose-open"
            >
              Composer automatiquement
            </GLButton>
          </span>
          <GLButton
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => runMirror(true)}
            disabled={busy || mirrorBusy}
            data-testid="gl-teams-mirror-dry"
          >
            Simuler le miroir Moodle
          </GLButton>
          <GLButton
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => runMirror(false)}
            disabled={busy || mirrorBusy}
            data-testid="gl-teams-mirror-apply"
          >
            Pousser vers Moodle
          </GLButton>
        </div>
        {mirrorError ? <p className="gl-hint auth-error">{mirrorError}</p> : null}
        {mirrorMessage ? <p className="gl-hint">{mirrorMessage}</p> : null}
        {!isDraft ? (
          <p id="gl-compose-locked-hint" className="gl-hint">
            {COMPOSE_LOCKED_HINT}
          </p>
        ) : null}
        <GLTeamComposeDialog
          open={composeOpen}
          onClose={() => setComposeOpen(false)}
          gameId={game.id}
          gameName={game.name}
          profileRecipesEnabled={profileRecipesEnabled}
          scoringEnabled={scoringEnabled}
          onApplied={async () => {
            await onReloadGame?.();
            setRosterRefreshKey((value) => value + 1);
          }}
        />

        <form className="gl-form" onSubmit={upsertTeam}>
          <h4>{editingTeamId ? 'Modifier une équipe' : 'Nouvelle équipe'}</h4>
          <div className="gl-admin-grid-2">
            <GLField label="Nom">
              <GLInput
                value={teamForm.name}
                onChange={(event) => setTeamForm((prev) => ({ ...prev, name: event.target.value }))}
                required
              />
            </GLField>
            <GLField label="Type">
              <GLSelect
                data-testid="gl-team-type-select"
                disabled={typeLocked}
                aria-describedby={typeLocked ? 'gl-team-type-locked-hint' : undefined}
                value={teamForm.type}
                onChange={(event) => {
                  const nextType = event.target.value;
                  setTeamForm((prev) => ({
                    ...prev,
                    type: nextType,
                    mascotId: defaultMascotByType(nextType),
                  }));
                }}
              >
                <option value="gnome">Gnome</option>
                <option value="unicorn">Licorne</option>
              </GLSelect>
              {typeLocked ? (
                <span id="gl-team-type-locked-hint" className="gl-field__hint">
                  {TYPE_LOCKED_HINT}
                </span>
              ) : null}
            </GLField>
            <GLField label="Mascotte">
              <GLSelect
                value={teamForm.mascotId || ''}
                onChange={(event) =>
                  setTeamForm((prev) => ({ ...prev, mascotId: event.target.value }))
                }
              >
                <option value="">
                  {selectableMascots.length === 0 ? 'Aucun pack publié pour ce peuple' : 'Aucune'}
                </option>
                {selectableMascots.map((mascot) => (
                  <option key={mascot.id} value={mascot.id}>
                    {mascot.label}
                  </option>
                ))}
              </GLSelect>
            </GLField>
            <label className="gl-compose-check">
              <input
                type="checkbox"
                checked={showAllMascots}
                onChange={(event) => setShowAllMascots(event.target.checked)}
              />
              <span>Tous les packs mascotte (autre peuple, sans peuple)</span>
            </label>
            <GLField label="Couleur">
              <GLInput
                value={teamForm.color}
                onChange={(event) =>
                  setTeamForm((prev) => ({ ...prev, color: event.target.value }))
                }
                placeholder="#22c55e"
              />
            </GLField>
          </div>
          {teamSaveError ? <p className="gl-error">{teamSaveError}</p> : null}
          <AutoSaveStatus status={teamSaveStatus} className="gl-hint" />
          <div className="gl-inline-actions">
            {editingTeamId ? (
              <GLButton
                type="button"
                variant="secondary"
                onClick={resetTeamEditing}
                disabled={busy}
              >
                Annuler édition
              </GLButton>
            ) : null}
          </div>
        </form>

        {teams.length > 0 ? (
          <GLDataList
            columns={[
              { key: 'name', label: 'Nom' },
              { key: 'type', label: 'Type' },
              { key: 'mascot', label: 'Mascotte' },
              { key: 'color', label: 'Couleur' },
              { key: 'actions', label: 'Actions' },
            ]}
            emptyLabel="Aucune équipe."
            rows={teamListRows}
          />
        ) : (
          <p className="gl-hint">Aucune équipe pour cette partie.</p>
        )}
      </div>

      <GLGameRosterPanel
        gameId={game.id}
        teams={teams}
        refreshKey={rosterRefreshKey}
        vitalityEnabled={vitalityEnabled}
        canImpersonate={canImpersonate}
        onImpersonationApplied={onImpersonationApplied}
        onRosterChanged={async () => {
          await onReloadGame?.();
          setRosterRefreshKey((value) => value + 1);
        }}
      />
    </>
  );
}
