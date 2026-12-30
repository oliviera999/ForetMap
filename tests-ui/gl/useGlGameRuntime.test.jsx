import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: vi.fn() }));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { io } from 'socket.io-client';
import { useGlGameRuntime, pickGuestChapter } from '../../src/gl/hooks/useGlGameRuntime.js';
import { resetGlSocketClientForTests } from '../../src/gl/realtime/glSocketClient.js';
import { GL_DEFAULT_GAMEPLAY } from '../../src/gl/utils/glGameplayRules.js';
import { GL_TEMPS_REEL_REFUSE } from '../../src/gl/constants/tempsReel.js';

function makeFakeSocket() {
  // Plusieurs écouteurs par évènement, comme une vraie socket (lot reseau-1 : la relecture de
  // secours écoute aussi `connect` et `disconnect`) ; `handlers[event]()` les appelle tous.
  const handlers = {};
  const listeners = {};
  return {
    handlers,
    connected: false,
    on: vi.fn((event, cb) => {
      (listeners[event] ||= []).push(cb);
      handlers[event] = (...args) => listeners[event].forEach((fn) => fn(...args));
    }),
    off: vi.fn((event, cb) => {
      listeners[event] = (listeners[event] || []).filter((fn) => cb && fn !== cb);
      if (!listeners[event].length) delete handlers[event];
    }),
    emit: vi.fn(),
    close: vi.fn(),
    disconnect: vi.fn(),
  };
}

function defaultProps(overrides = {}) {
  return {
    token: 'tok',
    auth: { userType: 'gl_player', userId: 7, teamId: null, gameId: null },
    isGuest: false,
    isAdmin: false,
    updateSession: vi.fn(),
    setError: vi.fn(),
    isMjMapControls: false,
    showStaffAdminUi: false,
    showsPlayerChrome: true,
    setNarrationToast: vi.fn(),
    setTurnToast: vi.fn(),
    setRoundToast: vi.fn(),
    setSpellRejectedToast: vi.fn(),
    ...overrides,
  };
}

/** Routeur apiGL minimal : réponses par URL exacte, {} sinon. */
function mockApiRoutes(routes) {
  vi.mocked(apiGL).mockImplementation(async (url) => {
    if (url in routes) {
      const value = routes[url];
      return typeof value === 'function' ? value() : value;
    }
    return {};
  });
}

function renderRuntime(props) {
  return renderHook((p) => useGlGameRuntime(p), { initialProps: props });
}

describe('useGlGameRuntime', () => {
  beforeEach(() => {
    resetGlSocketClientForTests();
    vi.mocked(apiGL).mockReset();
    vi.mocked(io).mockReset();
    vi.mocked(io).mockImplementation(() => makeFakeSocket());
  });

  afterEach(() => {
    resetGlSocketClientForTests();
  });

  describe('la partie ouverte par le prof survit au rechargement', () => {
    const CLE = 'gl.console.partieOuverte';
    const prof = (userId = '3') =>
      defaultProps({
        auth: { userType: 'gl_admin', userId, displayName: 'Prof Test' },
        isAdmin: true,
        showStaffAdminUi: true,
        showsPlayerChrome: false,
      });
    const partie = (id) => ({ game: { id, status: 'live' }, teams: [] });

    beforeEach(() => window.sessionStorage.clear());

    it('notée à l’ouverture, rouverte au montage suivant', async () => {
      mockApiRoutes({ '/api/gl/games/42': partie(42) });
      const { result, unmount } = renderRuntime(prof());
      expect(result.current.activeGameId).toBeNull();
      act(() => result.current.setActiveGameId(42));
      await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
      unmount();

      const { result: suivant } = renderRuntime(prof());
      expect(suivant.current.activeGameId).toBe(42);
      await waitFor(() => expect(suivant.current.gameState?.game?.id).toBe(42));
    });

    it.each([403, 404])('refusée ou disparue (%i) : la liste, sans erreur', async (status) => {
      window.sessionStorage.setItem(CLE, JSON.stringify({ compte: 'gl_admin:3', gameId: 42 }));
      mockApiRoutes({
        '/api/gl/games/42': () => {
          throw Object.assign(new Error('Partie introuvable'), { status });
        },
      });
      const props = prof();
      const { result } = renderRuntime(props);
      expect(result.current.activeGameId).toBe(42);
      await waitFor(() => expect(result.current.activeGameId).toBeNull());
      expect(window.sessionStorage.getItem(CLE)).toBeNull();
      expect(props.setError).not.toHaveBeenCalledWith('Partie introuvable');
    });

    it('ne passe pas d’un compte à l’autre, ni à un élève', async () => {
      window.sessionStorage.setItem(CLE, JSON.stringify({ compte: 'gl_admin:3', gameId: 42 }));
      mockApiRoutes({ '/api/gl/games/42': partie(42) });
      const { result: autreProf, unmount } = renderRuntime(prof('4'));
      expect(autreProf.current.activeGameId).toBeNull();
      unmount();
      const { result: eleve, unmount: fermer } = renderRuntime(defaultProps());
      expect(eleve.current.activeGameId).toBeNull();
      fermer();

      // Changement de compte sans démontage : la partie du premier quitte l'écran.
      const { result, rerender } = renderRuntime(prof());
      await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
      rerender(prof('4'));
      await waitFor(() => expect(result.current.activeGameId).toBeNull());
      expect(result.current.gameState).toBeNull();
    });

    it('la vue d’un élève prise par le prof garde la partie, et ne note rien', async () => {
      mockApiRoutes({ '/api/gl/games/42': partie(42) });
      const { result, rerender } = renderRuntime(prof());
      act(() => result.current.setActiveGameId(42));
      await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
      const note = window.sessionStorage.getItem(CLE);
      rerender(defaultProps());
      expect(result.current.activeGameId).toBe(42);
      expect(window.sessionStorage.getItem(CLE)).toBe(note);
      rerender(prof());
      expect(result.current.activeGameId).toBe(42);
    });
  });

  it('joueur connecté : charge chapitres/config/profil, pose la partie active et gameState', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [{ id: 1, slug: 'ch1', title: 'Chapitre 1' }],
      '/api/gl/auth/config': { modules: {}, title: 'GL' },
      '/api/gl/auth/me': {
        auth: { userType: 'gl_player', userId: 7, gameId: 42 },
        profile: { id: 7, displayName: 'Luna' },
      },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: true } },
      '/api/gl/games/42': { game: { id: 42, status: 'live' }, teams: [{ id: 5, name: 'Gnomes' }] },
    });
    const props = defaultProps();
    const { result } = renderRuntime(props);

    await waitFor(() => expect(result.current.activeGameId).toBe(42));
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
    expect(result.current.chapters).toEqual([{ id: 1, slug: 'ch1', title: 'Chapitre 1' }]);
    expect(result.current.glConfig?.title).toBe('GL');
    expect(result.current.glProfile).toEqual({ id: 7, displayName: 'Luna' });
    expect(result.current.gameplaySettings.turnsEnabled).toBe(true);
    expect(result.current.turnsEnabled).toBe(true);
    expect(props.updateSession).toHaveBeenCalledWith({
      auth: { userType: 'gl_player', userId: 7, gameId: 42 },
    });
    // View model normalisé : équipes présentes, tableaux par défaut sinon.
    expect(result.current.gameState.teams).toEqual([{ id: 5, name: 'Gnomes' }]);
    expect(result.current.gameState.markers).toEqual([]);
  });

  it('invité : charge chapitres/config + chapitre de démo, sans profil ni partie', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [{ id: 1, slug: 'intro', title: 'Intro' }],
      '/api/gl/auth/config': { modules: {} },
      '/api/gl/chapters/intro': { chapter: { plateau_number: 2, title: 'Intro' } },
    });
    const props = defaultProps({ isGuest: true, auth: { userType: 'gl_guest' } });
    const { result } = renderRuntime(props);

    await waitFor(() =>
      expect(result.current.guestChapter).toEqual({ plateau_number: 2, title: 'Intro' }),
    );
    const calledUrls = vi.mocked(apiGL).mock.calls.map((call) => call[0]);
    expect(calledUrls).not.toContain('/api/gl/auth/me');
    expect(calledUrls).not.toContain('/api/gl/gameplay-settings');
    expect(result.current.activeGameId).toBeNull();
    expect(result.current.gameState).toBeNull();
    expect(result.current.gameplaySettings).toEqual(GL_DEFAULT_GAMEPLAY);
  });

  it('invité : la vitrine sert le premier monde (plus petit plateau_number non nul)', async () => {
    // Ancien ordre de la prod (0, 10, 10, 20…) : « test » et « foret-magique » passent devant.
    mockApiRoutes({
      '/api/gl/chapters': [
        { id: 2, slug: 'test', title: 'ttt', order_index: 0, plateau_number: null },
        { id: 1, slug: 'foret-magique', title: 'Forêt', order_index: 10, plateau_number: null },
        { id: 4, slug: 'aride-chaud', title: 'Aride chaud', order_index: 10, plateau_number: 2 },
        {
          id: 3,
          slug: 'tropiques-africains',
          title: 'Tropiques africains',
          order_index: 10,
          plateau_number: 1,
        },
        { id: 5, slug: 'tempere-atlantique', order_index: 20, plateau_number: 3 },
      ],
      '/api/gl/auth/config': { modules: {} },
      '/api/gl/chapters/tropiques-africains': {
        chapter: { plateau_number: 1, title: 'Tropiques africains' },
      },
    });
    const props = defaultProps({ isGuest: true, auth: { userType: 'gl_guest' } });
    const { result } = renderRuntime(props);
    await waitFor(() =>
      expect(result.current.guestChapter).toEqual({
        plateau_number: 1,
        title: 'Tropiques africains',
      }),
    );
    const calledUrls = vi.mocked(apiGL).mock.calls.map((call) => call[0]);
    expect(calledUrls).not.toContain('/api/gl/chapters/test');
  });

  it('pickGuestChapter : sans numéro de plateau, le premier de la liste', () => {
    expect(pickGuestChapter([{ slug: 'a' }, { slug: 'b', plateau_number: 0 }])).toEqual({
      slug: 'a',
    });
    expect(pickGuestChapter([])).toBeNull();
    expect(pickGuestChapter(null)).toBeNull();
  });

  it('socket temps réel : abonnement à la partie, toasts et rechargement sur événement', async () => {
    const fakeSocket = makeFakeSocket();
    vi.mocked(io).mockImplementation(() => fakeSocket);
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: {} },
      '/api/gl/games/42': { game: { id: 42 }, teams: [] },
    });
    const props = defaultProps();
    const { result, unmount } = renderRuntime(props);

    await waitFor(() => expect(io).toHaveBeenCalledTimes(1));
    expect(io.mock.calls[0][1]).toMatchObject({ path: '/socket.io', auth: { token: 'tok' } });
    await waitFor(() => expect(fakeSocket.handlers['gl:game:event']).toBeTypeOf('function'));

    act(() => {
      fakeSocket.connected = true;
      fakeSocket.handlers.connect();
    });
    expect(fakeSocket.emit).toHaveBeenCalledWith('subscribe:gl-game', { gameId: '42' });

    const gamesCallsBefore = vi
      .mocked(apiGL)
      .mock.calls.filter((call) => call[0] === '/api/gl/games/42').length;
    await act(async () => {
      fakeSocket.handlers['gl:game:event']({
        gameId: 42,
        eventType: 'narration',
        payload: { text: 'Bienvenue au royaume' },
      });
    });
    expect(props.setNarrationToast).toHaveBeenCalledWith({
      text: 'Bienvenue au royaume',
      ts: expect.any(Number),
    });
    await waitFor(() => {
      const gamesCallsAfter = vi
        .mocked(apiGL)
        .mock.calls.filter((call) => call[0] === '/api/gl/games/42').length;
      expect(gamesCallsAfter).toBe(gamesCallsBefore + 1);
    });

    // Événement d'une autre partie : ignoré (ni toast ni rechargement).
    props.setNarrationToast.mockClear();
    await act(async () => {
      fakeSocket.handlers['gl:game:event']({
        gameId: 99,
        eventType: 'narration',
        payload: { text: 'ailleurs' },
      });
    });
    expect(props.setNarrationToast).not.toHaveBeenCalled();

    expect(result.current.activeGameId).toBe(42);
    unmount();
    expect(fakeSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  /**
   * Audit G&L du 02/12, A26 : la partie refusée par le serveur affiche le message du temps réel,
   * se relit, et — la relecture passée — réessaie l'abonnement tout de suite ; rendue à la salle
   * (`gl:game:subscribed`), elle se relit encore (les évènements manqués ne sont pas rejoués).
   */
  it('A26 : refus → message, relecture puis réabonnement immédiat ; accusé → relecture', async () => {
    const fakeSocket = makeFakeSocket();
    vi.mocked(io).mockImplementation(() => fakeSocket);
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: {} },
      '/api/gl/games/42': { game: { id: 42 }, teams: [] },
    });
    const props = defaultProps();
    const { result } = renderRuntime(props);
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
    await waitFor(() => expect(fakeSocket.handlers['gl:game:event']).toBeTypeOf('function'));
    act(() => {
      fakeSocket.connected = true;
      fakeSocket.handlers.connect();
    });
    const relectures = () =>
      vi.mocked(apiGL).mock.calls.filter((call) => call[0] === '/api/gl/games/42').length;
    const abonnements = () =>
      fakeSocket.emit.mock.calls.filter(([n]) => n === 'subscribe:gl-game').length;
    const avant = relectures();
    const abonnesAvant = abonnements();
    props.setError.mockClear();

    await act(async () => {
      fakeSocket.handlers['gl:game:subscription-refused']({ gameId: '42', error: 'refus' });
    });
    expect(props.setError).toHaveBeenCalledWith(GL_TEMPS_REEL_REFUSE);
    await waitFor(() => expect(relectures()).toBe(avant + 1));
    await waitFor(() => expect(abonnements()).toBe(abonnesAvant + 1));
    expect(props.setError.mock.calls.at(-1)[0]).toBe(GL_TEMPS_REEL_REFUSE);

    await act(async () => {
      fakeSocket.handlers['gl:game:subscribed']({ gameId: '42' });
    });
    await waitFor(() => expect(relectures()).toBe(avant + 2));
    await waitFor(() => expect(props.setError.mock.calls.at(-1)[0]).toBe(''));
  });

  it('A26 : refus et relecture refusée → le message reste, pas de réabonnement immédiat', async () => {
    const fakeSocket = makeFakeSocket();
    vi.mocked(io).mockImplementation(() => fakeSocket);
    let refuse = false;
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: {} },
      '/api/gl/games/42': () => {
        if (refuse) throw Object.assign(new Error('Accès partie refusé'), { status: 403 });
        return { game: { id: 42 }, teams: [] };
      },
    });
    const props = defaultProps();
    const { result } = renderRuntime(props);
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
    act(() => {
      fakeSocket.connected = true;
      fakeSocket.handlers.connect();
    });
    const abonnesAvant = fakeSocket.emit.mock.calls.filter(
      ([n]) => n === 'subscribe:gl-game',
    ).length;
    refuse = true;
    await act(async () => {
      fakeSocket.handlers['gl:game:subscription-refused']({ gameId: '42' });
    });
    await waitFor(() => expect(props.setError.mock.calls.at(-1)[0]).toBe(GL_TEMPS_REEL_REFUSE));
    expect(props.setError).toHaveBeenCalledWith('Accès partie refusé');
    expect(fakeSocket.emit.mock.calls.filter(([n]) => n === 'subscribe:gl-game').length).toBe(
      abonnesAvant,
    );
  });

  it('socket : turn_change, round_start et spell_cast_rejected alimentent les bons toasts', async () => {
    const fakeSocket = makeFakeSocket();
    vi.mocked(io).mockImplementation(() => fakeSocket);
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: {} },
      '/api/gl/games/42': { game: { id: 42 }, teams: [] },
    });
    const props = defaultProps();
    renderRuntime(props);
    await waitFor(() => expect(fakeSocket.handlers['gl:game:event']).toBeTypeOf('function'));

    await act(async () => {
      fakeSocket.handlers['gl:game:event']({
        gameId: 42,
        eventType: 'turn_change',
        payload: { teamId: 5 },
      });
      fakeSocket.handlers['gl:game:event']({
        gameId: 42,
        eventType: 'round_start',
        payload: { roundNumber: 3 },
      });
      fakeSocket.handlers['gl:game:event']({
        gameId: 42,
        eventType: 'spell_cast_rejected',
        payload: { spellName: 'Brume' },
      });
    });
    expect(props.setTurnToast).toHaveBeenCalledWith({ teamId: 5, ts: expect.any(Number) });
    expect(props.setRoundToast).toHaveBeenCalledWith({ roundNumber: 3, ts: expect.any(Number) });
    expect(props.setSpellRejectedToast).toHaveBeenCalledWith({
      spellName: 'Brume',
      ts: expect.any(Number),
    });
  });

  it('recordDiceRoll : tirage local sans appel API hors partie en cours', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: false } },
      '/api/gl/games/42': { game: { id: 42 }, teams: [] },
    });
    const props = defaultProps();
    const { result } = renderRuntime(props);
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));

    const before = vi.mocked(apiGL).mock.calls.length;
    let roll;
    await act(async () => {
      roll = await result.current.recordDiceRoll({ count: 2 });
    });
    expect(roll.values).toHaveLength(2);
    expect(roll.total).toBe(roll.values[0] + roll.values[1]);
    expect(vi.mocked(apiGL).mock.calls.length).toBe(before);
  });

  it('recordDiceRoll : en partie en cours, affiche le tirage SERVEUR (GL4)', async () => {
    const diceCalls = [];
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42, teamId: 5 } },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: false } },
      '/api/gl/games/42': { game: { id: 42, status: 'live' }, teams: [{ id: 5, name: 'A' }] },
    });
    const baseImpl = vi.mocked(apiGL).getMockImplementation();
    vi.mocked(apiGL).mockImplementation(async (url, method, body) => {
      if (url === '/api/gl/games/42/teams/5/dice-roll') {
        diceCalls.push({ method, body });
        return { eventType: 'dice_roll', payload: { values: [6, 1], total: 7 } };
      }
      return baseImpl(url, method, body);
    });
    const props = defaultProps({
      auth: { userType: 'gl_player', userId: 7, teamId: 5, gameId: 42 },
    });
    const { result } = renderRuntime(props);
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));

    let roll;
    await act(async () => {
      roll = await result.current.recordDiceRoll({ count: 2 });
    });
    expect(diceCalls).toEqual([{ method: 'POST', body: { count: 2 } }]);
    // J24 : le jet rend aussi l'équipe pour laquelle il a été enregistré.
    expect(roll).toMatchObject({ values: [6, 1], total: 7 });
    expect(roll.teamId).toBe(5);
  });

  // J24 (audit G&L 2026-12-01) — le jet était enregistré pour l'équipe de l'envoi, mais
  // l'avancée relisait l'équipe sélectionnée à l'arrivée du résultat : le MJ lance pour A,
  // sélectionne B pendant l'animation, et c'est le pion de B qui avançait du total de A.
  it('recordDiceRoll puis handleDiceRollAdvance : l’équipe du jet avance, pas la sélection (J24)', async () => {
    const moves = [];
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': { modules: { virtualDiceEnabled: true } },
      '/api/gl/auth/me': { auth: { userType: 'gl_admin', userId: 1 } },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: false } },
      '/api/gl/games/42': {
        game: { id: 42, status: 'live', board_movement_mode: 'numbered_path' },
        teams: [
          { id: 5, name: 'A', position_marker_id: 101 },
          { id: 6, name: 'B', position_marker_id: 101 },
        ],
        markers: [
          { id: 101, label: 'Départ', order_index: 0, x_pct: 10, y_pct: 10 },
          { id: 102, label: 'Un', order_index: 1, x_pct: 20, y_pct: 10 },
          { id: 103, label: 'Deux', order_index: 2, x_pct: 30, y_pct: 10 },
          { id: 104, label: 'Trois', order_index: 3, x_pct: 40, y_pct: 10 },
        ],
      },
    });
    const baseImpl = vi.mocked(apiGL).getMockImplementation();
    vi.mocked(apiGL).mockImplementation(async (url, method, body) => {
      if (url === '/api/gl/games/42/teams/5/dice-roll') {
        return { eventType: 'dice_roll', payload: { values: [2], total: 2 } };
      }
      if (url === '/api/gl/games/42/events' && method === 'POST') {
        moves.push(body);
        return {};
      }
      return baseImpl(url, method, body);
    });
    const props = defaultProps({
      auth: { userType: 'gl_admin', userId: 1 },
      isAdmin: true,
      isMjMapControls: true,
      showStaffAdminUi: true,
      showsPlayerChrome: false,
    });
    const { result } = renderRuntime(props);
    act(() => {
      result.current.setActiveGameId(42);
    });
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));
    await waitFor(() => expect(result.current.canDiceAdvancePath).toBe(true));
    act(() => {
      result.current.setSelectedTeamId(5);
    });

    let roll;
    await act(async () => {
      roll = await result.current.recordDiceRoll({ count: 1 });
    });
    expect(roll).toMatchObject({ values: [2], total: 2, teamId: 5 });

    // Pendant l'animation, le MJ sélectionne l'équipe B.
    act(() => {
      result.current.setSelectedTeamId(6);
    });
    await act(async () => {
      await result.current.handleDiceRollAdvance(roll);
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      teamId: 5,
      eventType: 'move',
      payload: { markerId: 103 },
    });
  });

  it('« Tenir à deux » : le lanceur de dés classique du plateau ne se montre pas (les dés se lancent depuis « Jouer le tour »)', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': { modules: { virtualDiceEnabled: true } },
      '/api/gl/auth/me': { auth: { userType: 'gl_admin', userId: 1 } },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: true } },
      '/api/gl/games/42': {
        game: { id: 42, status: 'live', board_movement_mode: 'numbered_path' },
        teams: [{ id: 5, name: 'A' }],
        tenir: { enabled: true, surface: 'tableau' },
      },
    });
    const { result } = renderRuntime(
      defaultProps({
        auth: { userType: 'gl_admin', userId: 1 },
        isAdmin: true,
        isMjMapControls: true,
        showStaffAdminUi: true,
        showsPlayerChrome: false,
      }),
    );
    await waitFor(() => expect(result.current.modules.virtualDiceEnabled).toBe(true));
    act(() => {
      result.current.setActiveGameId(42);
    });
    await waitFor(() => expect(result.current.gameState?.tenir?.enabled).toBe(true));
    expect(result.current.virtualDiceEnabled).toBe(false);
    expect(result.current.canRollDiceThisRound).toBe(false);
    expect(result.current.canDiceAdvancePath).toBe(false);
  });

  it('recordDiceRoll : refuse sans équipe active quand le jeu en tours est actif', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: { turnsEnabled: true } },
      '/api/gl/games/42': { game: { id: 42 }, teams: [] },
    });
    const props = defaultProps(); // auth.teamId null, pas MJ → aucune équipe active
    const { result } = renderRuntime(props);
    await waitFor(() => expect(result.current.turnsEnabled).toBe(true));
    await waitFor(() => expect(result.current.gameState?.game?.id).toBe(42));

    let roll;
    await act(async () => {
      roll = await result.current.recordDiceRoll({ count: 1 });
    });
    expect(roll).toBeNull();
    expect(props.setError).toHaveBeenCalledWith('Choisissez une équipe avant de lancer les dés.');
  });

  it('markerArrivalEnabled : suit qcmMjOnly pour un joueur, toujours vrai côté staff', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7 } },
      '/api/gl/gameplay-settings': { settings: { qcmMjOnly: true } },
    });
    const props = defaultProps();
    const { result, rerender } = renderRuntime(props);
    await waitFor(() => expect(result.current.gameplaySettings.qcmMjOnly).toBe(true));
    expect(result.current.markerArrivalEnabled).toBe(false);

    rerender(defaultProps({ showStaffAdminUi: true, isMjMapControls: true, isAdmin: true }));
    expect(result.current.markerArrivalEnabled).toBe(true);
  });

  it('markerArrivalEnabled : faux en « Tenir à deux » pour un élève (la carte du moment pose la question), vrai pour le prof', async () => {
    mockApiRoutes({
      '/api/gl/chapters': [],
      '/api/gl/auth/config': {},
      '/api/gl/auth/me': { auth: { userType: 'gl_player', userId: 7, gameId: 42 } },
      '/api/gl/gameplay-settings': { settings: { qcmMjOnly: false } },
      '/api/gl/games/42': {
        game: { id: 42, status: 'live' },
        teams: [{ id: 5, name: 'Gnomes' }],
        tenir: { enabled: true, surface: 'tablette' },
      },
    });
    const { result, rerender } = renderRuntime(defaultProps());
    await waitFor(() => expect(result.current.gameState?.tenir?.enabled).toBe(true));
    expect(result.current.markerArrivalEnabled).toBe(false);
    // Le plateau du prof garde sa fenêtre de case (« Si vous l'appliquez… »).
    rerender(defaultProps({ showStaffAdminUi: true, isMjMapControls: true, isAdmin: true }));
    expect(result.current.markerArrivalEnabled).toBe(true);
  });
  // Audit 30/11/2026, lot 4 (`reloadGame`) : deux relectures croisées — la plus ancienne revient
  // la dernière. Seule la réponse la plus récente s'applique, erreurs comprises.
  describe('reloadGame : la réponse la plus récente gagne', () => {
    function differe() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    async function monterAvecFile() {
      const file = [];
      vi.mocked(apiGL).mockImplementation(async (url) => {
        if (url === '/api/gl/auth/me') {
          return { auth: { userType: 'gl_player', userId: 7, gameId: 42 } };
        }
        if (url === '/api/gl/games/42') {
          const d = differe();
          file.push(d);
          return d.promise;
        }
        return {};
      });
      const props = defaultProps();
      const hook = renderRuntime(props);
      await waitFor(() => expect(file.length).toBe(1));
      // Lecture de montage servie, puis deux relectures en vol.
      await act(async () => {
        file[0].resolve({ game: { id: 42, name: 'montage' }, teams: [] });
      });
      await waitFor(() => expect(hook.result.current.gameState?.game?.name).toBe('montage'));
      let p1;
      let p2;
      act(() => {
        p1 = hook.result.current.reloadGame();
        p2 = hook.result.current.reloadGame();
      });
      await waitFor(() => expect(file.length).toBe(3));
      return { ...hook, props, file, p1, p2 };
    }

    it('l’ancienne lecture qui revient après la récente est ignorée', async () => {
      const { result, file, p1, p2 } = await monterAvecFile();
      await act(async () => {
        file[2].resolve({ game: { id: 42, name: 'récente' }, teams: [] });
        await p2;
      });
      expect(result.current.gameState.game.name).toBe('récente');
      await act(async () => {
        file[1].resolve({ game: { id: 42, name: 'périmée' }, teams: [] });
        await p1;
      });
      expect(result.current.gameState.game.name).toBe('récente');
    });

    it('une erreur de l’ancienne lecture n’écrase pas la récente', async () => {
      const { result, props, file, p1, p2 } = await monterAvecFile();
      await act(async () => {
        file[2].resolve({ game: { id: 42, name: 'récente' }, teams: [] });
        await p2;
      });
      props.setError.mockClear();
      await act(async () => {
        file[1].reject(new Error('Réseau perdu'));
        await p1;
      });
      expect(props.setError).not.toHaveBeenCalledWith('Réseau perdu');
      expect(result.current.gameState.game.name).toBe('récente');
    });

    it('changement de partie active : la réponse de l’ancienne partie ne s’applique plus', async () => {
      const lectures = {};
      vi.mocked(apiGL).mockImplementation(async (url) => {
        if (url === '/api/gl/auth/me') {
          return { auth: { userType: 'gl_player', userId: 7, gameId: 42 } };
        }
        const m = /^\/api\/gl\/games\/(\d+)$/.exec(url);
        if (m) {
          const d = differe();
          (lectures[m[1]] ||= []).push(d);
          return d.promise;
        }
        return {};
      });
      const { result } = renderRuntime(defaultProps());
      await waitFor(() => expect(lectures['42']?.length).toBe(1));
      act(() => result.current.setActiveGameId(43));
      await waitFor(() => expect(lectures['43']?.length).toBe(1));
      await act(async () => {
        lectures['43'][0].resolve({ game: { id: 43, name: 'nouvelle' }, teams: [] });
      });
      await waitFor(() => expect(result.current.gameState?.game?.id).toBe(43));
      await act(async () => {
        lectures['42'][0].resolve({ game: { id: 42, name: 'ancienne' }, teams: [] });
      });
      expect(result.current.gameState.game.id).toBe(43);
    });
  });
});
