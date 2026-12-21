// @vitest-environment jsdom
//
// Charge base64url du retour OAuth et des JWT — audit shared/refacto/bugs du 20/12/2026, B7.
// Le serveur encode du JSON en UTF-8 (`lib/authRouteHelpers.js`, `Buffer…toString('base64url')`,
// et `jsonwebtoken` pour les JWT) ; les fronts décodaient par `atob` puis `JSON.parse`, sans
// `TextDecoder` : « Hélène » devenait « HÃ©lÃ¨ne ». Chaque appelant garde son contrat d'erreur
// (FM lève, G&L et les JWT rendent `null`, le Plan lève dans son propre try/catch).

import { describe, test, expect, beforeEach } from 'vitest';

import {
  decodeBase64UrlJson as sharedDecode,
  decodeBase64UrlText,
} from '../../src/shared/platform/base64UrlJson.js';
import { decodeBase64UrlJson as fmDecode } from '../../src/utils/appShellHelpers.js';
import { decodeBase64UrlJson as glDecode } from '../../src/gl/utils/glAppShellHelpers.js';
import { decodeJwtPayload as glDecodeJwt } from '../../src/gl/utils/glGuestMode.js';
import { consumeStaffOauthHash, clearStaffToken } from '../../src/plan/staffSession.js';
import { getAuthClaims, saveStoredSession, clearStoredSession } from '../../src/services/api.js';

/** Encodage du serveur, à l'identique (`encodeOAuthPayload`). */
function serverEncode(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

/** JWT non signé, suffisant pour une lecture de charge côté client. */
function fakeJwt(claims) {
  return `${serverEncode({ alg: 'HS256', typ: 'JWT' })}.${serverEncode(claims)}.signature`;
}

const PAYLOAD = { type: 'teacher', token: 'abc', displayName: 'Hélène Çaçà 🌳', role: 'Élève' };

describe('décodeur partagé base64url → JSON (UTF-8)', () => {
  test('accents et emoji intacts', () => {
    expect(sharedDecode(serverEncode(PAYLOAD))).toEqual(PAYLOAD);
    expect(decodeBase64UrlText(Buffer.from('forêt 🦉', 'utf8').toString('base64url'))).toBe(
      'forêt 🦉',
    );
  });

  test('accepte le padding explicite et l’alphabet base64 classique', () => {
    const classic = Buffer.from(JSON.stringify(PAYLOAD), 'utf8').toString('base64');
    expect(sharedDecode(classic)).toEqual(PAYLOAD);
  });

  test('lève sur une valeur illisible ou vide', () => {
    expect(() => sharedDecode('%%%')).toThrow();
    expect(() => sharedDecode('')).toThrow();
    expect(() => sharedDecode(null)).toThrow();
  });
});

describe('appelants : même décodage, contrat d’erreur conservé', () => {
  test('ForêtMap (retour OAuth) : accents intacts, lève sur une charge illisible', () => {
    expect(fmDecode(serverEncode(PAYLOAD))).toEqual(PAYLOAD);
    expect(() => fmDecode('%%%')).toThrow();
  });

  test('G&L (retour OAuth) : accents intacts, null sur une charge illisible', () => {
    expect(glDecode(serverEncode(PAYLOAD))).toEqual(PAYLOAD);
    expect(glDecode('%%%')).toBeNull();
    expect(glDecode('')).toBeNull();
  });

  test('G&L (jeton de projection) : accents intacts, null sur un jeton illisible', () => {
    const claims = { userId: 'p1', label: 'Équipe « Chênes » 🌳' };
    expect(glDecodeJwt(fakeJwt(claims))).toEqual(claims);
    expect(glDecodeJwt('pas-un-jwt')).toBeNull();
    expect(glDecodeJwt(null)).toBeNull();
  });

  describe('ForêtMap (revendications du JWT : displayName, roleDisplayName)', () => {
    beforeEach(() => clearStoredSession());

    test('le nom du compte garde ses accents', () => {
      const claims = {
        userType: 'teacher',
        userId: 'u1',
        displayName: 'Hélène Dupré 🌳',
        roleDisplayName: 'Référent',
      };
      saveStoredSession({ token: fakeJwt(claims) });
      expect(getAuthClaims()).toEqual(claims);
    });
  });

  describe('Plan des personnels (retour OAuth)', () => {
    beforeEach(() => {
      clearStaffToken();
      window.history.replaceState({}, '', '/');
    });

    test('un défi de double authentification garde ses accents', () => {
      const payload = { type: 'mfa', mfaToken: 'm', displayName: 'Hélène 🌳' };
      window.history.replaceState({}, '', `/#oauth=${encodeURIComponent(serverEncode(payload))}`);
      expect(consumeStaffOauthHash()).toEqual({ status: 'mfa', challenge: payload });
    });
  });
});
