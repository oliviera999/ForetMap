import { Component } from 'react';
import { isScreenLoadError, resetFailedScreens } from '../../../shared/lazyScreen.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLTableBackdrop } from './GLLoginFrame.jsx';

/** Texte de la fiche du lot `allege-1` : l'écran peut être celui d'une tablette d'équipe (« vous »). */
export const GL_SHELL_LOAD_FAILED_MESSAGE =
  'Le jeu n’a pas pu s’ouvrir. Vérifiez le réseau, puis touchez « Réessayer ».';

/**
 * Limite d'erreur des morceaux du jeu chargés à la demande depuis l'écran de connexion (lot
 * `allege-1`, `DEC-125`). Un téléchargement raté (réseau coupé, Wi-Fi du lycée saturé) affiche
 * le message et « Réessayer » au lieu de la page d'erreur globale, et réessaie seul au retour du
 * réseau : aucun état d'attente sans sortie. Toute autre erreur remonte telle quelle.
 *
 * Même mécanique que `ScreenLoadBoundary` de ForêtMap (`src/shared/components/`) : les écrans
 * sont déclarés par `lazyScreen`, qui marque l'échec et sait réarmer le chargement.
 *
 * @param {object} props
 * @param {(content: import('react').ReactNode) => import('react').ReactNode} [props.frame] cadre
 *   du message (le fond de la table)
 */
export class GLShellLoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(_prevProps, prevState) {
    if (this.state.error && !prevState.error && typeof window !== 'undefined') {
      window.addEventListener('online', this.retry);
    }
  }

  componentWillUnmount() {
    if (typeof window !== 'undefined') window.removeEventListener('online', this.retry);
  }

  retry() {
    if (typeof window !== 'undefined') window.removeEventListener('online', this.retry);
    resetFailedScreens();
    this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (!isScreenLoadError(error)) throw error;
    // Même présentation qu'un contenu G&L qui ne se charge pas (`GLContentPage`), sur la table.
    const content = (
      <GLTableBackdrop>
        <div className="gl-panel gl-error" role="alert">
          <p>{GL_SHELL_LOAD_FAILED_MESSAGE}</p>
          <div className="gl-inline-actions">
            <GLButton type="button" onClick={this.retry}>
              Réessayer
            </GLButton>
          </div>
        </div>
      </GLTableBackdrop>
    );
    return this.props.frame ? this.props.frame(content) : content;
  }
}
