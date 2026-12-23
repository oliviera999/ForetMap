// @vitest-environment jsdom
//
// Retour de connexion Google dans l'adresse — audit shared/refacto/bugs du 20/12/2026, E9.
// Une seule lecture du fragment pour ForêtMap et le plan des personnels ; le contrat d'erreur
// de chaque appelant est gardé par `useOauthRedirectSession.test.jsx` et `staffSession.test.js`.

import { beforeEach, describe, expect, it } from 'vitest';

import { consumeOauthHash, parseOauthHash } from '../../src/shared/platform/oauthHash.js';

describe('parseOauthHash', () => {
  it('rend la charge encore encodée', () => {
    expect(parseOauthHash('#oauth=eyJhIjoxfQ')).toMatchObject({
      payload: 'eyJhIjoxfQ',
      error: null,
    });
  });

  it('rend le code d’erreur et les autres paramètres du fragment', () => {
    const result = parseOauthHash(
      '#oauth_error=oauth_staff_no_access&mode=staff&role=n3beur%20novice',
    );
    expect(result).toMatchObject({ payload: null, error: 'oauth_staff_no_access' });
    expect(result.params.get('role')).toBe('n3beur novice');
  });

  it('rend null sans retour OAuth', () => {
    for (const hash of ['', '#', '#ticket=abc', '#oauth=', '#carte']) {
      expect(parseOauthHash(hash)).toBeNull();
    }
  });
});

describe('consumeOauthHash', () => {
  beforeEach(() => window.history.replaceState({}, '', '/'));

  it('retire le fragment de l’adresse et garde le chemin et la requête', () => {
    window.history.replaceState({}, '', '/plan?salle=12#oauth=abc');
    expect(consumeOauthHash()).toMatchObject({ payload: 'abc', error: null });
    expect(window.location.hash).toBe('');
    expect(`${window.location.pathname}${window.location.search}`).toBe('/plan?salle=12');
    // Consommé une fois : un second passage ne rejoue rien.
    expect(consumeOauthHash()).toBeNull();
  });

  it('laisse en place un fragment sans rapport avec OAuth', () => {
    window.history.replaceState({}, '', '/lti/arrivee#ticket=abc');
    expect(consumeOauthHash()).toBeNull();
    expect(window.location.hash).toBe('#ticket=abc');
  });
});
