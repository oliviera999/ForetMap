import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * Écran de connexion allégé (lot `allege-1`, `DEC-125`) : `AppGL` affiche la connexion sans le
 * shell connecté, ouvre le jeu après la connexion, ouvre l'entrée d'une tablette d'équipe, et un
 * morceau du jeu qui ne se télécharge pas laisse une sortie (« Réessayer »).
 */

const session = vi.hoisted(() => ({ current: null }));

vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    getGlSession: () => session.current,
    getGlToken: () => session.current?.token || null,
    saveGlSession: (next) => {
      session.current = next ? { ...(session.current || {}), ...next } : null;
    },
    clearGlSession: () => {
      session.current = null;
    },
    apiGL: vi.fn(async (path) => {
      const url = String(path || '');
      if (url.includes('/auth/login')) {
        return {
          authToken: 'jeton-eleve',
          auth: { userType: 'gl_player', userId: 7, displayName: 'lea30753' },
        };
      }
      if (url.includes('/auth/config')) {
        return { title: 'Gnomes & Licornes', modules: { introEnabled: false } };
      }
      return {};
    }),
    apiGLAvecJeton: vi.fn(async () => ({})),
  };
});

vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  setGlSocketIoAllowWebsocket: () => {},
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
  subscribeGlClass: () => () => {},
  resubscribeGlGame: () => {},
  isGlGameSubscriptionRefused: () => false,
  resetGlSocketClientForTests: () => {},
  glSocketClientOpenCount: () => 0,
}));

vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: () => <div data-testid="sonde-plateau" />,
}));
vi.mock('../../src/gl/components/GLSeuilView.jsx', () => ({
  GLSeuilView: () => <div data-testid="sonde-sac" />,
}));

import { AppGL } from '../../src/gl/AppGL.jsx';
import {
  GLShellLoadBoundary,
  GL_SHELL_LOAD_FAILED_MESSAGE,
} from '../../src/gl/components/app/GLShellLoadBoundary.jsx';
import { lazyScreen } from '../../src/shared/lazyScreen.jsx';
import { REPRISES_DU_MORCEAU } from '../../src/shared/importerAvecReprise.js';

/** Premier essai et reprises automatiques (`importerAvecReprise`) : le message vient après. */
const ESSAIS_SEULS = 1 + REPRISES_DU_MORCEAU;

describe('AppGL — écran de connexion allégé', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('gl_intro_seen_v1', '1');
    session.current = null;
  });
  afterEach(() => cleanup());

  test('sans session : le formulaire de connexion, sans la barre du jeu', async () => {
    render(<AppGL />);
    expect(await screen.findByRole('button', { name: 'Franchir le miroir' })).toBeInTheDocument();
    // Le shell connecté pose `#gl-main-content` : il n'est pas monté.
    expect(document.getElementById('gl-main-content')).toBeNull();
  });

  test('la connexion ouvre le jeu (chargé à la demande)', async () => {
    render(<AppGL />);
    fireEvent.change(await screen.findByLabelText('Ton pseudo'), {
      target: { value: 'lea30753' },
    });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'secret-test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Franchir le miroir' }));
    await waitFor(() => expect(document.getElementById('gl-main-content')).not.toBeNull(), {
      timeout: 5000,
    });
    expect(screen.queryByRole('button', { name: 'Franchir le miroir' })).toBeNull();
  });

  test('« J’ai le code de la classe » ouvre l’entrée d’une tablette d’équipe', async () => {
    render(<AppGL />);
    fireEvent.click(await screen.findByRole('button', { name: 'J’ai le code de la classe' }));
    expect(await screen.findByTestId('gl-class-link', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('GLShellLoadBoundary — un morceau qui ne se télécharge pas', () => {
  afterEach(() => {
    cleanup();
    delete window.navigator.onLine;
  });

  test('un échec passager ne montre rien : le jeu s’ouvre à la reprise', async () => {
    let essais = 0;
    const Morceau = lazyScreen(
      () => {
        essais += 1;
        return essais === 1
          ? Promise.reject(new Error('Failed to fetch dynamically imported module'))
          : Promise.resolve({ default: () => <p>Le jeu est ouvert</p> });
      },
      { pauses: [1, 1] },
    );
    render(
      <GLShellLoadBoundary>
        <Suspense fallback={null}>
          <Morceau />
        </Suspense>
      </GLShellLoadBoundary>,
    );
    expect(await screen.findByText('Le jeu est ouvert')).toBeInTheDocument();
    expect(screen.queryByText(GL_SHELL_LOAD_FAILED_MESSAGE)).toBeNull();
    expect(essais).toBe(2);
  });

  test('affiche le message et « Réessayer », qui relance le téléchargement', async () => {
    let essais = 0;
    const Morceau = lazyScreen(
      () => {
        essais += 1;
        if (essais <= ESSAIS_SEULS)
          return Promise.reject(new Error('Failed to fetch dynamically imported module'));
        return Promise.resolve({ default: () => <p>Le jeu est ouvert</p> });
      },
      { pauses: [1, 1] },
    );
    const erreurConsole = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <GLShellLoadBoundary>
        <Suspense fallback={<div role="status" aria-label="Chargement" />}>
          <Morceau />
        </Suspense>
      </GLShellLoadBoundary>,
    );
    expect(await screen.findByText(GL_SHELL_LOAD_FAILED_MESSAGE)).toBeInTheDocument();
    expect(GL_SHELL_LOAD_FAILED_MESSAGE).toBe(
      'Le jeu n’a pas pu s’ouvrir. Vérifiez le réseau, puis touchez « Réessayer ».',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Le jeu est ouvert')).toBeInTheDocument();
    expect(essais).toBe(ESSAIS_SEULS + 1);
    erreurConsole.mockRestore();
  });

  test('le retour du réseau relance seul le téléchargement', async () => {
    // Hors ligne, pas de reprise : le message vient au premier échec.
    let enLigne = false;
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => enLigne });
    let essais = 0;
    const Morceau = lazyScreen(() => {
      essais += 1;
      if (essais === 1) return Promise.reject(new Error('réseau coupé'));
      return Promise.resolve({ default: () => <p>Revenu</p> });
    });
    const erreurConsole = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <GLShellLoadBoundary>
        <Suspense fallback={null}>
          <Morceau />
        </Suspense>
      </GLShellLoadBoundary>,
    );
    await screen.findByText(GL_SHELL_LOAD_FAILED_MESSAGE);
    expect(essais).toBe(1);
    enLigne = true;
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(screen.getByText('Revenu')).toBeInTheDocument());
    erreurConsole.mockRestore();
  });

  test('une autre erreur remonte telle quelle', () => {
    const Casse = () => {
      throw new Error('bogue');
    };
    const erreurConsole = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(
        <GLShellLoadBoundary>
          <Casse />
        </GLShellLoadBoundary>,
      ),
    ).toThrow('bogue');
    erreurConsole.mockRestore();
  });
});
