import { renderHook, act } from '@testing-library/react';
import { afterEach, describe, test, expect, vi } from 'vitest';
import { useGLSession } from '../../src/gl/hooks/useGLSession.js';
import { clearGlSession } from '../../src/gl/services/apiGL.js';

describe('useGLSession', () => {
  test('hydrate la session depuis localStorage', () => {
    localStorage.setItem(
      'gl_session',
      JSON.stringify({ token: 'abc', auth: { userType: 'gl_player' } }),
    );
    const { result } = renderHook(() => useGLSession());
    expect(result.current.token).toBe('abc');
    expect(result.current.auth?.userType).toBe('gl_player');
  });

  test('updateSession persiste puis expose la session', () => {
    const { result } = renderHook(() => useGLSession());
    act(() => {
      result.current.updateSession({ token: 'new-token', auth: { userType: 'gl_admin' } });
    });
    expect(result.current.token).toBe('new-token');
    expect(JSON.parse(localStorage.getItem('gl_session')).token).toBe('new-token');
  });

  test('visite sans compte : « finie » quand elle s’arrête seule, pas quand on la quitte (D7)', () => {
    const visite = { token: 'v', auth: { userType: 'gl_guest', permissions: ['gl.read'] } };
    localStorage.setItem('gl_session', JSON.stringify(visite));
    const { result } = renderHook(() => useGLSession());
    expect(result.current.visiteFinie).toBe(false);
    act(() => clearGlSession());
    expect(result.current.token).toBeFalsy();
    expect(result.current.visiteFinie).toBe(true);

    act(() => result.current.updateSession(visite));
    expect(result.current.visiteFinie).toBe(false);
    act(() => result.current.logout());
    expect(result.current.visiteFinie).toBe(false);
  });

  test.each([
    ['un compte', { userType: 'gl_player' }],
    [
      'une tablette d’équipe',
      { userType: 'gl_guest', teamSession: { id: 3, gameId: 1, teamId: 2 } },
    ],
    ['un vidéoprojecteur', { userType: 'gl_guest', projection: { gameId: 1 } }],
  ])('%s dont la session tombe n’est pas une visite finie', (_qui, auth) => {
    localStorage.setItem('gl_session', JSON.stringify({ token: 'c', auth }));
    const { result } = renderHook(() => useGLSession());
    act(() => clearGlSession());
    expect(result.current.visiteFinie).toBe(false);
  });

  test('logout purge localStorage', () => {
    localStorage.setItem('gl_session', JSON.stringify({ token: 'abc' }));
    const { result } = renderHook(() => useGLSession());
    act(() => result.current.logout());
    expect(result.current.session).toBeNull();
    expect(localStorage.getItem('gl_session')).toBeNull();
  });

  test('logout retire les copies du service worker propres au compte et les photos déposées', async () => {
    // Tablette partagée (audit du 20/12/2026, B3) : depuis que G&L enregistre son service
    // worker, la déconnexion doit vider ce qu'il garde sous le jeton qui sort.
    const store = new Map(
      [
        'https://gl.example/api/gl/chapters?__fm_sw_user=abc',
        'https://gl.example/api/gl/content/help?__fm_sw_user=abc',
        'https://gl.example/uploads/gl-player-journal/12/a.png',
        'https://gl.example/api/gl/content/narrator',
        'https://gl.example/assets/gl-XYZ.js',
      ].map((url) => [url, { url }]),
    );
    const cache = {
      keys: async () => [...store.values()],
      delete: async (req) => store.delete(req.url),
    };
    vi.stubGlobal('caches', { keys: async () => ['foretmap-gl-1'], open: async () => cache });
    localStorage.setItem('gl_session', JSON.stringify({ token: 'abc' }));
    const { result } = renderHook(() => useGLSession());
    act(() => result.current.logout());
    await vi.waitFor(() => expect(store.size).toBe(2));
    expect([...store.keys()]).toEqual([
      'https://gl.example/api/gl/content/narrator',
      'https://gl.example/assets/gl-XYZ.js',
    ]);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
