import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  apiGL,
  apiGLCompte,
  getGlCompteSession,
  getGlToken,
  saveGlSession,
} from '../../src/gl/services/apiGL.js';
import { buildProjectionSession } from '../../src/gl/utils/glGuestMode.js';
import { apiRetryGate } from '../../src/shared/apiRetryGate.js';
import { resetReachabilityState } from '../../src/shared/networkStatus.js';

/** Jeton de projection factice, construit à l'exécution (aucune valeur en clair dans le dépôt). */
function jetonProjection(gameId = 9) {
  const b64 = (obj) => btoa(JSON.stringify(obj)).replace(/=+$/, '');
  return [
    b64({ alg: 'none' }),
    b64({ userType: 'gl_guest', userId: 'projection', projection: { gameId } }),
    'signature',
  ].join('.');
}

function reponse(status, corps) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => corps,
  };
}

/**
 * Projection pilotée (lot L6 du tableau) : l'onglet de projection ouvert sur le poste du prof
 * agit avec le compte du prof (`localStorage`), jamais avec la session de projection (onglet).
 */
describe('apiGLCompte — le jeton du compte, jamais celui de l’onglet', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    apiRetryGate.clear();
    resetReachabilityState();
    localStorage.clear();
    sessionStorage.clear();
  });

  test('envoie le jeton du compte même quand une session de projection existe', async () => {
    saveGlSession({ token: 'jeton-prof', auth: { userType: 'gl_admin' } });
    const projection = buildProjectionSession(jetonProjection(9));
    saveGlSession(projection);
    // L'onglet lit la projection…
    expect(getGlToken()).toBe(projection.token);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reponse(200, { ok: true }));

    await apiGLCompte('/api/gl/games/9/tenir/tour');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer jeton-prof');
    // … et `apiGL` garde la projection.
    await apiGL('/api/gl/games/9/tenir/tour');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${projection.token}`);
  });

  test('getGlCompteSession lit le compte, jamais la session d’onglet', () => {
    expect(getGlCompteSession()).toBeNull();
    saveGlSession(buildProjectionSession(jetonProjection(4)));
    expect(getGlCompteSession()).toBeNull();
    saveGlSession({ token: 'jeton-prof', auth: { userType: 'gl_admin' } });
    saveGlSession(buildProjectionSession(jetonProjection(4)));
    expect(getGlCompteSession()).toMatchObject({ token: 'jeton-prof' });
  });

  test('sans compte : aucun jeton envoyé (la projection n’est pas prêtée)', async () => {
    saveGlSession(buildProjectionSession(jetonProjection(4)));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reponse(200, { ok: true }));
    await apiGLCompte('/api/gl/games/4/tenir/tour');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  test('un 401 du compte ne vide ni la projection de l’onglet, ni le compte', async () => {
    saveGlSession({ token: 'jeton-prof', auth: { userType: 'gl_admin' } });
    const projection = buildProjectionSession(jetonProjection(9));
    saveGlSession(projection);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reponse(401, { error: 'Token invalide' }));
    await expect(apiGLCompte('/api/gl/games/9/tenir/tour')).rejects.toMatchObject({
      status: 401,
    });
    expect(getGlToken()).toBe(projection.token);
    expect(getGlCompteSession()).toMatchObject({ token: 'jeton-prof' });
  });

  test('porte la méthode, le corps et la version d’état comme apiGL', async () => {
    saveGlSession({ token: 'jeton-prof', auth: { userType: 'gl_admin' } });
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(reponse(200, { ok: true, total: 7 }));
    const data = await apiGLCompte('/api/gl/games/9/tenir/lancer', 'POST', {
      mode: 'serveur',
      teamId: 3,
    });
    expect(data).toMatchObject({ total: 7 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/gl/games/9/tenir/lancer');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ mode: 'serveur', teamId: 3 });
  });
});
