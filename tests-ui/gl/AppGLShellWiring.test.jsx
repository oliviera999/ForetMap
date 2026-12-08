import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';

/**
 * Montage réel d'`AppGL` (lot compte-1, avant toute retouche de la barre) : la branche d'un
 * compte d'élève doit monter sans lever, poser sa barre du haut et ses commandes. Patron :
 * `tests-ui/AppShellWiring.test.jsx` (CLAUDE.md : « Refactorer un composant racine → poser
 * d'abord un test de montage »). Seuls le transport, le temps réel et les grosses vues sont
 * simulés ; la barre, le dock d'aide et la cloche restent réels.
 */

const session = vi.hoisted(() => ({ current: null }));
// Modules du compte : ceux du dépôt allumés (aide, notifications, sac, table de jeu).
const MODULES = vi.hoisted(() => ({
  notificationsEnabled: true,
  helpEnabled: true,
  journalEnabled: true,
  loreCarnetEnabled: true,
  loreGlossaryEnabled: true,
  introEnabled: true,
  voyageurEnabled: true,
  tableDeJeuEnabled: true,
}));
const routes = vi.hoisted(() => ({ overrides: {} }));

vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    getGlSession: () => session.current,
    getGlToken: () => session.current?.token || null,
    saveGlSession: (next) => {
      session.current = next;
    },
    clearGlSession: () => {
      session.current = null;
    },
    apiGL: vi.fn(async (path) => {
      const url = String(path || '');
      for (const [motif, valeur] of Object.entries(routes.overrides)) {
        if (url.includes(motif)) return typeof valeur === 'function' ? valeur(url) : valeur;
      }
      if (url.includes('/auth/config')) {
        return { title: 'Gnomes & Licornes', modules: MODULES, guestModeEnabled: false };
      }
      if (url.includes('/help')) return { entries: {} };
      if (url.includes('/narrator')) return { enabled: false };
      return {};
    }),
    apiGLAvecJeton: vi.fn(async () => ({})),
  };
});

vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  setGlSocketIoAllowWebsocket: () => {},
  acquireGlSocket: () => null,
  subscribeGlGame: () => () => {},
  subscribeGlClass: () => () => {},
  resubscribeGlGame: () => {},
  isGlGameSubscriptionRefused: () => false,
  resetGlSocketClientForTests: () => {},
  glSocketClientOpenCount: () => 0,
}));

// Grosses vues d'onglet : des sondes. La barre et les commandes sont l'objet du test.
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: () => <div data-testid="sonde-plateau" />,
}));
vi.mock('../../src/gl/components/GLSeuilView.jsx', () => ({
  GLSeuilView: () => <div data-testid="sonde-sac" />,
}));
vi.mock('../../src/gl/components/tenir/GLTenirEcranEquipe.jsx', () => ({
  GLTenirEcranEquipe: () => <div data-testid="sonde-ecran-equipe" />,
}));

import { AppGL } from '../../src/gl/AppGL.jsx';

const ELEVE = {
  token: 'jeton-eleve',
  auth: {
    userType: 'gl_player',
    userId: 7,
    displayName: 'lea30753',
    roleSlug: 'gl_player',
  },
};

function vueTelephone(largeur) {
  window.matchMedia = (query) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    const min = /min-width:\s*(\d+)px/.exec(query);
    let matches = false;
    if (max) matches = largeur <= Number(max[1]);
    if (min) matches = largeur >= Number(min[1]);
    return {
      matches,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    };
  };
}

describe('AppGL — montage du compte d’un élève (barre et commandes)', () => {
  const matchMediaAvant = window.matchMedia;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // Intro déjà vue, onglet « Le chemin » mémorisé.
    localStorage.setItem('gl_intro_seen_v1', '1');
    session.current = ELEVE;
    routes.overrides = {};
  });
  afterEach(() => {
    cleanup();
    window.matchMedia = matchMediaAvant;
  });

  test('tablette : la barre du haut porte ses onglets et le compte, sans lever', async () => {
    vueTelephone(1280);
    render(<AppGL />);
    const barre = await screen.findByRole('banner');
    expect(barre).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(barre).getByRole('tablist', { name: 'Navigation Gnomes et Licornes' }),
      ).toBeInTheDocument(),
    );
    expect(within(barre).getByText('lea30753')).toBeInTheDocument();
  });

  test('« Comprendre le jeu » est rendu une fois', async () => {
    vueTelephone(1280);
    render(<AppGL />);
    await screen.findByRole('banner');
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Comprendre le jeu' })).toHaveLength(1),
    );
  });

  test('la cloche des notifications est rendue une fois', async () => {
    vueTelephone(1280);
    render(<AppGL />);
    await screen.findByRole('banner');
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Notifications/ })).toHaveLength(1),
    );
  });
});
