import { describe, expect, test, vi } from 'vitest';
import {
  AccountDeletedError,
  NETWORK_FAILURE_CODE,
  NETWORK_FAILURE_STAFF_MESSAGE,
  NETWORK_FAILURE_USER_MESSAGE,
  api,
  createNetworkFailureError,
  getAuthToken,
  getStoredSession,
  isLikelyNetworkTransportFailure,
  migrateLegacySessionStorage,
  networkFailureUserMessage,
  pickNewestAuthToken,
  purgeCachedApiResponses,
  saveStoredSession,
} from '../src/services/api.js';
import { PUBLIC_SERVER_RESTART_MESSAGE } from '../src/shared/apiTransport.js';
import { isPasswordChangeRequiredError } from '../src/shared/passwordChangeRequired.js';

/** Réponse 401 JSON telle que la renvoie `middleware/requireTeacher.js`. */
function mock401(body) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 401,
    headers: {
      get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
  });
}

function listenSessionExpired() {
  const events = [];
  window.addEventListener('foretmap_teacher_expired', (e) => events.push(e.detail), {
    once: true,
  });
  return events;
}

describe('api ForetMap — session révoquée (CDG-27)', () => {
  test('401 SESSION_REVOKED : stockage vidé et événement de fermeture émis (sans deleted)', async () => {
    localStorage.setItem('foretmap_session', JSON.stringify({ token: 'jwt-eleve' }));
    localStorage.setItem('foretmap_student', JSON.stringify({ id: 'S1', authToken: 'jwt-eleve' }));
    mock401({ error: 'Session expirée', code: 'SESSION_REVOKED', reason: 'password_changed' });
    const events = listenSessionExpired();

    await expect(api('/api/stats/me/S1')).rejects.toMatchObject({ status: 401 });

    expect(events).toEqual([{ deleted: false, reason: 'password_changed' }]);
    expect(localStorage.getItem('foretmap_session')).toBeNull();
    expect(localStorage.getItem('foretmap_student')).toBeNull();
    expect(getAuthToken()).toBeNull();
  });

  test('401 deleted:true : AccountDeletedError, stockage vidé, événement avec deleted', async () => {
    localStorage.setItem('foretmap_session', JSON.stringify({ token: 'jwt-eleve' }));
    mock401({
      error: 'Compte supprimé',
      code: 'SESSION_REVOKED',
      reason: 'account_deleted',
      deleted: true,
    });
    const events = listenSessionExpired();

    await expect(api('/api/stats/me/S1')).rejects.toBeInstanceOf(AccountDeletedError);

    expect(events).toEqual([{ deleted: true, reason: 'account_deleted' }]);
    expect(localStorage.getItem('foretmap_session')).toBeNull();
  });

  test('401 sans jeton local : aucun événement (rien à fermer)', async () => {
    mock401({ error: 'Session expirée', code: 'SESSION_REVOKED', reason: 'account_disabled' });
    const events = listenSessionExpired();
    await expect(api('/api/stats/me/S1')).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual([]);
  });
});

/**
 * Mot de passe provisoire ou compromis : le serveur refuse les routes à session obligatoire
 * en `403 PASSWORD_CHANGE_REQUIRED`. Ce n'est pas une session morte — elle sert encore à
 * changer le mot de passe — mais le shell doit être prévenu pour ouvrir « Mon profil ».
 */
describe('api ForetMap — mot de passe à changer (403 PASSWORD_CHANGE_REQUIRED)', () => {
  function mock403(body) {
    return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 403,
      headers: {
        get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null),
      },
      json: async () => body,
    });
  }

  test('événement émis, session conservée, erreur reconnaissable', async () => {
    localStorage.setItem('foretmap_session', JSON.stringify({ token: 'jwt-eleve' }));
    mock403({ error: 'Changement de mot de passe requis', code: 'PASSWORD_CHANGE_REQUIRED' });
    let received = 0;
    const onRequired = () => {
      received += 1;
    };
    window.addEventListener('foretmap_password_change_required', onRequired);
    try {
      const err = await api('/api/stats/me/S1').catch((e) => e);
      expect(err).toMatchObject({ status: 403, code: 'PASSWORD_CHANGE_REQUIRED' });
      expect(err.message).toContain('Changement de mot de passe requis');
      expect(isPasswordChangeRequiredError(err)).toBe(true);
    } finally {
      window.removeEventListener('foretmap_password_change_required', onRequired);
    }
    expect(received).toBe(1);
    // Pas une session révoquée : le jeton reste, il sert à changer le mot de passe.
    expect(getAuthToken()).toBe('jwt-eleve');
  });

  test('un autre 403 ne déclenche rien', async () => {
    mock403({ error: 'Permission insuffisante' });
    let received = 0;
    const onRequired = () => {
      received += 1;
    };
    window.addEventListener('foretmap_password_change_required', onRequired);
    try {
      const err = await api('/api/stats/all').catch((e) => e);
      expect(err.status).toBe(403);
      expect(isPasswordChangeRequiredError(err)).toBe(false);
    } finally {
      window.removeEventListener('foretmap_password_change_required', onRequired);
    }
    expect(received).toBe(0);
  });
});

describe('saveStoredSession — session mixte (CDG-29)', () => {
  test('une session enseignant efface la session élève encore stockée', () => {
    localStorage.setItem(
      'foretmap_session',
      JSON.stringify({ token: 'jwt-eleve', student: { id: 'S1', authToken: 'jwt-eleve' } }),
    );
    localStorage.setItem('foretmap_student', JSON.stringify({ id: 'S1', authToken: 'jwt-eleve' }));

    saveStoredSession({ token: 'jwt-prof', user: { userType: 'teacher', displayName: 'Mme D.' } });

    const stored = getStoredSession();
    expect(stored.token).toBe('jwt-prof');
    expect(stored.student).toBeNull();
    expect(localStorage.getItem('foretmap_student')).toBeNull();
  });

  test('une mise à jour partielle sans utilisateur conserve la session élève', () => {
    saveStoredSession({ token: 'jwt-eleve', student: { id: 'S1', authToken: 'jwt-eleve' } });
    saveStoredSession({ token: 'jwt-eleve-2' });
    expect(getStoredSession().student?.id).toBe('S1');
  });
});

describe('clé de session unique (audit RGPD S-5)', () => {
  const LEGACY_KEYS = ['foretmap_auth_token', 'foretmap_teacher_token', 'foretmap_student'];

  test('le jeton n’est rangé qu’une fois, dans foretmap_session', () => {
    saveStoredSession({
      token: 'jwt-eleve',
      user: { userType: 'student', displayName: 'Léa' },
      student: { id: 'S1', first_name: 'Léa', authToken: 'jwt-eleve' },
    });
    for (const key of LEGACY_KEYS) expect(localStorage.getItem(key)).toBeNull();
    const raw = localStorage.getItem('foretmap_session');
    expect(raw.split('jwt-eleve').length - 1).toBe(1);
    expect(JSON.parse(raw).student.authToken).toBeUndefined();
    expect(getStoredSession().student.authToken).toBe('jwt-eleve');
  });

  test('une session ouverte avant la mise à jour est migrée puis les anciennes clés effacées', () => {
    localStorage.setItem('foretmap_auth_token', 'jwt-ancien');
    localStorage.setItem('foretmap_teacher_token', 'jwt-ancien');
    localStorage.setItem('foretmap_student', JSON.stringify({ id: 'S1', first_name: 'Léa' }));

    expect(getAuthToken()).toBe('jwt-ancien');
    for (const key of LEGACY_KEYS) expect(localStorage.getItem(key)).toBeNull();
    const stored = JSON.parse(localStorage.getItem('foretmap_session'));
    expect(stored.token).toBe('jwt-ancien');
    expect(stored.student.id).toBe('S1');
  });

  test('le jeton de foretmap_session l’emporte sur une ancienne clé périmée', () => {
    localStorage.setItem(
      'foretmap_session',
      JSON.stringify({ token: 'jwt-courant', student: { id: 'S1', authToken: 'jwt-courant' } }),
    );
    localStorage.setItem('foretmap_auth_token', 'jwt-perime');

    expect(migrateLegacySessionStorage()).toBe(true);
    expect(getAuthToken()).toBe('jwt-courant');
    expect(localStorage.getItem('foretmap_auth_token')).toBeNull();
    expect(JSON.parse(localStorage.getItem('foretmap_session')).student.authToken).toBeUndefined();
    expect(migrateLegacySessionStorage()).toBe(false);
  });
});

describe('pickNewestAuthToken (CDG-28)', () => {
  const b64 = (obj) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const jwt = (iat) => `${b64({ alg: 'HS256' })}.${b64({ iat, exp: iat + 5400 })}.sig`;

  test('garde le jeton courant quand le jeton proposé est plus ancien', () => {
    expect(pickNewestAuthToken(jwt(1000), jwt(5000))).toBe(jwt(5000));
  });

  test('prend le jeton proposé quand il est plus récent, égal, ou sans iat lisible', () => {
    expect(pickNewestAuthToken(jwt(9000), jwt(5000))).toBe(jwt(9000));
    expect(pickNewestAuthToken(jwt(5000), jwt(5000))).toBe(jwt(5000));
    expect(pickNewestAuthToken('opaque-neuf', jwt(5000))).toBe('opaque-neuf');
    expect(pickNewestAuthToken(' opaque-neuf ', null)).toBe('opaque-neuf');
  });

  test('sans jeton proposé, conserve le courant', () => {
    expect(pickNewestAuthToken(undefined, jwt(5000))).toBe(jwt(5000));
    expect(pickNewestAuthToken('', '')).toBeNull();
  });
});

describe('api ForetMap', () => {
  test('récupère le JWT depuis une session n3beur legacy', async () => {
    localStorage.setItem(
      'foretmap_student',
      JSON.stringify({
        id: 'student-1',
        first_name: 'N3',
        last_name: 'Beur',
        authToken: 'legacy-token-123',
      }),
    );
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ ok: true }),
    });

    expect(getAuthToken()).toBe('legacy-token-123');
    expect(getStoredSession()?.token).toBe('legacy-token-123');

    await api('/api/stats/me/student-1');
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer legacy-token-123');
  });

  test('remplace le message brut Token requis si aucune session JWT n’existe', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      headers: {
        get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null),
      },
      json: async () => ({ error: 'Token requis' }),
    });

    let thrown = null;
    try {
      await api('/api/stats/me/student-1');
    } catch (err) {
      thrown = err;
    }

    expect(thrown?.message).toBe('Session locale incomplète : reconnecte-toi pour continuer.');
    expect(thrown?.status).toBe(401);
    expect(thrown?.body).toEqual({ error: 'Token requis' });
  });

  test('envoie Accept application/json sur les requêtes api()', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({}),
    });
    await api('/api/version');
    expect(fetchMock.mock.calls[0][1].headers.Accept).toBe('application/json');
  });

  test('POST réessaie sur 503 HTML passerelle puis réussit', async () => {
    const html503 = '<html><body>Service Unavailable</body></html>';
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: {
          get: (name) => (String(name).toLowerCase() === 'content-type' ? 'text/html' : null),
        },
        json: async () => {
          throw new Error('not json');
        },
        text: async () => html503,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: {
          get: (name) => (String(name).toLowerCase() === 'content-type' ? 'text/html' : null),
        },
        json: async () => {
          throw new Error('not json');
        },
        text: async () => html503,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ validated: true }),
      });

    const result = await api('/api/tasks/task-1/validate', 'POST');
    expect(result).toEqual({ validated: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test('POST ne réessaie pas sur 503 JSON métier', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
      headers: {
        get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null),
      },
      json: async () => ({ error: 'Forum désactivé' }),
      text: async () => '',
    });

    await expect(api('/api/forum/posts', 'POST', { body: 'x' })).rejects.toMatchObject({
      message: 'Forum désactivé',
      status: 503,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('POST réessaie sur 503 JSON SERVICE_RESTARTING puis réussit', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: { get: () => 'application/json' },
        json: async () => ({
          error: 'Service en redémarrage — réessayez dans quelques secondes.',
          code: 'SERVICE_RESTARTING',
        }),
        text: async () => '',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ ok: true }),
      });

    const result = await api('/api/tasks/task-2/validate', 'POST');
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('message de panne réseau (audit du 25/09/2026, § 1.4.6)', () => {
  const words = (text) => text.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w));

  test('élève : court, tutoyé, sans jargon', () => {
    const message = networkFailureUserMessage({ dev: false, staff: false, publicAudience: false });
    expect(message).toBe(NETWORK_FAILURE_USER_MESSAGE);
    expect(words(message).length).toBeLessThanOrEqual(20);
    expect(message).toMatch(/Réessaie\b/);
    expect(message).toMatch(/ton professeur/);
    expect(message).not.toMatch(/passerelle|administrateur|plateforme|serveur|Vérifiez/i);
  });

  test('compte personnel : les pistes de diagnostic, au vouvoiement', () => {
    const message = networkFailureUserMessage({ dev: false, staff: true });
    expect(message).toBe(NETWORK_FAILURE_STAFF_MESSAGE);
    expect(message).toMatch(/Réessayez/);
    expect(message).toMatch(/maintenance/);
  });

  test('le compte personnel se reconnaît au jeton (userType teacher)', () => {
    const payload = btoa(JSON.stringify({ userType: 'teacher' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    localStorage.setItem('foretmap_session', JSON.stringify({ token: `x.${payload}.y` }));
    try {
      expect(networkFailureUserMessage({ dev: false })).toBe(NETWORK_FAILURE_STAFF_MESSAGE);
    } finally {
      localStorage.removeItem('foretmap_session');
    }
    // Sans session : public non connecté, phrase simple du redémarrage (audit U2).
    expect(networkFailureUserMessage({ dev: false })).toBe(PUBLIC_SERVER_RESTART_MESSAGE);
  });

  test('public non connecté : phrase simple, sans professeur ni administrateur (U2)', () => {
    const message = networkFailureUserMessage({ dev: false, staff: false, publicAudience: true });
    expect(message).toBe('Le site redémarre, il revient dans un instant.');
    expect(message).not.toMatch(/administrateur|professeur|tentative/i);
  });

  test('le détail technique voyage sur l’erreur, pas dans le message', () => {
    const cause = new TypeError('Failed to fetch');
    const error = createNetworkFailureError(cause, {
      dev: false,
      staff: false,
      publicAudience: false,
    });
    expect(error.message).toBe(NETWORK_FAILURE_USER_MESSAGE);
    expect(error.code).toBe(NETWORK_FAILURE_CODE);
    expect(error.cause).toBe(cause);
    expect(error.detail).toMatch(/TypeError: Failed to fetch/);
    expect(error.detail).toMatch(/passerelle/);
  });

  test('l’erreur convertie par api() reste reconnue comme panne réseau (file hors ligne)', () => {
    // La visite met le « vu » en file locale sur panne réseau ; avant, le message converti
    // n'était plus reconnu et le marquage était annulé avec une alerte.
    const error = createNetworkFailureError(new TypeError('Failed to fetch'), { dev: false });
    expect(isLikelyNetworkTransportFailure(error)).toBe(true);
    expect(isLikelyNetworkTransportFailure(new Error('Erreur serveur'))).toBe(false);
  });
});

describe('déconnexion : purge du cache d’API (audit du 25/09/2026, piste D)', () => {
  test('retire les réponses liées à une session, garde la visite publique et le statique', async () => {
    const store = new Map(
      [
        'https://foret.example/api/tasks',
        'https://foret.example/api/plants',
        'https://foret.example/api/map/markers',
        'https://foret.example/api/visit/content',
        'https://foret.example/api/maps',
        'https://foret.example/api/glossary/terms',
        'https://foret.example/api/glossary/terms/photosynthese',
        'https://foret.example/assets/main.js',
      ].map((url) => [url, { url }]),
    );
    const cache = {
      keys: async () => [...store.values()],
      delete: async (req) => store.delete(req.url),
    };
    vi.stubGlobal('caches', { keys: async () => ['foretmap-offline-v8'], open: async () => cache });
    try {
      expect(await purgeCachedApiResponses()).toBe(3);
      expect([...store.keys()].map((u) => new URL(u).pathname)).toEqual([
        '/api/visit/content',
        '/api/maps',
        '/api/glossary/terms',
        '/api/glossary/terms/photosynthese',
        '/assets/main.js',
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('retire aussi les copies de la visite et des cartes propres à un compte (#553)', async () => {
    // Le service worker range une lecture faite avec un jeton sous l'URL + `__fm_sw_user` :
    // la visite d'un professeur (lieux réservés) ne doit pas survivre à sa déconnexion.
    const store = new Map(
      [
        'https://foret.example/api/visit/content',
        'https://foret.example/api/visit/content?__fm_sw_user=0a1b2c3d4e5f6a7b',
        'https://foret.example/api/maps?__fm_sw_user=0a1b2c3d4e5f6a7b',
        'https://foret.example/api/tasks?map_id=foret&__fm_sw_user=0a1b2c3d4e5f6a7b',
      ].map((url) => [url, { url }]),
    );
    const cache = {
      keys: async () => [...store.values()],
      delete: async (req) => store.delete(req.url),
    };
    vi.stubGlobal('caches', { keys: async () => ['foretmap-offline-v9'], open: async () => cache });
    try {
      expect(await purgeCachedApiResponses()).toBe(3);
      expect([...store.keys()]).toEqual(['https://foret.example/api/visit/content']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('sans Cache Storage : aucune erreur', async () => {
    vi.stubGlobal('caches', undefined);
    try {
      expect(await purgeCachedApiResponses()).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
