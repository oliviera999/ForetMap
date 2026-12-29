import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const usePwaInstall = vi.hoisted(() => vi.fn());
vi.mock('../../src/shared/pwa/usePwaInstall.js', () => ({ usePwaInstall }));

import { GLInstallInvite } from '../../src/gl/components/GLInstallInvite.jsx';
import {
  GL_INSTALL_INVITE_DISMISSED_KEY,
  installInviteAllowed,
} from '../../src/gl/utils/glInstallInvite.js';

const ref = { current: null };
/** Ce que rend `usePwaInstall`, dont les tests sont à part. */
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
    usePwaInstall.mockReturnValue(pwa());
    const { container, rerender } = render(<GLInstallInvite installPromptRef={ref} />);
    expect(container).toBeEmptyDOMElement();
    usePwaInstall.mockReturnValue(
      pwa({ deferredInstallPrompt: {}, showIosInstallHint: true, isStandaloneMode: true }),
    );
    rerender(<GLInstallInvite installPromptRef={ref} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('iPhone et iPad : la consigne, sans bouton « Installer »', () => {
    usePwaInstall.mockReturnValue(pwa({ showIosInstallHint: true }));
    render(<GLInstallInvite installPromptRef={ref} />);
    expect(screen.getByText(/touche Partager, puis « Sur l’écran d’accueil »/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Installer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Masquer' }));
    expect(localStorage.getItem(GL_INSTALL_INVITE_DISMISSED_KEY)).toBe('1');
  });

  test('le prof est vouvoyé', () => {
    usePwaInstall.mockReturnValue(pwa({ showIosInstallHint: true }));
    render(<GLInstallInvite installPromptRef={ref} staff />);
    expect(screen.getByText(/votre écran d’accueil : ouvrez Safari/)).toBeInTheDocument();
  });

  test('« Installer » ouvre la demande du navigateur, puis l’invitation se retire', async () => {
    const etat = pwa({ deferredInstallPrompt: {} });
    usePwaInstall.mockReturnValue(etat);
    render(<GLInstallInvite installPromptRef={ref} />);
    fireEvent.click(screen.getByRole('button', { name: 'Installer' }));
    expect(etat.handleInstallClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('gl-install-invite')).toBeNull());
    expect(localStorage.getItem(GL_INSTALL_INVITE_DISMISSED_KEY)).toBe('1');
  });

  test('« Mon profil » : toujours proposée, même après « Masquer », et sans ce bouton', () => {
    localStorage.setItem(GL_INSTALL_INVITE_DISMISSED_KEY, '1');
    usePwaInstall.mockReturnValue(pwa({ deferredInstallPrompt: {} }));
    const { container, rerender } = render(<GLInstallInvite installPromptRef={ref} permanente />);
    expect(screen.getByRole('heading', { name: 'Installer le jeu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Installer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Masquer' })).toBeNull();
    usePwaInstall.mockReturnValue(pwa({ deferredInstallPrompt: {}, isStandaloneMode: true }));
    rerender(<GLInstallInvite installPromptRef={ref} permanente />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('installInviteAllowed', () => {
  const base = { sansCompte: false, demoDemandee: false, profilCharge: true, activeGameId: null };
  test.each([
    ['compte sans partie', {}, true],
    ['partie terminée', { activeGameId: 5, game: { status: 'ended' } }, true],
    ['partie en cours', { activeGameId: 5, game: { status: 'live' } }, false],
    ['partie en pause', { activeGameId: 5, game: { status: 'paused' } }, false],
    ['partie pas encore chargée', { activeGameId: 5, game: null }, false],
    ['profil pas encore chargé', { profilCharge: false }, false],
    ['sans compte', { sansCompte: true }, false],
    ['démo ou borne', { demoDemandee: true }, false],
  ])('%s', (_cas, props, attendu) => {
    expect(installInviteAllowed({ ...base, ...props })).toBe(attendu);
  });
});
