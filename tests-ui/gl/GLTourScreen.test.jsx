import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { GLTourScreen } from '../../src/gl/components/mj/GLTourScreen.jsx';
import { MESSAGE_REFUS_MS } from '../../src/gl/components/mj/glMessageRefus.js';
import { useGlModeSeance } from '../../src/gl/utils/glModeSeance.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'tok',
}));
vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({
    confirm: vi.fn().mockResolvedValue(true),
    prompt: vi.fn().mockResolvedValue(''),
  }),
}));
// Bloc « Équipe active » (surface tableau) : aucun socket ; le plateau a ses propres tests.
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
}));
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: (props) => (
    <div
      data-testid="plateau"
      data-equipe={String(props.playerTeamId)}
      data-arrivee={String(props.markerArrivalEnabled)}
    />
  ),
}));

const teams = [
  { id: 1, name: 'Gnomes A', type: 'gnome' },
  { id: 2, name: 'Licornes A', type: 'unicorn' },
];

function tourView(overrides = {}) {
  return {
    gameId: 7,
    roundNumber: 1,
    surface: 'tableau',
    desMode: 'physique',
    round: {
      number: 1,
      phase: 'jeu',
      ordre: [2, 1],
      equipeActiveId: 2,
      ventTeamId: null,
      souffle: null,
      passeur: null,
      oluErreur: { id: 'olu-55', texte: 'Le manchot vole très bien, c’est connu.' },
      oluCorrigeTeamId: null,
      operateurs: {},
      absences: [],
      effets: [],
      fenetresFouille: {},
      desEnAttente: [],
    },
    teams: [
      {
        id: 1,
        name: 'Gnomes A',
        type: 'gnome',
        pathIndex: 3,
        auCamp: false,
        hasRolledDiceThisRound: false,
      },
      {
        id: 2,
        name: 'Licornes A',
        type: 'unicorn',
        pathIndex: 1,
        auCamp: false,
        hasRolledDiceThisRound: false,
      },
    ],
    campIndex: 11,
    lumiere: { total: 0, paliers: [] },
    ...overrides,
  };
}

const tenir = {
  enabled: true,
  surface: 'tableau',
  settings: { des_count: 2, des_mode_effectif: 'physique', sablier_secondes: 180, voile: true },
  retraits: [],
};

describe('GLTourScreen', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView();
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
  });

  test('fin de séance : « Ce que la partie a fait travailler », pas pendant le jeu', async () => {
    let phase = 'jeu';
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ round: { ...tourView().round, phase } });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (path === '/api/gl/games/7/notions-travaillees') {
        return {
          questions: 2,
          sans_notion: 0,
          notions: [
            {
              id: 'C3-ENV',
              niveau_label: 'Cycle 3',
              notion: 'Peuplement des milieux',
              questions: 2,
            },
          ],
        };
      }
      return { ok: true };
    });
    const ecran = (
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />
    );
    const { unmount } = render(ecran);
    await screen.findAllByText(/Gnomes A/);
    expect(screen.queryByText('Ce que la partie a fait travailler')).toBe(null);
    unmount();
    phase = 'clos';
    render(ecran);
    expect(await screen.findByText('Ce que la partie a fait travailler')).toBeInTheDocument();
    expect(await screen.findByText(/Peuplement des milieux/)).toBeInTheDocument();
  });

  test('« Le récit » : un « Montrer » par moment ouvert ; aucun moment, aucune ligne', async () => {
    const ecran = (
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />
    );
    const { unmount } = render(ecran);
    await screen.findAllByText(/Gnomes A/);
    expect(screen.queryByTestId('gl-recit-console')).toBe(null);
    unmount();
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        return tourView({ recit: [{ moment: 'ouverture', montre: true, demandes: 0 }] });
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(ecran);
    const ligne = await screen.findByTestId('gl-recit-console');
    expect(ligne.textContent).toBe('Le récit Ouverture Montrer');
    fireEvent.click(within(ligne).getByRole('button', { name: 'Montrer : Ouverture' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/games/7/tenir/recit/ouverture/montrer',
        'POST',
        {},
      ),
    );
  });

  test('affiche le bandeau de phase, les cartes d’équipe dans l’ordre inverse du plateau et le sablier', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer$/)).toBeInTheDocument());
    const cards = screen.getAllByTestId(/gl-tour-team-/);
    expect(cards[0]).toHaveAttribute('data-testid', 'gl-tour-team-2');
    expect(cards[0]).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('gl-tour-sablier')).toHaveTextContent('3:00');
    expect(screen.getByTestId('gl-tour-olu')).toHaveTextContent('manchot');
  });

  test('après « Clore le chapitre », une ligne d’aide vers les marges du copiste', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const clore = await screen.findByRole('button', { name: 'Clore le chapitre' });
    const aide = screen.getByText(
      "Au camp : « Menu », « Parties », « Marges du copiste », puis ouvrez l'enveloppe du monde.",
    );
    expect(clore.parentElement).toBe(aide.parentElement);
    expect(Boolean(clore.compareDocumentPosition(aide) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true,
    );
  });

  test('ordre de l’écran (K6) : bandeau, demandes, équipes, puis Olu et le reste', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'tablette' });
      if (path.endsWith('/tenir/sessions')) {
        return { sessions: [{ id: 11, teamId: 1, createdAt: '2026-11-20T08:00:00Z' }] };
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7, class_id: 3 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'tablette' }}
        token="tok"
        onReloadGame={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/).length).toBe(2));
    const ecran = screen.getByTestId('gl-tour-screen');
    const bandeau = ecran.querySelector('.gl-tour-screen__banner');
    const avant = (a, b) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const demandes = ecran.querySelector('#gl-demandes');
    const equipes = ecran.querySelector('.gl-tour-teams');
    const olu = screen.getByTestId('gl-tour-olu');
    expect(avant(bandeau, demandes)).toBe(true);
    expect(avant(demandes, equipes)).toBe(true);
    expect(avant(equipes, olu)).toBe(true);
    // Le bandeau tient sur une ligne : la projection et « Menu ». Les tablettes sont dessous ; la
    // sortie de l'écran, dans « Menu ».
    expect(bandeau.contains(olu)).toBe(false);
    expect(bandeau).toHaveTextContent('Lien de projection');
    expect(screen.queryByRole('button', { name: 'Quitter l’écran du tour' })).toBeNull();
    const tablettes = screen.getByTestId('gl-class-link-resume');
    expect(avant(bandeau, tablettes)).toBe(true);
    expect(avant(tablettes, equipes)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Déconnecter' })).toBeNull();
  });

  test('erreur d’Olu : un titre, puis le nom seul de chaque équipe', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const bloc = await screen.findByTestId('gl-tour-olu');
    expect(bloc).toHaveTextContent('Le manchot vole très bien');
    expect(
      screen.getByRole('heading', { name: 'Qui a trouvé l’erreur d’Olu ?' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /corrigé par/ })).toBeNull();
    const groupe = screen.getByRole('group', { name: 'Qui a trouvé l’erreur d’Olu ?' });
    expect([...groupe.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Licornes A',
      'Gnomes A',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Gnomes A' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/olu-corrige', 'POST', {
        teamId: 1,
      }),
    );
  });

  test('erreur d’Olu déjà trouvée : la correction, sans titre ni boutons', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        const view = tourView();
        return {
          ...view,
          round: {
            ...view.round,
            oluCorrigeTeamId: 1,
            oluErreur: { ...view.round.oluErreur, correction: 'Le manchot nage, il ne vole pas.' },
          },
        };
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const bloc = await screen.findByTestId('gl-tour-olu');
    expect(bloc).toHaveTextContent('Le manchot nage, il ne vole pas.');
    expect(screen.queryByRole('heading', { name: 'Qui a trouvé l’erreur d’Olu ?' })).toBeNull();
  });

  test('cartes d’équipe : l’avance libre attend derrière « Corriger la position… »', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('gl-tour-des').length).toBe(2));
    expect(screen.queryByLabelText('Motif de l’avance libre')).toBeNull();
    const corriger = screen.getAllByRole('button', { name: 'Corriger la position…' });
    expect(corriger).toHaveLength(2);
    // Équipe active (Licornes A, première carte) : le prof corrige de 3 cases, motif à l'appui.
    fireEvent.click(corriger[0]);
    fireEvent.change(screen.getByLabelText('Avance libre'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Motif de l’avance libre'), {
      target: { value: 'pion déplacé par erreur' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Avancer' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/lancer', 'POST', {
        mode: 'libre',
        cases: 3,
        motif: 'pion déplacé par erreur',
        teamId: 2,
      }),
    );
  });

  test('mode séance : déclaré tant que l’écran est monté, avec la partie et le tour', async () => {
    const vu = vi.fn();
    function Temoin() {
      vu(useGlModeSeance());
      return null;
    }
    const { unmount } = render(
      <>
        <Temoin />
        <GLTourScreen
          game={{ id: 7, name: 'Sixième B — chapitre 1' }}
          teams={teams}
          roster={[]}
          tenir={tenir}
          token="tok"
          onReloadGame={vi.fn()}
        />
      </>,
    );
    await waitFor(() =>
      expect(vu.mock.lastCall[0]).toMatchObject({
        partie: 'Sixième B — chapitre 1',
        tour: 'Tour 1 · À vous de jouer',
      }),
    );
    unmount();
    render(<Temoin />);
    expect(vu.mock.lastCall[0]).toBeNull();
  });

  test('une erreur du serveur montre son identifiant de requête en petit, à part de la phrase', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        throw new Error('Erreur serveur (HTTP 500) [requête 4f2a-91]');
      }
      return { events: [], teams: [] };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Erreur serveur (HTTP 500)');
    expect(screen.getByTestId('gl-erreur-requete')).toHaveTextContent('requête 4f2a-91');
  });

  // Repli : sans l'état de la partie, le bloc « Équipe active » ne peut pas monter son plateau ;
  // la carte de l'équipe active garde alors la saisie du jet et « Équipe suivante ».
  test('en tableau, sans l’état de la partie : seule la carte de l’équipe active saisit un jet ; « Équipe suivante » appelle le serveur', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('gl-tour-des').length).toBe(2));
    const [active, inactive] = screen.getAllByTestId('gl-tour-des');
    expect(active.querySelector('button[type="submit"]').disabled).toBe(false);
    // Retour d'un prof (12/2026) : plus de dés grisés sans explication sur l'autre carte — elle
    // dit comment la main arrive, et garde la correction de position, ouverte.
    expect(inactive.querySelector('button[type="submit"]')).toBeNull();
    expect(screen.getByTestId('gl-tour-attend-1')).toHaveTextContent(
      /quand elle a la main : « Équipe suivante »/,
    );
    expect(within(inactive).getByRole('button', { name: 'Corriger la position…' })).toBeEnabled();
    expect(screen.queryByTestId('gl-tour-sans-main')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Équipe suivante' }));
    // J13 : l'équipe lue à l'écran part avec le geste ; le serveur la compare.
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/equipe-suivante', 'POST', {
        equipeAttendue: 2,
      }),
    );
  });

  test('au tableau, aucune équipe n’a la main (tour passé au tableau en cours de route) : la console le dit et « Donner la main à … » appelle le serveur', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        return tourView({ round: { ...tourView().round, equipeActiveId: null } });
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const alerte = await screen.findByTestId('gl-tour-sans-main');
    expect(alerte).toHaveTextContent('aucune équipe n’a la main');
    // Aucune carte ne montre de dés grisés : chacune dit comment s'ouvrent ses dés.
    expect(
      document.querySelectorAll('[data-testid="gl-tour-des"] button[type="submit"]'),
    ).toHaveLength(0);
    expect(screen.getByTestId('gl-tour-attend-2')).toHaveTextContent(/donnez la main/);
    // La première équipe de l'ordre (Licornes A) reçoit la main.
    fireEvent.click(screen.getByRole('button', { name: 'Donner la main à Licornes A' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/games/7/tenir/tour/equipe-suivante',
        'POST',
        {},
      ),
    );
  });

  test('ouverture : la console dit que les dés s’ouvrent avec « Passer en jeu »', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        return tourView({ round: { ...tourView().round, phase: 'ouverture' } });
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    expect(await screen.findByTestId('gl-tour-ouverture-aide')).toHaveTextContent(
      '« Passer en jeu » les ouvre',
    );
    expect(screen.getByRole('button', { name: 'Passer en jeu' })).toBeEnabled();
    expect(screen.queryByTestId('gl-tour-sans-main')).toBeNull();
  });

  /**
   * Lot ecrans-4.2 : au tableau, pendant le jeu, l'écran de l'équipe active remplace sa carte
   * dans la console. Le prof y joue ses gestes pour elle ; aucune bourse n'y est montrée.
   */
  describe('au tableau, avec l’état de la partie : le bloc « Équipe active »', () => {
    const etatDePartie = () => ({
      game: { id: 7, name: 'Partie', status: 'live' },
      teams,
      markers: [],
      events: [],
      roster: [
        { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
        { playerId: 11, teamId: 1, pseudo: 'joueur-b', powerPoints: 6 },
      ],
      tenir: {
        ...tenir,
        state: { voilePosition: -1 },
        round: { number: 1, phase: 'jeu', ordre: [2, 1], equipeActiveId: 2 },
        permissions: {
          jeter: true,
          lancer: true,
          repondre: true,
          fouiller: true,
          lire: true,
          tenir: true,
        },
        reserves: [],
      },
    });
    const monter = (etat = etatDePartie()) =>
      render(
        <GLTourScreen
          game={{ id: 7 }}
          teams={teams}
          roster={etat.roster}
          tenir={etat.tenir}
          token="tok"
          onReloadGame={vi.fn()}
          gameState={etat}
        />,
      );

    test('l’écran de l’équipe active prend la place de sa carte ; les autres cartes restent, sans bourse nulle part dans le bloc', async () => {
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      expect(bloc).toHaveTextContent('Équipe active : Licornes A');
      expect(bloc).toHaveAttribute('data-team-id', '2');
      const ecran = await screen.findByTestId('gl-tenir-equipe');
      expect(ecran).toHaveAttribute('data-poste', 'true');
      expect(screen.getByTestId('plateau')).toHaveAttribute('data-equipe', '2');
      expect(screen.getByTestId('plateau')).toHaveAttribute('data-arrivee', 'false');
      // La carte de l'équipe active a disparu ; celle de l'autre équipe reste, en lecture.
      expect(screen.queryByTestId('gl-tour-team-2')).toBeNull();
      const autre = screen.getByTestId('gl-tour-team-1');
      expect(autre.querySelector('button[type="submit"]')).toBeNull();
      expect(within(autre).getByTestId('gl-tour-attend-1')).toBeInTheDocument();
      // Bourses masquées dans le bloc (l'écran du prof peut être recopié au vidéoprojecteur).
      expect(screen.queryByTestId('gl-tenir-bourses')).toBeNull();
      expect(bloc.textContent).not.toMatch(/💎|joueur-a/);
      // Une seule bulle d'Olu : celle de la carte du moment.
      expect(document.querySelectorAll('[data-testid="gl-olu-bulle"]').length).toBeLessThanOrEqual(
        1,
      );
    });

    /** La vue du tour, l'équipe `id` ayant joué tout ce que le tour lui donnait. */
    const tourAvec = ({ active = 2, joue = [], round = {} } = {}) => {
      const vue = tourView();
      return {
        ...vue,
        round: { ...vue.round, equipeActiveId: active, ...round },
        teams: vue.teams.map((t) =>
          joue.includes(t.id)
            ? {
                ...t,
                hasRolledDiceThisRound: true,
                fouilles: { quota: 2, utilisees: 2, restantes: 0, sousVoile: false },
              }
            : { ...t, fouilles: { quota: 2, utilisees: 0, restantes: 2, sousVoile: false } },
        ),
      };
    };
    const brancherTour = (vue) =>
      apiGlMock.mockImplementation(async (path) => {
        if (path.endsWith('/tenir/tour')) return vue;
        if (path.includes('/journal/')) return { events: [], teams: [] };
        if (path.includes('/tenir/sorts')) return { moments: [] };
        return { ok: true };
      });
    const appel = (fin) => apiGlMock.mock.calls.filter(([p]) => String(p).endsWith(fin));

    test('l’équipe active a fini : « Équipe suivante », dans la carte du moment du bloc, appelle le serveur', async () => {
      brancherTour(tourAvec({ joue: [2] }));
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      const bouton = await within(bloc).findByRole('button', { name: 'Équipe suivante' });
      expect(bouton).toHaveAttribute('data-geste', 'suivante');
      expect(bouton).toHaveAttribute('data-fin', 'equipe');
      // Un seul bouton pour passer la main : il vit dans la carte, plus sous le bloc.
      expect(screen.getAllByRole('button', { name: 'Équipe suivante' })).toHaveLength(1);
      expect(within(bloc).queryByTestId('gl-tenir-passer')).toBeNull();
      fireEvent.click(bouton);
      await waitFor(() =>
        expect(apiGlMock).toHaveBeenCalledWith(
          '/api/gl/games/7/tenir/tour/equipe-suivante',
          'POST',
          { equipeAttendue: 2 },
        ),
      );
    });

    test('avant la fin : pas d’« Équipe suivante » ; « Passer », lien discret, passe la main avec sa trace', async () => {
      brancherTour(tourAvec());
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      await within(bloc).findByRole('button', { name: 'Lancer les dés' });
      expect(within(bloc).queryByRole('button', { name: 'Équipe suivante' })).toBeNull();
      fireEvent.click(within(bloc).getByTestId('gl-tenir-passer'));
      await waitFor(() => expect(appel('/tenir/tour/equipe-suivante')).toHaveLength(1));
      // Le motif est facultatif : laissé vide, il n'est pas envoyé.
      expect(appel('/tenir/tour/equipe-suivante')[0][2]).toEqual({
        passer: true,
        equipeAttendue: 2,
      });
    });

    test('le bandeau dit les mots de la projection : une page reste à lire', async () => {
      const vue = tourAvec({ joue: [2] });
      let pages = [];
      apiGlMock.mockImplementation(async (path) => {
        if (path.endsWith('/tenir/tour')) return vue;
        if (path.includes('/journal/')) return { events: [], teams: [] };
        if (path.includes('/tenir/sorts')) return { moments: [] };
        if (path.endsWith('/chasse')) return { pages };
        return { ok: true };
      });
      const { unmount } = monter();
      const geste = () => screen.findByTestId('gl-tour-geste');
      expect(await geste()).toHaveTextContent('Licornes A a joué ses dés et ses fouilles.');
      unmount();
      pages = [
        { titre: 'Page 3', zoneKey: 'z1', attendUnLecteur: true, trouveePar: { type: 'gnome' } },
      ];
      monter();
      await waitFor(async () =>
        expect(await geste()).toHaveTextContent('Licornes A : lisez une page'),
      );
    });

    test('dernière équipe de l’ordre : « Équipe suivante » est absent ; « Le voile avance » passe au voile par le geste existant', async () => {
      brancherTour(tourAvec({ active: 1, joue: [1] }));
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      expect(bloc).toHaveTextContent('Équipe active : Gnomes A');
      const bouton = await within(bloc).findByRole('button', { name: 'Le voile avance' });
      expect(bouton).toHaveAttribute('data-fin', 'voile');
      expect(screen.queryByRole('button', { name: 'Équipe suivante' })).toBeNull();
      // Le bloc « Le voile » reste dans la console (dé gris saisi, « Le voile dort »).
      expect(screen.getByTestId('gl-tour-souffle')).toBeInTheDocument();
      fireEvent.click(bouton);
      await waitFor(() =>
        expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/phase', 'POST', {
          phase: 'souffle',
          faces: null,
          dort: false,
        }),
      );
    });

    test('dernière équipe, voile tenu fermé par l’escalier : « Passer à la suite », sans dé gris', async () => {
      brancherTour(tourAvec({ active: 1, joue: [1] }));
      const etat = etatDePartie();
      etat.tenir.escalier = { seance: 1, modules: ['avancer', 'chercher'], sorts: [] };
      monter(etat);
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      const bouton = await within(bloc).findByRole('button', { name: 'Passer à la suite' });
      expect(bouton).toHaveAttribute('data-fin', 'suite');
      expect(within(bloc).queryByRole('button', { name: 'Le voile avance' })).toBeNull();
      fireEvent.click(bouton);
      await waitFor(() =>
        expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/phase', 'POST', {
          phase: 'souffle',
          dort: true,
        }),
      );
    });

    test('question de case due : la carte la propose avec « Passer la question » ; ni « Équipe suivante », ni « Passer »', async () => {
      brancherTour(
        tourAvec({ joue: [2], round: { questionsEnAttente: [{ teamId: 2, markerId: 31 }] } }),
      );
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      await within(bloc).findByRole('button', { name: 'Répondre à la question' });
      expect(within(bloc).queryByRole('button', { name: 'Équipe suivante' })).toBeNull();
      expect(within(bloc).queryByTestId('gl-tenir-passer')).toBeNull();
      fireEvent.click(within(bloc).getByTestId('gl-tenir-passer-question'));
      await waitFor(() => expect(appel('/qcm/answer')).toHaveLength(1));
      expect(appel('/qcm/answer')[0]).toEqual([
        '/api/gl/games/7/qcm/answer',
        'POST',
        { teamId: 2, passer: true, markerId: 31 },
      ]);
    });

    test('question due déjà tentée ce tour-ci (« pas encore ») : elle ne retient plus — « Équipe suivante », la question en puce', async () => {
      brancherTour(
        tourAvec({ joue: [2], round: { questionsEnAttente: [{ teamId: 2, markerId: 31 }] } }),
      );
      const etat = etatDePartie();
      etat.events = [
        {
          id: 9,
          eventType: 'pas_encore',
          teamId: 2,
          payload: { kind: 'case', markerId: 31, questionCode: 'Q1', roundNumber: 1 },
          createdAt: new Date().toISOString(),
        },
      ];
      monter(etat);
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      await within(bloc).findByRole('button', { name: 'Équipe suivante' });
      expect(
        within(within(bloc).getByTestId('gl-tenir-puces'))
          .getAllByRole('button')
          .map((b) => b.getAttribute('data-geste')),
      ).toEqual(['jeter', 'repondre']);
      expect(within(bloc).queryByTestId('gl-tenir-passer-question')).toBeNull();
    });

    test('sous le bloc : « Corriger la position… » reste au prof, pour l’équipe active', async () => {
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      fireEvent.click(within(bloc).getByTestId('gl-tour-corriger-position'));
      const libre = within(bloc).getByTestId('gl-tour-des-libre');
      fireEvent.change(within(libre).getByLabelText('Motif de l’avance libre'), {
        target: { value: 'pion mal posé' },
      });
      fireEvent.click(within(libre).getByRole('button', { name: 'Avancer' }));
      await waitFor(() =>
        expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/lancer', 'POST', {
          mode: 'libre',
          cases: 1,
          motif: 'pion mal posé',
          teamId: 2,
        }),
      );
    });

    /**
     * Audit du 30/11/2026, lot 3 — J13 (écran) : « Équipe suivante » est grisé par l'état
     * « occupé » de la console pendant l'aller-retour, et porte l'équipe lue.
     */
    test('J13 : deux appuis sur « Équipe suivante » pendant l’aller-retour — un seul envoi, bouton grisé', async () => {
      const vue = tourAvec({ joue: [2] });
      let libererSuivante;
      apiGlMock.mockImplementation(async (path, method) => {
        if (path.endsWith('/tenir/tour')) return vue;
        if (path.includes('/journal/')) return { events: [], teams: [] };
        if (path.includes('/tenir/sorts')) return { moments: [] };
        if (method === 'POST' && path.endsWith('/tenir/tour/equipe-suivante')) {
          return new Promise((ok) => {
            libererSuivante = () => ok({ ok: true });
          });
        }
        return { ok: true };
      });
      monter();
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      const bouton = await within(bloc).findByRole('button', { name: 'Équipe suivante' });
      fireEvent.click(bouton);
      fireEvent.click(bouton);
      await waitFor(() => expect(appel('/tenir/tour/equipe-suivante')).toHaveLength(1));
      expect(appel('/tenir/tour/equipe-suivante')[0][2]).toEqual({ equipeAttendue: 2 });
      expect(within(bloc).getByRole('button', { name: 'Équipe suivante' })).toBeDisabled();
      await act(async () => {
        libererSuivante();
      });
      await waitFor(() =>
        expect(within(bloc).getByRole('button', { name: 'Équipe suivante' })).not.toBeDisabled(),
      );
      expect(appel('/tenir/tour/equipe-suivante')).toHaveLength(1);
    });

    test('J13 : l’équipe active a déjà changé (409) — le message s’affiche et la console relit le tour', async () => {
      const vue = tourAvec({ joue: [2] });
      apiGlMock.mockImplementation(async (path, method) => {
        if (path.endsWith('/tenir/tour')) return vue;
        if (path.includes('/journal/')) return { events: [], teams: [] };
        if (path.includes('/tenir/sorts')) return { moments: [] };
        if (method === 'POST' && path.endsWith('/tenir/tour/equipe-suivante')) {
          const err = new Error('L’équipe active a déjà changé.');
          err.code = 'EQUIPE_CHANGEE';
          err.status = 409;
          throw err;
        }
        return { ok: true };
      });
      const showFailure = vi.fn();
      const etat = etatDePartie();
      render(
        <GLTourScreen
          game={{ id: 7 }}
          teams={teams}
          roster={etat.roster}
          tenir={etat.tenir}
          token="tok"
          onReloadGame={vi.fn()}
          gameState={etat}
          showFailure={showFailure}
        />,
      );
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      const bouton = await within(bloc).findByRole('button', { name: 'Équipe suivante' });
      await waitFor(() => expect(appel('/tenir/tour').length).toBeGreaterThan(0));
      const lecturesAvant = appel('/tenir/tour').length;
      fireEvent.click(bouton);
      // DEC-128 : le refus se lit une fois, dans le bandeau de l'écran du tour ; plus en haut
      // de la console.
      await waitFor(() =>
        expect(screen.getByTestId('gl-tour-refus')).toHaveTextContent(
          'L’équipe active a déjà changé.',
        ),
      );
      expect(showFailure).not.toHaveBeenCalled();
      expect(appel('/tenir/tour').length).toBeGreaterThan(lecturesAvant);
    });

    test('J14 : « Actualiser » relit aussi le bloc « Équipe active » et l’état de la partie', async () => {
      brancherTour(tourAvec());
      const onReloadGame = vi.fn();
      const etat = etatDePartie();
      render(
        <GLTourScreen
          game={{ id: 7 }}
          teams={teams}
          roster={etat.roster}
          tenir={etat.tenir}
          token="tok"
          onReloadGame={onReloadGame}
          gameState={etat}
        />,
      );
      const bloc = await screen.findByTestId('gl-tour-equipe-active');
      await within(bloc).findByRole('button', { name: 'Lancer les dés' });
      // Le bloc a lu son tour, la console le sien.
      await waitFor(() => expect(appel('/tenir/tour').length).toBeGreaterThanOrEqual(2));
      const lecturesAvant = appel('/tenir/tour').length;
      onReloadGame.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
      fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }));
      // La console relit son tour, le bloc le sien.
      await waitFor(() =>
        expect(appel('/tenir/tour').length).toBeGreaterThanOrEqual(lecturesAvant + 2),
      );
      expect(onReloadGame).toHaveBeenCalled();
      // La saisie du bloc n'est pas détruite : c'est le même écran.
      expect(screen.getByTestId('gl-tour-equipe-active')).toBe(bloc);
    });

    test('hors de la phase de jeu, ou en surface tablette : pas de bloc, les cartes comme avant', async () => {
      apiGlMock.mockImplementation(async (path) => {
        if (path.endsWith('/tenir/tour')) {
          return tourView({ round: { ...tourView().round, phase: 'ouverture' } });
        }
        if (path.includes('/journal/')) return { events: [], teams: [] };
        return { ok: true };
      });
      const { unmount } = monter();
      await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/)).toHaveLength(2));
      expect(screen.queryByTestId('gl-tour-equipe-active')).toBeNull();
      unmount();
      apiGlMock.mockImplementation(async (path) => {
        if (path.endsWith('/tenir/tour')) return tourView({ surface: 'tablette' });
        if (path.endsWith('/tenir/sessions')) return { sessions: [] };
        if (path.includes('/journal/')) return { events: [], teams: [] };
        return { ok: true };
      });
      const etat = etatDePartie();
      etat.tenir.surface = 'tablette';
      monter(etat);
      await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/)).toHaveLength(2));
      expect(screen.queryByTestId('gl-tour-equipe-active')).toBeNull();
    });
  });

  test('sans tour ouvert : bouton « Ouvrir le tour »', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ round: null, roundNumber: 0 });
      return { events: [], teams: [] };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ouvrir le tour' })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le tour' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/ouvrir', 'POST', {}),
    );
  });
  test('tour clos : la ligne « Ce tour : … » donne les durées par phase ; rien pendant le jeu', async () => {
    const libelle = 'ouverture 1 min 10, jeu 6 min 40, souffle 0 min 50';
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        const view = tourView();
        return {
          ...view,
          round: {
            ...view.round,
            phase: 'clos',
            durees: { phases: { ouverture: 70, jeu: 400, souffle: 50 }, libelle },
          },
        };
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    const { unmount } = render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-durees')).toHaveTextContent(`Ce tour : ${libelle}`),
    );
    unmount();

    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        const view = tourView();
        return {
          ...view,
          round: {
            ...view.round,
            durees: { phases: { ouverture: 70 }, libelle: 'ouverture 1 min 10' },
          },
        };
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer$/)).toBeInTheDocument());
    expect(screen.queryByTestId('gl-tour-durees')).toBeNull();
  });
  test('sablier éteint : aucun sablier affiché, le bouton « Sablier » permet de le rallumer', async () => {
    const sablier = {
      actif: false,
      equipeSecondes: 180,
      phaseSecondes: 0,
      phaseAuto: false,
      phase: null,
    };
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ sablier });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true, sablier };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer$/)).toBeInTheDocument());
    expect(screen.queryByTestId('gl-tour-sablier')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sablier/ }));
    fireEvent.click(screen.getByRole('switch', { name: 'Sablier' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sablier', 'PUT', {
        actif: true,
      }),
    );
  });

  test('hybride : le sablier du tour vient du serveur ; un clic du prof règle la durée pour la partie', async () => {
    const sablier = {
      actif: true,
      equipeSecondes: 180,
      phaseSecondes: 300,
      phaseAuto: false,
      phase: { secondes: 300, restantSecondes: 240, enPause: false, termine: false, auto: false },
    };
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'hybride', sablier });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true, sablier };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'hybride' }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('gl-sablier-phase')).toHaveTextContent('4:00'));
    expect(screen.queryByTestId('gl-tour-sablier')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sablier 4:00 : régler/ }));
    fireEvent.click(screen.getByRole('button', { name: '8 min' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sablier', 'PUT', {
        phaseSecondes: 480,
      }),
    );
  });

  test('hybride : à zéro, rien n’est annulé — la console met en avant le passage au souffle', async () => {
    const sablier = {
      actif: true,
      equipeSecondes: 180,
      phaseSecondes: 60,
      phaseAuto: false,
      phase: { secondes: 60, restantSecondes: 0, enPause: false, termine: true, auto: false },
    };
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'hybride', sablier });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'hybride' }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('gl-sablier-phase')).toHaveTextContent('0:00'));
    expect(screen.getByTestId('gl-sablier-phase')).toHaveTextContent('rien n’est annulé');
    await waitFor(() =>
      expect(screen.getByTestId('gl-sablier-alerte')).toHaveTextContent(
        'c’est le moment de passer au souffle',
      ),
    );
    expect(screen.getByRole('button', { name: 'Passer au souffle' })).toBeInTheDocument();
    expect(apiGlMock).not.toHaveBeenCalledWith(
      '/api/gl/games/7/tenir/tour/phase',
      'POST',
      expect.anything(),
    );
  });
  test('« Passer au souffle à la fin » : à zéro, la console ouverte passe au souffle, une seule fois', async () => {
    const sablier = {
      actif: true,
      equipeSecondes: 180,
      phaseSecondes: 60,
      phaseAuto: true,
      phase: { secondes: 60, restantSecondes: 0, enPause: false, termine: true, auto: true },
    };
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'tablette', sablier });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'tablette' }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/phase', 'POST', {
        phase: 'souffle',
      }),
    );
    await waitFor(() => expect(screen.getByTestId('gl-sablier-phase')).toBeInTheDocument());
    const appels = apiGlMock.mock.calls.filter(([p]) => p === '/api/gl/games/7/tenir/tour/phase');
    expect(appels).toHaveLength(1);
  });

  test('le bandeau d’une ligne : le geste de chaque phase, puis « Menu » pour le reste', async () => {
    let phase = 'ouverture';
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ round: { ...tourView().round, phase } });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    const props = { teams, roster: [], tenir, token: 'tok', onReloadGame: vi.fn() };
    const { rerender } = render(<GLTourScreen key="a" game={{ id: 7 }} {...props} />);
    const geste = () => screen.getByTestId('gl-tour-geste');
    expect(await screen.findByRole('button', { name: 'Passer en jeu' })).toBeInTheDocument();
    expect(geste()).toHaveTextContent('Passer en jeu');
    phase = 'souffle';
    rerender(<GLTourScreen key="b" game={{ id: 7 }} {...props} />);
    await waitFor(() => expect(geste()).toHaveTextContent('Clore le tour'));
    phase = 'clos';
    rerender(<GLTourScreen key="c" game={{ id: 7 }} {...props} onClose={vi.fn()} />);
    await waitFor(() => expect(geste()).toHaveTextContent('Ouvrir le tour'));
    expect(screen.queryByTestId('gl-tour-menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const menu = screen.getByTestId('gl-tour-menu');
    for (const nom of ['Actualiser', 'Quitter l’écran du tour']) {
      expect(within(menu).getByRole('button', { name: nom })).toBeInTheDocument();
    }
    // Aucune demande : ni pastille, ni bloc vide.
    expect(screen.queryByTestId('gl-demandes-pastille')).toBeNull();
    expect(screen.queryByText('Rien n’attend votre geste.')).toBeNull();
  });

  test('« Mot de passe oublié » : le mot de passe provisoire s’affiche une fois, puis s’efface seul', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView();
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (path.endsWith('/tenir/players/41/mot-de-passe')) {
        return { ok: true, playerId: 41, motDePasse: 'provisoire-de-test' };
      }
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[{ playerId: 41, pseudo: 'joueur-a', teamId: 1 }]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByTestId('gl-tour-eleve-menu-41'));
    fireEvent.click(screen.getByTestId('gl-tour-mdp-41'));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-mdp')).toHaveTextContent('provisoire-de-test'),
    );
    expect(apiGlMock).toHaveBeenCalledWith(
      '/api/gl/games/7/tenir/players/41/mot-de-passe',
      'POST',
      {},
    );
    // Le minuteur d'effacement est posé à l'affichage : on le rejoue avec une horloge simulée.
    fireEvent.click(screen.getByRole('button', { name: 'Masquer' }));
    expect(screen.queryByTestId('gl-tour-mdp')).toBeNull();
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByTestId('gl-tour-eleve-menu-41'));
      await act(async () => {
        fireEvent.click(screen.getByTestId('gl-tour-mdp-41'));
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(screen.getByTestId('gl-tour-mdp')).toHaveTextContent('provisoire-de-test');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(59_000);
      });
      expect(screen.getByTestId('gl-tour-mdp')).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(screen.queryByTestId('gl-tour-mdp')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * Audit du 19/11/2026, J2 — un élève joue depuis un autre appareil : l'état de la partie se
   * recharge (temps réel), mais l'instantané du tour n'était relu qu'au montage et après un
   * geste du prof. La carte d'équipe et la file « Demandes » restaient figées.
   */
  describe('J2 : se relit quand la partie avance sans geste du prof', () => {
    function lectures(suffixe) {
      return apiGlMock.mock.calls.filter(([p]) => String(p).endsWith(suffixe)).length;
    }
    function ecran(props) {
      return (
        <GLTourScreen
          game={{ id: 7 }}
          teams={teams}
          roster={[]}
          tenir={{ ...tenir, round: { number: 1, phase: 'jeu' } }}
          token="tok"
          onReloadGame={vi.fn()}
          events={[]}
          {...props}
        />
      );
    }

    test('un évènement de la partie relit le tour et la file des demandes', async () => {
      let vue = tourView();
      apiGlMock.mockImplementation(async (path) => {
        if (path.endsWith('/tenir/tour')) return vue;
        if (path.endsWith('/tenir/demandes')) return { demandes: [] };
        if (path.includes('/journal/')) return { events: [], teams: [] };
        return { ok: true };
      });
      const { rerender } = render(ecran());
      await waitFor(() => expect(screen.getByTestId('gl-tour-team-2')).toHaveTextContent('case 2'));
      await waitFor(() => expect(lectures('/tenir/demandes')).toBeGreaterThan(0));
      const tourLu = lectures('/tenir/tour');
      const demandesLues = lectures('/tenir/demandes');

      // Un élève de l'équipe lance depuis sa tablette : le serveur a avancé, l'état de la
      // partie se recharge avec un évènement de plus.
      vue = tourView({
        teams: tourView().teams.map((t) =>
          t.id === 2 ? { ...t, pathIndex: 6, hasRolledDiceThisRound: true } : t,
        ),
      });
      rerender(ecran({ events: [{ id: 91, eventType: 'dice_roll', teamId: 2 }] }));

      await waitFor(() =>
        expect(screen.getByTestId('gl-tour-team-2')).toHaveTextContent('case 7 · dés lancés'),
      );
      expect(lectures('/tenir/tour')).toBe(tourLu + 1);
      await waitFor(() => expect(lectures('/tenir/demandes')).toBeGreaterThan(demandesLues));
    });

    test('un changement de phase ou de tour vu dans l’état de la partie relit le tour', async () => {
      const { rerender } = render(ecran());
      await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer/)).toBeInTheDocument());
      const tourLu = lectures('/tenir/tour');
      rerender(ecran({ tenir: { ...tenir, round: { number: 1, phase: 'souffle' } } }));
      await waitFor(() => expect(lectures('/tenir/tour')).toBe(tourLu + 1));
      rerender(ecran({ tenir: { ...tenir, round: { number: 2, phase: 'ouverture' } } }));
      await waitFor(() => expect(lectures('/tenir/tour')).toBe(tourLu + 2));
    });

    test('un nouveau rendu sans rien de neuf ne relit rien', async () => {
      const { rerender } = render(ecran());
      await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer/)).toBeInTheDocument());
      const tourLu = lectures('/tenir/tour');
      rerender(ecran({ events: [] }));
      rerender(ecran({ tenir: { ...tenir, round: { number: 1, phase: 'jeu' } } }));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(lectures('/tenir/tour')).toBe(tourLu);
    });
  });
});

/** Audit du 30/11/2026, lot 3 — gestes de la console : J9, J18, J20. */
describe('GLTourScreen — erreurs des gestes, clôture, réserves', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });
  const monterConsole = (props = {}) =>
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
        {...props}
      />,
    );

  test('J9 : un geste refusé est signalé tout de suite, pas au geste suivant', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (path.endsWith('/tenir/tour')) {
        return tourView({ round: { ...tourView().round, phase: 'ouverture' } });
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (method === 'POST' && path.endsWith('/tenir/tour/phase')) {
        throw new Error('Les présences ne sont pas confirmées.');
      }
      return { ok: true };
    });
    const showFailure = vi.fn();
    monterConsole({ showFailure });
    fireEvent.click(await screen.findByRole('button', { name: 'Passer en jeu' }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-refus')).toHaveTextContent(
        'Les présences ne sont pas confirmées.',
      ),
    );
    // Une seule fois à l'écran (DEC-128) : rien en haut de la console.
    expect(screen.getAllByText('Les présences ne sont pas confirmées.')).toHaveLength(1);
    expect(showFailure).not.toHaveBeenCalled();
  });

  test('J18 : « Clore le chapitre » refusé — l’échec est dit, le bouton reste grisé pendant l’appel', async () => {
    let refuserFin;
    apiGlMock.mockImplementation(async (path, method) => {
      if (path.endsWith('/tenir/tour')) return tourView();
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (method === 'POST' && path.endsWith('/end')) {
        return new Promise((_, ko) => {
          refuserFin = () => ko(new Error('Partie déjà close'));
        });
      }
      return { ok: true };
    });
    const showFailure = vi.fn();
    monterConsole({ showFailure });
    const clore = await screen.findByRole('button', { name: 'Clore le chapitre' });
    fireEvent.click(clore);
    fireEvent.click(clore);
    await waitFor(() => expect(clore).toBeDisabled());
    const fins = () => apiGlMock.mock.calls.filter(([p]) => String(p).endsWith('/end'));
    expect(fins()).toHaveLength(1);
    expect(fins()[0]).toEqual(['/api/gl/games/7/end', 'POST']);
    await act(async () => {
      refuserFin();
    });
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-refus')).toHaveTextContent('Partie déjà close'),
    );
    await waitFor(() => expect(clore).not.toBeDisabled());
    expect(fins()).toHaveLength(1);
  });

  test('J20 : au tableau, aucune réserve sur les cartes d’équipe ; en tablette, la réserve reste', async () => {
    const reserves = [
      { teamId: 1, power: 5 },
      { teamId: 2, power: 3 },
    ];
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView();
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    const { unmount } = monterConsole({ tenir: { ...tenir, reserves } });
    await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/)).toHaveLength(2));
    expect(screen.getByTestId('gl-tour-team-1')).not.toHaveTextContent(/réserve|💎/);
    expect(screen.getByTestId('gl-tour-team-2')).not.toHaveTextContent(/réserve|💎/);
    unmount();

    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'tablette' });
      if (path.endsWith('/tenir/sessions')) return { sessions: [] };
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    monterConsole({ tenir: { ...tenir, surface: 'tablette', reserves } });
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-team-1')).toHaveTextContent('réserve 💎 5'),
    );
    expect(screen.getByTestId('gl-tour-team-2')).toHaveTextContent('réserve 💎 3');
  });
});

describe('GLTourScreen — tour resté ouvert', () => {
  const monter = (round) => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) return tourView({ round });
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    return render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={tenir}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
  };
  const appelsDePhase = () =>
    apiGlMock.mock.calls
      .filter(([path]) => String(path).endsWith('/tenir/tour/phase'))
      .map(([, , body]) => body);

  test('ouvert depuis 13 h : le bandeau propose de le clore ; rien ne se clôt sans appui', async () => {
    monter({
      ...tourView().round,
      phase: 'souffle',
      souffle: { dort: true },
      resteOuvert: true,
      ouvertLe: '2026-11-23',
    });
    const bandeau = await screen.findByTestId('gl-tour-reste-ouvert');
    expect(bandeau).toHaveTextContent('Le tour du 23 novembre est resté ouvert. Le clore ?');
    expect(appelsDePhase()).toEqual([]);
    fireEvent.click(screen.getByTestId('gl-tour-reste-ouvert-clore'));
    await waitFor(() => expect(appelsDePhase()).toEqual([{ phase: 'clos' }]));
  });

  test('resté en phase de jeu : l’appui passe au souffle, le voile dort, puis clôt', async () => {
    monter({ ...tourView().round, phase: 'jeu', resteOuvert: true, ouvertLe: '2026-11-23' });
    fireEvent.click(await screen.findByTestId('gl-tour-reste-ouvert-clore'));
    await waitFor(() =>
      expect(appelsDePhase()).toEqual([{ phase: 'souffle', dort: true }, { phase: 'clos' }]),
    );
  });

  test('ouvert depuis 2 h, ou déjà clos : pas de bandeau', async () => {
    const vue = monter({ ...tourView().round, phase: 'jeu', resteOuvert: false });
    await screen.findByTestId('gl-tour-titre');
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    expect(screen.queryByTestId('gl-tour-reste-ouvert')).toBeNull();
    vue.unmount();
    monter({ ...tourView().round, phase: 'clos', resteOuvert: true, ouvertLe: '2026-11-23' });
    await screen.findByRole('button', { name: 'Ouvrir le tour' });
    expect(screen.queryByTestId('gl-tour-reste-ouvert')).toBeNull();
  });
});

describe('GLTourScreen — question de case restée sur une tablette (DEC-128)', () => {
  const monter = ({ dues = [], sessions = [], surface = 'tablette', presenter = null } = {}) => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (path.endsWith('/tenir/tour')) {
        return tourView({
          surface,
          round: { ...tourView().round, equipeActiveId: null, questionsEnAttente: dues },
        });
      }
      if (path.endsWith('/tenir/sessions')) return { sessions, demandes: [] };
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (method === 'POST' && path.includes('/present-question')) {
        return presenter ? presenter(path, body) : { ok: true };
      }
      return { ok: true };
    });
    return render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
  };

  test('une question attend une équipe dont la tablette est connectée : la ligne et « La poser ici »', async () => {
    monter({ dues: [{ teamId: 1, markerId: 31 }], sessions: [{ id: 5, teamId: 1 }] });
    const ligne = await screen.findByTestId('gl-tour-question-attente-1');
    expect(ligne).toHaveTextContent('Une question attend sa réponse sur la tablette de l’équipe.');
    expect(within(ligne).getByRole('button', { name: 'La poser ici' })).toBeInTheDocument();
    // L'autre équipe n'a rien qui l'attende : ni ligne, ni bouton.
    expect(screen.queryByTestId('gl-tour-question-attente-2')).toBeNull();
  });

  test('sans question en attente : ni la ligne, ni le bouton', async () => {
    monter({ dues: [] });
    await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/)).toHaveLength(2));
    expect(screen.queryByTestId(/gl-tour-question-attente-/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'La poser ici' })).toBeNull();
  });

  test('aucune tablette de l’équipe connectée : la console dit que sa question attendra ici', async () => {
    monter({ dues: [{ teamId: 2, markerId: 31 }], sessions: [{ id: 5, teamId: 1 }] });
    await waitFor(() =>
      expect(screen.getByTestId('gl-tour-question-attente-2')).toHaveTextContent(
        'Aucune tablette de cette équipe n’est connectée : sa question attendra ici.',
      ),
    );
  });

  test('« La poser ici » présente la question pour cette équipe, puis la montre dans sa carte', async () => {
    const presenter = vi.fn(async () => ({
      questionCode: 'q-31',
      presentation: {
        presentationToken: 'jeton',
        question: 'Qui mange le gland ?',
        choices: [
          { id: 'a', text: 'Le geai' },
          { id: 'b', text: 'Le lierre' },
        ],
      },
    }));
    monter({ dues: [{ teamId: 1, markerId: 31 }], sessions: [], presenter });
    fireEvent.click(await screen.findByRole('button', { name: 'La poser ici' }));
    await waitFor(() =>
      expect(presenter).toHaveBeenCalledWith('/api/gl/games/7/markers/31/present-question', {
        teamId: 1,
      }),
    );
    const carte = screen.getByTestId('gl-tour-team-1');
    expect(await within(carte).findByText('Qui mange le gland ?')).toBeInTheDocument();
    expect(within(carte).getByText('Le geai')).toBeInTheDocument();
  });

  test('au tableau, la carte ne double pas le bloc « Équipe active »', async () => {
    monter({ dues: [{ teamId: 1, markerId: 31 }], surface: 'tableau' });
    await waitFor(() => expect(screen.getAllByTestId(/gl-tour-team-/).length).toBeGreaterThan(0));
    expect(screen.queryByTestId(/gl-tour-question-attente-/)).toBeNull();
  });
});

describe('GLTourScreen — dés fermés après le jet (DEC-128)', () => {
  const monter = (round, equipes) => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path) => {
      if (path.endsWith('/tenir/tour')) {
        const vue = tourView({ surface: 'tablette' });
        return {
          ...vue,
          round: { ...vue.round, equipeActiveId: null, ...round },
          teams: vue.teams.map((t) => ({ ...t, ...(equipes[t.id] || {}) })),
        };
      }
      if (path.endsWith('/tenir/sessions')) return { sessions: [] };
      if (path.includes('/journal/')) return { events: [], teams: [] };
      return { ok: true };
    });
    return render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'tablette' }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
  };

  test('une équipe qui a lancé ce tour n’a plus de saisie de jet ; « Corriger la position… » reste', async () => {
    monter({}, { 1: { hasRolledDiceThisRound: true } });
    const lance = await screen.findByTestId('gl-tour-team-1');
    await waitFor(() => expect(lance).toHaveTextContent('dés lancés'));
    expect(within(lance).queryByRole('button', { name: /Saisir le jet/ })).toBeNull();
    expect(
      within(lance).getByRole('button', { name: 'Corriger la position…' }),
    ).toBeInTheDocument();
    const autre = screen.getByTestId('gl-tour-team-2');
    expect(within(autre).getByRole('button', { name: /Saisir le jet/ })).toBeInTheDocument();
  });

  test('une Relance armée par un sort (servie dans les effets du tour) rouvre la saisie', async () => {
    monter(
      { effets: [{ kind: 'relance', teamId: 1, sourceTeamId: 1, payload: {} }] },
      { 1: { hasRolledDiceThisRound: true } },
    );
    const lance = await screen.findByTestId('gl-tour-team-1');
    await waitFor(() =>
      expect(within(lance).getByRole('button', { name: /Saisir le jet/ })).toBeInTheDocument(),
    );
  });

  test('une Relance déjà consommée ne rouvre rien', async () => {
    monter(
      { effets: [{ kind: 'relance', teamId: 1, payload: { consomme: 1 } }] },
      { 1: { hasRolledDiceThisRound: true } },
    );
    const lance = await screen.findByTestId('gl-tour-team-1');
    await waitFor(() => expect(lance).toHaveTextContent('dés lancés'));
    expect(within(lance).queryByRole('button', { name: /Saisir le jet/ })).toBeNull();
  });
});

describe('GLTourScreen — un refus ne reste pas collé (DEC-128)', () => {
  test('« Dés déjà lancés » s’efface au bout de 12 s, et au geste réussi suivant', async () => {
    let refuser = true;
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method) => {
      if (path.endsWith('/tenir/tour')) return tourView({ surface: 'tablette' });
      if (path.endsWith('/tenir/sessions')) return { sessions: [] };
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (method === 'POST' && path.endsWith('/tenir/lancer')) {
        if (refuser) throw new Error('Dés déjà lancés pour ce tour');
        return { ok: true };
      }
      return { ok: true };
    });
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={teams}
        roster={[]}
        tenir={{ ...tenir, surface: 'tablette' }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    const carte = await screen.findByTestId('gl-tour-team-1');
    const saisir = await within(carte).findByRole('button', { name: /Saisir le jet/ });
    vi.useFakeTimers();
    try {
      // `vi.waitFor` avance lui-même les minuteurs factices (par pas de 50 ms).
      await act(async () => {
        fireEvent.click(saisir);
      });
      await vi.waitFor(() =>
        expect(screen.getByTestId('gl-tour-refus')).toHaveTextContent(
          'Dés déjà lancés pour ce tour',
        ),
      );
      // Encore là bien avant l'échéance, parti après.
      await act(async () => {
        vi.advanceTimersByTime(MESSAGE_REFUS_MS - 2000);
      });
      expect(screen.getByTestId('gl-tour-refus')).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(2100);
      });
      expect(screen.queryByTestId('gl-tour-refus')).toBeNull();

      // Refusé à nouveau, puis un geste réussi : le message part tout de suite.
      await act(async () => {
        fireEvent.click(within(carte).getByRole('button', { name: /Saisir le jet/ }));
      });
      await vi.waitFor(() => expect(screen.getByTestId('gl-tour-refus')).toBeInTheDocument());
      refuser = false;
      await act(async () => {
        fireEvent.click(
          within(screen.getByTestId('gl-tour-team-2')).getByRole('button', {
            name: /Saisir le jet/,
          }),
        );
      });
      await vi.waitFor(() => expect(screen.queryByTestId('gl-tour-refus')).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });
});
