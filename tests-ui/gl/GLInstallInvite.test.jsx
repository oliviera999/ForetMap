import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { GLInstallInvite } from '../../src/gl/components/GLInstallInvite.jsx';
import {
  GL_INSTALL_INVITE_DISMISSED_KEY,
  installInviteAllowed,
} from '../../src/gl/utils/glInstallInvite.js';

const pwa = (props = {}) => ({
  deferredInstallPrompt: null,
  showIosInstallHint: false,
  isStandaloneMode: false,
  handleInstallClick: vi.fn(async () => {}),
  ...props,
});

describe('GLInstallInvite', () => {
  beforeEach(() => localStorage.clear());

  test('rien si le navigateur ne propose rien, ou si le jeu est déjà installé', () => {
    const { container, rerender } = render(<GLInstallInvite pwa={pwa()} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <GLInstallInvite
        pwa={pwa({ deferredInstallPrompt: {}, showIosInstallHint: true, isStandaloneMode: true })}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test('iPhone et iPad : la consigne, sans bouton « Installer »', () => {
    render(<GLInstallInvite pwa={pwa({ showIosInstallHint: true })} />);
    expect(screen.getByText(/touche Partager, puis « Sur l’écran d’accueil »/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Installer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Masquer' }));
    expect(localStorage.getItem(GL_INSTALL_INVITE_DISMISSED_KEY)).toBe('1');
  });

  test('« Installer » ouvre la demande du navigateur, puis l’invitation se retire', async () => {
    const etat = pwa({ deferredInstallPrompt: {} });
    render(<GLInstallInvite pwa={etat} />);
    fireEvent.click(screen.getByRole('button', { name: 'Installer' }));
    expect(etat.handleInstallClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('gl-install-invite')).toBeNull());
    expect(localStorage.getItem(GL_INSTALL_INVITE_DISMISSED_KEY)).toBe('1');
  });
});

describe('installInviteAllowed', () => {
  const base = { sansCompte: false, demoDemandee: false, profilCharge: true, activeGameId: null };
  test.each([
    ['compte sans partie', {}, true],
    ['partie terminée', { activeGameId: 5, game: { status: 'ended' } }, true],
    ['partie en cours', { activeGameId: 5, game: { status: 'live' } }, false],
    ['partie pas encore chargée', { activeGameId: 5, game: null }, false],
    ['profil pas encore chargé', { profilCharge: false }, false],
    ['sans compte', { sansCompte: true }, false],
    ['démo ou borne', { demoDemandee: true }, false],
  ])('%s', (_cas, props, attendu) => {
    expect(installInviteAllowed({ ...base, ...props })).toBe(attendu);
  });
});
