'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { resolveGeneralRateLimitKey } = require('../lib/rateLimit');

const SECRET = 'rate-limit-key-test-secret';

function reqWithAuth(authorization, ip = '203.0.113.10') {
  return {
    headers: authorization ? { authorization } : {},
    ip,
    socket: { remoteAddress: ip },
  };
}

describe('resolveGeneralRateLimitKey', () => {
  it('utilise canonicalUserId quand présent', () => {
    const token = jwt.sign({ userType: 'student', userId: 42, canonicalUserId: 'stu:42' }, SECRET, {
      algorithm: 'HS256',
    });
    const key = resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${token}`), { jwtSecret: SECRET });
    assert.equal(key, 'u:stu:42');
  });

  it('repli u:<userType>:<userId> sans canonicalUserId', () => {
    const token = jwt.sign({ userType: 'teacher', userId: 7 }, SECRET, { algorithm: 'HS256' });
    const key = resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${token}`), { jwtSecret: SECRET });
    assert.equal(key, 'u:teacher:7');
  });

  it('repli IP sans jeton', () => {
    const key = resolveGeneralRateLimitKey(reqWithAuth(null, '198.51.100.1'), {
      jwtSecret: SECRET,
    });
    assert.equal(key, 'ip:198.51.100.1');
  });

  it('repli IP si jeton invalide', () => {
    const key = resolveGeneralRateLimitKey(reqWithAuth('Bearer not-a-jwt'), { jwtSecret: SECRET });
    assert.equal(key, 'ip:203.0.113.10');
  });

  // Audit « Découvrir sans compte » du 14/12/2026, O1 : un jeton invité de découverte se crée
  // sans compte et à volonté ; compté par jeton, chacun ouvrait un compteur neuf.
  it('jetons invités de découverte : un compteur par adresse, partagé entre jetons', () => {
    const guest = (n) =>
      jwt.sign(
        { product: 'gl', userType: 'gl_guest', userId: `guest-${n}`, roleSlug: 'gl_observateur' },
        SECRET,
        { algorithm: 'HS256' },
      );
    const a = resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${guest(1)}`, '198.51.100.7'), {
      jwtSecret: SECRET,
    });
    const b = resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${guest(2)}`, '198.51.100.7'), {
      jwtSecret: SECRET,
    });
    assert.equal(a, 'g:ip:198.51.100.7');
    assert.equal(a, b, 'deux jetons de la même adresse partagent leur compteur');
    // À part des visiteurs anonymes de la même adresse (NAT du lycée).
    const anonyme = resolveGeneralRateLimitKey(reqWithAuth(null, '198.51.100.7'), {
      jwtSecret: SECRET,
    });
    assert.notEqual(a, anonyme);
  });

  it('tablette d’équipe et projection gardent leur compteur par jeton', () => {
    const tablette = jwt.sign(
      {
        product: 'gl',
        userType: 'gl_guest',
        userId: 'equipe-7-1-abcd1234',
        team_session: { gameId: 7, teamId: 1, jti: 'j1' },
      },
      SECRET,
      { algorithm: 'HS256' },
    );
    const projection = jwt.sign(
      {
        product: 'gl',
        userType: 'gl_guest',
        userId: 'projection-7',
        projection: { gameId: 7, jti: 'p1' },
      },
      SECRET,
      { algorithm: 'HS256' },
    );
    assert.equal(
      resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${tablette}`), { jwtSecret: SECRET }),
      'u:gl_guest:equipe-7-1-abcd1234',
    );
    assert.equal(
      resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${projection}`), { jwtSecret: SECRET }),
      'u:gl_guest:projection-7',
    );
  });

  it('un compte G&L réel reste compté par compte', () => {
    const token = jwt.sign({ product: 'gl', userType: 'gl_player', userId: 12 }, SECRET, {
      algorithm: 'HS256',
    });
    assert.equal(
      resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${token}`), { jwtSecret: SECRET }),
      'u:gl_player:12',
    );
  });

  it('repli IP si secret absent', () => {
    const token = jwt.sign({ userType: 'student', userId: 1 }, SECRET, { algorithm: 'HS256' });
    const key = resolveGeneralRateLimitKey(reqWithAuth(`Bearer ${token}`), { jwtSecret: null });
    assert.equal(key, 'ip:203.0.113.10');
  });
});
