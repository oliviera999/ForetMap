import { useState } from 'react';

import {
  safeLocalStorageGetItem,
  safeLocalStorageSetItem,
} from '../../shared/platform/browserStorage.js';
import { usePwaInstall } from '../../shared/pwa/usePwaInstall.js';
import { GL_INSTALL_INVITE_DISMISSED_KEY } from '../utils/glInstallInvite.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLSurface } from './ui/GLSurface.jsx';
import '../styles/gl-install-invite.css';

function texteInvitation(peutInstaller, staff) {
  if (peutInstaller) {
    return staff
      ? 'Vous pouvez poser le jeu sur votre écran d’accueil : il s’ouvrira plus vite.'
      : 'Tu peux poser le jeu sur ton écran d’accueil : il s’ouvrira plus vite.';
  }
  return staff
    ? 'Pour poser le jeu sur votre écran d’accueil : ouvrez Safari, touchez Partager, puis « Sur l’écran d’accueil ».'
    : 'Pour poser le jeu sur ton écran d’accueil : ouvre Safari, touche Partager, puis « Sur l’écran d’accueil ».';
}

/**
 * Invitation discrète à poser le jeu sur l'écran d'accueil (équivalent G&L du bandeau de
 * ForêtMap). Le shell décide **quand** la montrer (`installInviteAllowed`) ; ici, seulement si
 * l'appareil peut installer : bouton là où le navigateur le propose, consigne sur iPhone et iPad.
 *
 * @param {object} props
 * @param {{ current: Event|null }} props.installPromptRef proposition du navigateur, mise de
 *   côté par `AppGL` avant le chargement du jeu
 * @param {boolean} [props.staff] compte du prof : on le vouvoie
 * @param {boolean} [props.permanente] entrée de « Mon profil » : toujours là quand l'appareil peut
 *   installer, même après « Masquer »
 */
export function GLInstallInvite({ installPromptRef, staff = false, permanente = false }) {
  const pwa = usePwaInstall({ initialPrompt: installPromptRef.current });
  const [refusee, setRefusee] = useState(
    () => safeLocalStorageGetItem(GL_INSTALL_INVITE_DISMISSED_KEY, null) === '1',
  );
  const peutInstaller = !!pwa.deferredInstallPrompt;
  if ((refusee && !permanente) || pwa.isStandaloneMode) return null;
  if (!peutInstaller && !pwa.showIosInstallHint) return null;

  const refermer = () => {
    safeLocalStorageSetItem(GL_INSTALL_INVITE_DISMISSED_KEY, '1');
    setRefusee(true);
  };

  const texte = texteInvitation(peutInstaller, staff);
  const boutonInstaller = peutInstaller ? (
    <GLButton
      type="button"
      size={permanente ? undefined : 'sm'}
      onClick={async () => {
        // Quelle que soit la réponse donnée au navigateur, elle est retenue.
        installPromptRef.current = null; // une proposition ne sert qu'une fois
        await pwa.handleInstallClick();
        refermer();
      }}
    >
      Installer
    </GLButton>
  ) : null;

  if (permanente) {
    return (
      <GLSurface className="gl-form gl-install-carte fade-in" variant="flat">
        <h3>Installer le jeu</h3>
        <p className="gl-hint">{texte}</p>
        {boutonInstaller}
      </GLSurface>
    );
  }

  return (
    <aside
      className="gl-install-invite fade-in"
      aria-label="Installer le jeu"
      data-testid="gl-install-invite"
    >
      <p className="gl-install-invite__texte">{texte}</p>
      <div className="gl-install-invite__gestes">
        {boutonInstaller}
        <GLButton type="button" variant="ghost" size="sm" onClick={refermer}>
          Masquer
        </GLButton>
      </div>
    </aside>
  );
}
