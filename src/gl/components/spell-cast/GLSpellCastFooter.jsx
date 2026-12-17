import { GLButton } from '../ui/GLButton.jsx';

/**
 * Pied de l'assistant de lancement.
 * Composant feuille prop-driven : à l'étape « fund », boutons « Ne pas lancer » / Lancer ;
 * sinon un simple bouton « Revenir au jeu ». Toutes les actions remontent via callbacks
 * (les appels de sort restent dans le parent).
 *
 * @param {string} step étape courante du wizard
 * @param {boolean} busy
 * @param {boolean} fundLoading
 * @param {boolean} canLaunch brouillon prêt et présent
 * @param {()=>void} onCancelDraft
 * @param {()=>void} onLaunch
 * @param {()=>void} onClose
 */
export function GLSpellCastFooter({
  step,
  busy = false,
  fundLoading = false,
  canLaunch = false,
  onCancelDraft,
  onLaunch,
  onClose,
}) {
  return (
    <footer className="gl-spell-cast-panel__footer">
      {step === 'fund' ? (
        <>
          <GLButton
            type="button"
            variant="ghost"
            disabled={busy || fundLoading}
            onClick={onCancelDraft}
          >
            Ne pas lancer
          </GLButton>
          <GLButton
            type="button"
            variant="primary"
            disabled={!canLaunch || busy || fundLoading}
            onClick={onLaunch}
          >
            Lancer le sortilège
          </GLButton>
        </>
      ) : (
        <GLButton type="button" variant="ghost" onClick={onClose}>
          Revenir au jeu
        </GLButton>
      )}
    </footer>
  );
}
