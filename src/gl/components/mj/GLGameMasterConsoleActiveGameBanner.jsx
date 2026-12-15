import { useState } from 'react';
import { AutoSaveStatus } from '../../../shared/components/AutoSaveStatus.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { buildChapterOptions, hasChaptersHorsPlateau } from '../../utils/glChapterOptions.js';
import { GLBadge } from '../ui/GLBadge.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import {
  canEditGameChapter,
  canEditGameClass,
  formatGameStatus,
  gameLifecycleAction,
  gameStatusTone,
} from '../../utils/glGameStatus.js';

/**
 * Effet d'un changement de chapitre en pause (jeu classique), selon le mode de déplacement
 * (audit G&L du 02/12, J30 et P4) : en chemin numéroté, les équipes repartent du repère de
 * départ ; en déplacement libre, elles n'ont plus de position (`lib/glTeamPlacement.js`).
 */
function chapterChangeEffect(boardMovementMode) {
  return boardMovementMode === 'numbered_path'
    ? {
        hint: 'Changer de chapitre en pause replace les équipes sur la case départ du nouveau plateau.',
        confirm: 'Les équipes repartiront de la case départ du nouveau plateau.',
      }
    : {
        hint: 'Changer de chapitre en pause retire les équipes du plateau : elles n’auront plus de position ; posez-les sur le nouveau plateau.',
        confirm: 'Les équipes n’auront plus de position sur le nouveau plateau.',
      };
}

export default function GLGameMasterConsoleActiveGameBanner({
  game,
  gameStatus,
  activeClassLabel,
  activeChapterTitle,
  teams,
  chapters,
  activeClasses,
  editGameForm,
  setEditGameForm,
  setStatus,
  saveGameEdits,
  gameSaveStatus = 'idle',
  gameSaveError = '',
  busy,
  /** Partie « Tenir à deux » : les réglages hérités (popovers, feuillets…) passent dans un repli. */
  tenirMode = false,
  /** Section « Jouer le tour » : le formulaire de partie se replie pour laisser l'écran du tour. */
  compact = false,
}) {
  const { confirm } = useAppDialogs();
  const [horsPlateau, setHorsPlateau] = useState(false);
  const chapterOptions = buildChapterOptions(chapters, {
    horsPlateau,
    selectedId: editGameForm?.chapterId,
  });
  if (!game?.id) return null;
  // P4 : « Tenir à deux » ne change plus de plateau hors brouillon ; en jeu classique, changer de
  // chapitre en pause replace les équipes (case départ, ou plus de position en déplacement libre).
  const chapterEditable = canEditGameChapter(gameStatus, { tenir: tenirMode });
  const isPaused = String(gameStatus || '').toLowerCase() === 'paused';
  const chapterEffect = chapterChangeEffect(editGameForm?.boardMovementMode);

  // P4 (décision du 01/12) : en jeu classique, un changement de chapitre en pause replace les
  // équipes dès l'enregistrement automatique. La confirmation se pose ici, au choix du menu :
  // refusée, le formulaire ne change pas et rien ne part. On compare au chapitre de la partie :
  // revenir au chapitre d'origine ne demande rien.
  async function chooseChapter(nextId) {
    const changesChapter = Boolean(nextId) && nextId !== String(game.chapter_id ?? '');
    if (isPaused && !tenirMode && chapterEditable && changesChapter) {
      const ok = await confirm({
        title: 'Changer de chapitre',
        message: chapterEffect.confirm,
        confirmLabel: 'Changer de chapitre',
      });
      if (!ok) return;
    }
    setEditGameForm((prev) => ({ ...prev, chapterId: nextId }));
  }

  return (
    <div
      className={`gl-active-game-banner is-status-${String(gameStatus || 'draft').toLowerCase()}`}
    >
      <div className="gl-active-game-banner-head">
        <div>
          <h3 className="gl-active-game-banner-title">
            {game.name || `Partie #${game.id}`}
            {Number(game.is_demo) === 1 ? (
              <>
                {' '}
                <GLBadge tone="info">Démo</GLBadge>
              </>
            ) : null}
          </h3>
          <div className="gl-active-game-banner-meta">
            <span>#{game.id}</span>
            <span>{activeClassLabel}</span>
            <span>{activeChapterTitle}</span>
            <span>
              {teams.length} équipe{teams.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>
        <GLBadge tone={gameStatusTone(gameStatus)}>{formatGameStatus(gameStatus)}</GLBadge>
      </div>
      <div className="gl-inline-actions">
        <GLButton
          type="button"
          size="sm"
          onClick={() => setStatus('start')}
          disabled={busy || !gameLifecycleAction(gameStatus, 'start')}
        >
          Démarrer
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setStatus('pause')}
          disabled={busy || !gameLifecycleAction(gameStatus, 'pause')}
        >
          Pause
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="danger"
          onClick={() => setStatus('end')}
          disabled={busy || !gameLifecycleAction(gameStatus, 'end')}
        >
          Terminer
        </GLButton>
      </div>
      {compact ? (
        <details
          className="plant-more gl-active-game-banner-compact"
          data-testid="gl-partie-form-repli"
        >
          <summary>Modifier la partie (nom, chapitre, classe, réglages)</summary>
          <div style={{ marginTop: 12 }}>{renderForm()}</div>
        </details>
      ) : (
        renderForm()
      )}
    </div>
  );

  function renderForm() {
    return (
      <form className="gl-form" onSubmit={saveGameEdits}>
        {gameSaveError ? <p className="gl-error">{gameSaveError}</p> : null}
        <AutoSaveStatus status={gameSaveStatus} className="gl-hint" />
        <div className="gl-admin-grid-2">
          <GLField label="Nom de partie">
            <GLInput
              value={editGameForm.name}
              onChange={(event) =>
                setEditGameForm((prev) => ({ ...prev, name: event.target.value }))
              }
              required
            />
          </GLField>
          <GLField label="Chapitre">
            <GLSelect
              value={editGameForm.chapterId}
              onChange={(event) => {
                void chooseChapter(event.target.value);
              }}
              disabled={!chapterEditable}
            >
              <option value="">Choisir</option>
              {chapterOptions.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.label}
                </option>
              ))}
            </GLSelect>
            {hasChaptersHorsPlateau(chapters) ? (
              <label className="gl-hint gl-chapter-hors-plateau">
                <input
                  type="checkbox"
                  checked={horsPlateau}
                  onChange={(event) => setHorsPlateau(event.target.checked)}
                />{' '}
                Afficher les chapitres hors plateau
              </label>
            ) : null}
          </GLField>
          <GLField label="Classe">
            <GLSelect
              value={editGameForm.classId}
              onChange={(event) =>
                setEditGameForm((prev) => ({ ...prev, classId: event.target.value }))
              }
              disabled={!canEditGameClass(gameStatus)}
            >
              <option value="">Choisir</option>
              {activeClasses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.school ? ` (${item.school})` : ''}
                </option>
              ))}
            </GLSelect>
          </GLField>
        </div>
        {tenirMode ? (
          <details
            className="plant-more gl-reglages-hors-tenir"
            data-testid="gl-reglages-hors-tenir"
          >
            <summary>
              Réglages hors Tenir (popovers, feuillets, effacement, déplacement libre)
            </summary>
            <div className="gl-admin-grid-2" style={{ marginTop: 12 }}>
              <GLField label="Popover zones (cette partie)">
                <GLSelect
                  value={editGameForm.zoneContentRetrigger}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      zoneContentRetrigger: event.target.value,
                    }))
                  }
                >
                  <option value="">Hériter des réglages globaux</option>
                  <option value="every_arrival">À chaque entrée ou traversée</option>
                  <option value="once_per_team">Une fois par équipe et zone</option>
                  <option value="once_per_game">Une fois par zone (toute la partie)</option>
                </GLSelect>
              </GLField>
              <GLField label="Feuillets Sélène (cette partie)">
                <GLSelect
                  value={editGameForm.loreFeuilletRetrigger}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      loreFeuilletRetrigger: event.target.value,
                    }))
                  }
                >
                  <option value="">Hériter des réglages globaux</option>
                  <option value="every_arrival">À chaque entrée ou traversée</option>
                  <option value="once_per_team">Une fois par équipe</option>
                  <option value="once_per_game">Une fois par partie</option>
                </GLSelect>
              </GLField>
              <GLField label="Effacement feuillets">
                <GLSelect
                  value={editGameForm.loreEffacementEnabled}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      loreEffacementEnabled: event.target.value,
                    }))
                  }
                >
                  <option value="">Hériter plateforme</option>
                  <option value="1">Activé</option>
                  <option value="0">Désactivé</option>
                </GLSelect>
              </GLField>
              <GLField label="Coûts gemmes (feuillets)">
                <GLSelect
                  value={editGameForm.loreGemmeCostsEnabled}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      loreGemmeCostsEnabled: event.target.value,
                    }))
                  }
                >
                  <option value="">Hériter plateforme</option>
                  <option value="1">Activé</option>
                  <option value="0">Désactivé</option>
                </GLSelect>
              </GLField>
              <GLField label="Gains cœurs (feuillets)">
                <GLSelect
                  value={editGameForm.loreHeartRewardsEnabled}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      loreHeartRewardsEnabled: event.target.value,
                    }))
                  }
                >
                  <option value="">Hériter plateforme</option>
                  <option value="1">Activé</option>
                  <option value="0">Désactivé</option>
                </GLSelect>
              </GLField>
              <GLField label="Déplacement sur le plateau">
                <GLSelect
                  value={editGameForm.boardMovementMode}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      boardMovementMode: event.target.value,
                    }))
                  }
                >
                  <option value="">Libre (MJ place les équipes)</option>
                  <option value="numbered_path">Repères numérotés + dé</option>
                </GLSelect>
              </GLField>
              {editGameForm.boardMovementMode === 'numbered_path' ? (
                <GLField label="Repère de départ">
                  <GLSelect
                    value={editGameForm.boardPathStartIndex}
                    onChange={(event) =>
                      setEditGameForm((prev) => ({
                        ...prev,
                        boardPathStartIndex: event.target.value,
                      }))
                    }
                  >
                    <option value="">Repère 0 (premier du parcours)</option>
                    <option value="0">0</option>
                    <option value="1">1</option>
                  </GLSelect>
                </GLField>
              ) : null}
            </div>
          </details>
        ) : (
          <div className="gl-admin-grid-2">
            <GLField label="Popover zones (cette partie)">
              <GLSelect
                value={editGameForm.zoneContentRetrigger}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    zoneContentRetrigger: event.target.value,
                  }))
                }
              >
                <option value="">Hériter des réglages globaux</option>
                <option value="every_arrival">À chaque entrée ou traversée</option>
                <option value="once_per_team">Une fois par équipe et zone</option>
                <option value="once_per_game">Une fois par zone (toute la partie)</option>
              </GLSelect>
            </GLField>
            <GLField label="Feuillets Sélène (cette partie)">
              <GLSelect
                value={editGameForm.loreFeuilletRetrigger}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    loreFeuilletRetrigger: event.target.value,
                  }))
                }
              >
                <option value="">Hériter des réglages globaux</option>
                <option value="every_arrival">À chaque entrée ou traversée</option>
                <option value="once_per_team">Une fois par équipe</option>
                <option value="once_per_game">Une fois par partie</option>
              </GLSelect>
            </GLField>
            <GLField label="Effacement feuillets">
              <GLSelect
                value={editGameForm.loreEffacementEnabled}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    loreEffacementEnabled: event.target.value,
                  }))
                }
              >
                <option value="">Hériter plateforme</option>
                <option value="1">Activé</option>
                <option value="0">Désactivé</option>
              </GLSelect>
            </GLField>
            <GLField label="Coûts gemmes (feuillets)">
              <GLSelect
                value={editGameForm.loreGemmeCostsEnabled}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    loreGemmeCostsEnabled: event.target.value,
                  }))
                }
              >
                <option value="">Hériter plateforme</option>
                <option value="1">Activé</option>
                <option value="0">Désactivé</option>
              </GLSelect>
            </GLField>
            <GLField label="Gains cœurs (feuillets)">
              <GLSelect
                value={editGameForm.loreHeartRewardsEnabled}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    loreHeartRewardsEnabled: event.target.value,
                  }))
                }
              >
                <option value="">Hériter plateforme</option>
                <option value="1">Activé</option>
                <option value="0">Désactivé</option>
              </GLSelect>
            </GLField>
            <GLField label="Déplacement sur le plateau">
              <GLSelect
                value={editGameForm.boardMovementMode}
                onChange={(event) =>
                  setEditGameForm((prev) => ({
                    ...prev,
                    boardMovementMode: event.target.value,
                  }))
                }
              >
                <option value="">Libre (MJ place les équipes)</option>
                <option value="numbered_path">Repères numérotés + dé</option>
              </GLSelect>
            </GLField>
            {editGameForm.boardMovementMode === 'numbered_path' ? (
              <GLField label="Repère de départ">
                <GLSelect
                  value={editGameForm.boardPathStartIndex}
                  onChange={(event) =>
                    setEditGameForm((prev) => ({
                      ...prev,
                      boardPathStartIndex: event.target.value,
                    }))
                  }
                >
                  <option value="">Repère 0 (premier du parcours)</option>
                  <option value="0">0</option>
                  <option value="1">1</option>
                </GLSelect>
              </GLField>
            ) : null}
          </div>
        )}
        {/* Texte du jeu classique : une partie « Tenir à deux » avance par ses dés (DEC-128). */}
        {editGameForm.boardMovementMode === 'numbered_path' && !tenirMode ? (
          <p className="gl-hint">
            Les repères sont numérotés selon leur ordre sur la carte. Au démarrage, chaque équipe
            est placée sur le repère de départ ; le MJ avance avec le dé virtuel (score = nombre de
            cases).
          </p>
        ) : null}
        {!chapterEditable ? (
          <p className="gl-hint">
            {tenirMode
              ? 'Partie « Tenir à deux » : chapitre modifiable uniquement en brouillon.'
              : 'Chapitre modifiable uniquement en brouillon ou pause.'}
          </p>
        ) : null}
        {chapterEditable && isPaused ? <p className="gl-hint">{chapterEffect.hint}</p> : null}
        {!canEditGameClass(gameStatus) ? (
          <p className="gl-hint">
            Classe modifiable uniquement en brouillon (sans joueurs assignés).
          </p>
        ) : null}
      </form>
    );
  }
}
