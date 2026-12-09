import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';
import { GLTeamSessionView } from '../../src/gl/components/tenir/GLTeamSessionView.jsx';
import { GL_EQUIPE_ETAT_EVENT } from '../../src/gl/services/glEquipeEtatEvents.js';
import { GL_TEMPS_REEL_REFUSE } from '../../src/gl/constants/tempsReel.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'tok',
}));
// Temps réel simulé : sans socket par défaut ; un test A26 en pose une et lit les options de
// l'abonnement (`onRefused`, `onRetour`).
const tempsReel = { socket: null, options: null };
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: tempsReel.socket, release() {} }),
  subscribeGlGame: (_token, _gameId, options) => {
    tempsReel.options = options || null;
    return () => {};
  },
}));
// Dernières props reçues par le plateau : un test peut y jouer le toucher d'une fouille.
const plateauProps = { current: null };
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: (props) => {
    plateauProps.current = props;
    return (
      <div
        data-testid="plateau"
        data-arrivee={String(props.markerArrivalEnabled)}
        data-equipe={String(props.playerTeamId)}
        data-presentation={String(props.presentation)}
      />
    );
  },
}));

const auth = {
  userType: 'gl_guest',
  teamSession: { gameId: 7, teamId: 12 },
  teamName: 'Licornes A',
  className: 'Sixième B',
};

function etat({ phase = null, bourses = false, surface = 'tablette' } = {}) {
  const tourOuvert = !!phase && phase !== 'clos';
  return {
    game: { id: 7, name: 'Partie', status: 'live' },
    teams: [
      { id: 11, name: 'Gnomes A', type: 'gnome' },
      { id: 12, name: 'Licornes A', type: 'unicorn' },
    ],
    markers: [],
    events: [],
    roster: [
      {
        playerId: 1,
        teamId: 12,
        pseudo: 'joueur-a',
        ...(bourses ? { healthPoints: 4, powerPoints: 3 } : {}),
      },
    ],
    tenir: {
      enabled: true,
      surface,
      settings: { des_count: 2 },
      state: { voilePosition: -1 },
      round: { number: tourOuvert ? 1 : 0, phase, arriveesEnSuspens: [] },
      permissions: {
        jeter: tourOuvert,
        lancer: tourOuvert,
        repondre: tourOuvert,
        fouiller: tourOuvert,
        lire: tourOuvert,
      },
      reserves: [],
      tablette: { teamId: 12, horsTour: !tourOuvert },
    },
  };
}

function brancher(state) {
  apiGlMock.mockImplementation(async (path) => {
    if (path === '/api/gl/games/7') return state;
    if (path === '/api/gl/games/7/tenir/tour') return { round: state.tenir.round, teams: [] };
    if (path === '/api/gl/games/7/chasse') return { pages: [], total: 0, tenues: 0, trouvees: 0 };
    if (path === '/api/gl/games/7/tenir/olu') return { lignes: [], moments: {} };
    return {};
  });
}

describe('GLTeamSessionView — tablette d’équipe', () => {
  // Accolades obligatoires : `mockReset()` renvoie le mock, et vitest rappellerait la valeur
  // renvoyée par `beforeEach` comme une fonction de nettoyage.
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    tempsReel.socket = null;
    tempsReel.options = null;
  });

  // Bug du 30/11/2026 : sur la tablette, la mascotte de l'équipe tombait en avatar SVG de repli.
  test('la mascotte de l’équipe : catalogue de rendu, pack publié, rien pendant le chargement', async () => {
    const pack = {
      id: 'srv-licorne-a',
      label: 'Licorne A',
      type: 'unicorn',
      renderer: 'sprite_cut',
      spriteCut: { stateFrames: { idle: { srcs: ['/uploads/p/idle_0.png'], fps: 8 } } },
    };
    const state = etat();
    state.teams = state.teams.map((t) => (t.id === 12 ? { ...t, mascot_id: pack.id } : t));
    brancher(state);
    let livrer;
    const affichage = new Promise((resolve) => {
      livrer = resolve;
    });
    const parDefaut = apiGlMock.getMockImplementation();
    apiGlMock.mockImplementation((path) =>
      path === '/api/gl/mascots/affichage' ? affichage : parDefaut(path),
    );
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
    const bandeau = await screen.findByTestId('gl-tenir-bandeau');
    const avatar = () => bandeau.querySelector('.gl-mascot-avatar');
    expect(avatar()).toHaveAttribute('data-gl-mascot-render', 'loading');
    expect(bandeau.querySelector('.gl-mascot-svg')).toBeNull();
    await act(async () => {
      livrer({ mascots: [pack], temoin: null });
    });
    await waitFor(() => expect(avatar()).toHaveAttribute('data-gl-mascot-render', 'pack'));
    // La tablette ne lit jamais le catalogue de choix (réservé aux comptes).
    expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/mascots')).toBe(false);
    expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/mascots/temoin')).toBe(false);
  });

  test('hors tour : le même écran d’équipe, qui attend le prof — aucun geste, aucune bourse', async () => {
    brancher(etat());
    const onQuit = vi.fn();
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={onQuit} onEnded={vi.fn()} />);
    const equipe = await screen.findByTestId('gl-tenir-equipe');
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'attente'),
    );
    expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
      'Le prof ouvre bientôt le tour.',
    );
    // Un seul bandeau : plus d'en-tête de session, plus de nom de classe, plus d'« Actualiser ».
    expect(document.querySelector('.gl-team-session__head')).toBeNull();
    expect(screen.getByTestId('gl-tenir-bandeau')).toHaveTextContent('Licornes A');
    expect(screen.queryByText(/Sixième B/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull();
    expect(screen.queryByTestId('gl-team-session-attente')).toBeNull();
    // Aucun geste du tour : il ne reste que l'entrée des défis de la Trame.
    expect(
      [...equipe.querySelectorAll('[data-geste]')].map((b) => b.getAttribute('data-geste')),
    ).toEqual(['trame']);
    // Le plateau est dans l'écran, en scène épurée, et ne présente aucune case.
    const plateau = within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau');
    expect(plateau.getAttribute('data-presentation')).toBe('tenir');
    expect(plateau.getAttribute('data-arrivee')).toBe('false');
    // La tablette n'affiche aucune bourse hors tour : le serveur les tait, le bandeau aussi.
    expect(document.body.textContent).not.toMatch(/❤️|💎/);
    // « Changer d'équipe » vit dans le tiroir.
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    fireEvent.click(await screen.findByTestId('gl-tenir-changer-equipe'));
    expect(onQuit).toHaveBeenCalled();
  });

  test('tour ouvert : le même écran d’équipe que l’élève connecté, sans « Mes badges »', async () => {
    brancher(etat({ phase: 'jeu', bourses: true }));
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('gl-tenir-maintenant')).toBeInTheDocument());
    // Les gestes ouverts : un gros bouton, puis des puces ; rien de grisé.
    expect(document.querySelector('.gl-tenir-moment__gros').getAttribute('data-geste')).toBe(
      'lancer',
    );
    for (const geste of ['lancer', 'fouiller', 'jeter']) {
      expect(document.querySelector(`[data-geste="${geste}"]`)).toBeTruthy();
    }
    expect(document.querySelectorAll('[data-geste]:disabled')).toHaveLength(0);
    expect(screen.getByTestId('gl-tenir-bourses')).toHaveTextContent('💎 3');
    expect(document.body.textContent).not.toMatch(/❤️/);
    expect(screen.getByTestId('plateau').getAttribute('data-equipe')).toBe('12');
    // Décision I1 : en « Tenir », le plateau n'ouvre aucune fenêtre de case, tour ouvert compris.
    expect(screen.getByTestId('plateau').getAttribute('data-arrivee')).toBe('false');
    // Aucune route réservée à un compte n'est appelée.
    const chemins = apiGlMock.mock.calls.map((c) => c[0]);
    expect(chemins.some((p) => /rewards|auth\/me|market/.test(p))).toBe(false);
    // M13 : plus de Marché sur la tablette d'équipe — il passe par le compte de chacun. La
    // phrase n'est plus posée sous l'écran : Olu la dit, une fois.
    expect(screen.queryByTestId('gl-team-session-marche')).toBeNull();
    expect(screen.queryByText('Marché')).toBeNull();
    // Lot ecrans-5 : la musique joue sur la projection seule — ni lecteur ni bouton de musique.
    expect(screen.queryByTestId('gl-zone-music-toggle')).toBeNull();
    expect(screen.queryByTestId('gl-plateau-music')).toBeNull();
    expect(screen.queryByText('Activer le son')).toBeNull();
    expect(screen.queryByTestId('gl-team-session-comptes')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(
        'Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun.',
      ),
    );
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    expect(within(tiroir).queryByText('Mes badges')).toBeNull();
  });

  /**
   * Un seul écran d'équipe (décision du 23/11/2026) : quand la partie se joue au tableau (ou que
   * le prof a repris tous les gestes, « Tout au tableau »), la tablette montre le même écran en
   * trois choses. Le serveur ne lui ouvre aucun geste : sa carte du moment le dit.
   */
  describe('surface « tableau » : le même écran, la carte dit que le tour se joue au tableau', () => {
    test('hors tour : l’écran en trois choses, qui attend le prof — plus d’en-tête de session', async () => {
      brancher(etat({ surface: 'tableau' }));
      const onQuit = vi.fn();
      render(<GLTeamSessionView auth={auth} token="tok" onQuit={onQuit} onEnded={vi.fn()} />);
      const equipe = await screen.findByTestId('gl-tenir-equipe');
      expect(equipe).toHaveAttribute('data-surface', 'tableau');
      await waitFor(() =>
        expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
          'Le prof ouvre bientôt le tour.',
        ),
      );
      // L'ancien écran et ce qui l'entourait ont disparu.
      expect(document.querySelector('.gl-team-session__head')).toBeNull();
      expect(screen.queryByTestId('gl-team-session-attente')).toBeNull();
      expect(screen.queryByText(/Le tour n’est pas ouvert/)).toBeNull();
      expect(screen.queryByText(/Sixième B/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull();
      expect(screen.getByTestId('gl-tenir-bandeau')).toHaveTextContent('Licornes A');
      const plateau = within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau');
      expect(plateau.getAttribute('data-presentation')).toBe('tenir');
      expect(document.body.textContent).not.toMatch(/❤️|💎/);
      // « Changer d'équipe » vit dans le tiroir, comme sur toute tablette.
      fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
      fireEvent.click(await screen.findByTestId('gl-tenir-changer-equipe'));
      expect(onQuit).toHaveBeenCalled();
    });

    test('tour ouvert : « Le tour se joue au tableau. », aucun bouton de geste, aucun bouton grisé', async () => {
      const state = etat({ phase: 'jeu', surface: 'tableau' });
      // Au tableau, le prof porte les gestes : le serveur n'en ouvre aucun à l'équipe.
      state.tenir.permissions = {};
      brancher(state);
      render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
      await waitFor(() =>
        expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'joue'),
      );
      expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
        'Le tour se joue au tableau.',
      );
      expect(document.querySelectorAll('[data-geste]')).toHaveLength(0);
      expect(document.querySelectorAll('button:disabled')).toHaveLength(0);
      expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull();
      // La phrase sur les comptes n'est plus posée sous l'écran : Olu la dit, une fois.
      expect(screen.queryByTestId('gl-team-session-comptes')).toBeNull();
      await waitFor(() =>
        expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(
          'Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun.',
        ),
      );
      const plateau = within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau');
      expect(plateau.getAttribute('data-presentation')).toBe('tenir');
      // Le plateau de la tablette ne présente aucune case : au tableau, le prof pose la question.
      expect(plateau.getAttribute('data-arrivee')).toBe('false');
    });
  });

  // Décision I1 (lot ecrans-4.5) : une seule présentation de la question — celle de la carte.
  test('équipe posée sur une case question : la carte du moment pose la question, le plateau n’ouvre aucune fenêtre', async () => {
    const state = etat({ phase: 'jeu' });
    state.tenir.round.questionsEnAttente = [{ teamId: 12, markerId: 31 }];
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/games/7') return state;
      if (path === '/api/gl/games/7/tenir/tour') return { round: state.tenir.round, teams: [] };
      if (path === '/api/gl/games/7/chasse') return { pages: [], total: 0, tenues: 0, trouvees: 0 };
      if (path === '/api/gl/games/7/tenir/olu') return { lignes: [], moments: {} };
      if (path === '/api/gl/games/7/markers/31/present-question') {
        return {
          questionCode: 'TEX-P1-01',
          presentation: {
            presentationToken: 'jeton',
            question: 'Qui disperse les graines du figuier ?',
            choices: [
              { id: 0, text: 'Le calao' },
              { id: 1, text: 'Le vent seul' },
            ],
          },
        };
      }
      return {};
    });
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
    await screen.findByText('Qui disperse les graines du figuier ?');
    expect(screen.getAllByTestId('gl-tenir-question')).toHaveLength(1);
    expect(screen.getByTestId('plateau').getAttribute('data-arrivee')).toBe('false');
    expect(document.querySelector('.gl-qcm-popover__body')).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    // Une seule présentation demandée au serveur.
    expect(
      apiGlMock.mock.calls.filter(([p]) => String(p).endsWith('/present-question')),
    ).toHaveLength(1);
  });

  /**
   * Lot ecrans-4.6 (décision I2) : sur la tablette d'équipe, la piste d'un « pas encore » s'ouvre
   * en feuille, par-dessus la carte du moment — on lit, puis « Revenir au jeu ».
   */
  describe('la piste d’un « pas encore » s’ouvre sur la tablette', () => {
    const FOUILLE = {
      verdict: 'zone',
      zoneKey: 'z1',
      question: {
        presentationToken: 'jeton-zone',
        questionCode: 'Q-Z1',
        question: 'Quel animal gratte la terre ?',
        choices: [
          { id: 0, text: 'Le blaireau' },
          { id: 1, text: 'La carpe' },
        ],
      },
    };
    const brancherPiste = (piste, extra = {}) => {
      const state = etat({ phase: 'jeu' });
      const appels = [];
      apiGlMock.mockImplementation(async (path, method) => {
        appels.push([path, method]);
        if (path === '/api/gl/games/7') return state;
        if (path === '/api/gl/games/7/tenir/tour') return { round: state.tenir.round, teams: [] };
        if (path === '/api/gl/games/7/chasse') {
          return {
            pages: [],
            total: 0,
            tenues: 0,
            trouvees: 0,
            fouilles: { quota: 2, restantes: 2 },
          };
        }
        if (path === '/api/gl/games/7/tenir/olu') return { lignes: [], moments: {} };
        if (path === '/api/gl/games/7/chasse/fouiller') return FOUILLE;
        if (path === '/api/gl/games/7/chasse/repondre') {
          return {
            correct: false,
            zoneKey: 'z1',
            feedback: 'Pas encore : la page dort ici.',
            piste,
          };
        }
        for (const [fin, reponse] of Object.entries(extra)) {
          if (String(path).startsWith(fin)) {
            return typeof reponse === 'function' ? reponse() : reponse;
          }
        }
        return {};
      });
      return appels;
    };
    /** L'équipe fouille, tombe sur une page, répond « pas encore » : la carte montre le retour. */
    const jusquAuPasEncore = async () => {
      render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
      await waitFor(() => expect(document.querySelector('[data-geste="fouiller"]')).toBeTruthy());
      fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
      await waitFor(() => expect(screen.getByTestId('gl-tenir-fouilles')).toBeInTheDocument());
      await act(async () => {
        await plateauProps.current.onFouille({ x: 0.3, y: 0.4 });
      });
      await screen.findByText('Quel animal gratte la terre ?');
      fireEvent.click(screen.getByLabelText('La carpe'));
      fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
      const retour = await screen.findByTestId('gl-tenir-retour');
      expect(retour).toHaveTextContent('Pas encore : la page dort ici.');
      return retour;
    };
    const FICHE = {
      type: 'fiche',
      code: 'SP0277',
      nom: 'Fourmi magnan',
      texte: 'La réponse se trouve dans la fiche « Fourmi magnan ».',
    };

    test('piste de fiche : le bouton, la feuille en lecture seule, « Revenir au jeu » → la même carte, et l’équipe peut réessayer', async () => {
      const appels = brancherPiste(FICHE, {
        '/api/gl/species/SP0277': {
          species: {
            species_code: 'SP0277',
            type: 'faune',
            nom_commun: 'Fourmi magnan',
            role_ecologique: 'Chasse en colonne sur le sol de la forêt.',
            wikipedia_url: 'https://fr.wikipedia.org/wiki/Dorylus',
            glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Colonie' }],
          },
        },
      });
      const retour = await jusquAuPasEncore();
      expect(screen.getByTestId('gl-tenir-piste-reponse')).toHaveTextContent(FICHE.texte);
      fireEvent.click(within(retour).getByRole('button', { name: 'Ouvrir la fiche' }));
      // La feuille : la fiche, et un seul bouton.
      const feuille = await screen.findByRole('dialog');
      expect(within(feuille).getByRole('heading', { name: 'Fourmi magnan' })).toBeInTheDocument();
      expect(feuille).toHaveTextContent('Chasse en colonne sur le sol de la forêt.');
      const boutons = within(feuille).getAllByRole('button');
      expect(boutons.map((b) => b.textContent)).toEqual(['Revenir au jeu']);
      expect(within(feuille).queryAllByRole('link')).toHaveLength(0);
      expect(feuille.textContent).not.toMatch(/Marquer comme appris|J['’]ai lu|journal/i);
      expect(appels.filter(([p]) => p === '/api/gl/species/SP0277')).toHaveLength(1);
      // La carte du moment n'a pas bougé dessous.
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'retour');
      fireEvent.click(screen.getByTestId('gl-piste-revenir'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // Même carte : le « pas encore », sa piste, « Continuer ».
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'retour');
      expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent(
        'Pas encore : la page dort ici.',
      );
      expect(screen.getByRole('button', { name: 'Ouvrir la fiche' })).toBeInTheDocument();
      // « Continuer », et l'équipe peut réessayer : il lui reste des fouilles.
      fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
      await waitFor(() => expect(document.querySelector('[data-geste="fouiller"]')).toBeTruthy());
    });

    test('piste de glossaire : la fenêtre du mot, en lecture seule', async () => {
      brancherPiste(
        {
          type: 'glossaire',
          code: 'GL0042',
          nom: 'canopée',
          texte: 'La réponse se trouve au mot « canopée » du glossaire.',
        },
        {
          '/api/gl/glossary/GL0042': {
            term: {
              glossary_code: 'GL0042',
              terme: 'canopée',
              categorie: 'ecosysteme',
              definition_courte: 'Le toit de la forêt.',
            },
            relatedTerms: [{ glossary_code: 'GL0043', terme: 'sous-bois' }],
            relatedSpecies: [],
          },
        },
      );
      const retour = await jusquAuPasEncore();
      fireEvent.click(within(retour).getByRole('button', { name: 'Ouvrir le glossaire' }));
      const feuille = await screen.findByRole('dialog');
      await waitFor(() => expect(feuille).toHaveTextContent('Le toit de la forêt.'));
      expect([...feuille.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
        'Revenir au jeu',
      ]);
      expect(feuille).not.toHaveTextContent('sous-bois');
      fireEvent.click(screen.getByTestId('gl-piste-revenir'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'retour');
    });

    test('sans piste : pas de bouton', async () => {
      brancherPiste(null);
      const retour = await jusquAuPasEncore();
      expect(screen.queryByTestId('gl-tenir-piste-reponse')).toBeNull();
      expect(within(retour).queryByRole('button', { name: /Ouvrir/ })).toBeNull();
    });

    test('fiche illisible depuis cette tablette : la feuille ne s’ouvre pas, la carte dit où la trouver', async () => {
      brancherPiste(FICHE, {
        '/api/gl/species/SP0277': () => {
          throw new Error('Permission insuffisante');
        },
      });
      const retour = await jusquAuPasEncore();
      fireEvent.click(within(retour).getByRole('button', { name: 'Ouvrir la fiche' }));
      const repli = await screen.findByTestId('gl-tenir-piste-repli');
      expect(repli.textContent).toBe('La piste : la fiche « Fourmi magnan », dans La nature.');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Ouvrir la fiche' })).toBeNull();
      // Le refus du serveur n'est pas montré à l'équipe.
      expect(document.body.textContent).not.toMatch(/Permission insuffisante/);
    });
  });

  test('partie illisible : l’erreur s’affiche, et « Changer d’équipe » reste à portée', async () => {
    apiGlMock.mockImplementation(async () => {
      throw new Error('Le serveur ne répond pas.');
    });
    const onQuit = vi.fn();
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={onQuit} onEnded={vi.fn()} />);
    expect(await screen.findByText('Le serveur ne répond pas.')).toBeTruthy();
    expect(screen.getByText('Licornes A')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Changer d’équipe' }));
    expect(onQuit).toHaveBeenCalled();
  });

  test('session terminée : la tablette revient au code de la classe avec le message du serveur', async () => {
    // L'erreur est fabriquée à l'appel : celle que lève `apiGL` quand le serveur répond
    // 401 `TEAM_SESSION_TERMINEE`.
    apiGlMock.mockImplementation(async () => {
      throw Object.assign(new Error('Cette tablette n’est plus connectée.'), {
        status: 401,
        teamSessionEnded: true,
      });
    });
    const onEnded = vi.fn();
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={onEnded} />);
    await waitFor(() =>
      expect(onEnded).toHaveBeenCalledWith('Cette tablette n’est plus connectée.'),
    );
  });
  // Audit 30/11/2026, lot 4 (`reloadGame`) : la plus ancienne relecture qui revient la dernière
  // n'écrase pas l'état récent — ni par ses données, ni par son erreur.
  describe('relectures croisées : la réponse la plus récente gagne', () => {
    function brancherEnFile(file) {
      const state = etat();
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/7') {
          let resolve;
          let reject;
          const promise = new Promise((res, rej) => {
            resolve = res;
            reject = rej;
          });
          file.push({ resolve, reject });
          return promise;
        }
        if (path === '/api/gl/games/7/tenir/tour') {
          return Promise.resolve({ round: state.tenir.round, teams: [] });
        }
        if (path === '/api/gl/games/7/chasse') {
          return Promise.resolve({ pages: [], total: 0, tenues: 0, trouvees: 0 });
        }
        if (path === '/api/gl/games/7/tenir/olu')
          return Promise.resolve({ lignes: [], moments: {} });
        return Promise.resolve({});
      });
      return state;
    }
    const nommee = (state, name) => ({ ...state, game: { ...state.game, name } });
    const relire = () => window.dispatchEvent(new CustomEvent(GL_EQUIPE_ETAT_EVENT));

    test('l’ancienne lecture revenue après la récente est ignorée', async () => {
      const file = [];
      const state = brancherEnFile(file);
      render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
      await waitFor(() => expect(file.length).toBe(1));
      act(() => relire());
      await waitFor(() => expect(file.length).toBe(2));
      await act(async () => {
        file[1].resolve(nommee(state, 'récente'));
      });
      await waitFor(() => expect(plateauProps.current?.gameState?.game?.name).toBe('récente'));
      await act(async () => {
        file[0].resolve(nommee(state, 'périmée'));
      });
      expect(plateauProps.current.gameState.game.name).toBe('récente');
    });

    test('l’erreur de l’ancienne lecture ne s’affiche pas par-dessus l’état récent', async () => {
      const file = [];
      const state = brancherEnFile(file);
      render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
      await waitFor(() => expect(file.length).toBe(1));
      act(() => relire());
      await waitFor(() => expect(file.length).toBe(2));
      await act(async () => {
        file[1].resolve(nommee(state, 'récente'));
      });
      await waitFor(() => expect(plateauProps.current?.gameState?.game?.name).toBe('récente'));
      await act(async () => {
        file[0].reject(new Error('Le serveur ne répond pas.'));
      });
      expect(screen.queryByText('Le serveur ne répond pas.')).toBeNull();
    });
  });
});

/**
 * Audit G&L du 02/12, A26 : sortie de la salle de sa partie par le serveur, la tablette se relit ;
 * 401 → l'écran de fin existant ; 200 → le message du temps réel et un réabonnement immédiat.
 * Rendue à la salle, elle se relit (le message s'efface).
 */
describe('GLTeamSessionView — retour en salle (A26)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    tempsReel.socket = { on: vi.fn(), off: vi.fn() };
    tempsReel.options = null;
  });

  const relectures = () => apiGlMock.mock.calls.filter(([p]) => p === '/api/gl/games/7').length;

  test('refus, relecture 200 → message et reessayer() ; retour → relecture, message effacé', async () => {
    brancher(etat());
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={vi.fn()} />);
    await screen.findByTestId('gl-tenir-equipe');
    expect(typeof tempsReel.options?.onRefused).toBe('function');
    const avant = relectures();
    const reessayer = vi.fn(() => true);
    await act(async () => {
      tempsReel.options.onRefused({ gameId: '7', attempts: 1, retryInMs: 15000, reessayer });
    });
    await waitFor(() => expect(screen.getByText(GL_TEMPS_REEL_REFUSE)).toBeInTheDocument());
    expect(relectures()).toBe(avant + 1);
    expect(reessayer).toHaveBeenCalledTimes(1);

    await act(async () => {
      tempsReel.options.onRetour({ gameId: '7' });
    });
    await waitFor(() => expect(screen.queryByText(GL_TEMPS_REEL_REFUSE)).toBeNull());
    expect(relectures()).toBe(avant + 2);
  });

  test('refus, relecture 401 → écran de fin, sans réabonnement', async () => {
    const state = etat();
    brancher(state);
    const onEnded = vi.fn();
    render(<GLTeamSessionView auth={auth} token="tok" onQuit={vi.fn()} onEnded={onEnded} />);
    await screen.findByTestId('gl-tenir-equipe');
    const parDefaut = apiGlMock.getMockImplementation();
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/games/7') {
        throw Object.assign(new Error('Session terminée'), { status: 401 });
      }
      return parDefaut(path);
    });
    const reessayer = vi.fn(() => true);
    await act(async () => {
      tempsReel.options.onRefused({ gameId: '7', attempts: 1, retryInMs: 15000, reessayer });
    });
    await waitFor(() => expect(onEnded).toHaveBeenCalledWith('Session terminée'));
    expect(reessayer).not.toHaveBeenCalled();
    expect(screen.queryByText(GL_TEMPS_REEL_REFUSE)).toBeNull();
  });
});
