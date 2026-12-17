import { GLBoardActionButton } from './GLBoardActionButton.jsx';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

export function GLGameBoardHud({ chapterTitle, canSpellCast, onLaunchSpell, onOpenFullscreen }) {
  return (
    <div className="gl-game-board-head">
      <h2>{chapterTitle || 'Carte de jeu'}</h2>
      <div className="gl-game-board-head__actions">
        {canSpellCast ? (
          <GLBoardActionButton
            tone="primary"
            icon={<GLPicto {...GL_PICTOS.sort} />}
            label="Lancer un sortilège"
            testId="gl-board-header-spell"
            ariaLabel="Lancer un sortilège"
            onClick={() => onLaunchSpell?.()}
          />
        ) : null}
        <GLBoardActionButton
          tone="display"
          icon="⛶"
          label="Plein écran"
          testId="gl-map-fullscreen-open"
          ariaLabel="Afficher la carte en plein écran"
          onClick={onOpenFullscreen}
        />
      </div>
    </div>
  );
}
