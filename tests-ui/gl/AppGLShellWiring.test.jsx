import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

/**
 * Montage réel d'`AppGL` (posé par le lot compte-1 avant toute retouche de la barre) : la branche
 * d'un compte d'élève doit monter sans lever, poser sa barre du haut et ses commandes. Depuis
 * `DEC-111` : « Comprendre le jeu » et la cloche sont dans la barre du haut de l'élève (aucun
 * bouton flottant), et la barre du bas d'un téléphone porte ses cinq onglets, sans « Plus ». Patron :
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
  playerJournalEnabled: true,
  tableDeJeuEnabled: true,
}));
const routes = vi.hoisted(() => ({ overrides: {} }));

vi.mock('../../src/gl/services/apiGL.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    getGlSession: () => session.current,
    getGlToken: () => session.current?.token || null,
    // Comme la vraie : ce qui n'est pas donné est gardé.
    saveGlSession: (next) => {
      session.current = { ...session.current, ...next };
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
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
  subscribeGlClass: () => () => {},
  resubscribeGlGame: () => {},
  isGlGameSubscriptionRefused: () => false,
  resetGlSocketClientForTests: () => {},
  glSocketClientOpenCount: () => 0,
}));

const reportUsage = vi.hoisted(() => vi.fn());
vi.mock('../../src/shared/usage/reportUsage.js', async (importOriginal) => ({
  ...(await importOriginal()),
  reportUsage: (...args) => reportUsage(...args),
}));

// Grosses vues d'onglet : des sondes. La barre et les commandes sont l'objet du test.
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: ({ glossaryLinkItems = [] }) => (
    <div data-testid="sonde-plateau">{glossaryLinkItems.map((t) => t.glossary_code).join(' ')}</div>
  ),
}));
vi.mock('../../src/gl/components/GLSeuilView.jsx', () => ({
  GLSeuilView: ({ endroit }) => <div data-testid="sonde-sac" data-endroit={endroit || ''} />,
}));
vi.mock('../../src/gl/components/tenir/GLTenirEcranEquipe.jsx', () => ({
  GLTenirEcranEquipe: () => <div data-testid="sonde-ecran-equipe" />,
}));

import { AppGL } from '../../src/gl/AppGL.jsx';
import { GL_ATTENTE_ONGLET_MS } from '../../src/gl/utils/glAppShellHelpers.js';
import { noterPartieOuverte } from '../../src/gl/utils/glPartieOuverte.js';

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
      expect(within(barre).getByRole('tablist', { name: 'Navigation du jeu' })).toBeInTheDocument(),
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

  test('un avis de la cloche ouvre « Mon sac » à ses badges ; écran fermé : pas de bouton', async () => {
    vueTelephone(1280);
    const avis = (id, cible) => ({
      id: String(id),
      kind: 'badge',
      title: `Avis ${id}`,
      body: '',
      cible,
      read: false,
      created_at: '2026-12-30T10:00:00Z',
    });
    // Le forum est éteint pour ce compte (`MODULES`).
    routes.overrides['/api/gl/notifications'] = {
      items: [avis(2, 'seuil#badges'), avis(1, 'forum')],
    };
    render(<AppGL />);
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications (2 non lues)' }));
    const panneau = screen.getByRole('dialog', { name: 'Centre de notifications' });
    expect(within(panneau).getAllByRole('button', { name: /^Ouvrir/ })).toHaveLength(1);
    fireEvent.click(within(panneau).getByRole('button', { name: 'Ouvrir « Mon sac »' }));
    expect(await screen.findByTestId('sonde-sac')).toHaveAttribute('data-endroit', 'badges');
    expect(screen.queryByRole('dialog', { name: 'Centre de notifications' })).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Notifications (1 non lues)' }),
    ).toBeInTheDocument();
  });

  test('élève : « Comprendre le jeu » et la cloche dans la barre du haut, aucun flottant', async () => {
    vueTelephone(1280);
    const { container } = render(<AppGL />);
    const barre = await screen.findByRole('banner');
    await waitFor(() =>
      expect(within(barre).getByRole('button', { name: 'Comprendre le jeu' })).toBeInTheDocument(),
    );
    expect(within(barre).getByRole('button', { name: /^Notifications/ })).toBeInTheDocument();
    const commandes = within(barre).getByTestId('gl-topbar-actions');
    // Ordre : « Comprendre le jeu », puis la cloche, tout à droite.
    const boutons = within(commandes).getAllByRole('button');
    expect(boutons[0]).toHaveAccessibleName('Comprendre le jeu');
    expect(boutons[boutons.length - 1]).toHaveAccessibleName(/^Notifications/);
    expect(container.querySelector('.fm-floating-dock')).toBeNull();
  });

  test('téléphone (390 px) : cinq onglets en bas, sans « Plus » ni feuille « Navigation »', async () => {
    vueTelephone(390);
    const { container } = render(<AppGL />);
    const nav = await screen.findByRole('tablist', { name: 'Navigation principale' });
    await waitFor(() =>
      expect(
        within(nav)
          .getAllByRole('tab')
          .map((t) => t.textContent),
      ).toEqual(['Mon sac', 'Le chemin', 'Le carnet', 'La nature', 'La caravane']),
    );
    expect(screen.queryByRole('button', { name: /Plus d'onglets/ })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
    const barre = screen.getByRole('banner');
    expect(within(barre).getByRole('button', { name: 'Comprendre le jeu' })).toBeInTheDocument();
    expect(container.querySelector('.fm-floating-dock')).toBeNull();
  });

  test.each([
    [768, true],
    [844, true],
    [899, true],
    [900, false],
  ])(
    'élève à %i px : onglets en bas = %s (la barre du haut n’a pas leur place)',
    async (l, bas) => {
      vueTelephone(l);
      render(<AppGL />);
      const barre = await screen.findByRole('banner');
      await waitFor(() =>
        expect(
          screen.getByRole('tablist', {
            name: bas ? 'Navigation principale' : 'Navigation du jeu',
          }),
        ).toBeInTheDocument(),
      );
      expect(within(barre).queryByRole('tablist') === null).toBe(bas);
      expect(within(barre).getByRole('button', { name: /^Notifications/ })).toBeInTheDocument();
      expect(within(barre).getByText('lea30753')).toBeInTheDocument();
    },
  );

  test('prof à 768 px : ses onglets restent en haut', async () => {
    session.current = {
      token: 'jeton-mj',
      auth: { userType: 'gl_admin', userId: 3, displayName: 'Prof Test', roleSlug: 'gl_mj' },
    };
    vueTelephone(768);
    render(<AppGL />);
    const barre = await screen.findByRole('banner');
    await waitFor(() => expect(within(barre).getByRole('tablist')).toBeInTheDocument());
    expect(screen.queryByRole('tablist', { name: 'Navigation principale' })).toBeNull();
  });

  describe('rechargement sur « Le Marché »', () => {
    let repondre;
    const auMarche = () => {
      localStorage.setItem('gl_active_tab', 'market');
      vueTelephone(390);
      routes.overrides = {
        '/auth/config': {
          title: 'Gnomes & Licornes',
          modules: { ...MODULES, marketEnabled: true },
          guestModeEnabled: false,
        },
        '/gameplay-settings': () =>
          new Promise((resolve) => {
            repondre = resolve;
          }),
      };
      render(<AppGL />);
    };

    test('les réglages tardent : on attend, puis l’onglet est gardé', async () => {
      auMarche();
      expect(await screen.findByRole('status', { name: 'Chargement' })).toBeInTheDocument();
      expect(localStorage.getItem('gl_active_tab')).toBe('market');
      await act(async () => repondre({ settings: { vitalityEnabled: true } }));
      await waitFor(() => expect(screen.queryByRole('status', { name: 'Chargement' })).toBeNull());
      expect(localStorage.getItem('gl_active_tab')).toBe('market');
    });

    test('les réglages ferment le Marché : repli sur un onglet qui existe', async () => {
      auMarche();
      await screen.findByRole('status', { name: 'Chargement' });
      await act(async () => repondre({ settings: { vitalityEnabled: false } }));
      await waitFor(() => expect(localStorage.getItem('gl_active_tab')).not.toBe('market'));
      await waitFor(() => expect(screen.queryByRole('status', { name: 'Chargement' })).toBeNull());
    });

    test('les réglages n’arrivent jamais : repli après l’attente, pas d’écran sans fin', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        auMarche();
        await screen.findByRole('status', { name: 'Chargement' });
        await act(async () => vi.advanceTimersByTimeAsync(GL_ATTENTE_ONGLET_MS + 50));
        expect(localStorage.getItem('gl_active_tab')).not.toBe('market');
        await waitFor(() =>
          expect(screen.queryByRole('status', { name: 'Chargement' })).toBeNull(),
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  test('staff : ses commandes restent dans l’empilement flottant', async () => {
    session.current = {
      token: 'jeton-mj',
      auth: { userType: 'gl_admin', userId: 3, displayName: 'Prof Test', roleSlug: 'gl_mj' },
    };
    vueTelephone(1280);
    const { container } = render(<AppGL />);
    await screen.findByRole('banner');
    await waitFor(() => expect(container.querySelector('.fm-floating-dock')).not.toBeNull());
    const dock = container.querySelector('.fm-floating-dock');
    expect(within(dock).getByRole('button', { name: 'Comprendre le jeu' })).toBeInTheDocument();
    expect(screen.queryByTestId('gl-topbar-actions')).toBeNull();
  });

  test('mots soulignés : ceux de la 6e pour un élève, tous pour le prof', async () => {
    routes.overrides = {
      '/api/gl/glossary?': {
        items: [
          { glossary_code: 'GL_BASE', terme: 'biome', niveau: 'base' },
          { glossary_code: 'GL_PLUS', terme: 'stomate', niveau: 'approfondissement' },
          { glossary_code: 'GL_AVANCE', terme: 'minéralisation', niveau: 'avance' },
        ],
      },
    };
    vueTelephone(1280);
    localStorage.setItem('gl_active_tab', 'maps');
    const eleve = render(<AppGL />);
    await waitFor(() => expect(screen.getByTestId('sonde-plateau')).toHaveTextContent('GL_BASE'));
    expect(screen.getByTestId('sonde-plateau')).toHaveTextContent(/^GL_BASE$/);
    eleve.unmount();

    session.current = {
      token: 'jeton-mj-mots',
      auth: { userType: 'gl_admin', userId: 3, displayName: 'Prof Test', roleSlug: 'gl_mj' },
    };
    // « Le chemin » du prof ne montre le plateau que d'une partie ouverte.
    routes.overrides['/api/gl/games/7'] = { game: { id: 7, status: 'live' }, teams: [] };
    noterPartieOuverte('gl_admin:3', 7);
    render(<AppGL />);
    await waitFor(() =>
      expect(screen.getByTestId('sonde-plateau')).toHaveTextContent('GL_BASE GL_PLUS GL_AVANCE'),
    );
  });

  describe('invitation à installer le jeu', () => {
    /** Le navigateur propose l'installation avant même que le jeu soit chargé. */
    function proposerInstallation() {
      const evenement = new Event('beforeinstallprompt');
      evenement.prompt = vi.fn(async () => {});
      evenement.userChoice = Promise.resolve({ outcome: 'dismissed' });
      act(() => {
        window.dispatchEvent(evenement);
      });
      return evenement;
    }
    const avecPartie = (status) => ({
      '/auth/me': { auth: ELEVE.auth, profile: { activeGameId: status ? 5 : null } },
      '/games/5': { game: { id: 5, status }, teams: [] },
    });

    test('sans partie : montrée, et refermée pour de bon', async () => {
      vueTelephone(1280);
      routes.overrides = avecPartie(null);
      const { unmount } = render(<AppGL />);
      proposerInstallation();
      const invitation = await screen.findByTestId('gl-install-invite');
      fireEvent.click(within(invitation).getByRole('button', { name: 'Masquer' }));
      expect(screen.queryByTestId('gl-install-invite')).toBeNull();
      unmount();
      render(<AppGL />);
      proposerInstallation();
      await screen.findByRole('banner');
      expect(screen.queryByTestId('gl-install-invite')).toBeNull();
    });

    test.each([
      ['partie en cours', '/', () => ELEVE, 'live'],
      ['adresse de la borne', '/?kiosque=1', () => ELEVE, null],
      ['adresse de la démo', '/?demo=parents', () => ELEVE, null],
      [
        'visite sans compte',
        '/',
        () => ({ token: 'v', auth: { userType: 'gl_guest', userId: 'guest-1' } }),
        null,
      ],
    ])('%s : jamais', async (_cas, adresse, sessionDe, status) => {
      window.history.replaceState(null, '', adresse);
      session.current = sessionDe();
      vueTelephone(1280);
      routes.overrides = avecPartie(status);
      render(<AppGL />);
      proposerInstallation();
      await screen.findByRole('banner');
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(screen.queryByTestId('gl-install-invite')).toBeNull();
      window.history.replaceState(null, '', '/');
    });
  });

  test('tutoriel d’Olu : un compte neuf est accueilli, sous la mémoire de son compte', async () => {
    vueTelephone(1280);
    render(<AppGL />);
    expect(await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 3000 })).toBeTruthy();
    const vus = JSON.parse(localStorage.getItem('gl_discovery_seen_v1:gl_player:7') || '{}');
    expect(vus.welcome).toBe(true);
  });

  test('tutoriel d’Olu : jamais sur une tablette d’équipe (session d’appareil)', async () => {
    session.current = {
      token: 'jeton-tablette',
      auth: {
        userType: 'gl_guest',
        displayName: 'Les Racines',
        teamName: 'Les Racines',
        teamSession: { teamId: 2, gameId: 5 },
      },
    };
    vueTelephone(1280);
    const { container } = render(<AppGL />);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="gl-team-session"]')).not.toBeNull(),
    );
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(screen.queryByText('Salut, moi c’est OLU')).toBeNull();
    expect(container.ownerDocument.querySelector('.discovery-tour')).toBeNull();
  });
});

describe('AppGL — visite sans compte', () => {
  const matchMediaAvant = window.matchMedia;
  const VISITEUR = {
    token: 'jeton-visite',
    auth: { userType: 'gl_guest', userId: 'guest-1', permissions: ['gl.read'] },
  };
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('gl_intro_seen_v1', '1');
    session.current = VISITEUR;
    routes.overrides = {};
    reportUsage.mockClear();
  });
  afterEach(() => {
    cleanup();
    window.matchMedia = matchMediaAvant;
    window.history.replaceState(null, '', '/');
  });

  test('un titre de niveau 1, un repère de navigation, une seule visite comptée (D11, D14)', async () => {
    vueTelephone(390);
    render(<AppGL />);
    const repere = await screen.findByRole('navigation', { name: 'Navigation du jeu' });
    expect(within(repere).getAllByRole('tab')).toHaveLength(3);
    fireEvent.click(within(repere).getByRole('tab', { name: /Découverte/ }));
    expect(await screen.findByTestId('gl-guest-demo-board')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    fireEvent.click(within(repere).getByRole('tab', { name: /Le monde/ }));
    await waitFor(() => expect(screen.queryByTestId('gl-guest-demo-board')).toBeNull());
    expect(reportUsage.mock.calls).toEqual([['gl', 'guest_open', 'decouverte']]);
  });

  test.each([
    ['un compte', () => ELEVE],
    [
      'une tablette d’équipe',
      () => ({
        token: 'jeton-equipe',
        auth: { ...VISITEUR.auth, teamSession: { id: 3, gameId: 1, teamId: 2 } },
      }),
    ],
  ])('%s garde ses compteurs d’ouverture et d’onglet', async (_qui, sessionDe) => {
    session.current = sessionDe();
    vueTelephone(1100);
    render(<AppGL />);
    await waitFor(() => expect(reportUsage).toHaveBeenCalled());
    const evenements = reportUsage.mock.calls.map(([, evenement]) => evenement);
    expect(evenements).toContain('open');
    expect(evenements).toContain('tab_open');
    expect(evenements).not.toContain('guest_open');
  });
});
