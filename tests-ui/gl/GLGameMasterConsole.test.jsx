import { useState } from 'react';
import { describe, test, expect, vi, beforeEach, beforeAll, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { GLGameMasterConsole } from '../../src/gl/components/GLGameMasterConsole.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

vi.mock('../../src/gl/context/GLMascotCatalogContext.jsx', () => ({
  useGLMascotCatalog: () => ({
    // Catalogue G&L = packs publiés du studio ForêtMap (type déduit côté serveur).
    mascots: [
      { id: 'srv-gnome-mousse', label: 'Gnome Mousse', type: 'gnome', source: 'foretmap' },
      { id: 'srv-gnome-flamme', label: 'Gnome Flamme', type: 'gnome', source: 'foretmap' },
      { id: 'srv-licorne-aube', label: 'Licorne Aube', type: 'unicorn', source: 'foretmap' },
      { id: 'srv-olu', label: 'Olu', type: null, source: 'foretmap' },
    ],
    reload: vi.fn(),
  }),
}));

const baseProps = {
  chapters: [{ id: 1, title: 'Chapitre test' }],
  classes: [{ id: 1, name: '6e A', is_active: 1 }],
  gameplaySettings: {},
  selectedTeamId: null,
  onSelectTeam: vi.fn(),
  onGameStateChange: vi.fn(),
  onReloadGame: vi.fn(async () => {}),
};

const loadedGameState = {
  game: {
    id: 42,
    name: 'Partie active',
    status: 'draft',
    class_id: 1,
    chapter_id: 1,
    class_name: '6e A',
    chapter_title: 'Chapitre test',
  },
  teams: [
    { id: 7, name: 'Equipe Alpha', type: 'gnome', mascot_id: 'srv-gnome-mousse', color: '#65a30d' },
    { id: 8, name: 'Equipe Beta', type: 'unicorn', mascot_id: 'gl-licorne-aube', color: '#a855f7' },
  ],
  scores: {},
  pendingActions: [],
};

describe('GLGameMasterConsole', () => {
  beforeAll(async () => {
    // Précharge les sous-sections lazy pour éviter les timeouts en suite complète.
    await Promise.all([
      import('../../src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx'),
      import('../../src/gl/components/mj/GLGameMasterConsoleParties.jsx'),
      import('../../src/gl/components/mj/GLGameMasterConsoleTeams.jsx'),
      import('../../src/gl/components/mj/GLGameMasterConsoleLive.jsx'),
    ]);
  });

  beforeEach(() => {
    window.sessionStorage.clear();
    apiGlMock.mockReset();
    baseProps.onSelectTeam.mockReset();
    baseProps.onGameStateChange.mockReset();
    apiGlMock.mockImplementation((path) => {
      if (String(path).startsWith('/api/gl/games') && !String(path).includes('/42')) {
        return Promise.resolve([
          {
            id: 42,
            name: 'Partie active',
            status: 'draft',
            className: '6e A',
            teamsCount: 1,
          },
        ]);
      }
      return Promise.resolve(null);
    });
  });

  test('affiche la console du prof avec sous-onglets', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={null} />);

    expect(screen.getByRole('heading', { name: 'Console du prof' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Parties' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Équipes & effectifs' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Jeu en direct' })).toBeTruthy();
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games?classId=1'));
  });

  test('recette du 15/12 : le filtre de classe de la liste des parties se garde pour la session', async () => {
    const classes = [
      { id: 1, name: '6e A', is_active: 1 },
      { id: 2, name: '6e B', is_active: 1 },
    ];
    const { unmount } = render(
      <GLGameMasterConsole {...baseProps} classes={classes} gameState={null} />,
    );
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games?classId=1'));
    fireEvent.change(screen.getByLabelText('Classe'), { target: { value: '2' } });
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games?classId=2'));
    unmount();
    apiGlMock.mockClear();
    // Nouveau chargement : la classe choisie revient, pas la première de la liste.
    render(<GLGameMasterConsole {...baseProps} classes={classes} gameState={null} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games?classId=2'));
    expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/games?classId=1');
    expect(screen.getByLabelText('Classe')).toHaveValue('2');
  });

  describe('classe proposée à la première ouverture', () => {
    const classes = [
      { id: 1, name: '6e A', is_active: 1 },
      { id: 2, name: '6e B', is_active: 1 },
    ];
    const enCours = (...rows) =>
      apiGlMock.mockImplementation((path) =>
        Promise.resolve(path === '/api/gl/games?status=live' ? rows : []),
      );

    test('la seule classe qui a une partie en cours', async () => {
      enCours(
        { id: 9, status: 'live', classId: 2 },
        { id: 10, status: 'live', classId: 1, isDemo: true },
      );
      render(<GLGameMasterConsole {...baseProps} classes={classes} gameState={null} />);
      await waitFor(() => expect(screen.getByLabelText('Classe')).toHaveValue('2'));
    });

    test('plusieurs classes en cours : la première, comme avant', async () => {
      enCours({ id: 9, status: 'live', classId: 2 }, { id: 10, status: 'live', classId: 1 });
      render(<GLGameMasterConsole {...baseProps} classes={classes} gameState={null} />);
      await waitFor(() => expect(screen.getByLabelText('Classe')).toHaveValue('1'));
    });

    test('une partie ouverte : la sienne', async () => {
      enCours({ id: 9, status: 'live', classId: 1 });
      render(
        <GLGameMasterConsole
          {...baseProps}
          classes={classes}
          gameState={{ ...loadedGameState, game: { ...loadedGameState.game, class_id: 2 } }}
        />,
      );
      await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games?classId=2'));
      expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/games?classId=1');
    });
  });

  test('« L’album d’Olu » s’ouvre depuis la ligne d’une partie, à côté des marges', async () => {
    await import('../../src/gl/components/mj/GLAlbumOluProf.jsx');
    apiGlMock.mockImplementation((path) => {
      if (String(path).startsWith('/api/gl/olu/album')) {
        return Promise.resolve({ pages: [], partie: { gameId: 42, classId: 1, plateau: 1 } });
      }
      if (String(path).startsWith('/api/gl/games') && !String(path).includes('/42')) {
        return Promise.resolve([
          { id: 42, name: 'Partie active', status: 'live', className: '6e A', teamsCount: 1 },
        ]);
      }
      return Promise.resolve(null);
    });
    render(<GLGameMasterConsole {...baseProps} gameState={null} />);
    const [bouton] = await screen.findAllByRole('button', { name: "L'album d'Olu" });
    expect(bouton.previousElementSibling).toHaveTextContent('Marges du copiste');
    fireEvent.click(bouton);
    expect(await screen.findByRole('dialog', { name: "L'album d'Olu" })).toBeTruthy();
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/olu/album?gameId=42');
    expect(await screen.findByText('Les pages arrivent au camp de chaque monde.')).toBeTruthy();
  });

  test('« Marges du copiste » ouvre le mode grand texte pour la classe de la partie', async () => {
    await import('../../src/gl/components/mj/GLCopisteMargesProf.jsx');
    apiGlMock.mockImplementation((path) => {
      if (String(path).startsWith('/api/gl/copiste/marges')) {
        return Promise.resolve({
          compteurs: { pagesSelene: 1, notesAllumees: 1, notesTotal: 41 },
          liasses: [
            {
              liasse: 'copiste-p1',
              titre: 'Le premier monde',
              notes: [
                {
                  code: 'cop-p1-01',
                  titre: 'Le café',
                  texte: 'pardon pour la tache',
                  allumee: true,
                },
                {
                  code: 'cop-p1-02',
                  titre: 'Comment on entre',
                  texte: 'elle écrit',
                  allumee: false,
                },
              ],
            },
          ],
          enveloppes: [],
          partie: {
            gameId: 42,
            classId: 1,
            plateau: 1,
            dessin: 'baobab',
            tenir: true,
            terminee: false,
            enveloppeOuverte: false,
            doubleFondOuvert: false,
            dernierMonde: false,
          },
        });
      }
      if (String(path).startsWith('/api/gl/games') && !String(path).includes('/42')) {
        return Promise.resolve([
          { id: 42, name: 'Partie active', status: 'live', className: '6e A', teamsCount: 1 },
        ]);
      }
      return Promise.resolve(null);
    });
    render(<GLGameMasterConsole {...baseProps} gameState={null} />);
    const actions = await screen.findAllByRole('button', { name: 'Marges du copiste' });
    expect(screen.queryByTestId('gl-copiste-marges')).toBeNull();
    fireEvent.click(actions[0]);

    const bloc = await screen.findByTestId('gl-copiste-marges');
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/copiste/marges?gameId=42');
    expect(bloc.classList.contains('gl-copiste-marges--grand-texte')).toBe(true);
    expect(within(bloc).getByText('pardon pour la tache')).toBeTruthy();
    // Une note éteinte reste une ligne pointillée : l'écran peut être projeté.
    expect(bloc.textContent).not.toContain('elle écrit');
    // Partie non terminée : rien à ouvrir.
    expect(screen.queryByRole('button', { name: /Ouvrir l'enveloppe/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByTestId('gl-copiste-marges')).toBeNull());
  });

  test('affiche la bannière partie active et le formulaire d’édition', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={loadedGameState} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Partie active' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Enregistrer la partie' })).toBeNull();
    expect(document.querySelector('.gl-active-game-banner .gl-badge')).toBeTruthy();
  });

  test('réinitialise l’équipe sélectionnée au chargement d’une partie', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={null} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Ouvrir' }).length).toBeGreaterThan(0);
    });

    apiGlMock.mockResolvedValueOnce(loadedGameState);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ouvrir' })[0]);

    await waitFor(() => {
      expect(baseProps.onSelectTeam).toHaveBeenCalledWith(null);
      expect(baseProps.onGameStateChange).toHaveBeenCalled();
    });
  });

  test('recette du 15/12 : une équipe ajoutée s’appelle « Équipe Gnomes … », avec l’accent', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={loadedGameState} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Équipes & effectifs' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ajouter équipe Gnome' }, { timeout: 5000 }),
    );
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/games/42/teams',
        'POST',
        expect.objectContaining({ name: expect.stringMatching(/^Équipe Gnomes \d{3}$/) }),
      ),
    );
  });

  test('affiche un menu déroulant de mascottes filtré par type d’équipe', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={loadedGameState} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Équipes & effectifs' }));

    const mascotSelect = await screen.findByLabelText('Mascotte', {}, { timeout: 5000 });
    expect(mascotSelect.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'Gnome Mousse' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Gnome Flamme' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Licorne Aube' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Olu' })).toBeNull();
    // Aucun id `gl-*` codé en dur : défaut = premier gnome publié pas encore pris (Alpha a Mousse).
    expect(mascotSelect.value).toBe('srv-gnome-flamme');

    // « Tous » : l'autre peuple et les packs sans peuple deviennent accessibles.
    fireEvent.click(screen.getByLabelText(/Tous les packs mascotte/));
    expect(screen.getByRole('option', { name: 'Licorne Aube' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Olu' })).toBeTruthy();
  });

  test('équipe sur un pack dépublié : id conservé, marqué « (pack dépublié) »', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={loadedGameState} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Équipes & effectifs' }));
    await screen.findByLabelText('Mascotte', {}, { timeout: 5000 });

    expect(screen.getAllByText('gl-licorne-aube (pack dépublié)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Gnome Mousse').length).toBeGreaterThan(0);

    const betaRow = screen.getAllByText('Equipe Beta')[0].closest('tr');
    fireEvent.click(within(betaRow).getByRole('button', { name: 'Modifier' }));
    const mascotSelect = screen.getByLabelText('Mascotte');
    await waitFor(() => expect(mascotSelect.value).toBe('gl-licorne-aube'));
    expect(screen.getByRole('option', { name: 'gl-licorne-aube (pack dépublié)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Licorne Aube' })).toBeTruthy();
  });

  test('empty state équipes sans partie chargée', async () => {
    render(<GLGameMasterConsole {...baseProps} gameState={null} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Équipes & effectifs' }));

    await waitFor(() => {
      expect(screen.getByText(/Sélectionnez ou créez une partie/i)).toBeTruthy();
    });
  });

  describe('formulaire de partie (J28, N2)', () => {
    /** Harnais qui garde `gameState` comme le parent : la réponse du PUT revient en props. */
    function Harness({ initial }) {
      const [state, setState] = useState(initial);
      return (
        <GLGameMasterConsole
          {...baseProps}
          gameState={state}
          onGameStateChange={(next) => setState(next)}
        />
      );
    }

    function putCalls() {
      return apiGlMock.mock.calls.filter(
        ([path, method]) => path === '/api/gl/games/42' && method === 'PUT',
      );
    }

    function stateWith(gamePatch, extra = {}) {
      return {
        ...loadedGameState,
        ...extra,
        game: { ...loadedGameState.game, ...gamePatch },
      };
    }

    function installPut(handler) {
      const base = apiGlMock.getMockImplementation();
      apiGlMock.mockImplementation((path, method, body) => {
        if (path === '/api/gl/games/42' && method === 'PUT') return handler(body);
        return base(path, method, body);
      });
    }

    let confirmSpy;
    beforeEach(() => {
      confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    });
    afterEach(() => confirmSpy.mockRestore());

    test('J28 : en pause (jeu classique), renommer n’envoie pas le chapitre inchangé', async () => {
      const initial = stateWith({ status: 'paused' });
      installPut((body) => Promise.resolve(stateWith({ status: 'paused', name: body.name }, {})));
      render(<Harness initial={initial} />);
      const input = await screen.findByDisplayValue('Partie active', {}, { timeout: 5000 });
      fireEvent.change(input, { target: { value: 'Partie renommée' } });
      await waitFor(() => expect(putCalls().length).toBe(1), { timeout: 3000 });
      const body = putCalls()[0][2];
      expect(body.name).toBe('Partie renommée');
      expect(body).not.toHaveProperty('chapterId');
    });

    test('J28 : « Tenir » en pause, renommer n’envoie pas le chapitre', async () => {
      const initial = stateWith({ status: 'paused' }, { tenir: { enabled: true } });
      installPut((body) =>
        Promise.resolve(
          stateWith({ status: 'paused', name: body.name }, { tenir: { enabled: true } }),
        ),
      );
      render(<Harness initial={initial} />);
      const input = await screen.findByDisplayValue('Partie active', {}, { timeout: 5000 });
      fireEvent.change(input, { target: { value: 'Partie Tenir' } });
      await waitFor(() => expect(putCalls().length).toBe(1), { timeout: 3000 });
      expect(putCalls()[0][2]).not.toHaveProperty('chapterId');
    });

    test('N2 : un chapitre choisi pendant l’envoi du nom n’est pas écrasé par la réponse', async () => {
      const chapters = [
        { id: 1, title: 'Chapitre test', plateau_number: 1 },
        { id: 2, title: 'Chapitre deux', plateau_number: 2 },
      ];
      const initial = stateWith({ status: 'draft' });
      let releaseFirst;
      installPut((body) => {
        if (putCalls().length === 1) {
          return new Promise((resolve) => {
            releaseFirst = () =>
              resolve(stateWith({ status: 'draft', name: body.name, chapter_id: 1 }));
          });
        }
        return Promise.resolve(
          stateWith({ status: 'draft', name: body.name, chapter_id: body.chapterId ?? 1 }),
        );
      });
      function HarnessChapters() {
        const [state, setState] = useState(initial);
        return (
          <GLGameMasterConsole
            {...baseProps}
            chapters={chapters}
            gameState={state}
            onGameStateChange={(next) => setState(next)}
          />
        );
      }
      render(<HarnessChapters />);
      const input = await screen.findByDisplayValue('Partie active', {}, { timeout: 5000 });
      fireEvent.change(input, { target: { value: 'Nom tapé' } });
      await waitFor(() => expect(putCalls().length).toBe(1), { timeout: 3000 });

      // PUT du nom en vol : le prof choisit le chapitre 2.
      await act(async () => {
        fireEvent.change(screen.getByDisplayValue('Plateau 1 — Chapitre test'), {
          target: { value: '2' },
        });
      });
      expect(screen.getByDisplayValue('Plateau 2 — Chapitre deux')).toBeTruthy();

      await act(async () => {
        releaseFirst();
      });
      // La réponse (chapitre 1) ne ramène pas le menu en arrière…
      expect(screen.getByDisplayValue('Plateau 2 — Chapitre deux')).toBeTruthy();
      expect(screen.getByDisplayValue('Nom tapé')).toBeTruthy();
      // … et le chapitre part au PUT suivant.
      await waitFor(() => expect(putCalls().length).toBe(2), { timeout: 3000 });
      expect(putCalls()[1][2].chapterId).toBe(2);
      expect(putCalls()[1][2].name).toBe('Nom tapé');
    });
  });
});
