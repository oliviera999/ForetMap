'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeOAuthPublicHost,
  resolveOAuthPublicOrigin,
  resolveOAuthRedirectUri,
  resolveProductReturnOrigin,
  resolveOAuthRedirectUriForCallback,
} = require('../lib/oauthPublicUrl');
const { PRODUCTS, PRODUCT_IDS, EXTERNAL_RETURN_HOST_PREFIXES } = require('../lib/products');

function mockReq({ host, proto, forwardedHost, forwardedProto } = {}) {
  const headers = {};
  if (forwardedHost) headers['x-forwarded-host'] = forwardedHost;
  if (forwardedProto) headers['x-forwarded-proto'] = forwardedProto;
  return {
    protocol: proto || 'http',
    get(name) {
      const key = String(name || '').toLowerCase();
      if (key === 'host') return host || '';
      return headers[key] || '';
    },
  };
}

test('normalizeOAuthPublicHost retire www. et conserve le port', () => {
  assert.equal(normalizeOAuthPublicHost('www.gl.olution.info'), 'gl.olution.info');
  assert.equal(
    normalizeOAuthPublicHost('WWW.Foretmap.olution.info:443'),
    'foretmap.olution.info:443',
  );
  assert.equal(normalizeOAuthPublicHost('localhost:3000'), 'localhost:3000');
});

test('resolveOAuthRedirectUri utilise GL_GOOGLE_OAUTH_REDIRECT_URI si défini', () => {
  const uri = resolveOAuthRedirectUri(mockReq({ host: 'www.gl.olution.info' }), {
    envRedirectUri: 'https://gl.olution.info/api/gl/auth/google/callback',
    callbackPath: '/api/gl/auth/google/callback',
  });
  assert.equal(uri, 'https://gl.olution.info/api/gl/auth/google/callback');
});

test('resolveOAuthRedirectUriForCallback ignore une URI d’environnement qui ne pointe pas le rappel attendu', () => {
  // Prod du 8 novembre 2026 : GL_GOOGLE_OAUTH_REDIRECT_URI pointait `/api/auth/google/callback`
  // (rappel ForetMap) : Google renvoyait sur un rappel dont les cookies de départ G&L étaient
  // absents → « session expirée ». L’URI est alors dérivée de la requête et signalée.
  const req = mockReq({ host: 'gl.olution.info', proto: 'https' });
  const mauvaise = resolveOAuthRedirectUriForCallback(req, {
    envRedirectUri: 'https://gl.olution.info/api/auth/google/callback',
    callbackPath: '/api/gl/auth/google/callback',
  });
  assert.deepEqual(mauvaise, {
    redirectUri: 'https://gl.olution.info/api/gl/auth/google/callback',
    envIgnored: 'https://gl.olution.info/api/auth/google/callback',
  });
  const bonne = resolveOAuthRedirectUriForCallback(mockReq({ host: 'www.gl.olution.info' }), {
    envRedirectUri: 'https://gl.olution.info/api/gl/auth/google/callback',
    callbackPath: '/api/gl/auth/google/callback',
  });
  assert.deepEqual(bonne, {
    redirectUri: 'https://gl.olution.info/api/gl/auth/google/callback',
    envIgnored: null,
  });
  const absente = resolveOAuthRedirectUriForCallback(req, {
    envRedirectUri: '',
    callbackPath: '/api/gl/auth/google/callback',
  });
  assert.deepEqual(absente, {
    redirectUri: 'https://gl.olution.info/api/gl/auth/google/callback',
    envIgnored: null,
  });
});

test('resolveOAuthRedirectUri dérive https sans www depuis X-Forwarded-*', () => {
  const uri = resolveOAuthRedirectUri(
    mockReq({
      host: 'www.gl.olution.info',
      proto: 'http',
      forwardedHost: 'www.gl.olution.info',
      forwardedProto: 'https',
    }),
    { callbackPath: '/api/gl/auth/google/callback' },
  );
  assert.equal(uri, 'https://gl.olution.info/api/gl/auth/google/callback');
});

test('resolveOAuthPublicOrigin respecte FRONTEND_ORIGIN', () => {
  const origin = resolveOAuthPublicOrigin(
    mockReq({ host: 'gl.olution.info' }),
    'https://gl.olution.info',
  );
  assert.equal(origin, 'https://gl.olution.info');
});

/**
 * Retour OAuth vers le produit d'où l'utilisateur est parti. Google ne rappelle que sur des
 * `redirect_uri` enregistrées : sans cette résolution, un personnel parti de `proflyautey.*`
 * revenait sur l'origine de ForetMap avec un jeton inutilisable là où il l'avait demandé.
 */
const PRODUCT_PREFIXES = PRODUCT_IDS.flatMap((id) => [...PRODUCTS[id].hostPrefixes]);
const RETURN_OPTS = {
  requestHost: 'foretmap.olution.info',
  fallbackOrigin: 'https://foretmap.olution.info',
  productHostPrefixes: PRODUCT_PREFIXES,
};

test('resolveProductReturnOrigin accepte un produit du registre sur le même domaine parent', () => {
  assert.equal(
    resolveProductReturnOrigin('https://proflyautey.olution.info', RETURN_OPTS),
    'https://proflyautey.olution.info',
  );
  assert.equal(
    resolveProductReturnOrigin('https://planlyautey.olution.info', RETURN_OPTS),
    'https://planlyautey.olution.info',
  );
});

test('resolveProductReturnOrigin refuse tout le reste et retombe sur l’origine de repli', () => {
  // Un domaine étranger portant le bon préfixe : c'est exactement la redirection ouverte
  // qu'un flux transportant un jeton ne doit jamais offrir.
  assert.equal(
    resolveProductReturnOrigin('https://proflyautey.attaquant.test', RETURN_OPTS),
    RETURN_OPTS.fallbackOrigin,
  );
  // Un hôte du bon domaine mais qui n'est pas un produit déclaré.
  assert.equal(
    resolveProductReturnOrigin('https://autre.olution.info', RETURN_OPTS),
    RETURN_OPTS.fallbackOrigin,
  );
  for (const bogus of ['', null, 'javascript:alert(1)', 'pas-une-url', '//proflyautey.evil.test']) {
    assert.equal(resolveProductReturnOrigin(bogus, RETURN_OPTS), RETURN_OPTS.fallbackOrigin);
  }
});

test('resolveProductReturnOrigin : FORETMAP_OAUTH_RETURN_ORIGINS restreint aux origines listées (audit 2026-09-30 §6)', () => {
  const opts = {
    ...RETURN_OPTS,
    allowedOrigins: 'https://foretmap.olution.info, https://proflyautey.olution.info',
  };
  assert.equal(
    resolveProductReturnOrigin('https://proflyautey.olution.info', opts),
    'https://proflyautey.olution.info',
  );
  // Produit du registre, même domaine parent, mais absent de la liste explicite → repli.
  assert.equal(
    resolveProductReturnOrigin('https://gl.olution.info', opts),
    RETURN_OPTS.fallbackOrigin,
  );
});

test('resolveProductReturnOrigin accepte le site externe buildiot sur le même domaine parent', () => {
  const opts = {
    ...RETURN_OPTS,
    productHostPrefixes: [...PRODUCT_PREFIXES, ...EXTERNAL_RETURN_HOST_PREFIXES],
  };
  assert.equal(
    resolveProductReturnOrigin('https://buildiot.olution.info', opts),
    'https://buildiot.olution.info',
  );
  // Même préfixe sur un domaine étranger : jamais de redirection ouverte.
  assert.equal(
    resolveProductReturnOrigin('https://buildiot.attaquant.test', opts),
    RETURN_OPTS.fallbackOrigin,
  );
  // Sans l'entrée externe, buildiot reste refusé.
  assert.equal(
    resolveProductReturnOrigin('https://buildiot.olution.info', RETURN_OPTS),
    RETURN_OPTS.fallbackOrigin,
  );
});
