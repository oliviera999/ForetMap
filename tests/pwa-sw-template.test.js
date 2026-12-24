'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');

const { PRODUCTS } = require('../lib/products');
const {
  DEFAULT_NETWORK_TIMEOUT_SECONDS,
  renderServiceWorker,
  renderWebManifest,
  listProductIcons,
  iconUrlPrefix,
} = require('../src/shared/pwa/swTemplate');

const BASE_OPTIONS = Object.freeze({
  product: 'foret',
  cacheName: 'foretmap-foret-abcdef12',
  precache: ['/', '/index.vite.html', '/assets/main-Xyz.js', '/assets/main-Xyz.css', '/'],
  htmlEntries: ['/', '/index.html', '/index.vite.html'],
  apiStaleWhileRevalidate: ['/api/maps', '/api/visit/content'],
  apiNetworkFirst: ['/api/zones', '/api/tasks'],
  offlinePath: '/offline.html',
});

/**
 * Exécute le SW rendu dans un bac à sable minimal (self/caches/fetch factices) et renvoie
 * les écouteurs enregistrés : prouve que la source est du JS valide et complet.
 */
function loadServiceWorker(source, { timers, origin = 'https://foretmap.test' } = {}) {
  const listeners = {};
  const self = {
    // Le SW ignore les requêtes d'une autre origine que la sienne.
    location: { origin },
    addEventListener(type, handler) {
      listeners[type] = handler;
    },
    skipWaiting() {},
    clients: { claim() {} },
  };
  const context = {
    self,
    caches: { open: () => Promise.resolve(), match: () => Promise.resolve(), keys: () => [] },
    fetch: () => Promise.resolve(),
    URL,
    Promise,
    console,
    // Minuteries réelles par défaut ; un test du délai réseau passe les siennes (`fakeTimers`).
    setTimeout: timers ? timers.setTimeout : setTimeout,
    clearTimeout: timers ? timers.clearTimeout : clearTimeout,
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'sw-test.js' });
  return { listeners, context };
}

test('renderServiceWorker injecte le nom de cache et les listes (sans doublon de précache)', () => {
  const source = renderServiceWorker(BASE_OPTIONS);
  assert.match(source, /const CACHE_NAME = "foretmap-foret-abcdef12";/);
  assert.match(source, /const OFFLINE_PATH = "\/offline\.html";/);
  for (const url of ['/assets/main-Xyz.js', '/assets/main-Xyz.css', '/index.vite.html']) {
    assert.ok(source.includes(JSON.stringify(url)), `précache doit contenir ${url}`);
  }
  // `/` présent deux fois en entrée → une seule occurrence dans PRECACHE_URLS.
  const precacheBlock = source.slice(
    source.indexOf('const PRECACHE_URLS'),
    source.indexOf('const HTML_ENTRIES'),
  );
  assert.strictEqual((precacheBlock.match(/"\/",/g) || []).length, 1);
  assert.ok(source.includes('"/api/maps"') && source.includes('"/api/visit/content"'));
  assert.ok(source.includes('"/api/zones"') && source.includes('"/api/tasks"'));
  assert.ok(source.includes('"/index.html"'));
});

test('renderServiceWorker reprend les stratégies (HTML network-first, SWR, assets cache-first, SKIP_WAITING, purge)', () => {
  const source = renderServiceWorker(BASE_OPTIONS);
  assert.match(source, /function staleWhileRevalidate\(request\)/);
  // Déconnexion plan/e-nov : ne pas resservir la copie quand fetch demande no-store/reload.
  assert.match(source, /request\.cache === 'no-store' \|\| request\.cache === 'reload'/);
  assert.match(source, /function networkFirst\(request, fallback, options = \{\}\)/);
  assert.match(source, /const NETWORK_TIMEOUT_MS = 4000;/);
  assert.match(source, /function cacheFirst\(request\)/);
  assert.match(source, /isHtmlEntry\(url\.pathname\)/);
  assert.match(source, /caches\.match\(OFFLINE_PATH\)/);
  assert.match(source, /pathname\.includes\('\/assets\/'\)/);
  assert.match(source, /SKIP_WAITING/);
  assert.match(
    source,
    /names\s*\.filter\(\(name\) => name !== CACHE_NAME && name !== IMAGE_CACHE_NAME && name !== TERRAIN_CACHE_NAME\)/,
  );
  assert.match(source, /const TERRAIN_CACHE_NAME = "foretmap-foret-terrain";/);
  assert.match(source, /const IMAGE_CACHE_NAME = "foretmap-foret-images";/);
  assert.match(source, /self\.clients\.claim\(\)/);
  assert.match(source, /\.woff2/);
  assert.match(source, /GÉNÉRÉ par scripts\/build-pwa\.js/);
  assert.match(source, /Service worker « foret »/);
});

test('le SW rendu est du JavaScript valide et enregistre message/install/activate/fetch', () => {
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  assert.deepStrictEqual(Object.keys(listeners).sort(), [
    'activate',
    'fetch',
    'install',
    'message',
  ]);
  // Les prédicats de routage sont accessibles dans le contexte du script.
  assert.strictEqual(context.isHtmlEntry('/index.vite.html'), true);
  assert.strictEqual(context.isHtmlEntry('/api/zones'), false);
  assert.strictEqual(context.isStaleWhileRevalidateApi('/foretmap/api/maps'), true);
  assert.strictEqual(context.isNetworkFirstApi('/api/zones'), true);
  assert.strictEqual(context.isNetworkFirstApi('/api/zones/1'), false);
  assert.strictEqual(context.isHashedAsset('/assets/main-Xyz.js'), true);
  assert.strictEqual(context.isHashedAsset('/sw.js'), false);
  assert.strictEqual(context.isImageOrFont('/plan/favicon.svg'), true);
});

test('fetch : un GET HTML passe par networkFirst avec repli offline, un asset par cacheFirst', async () => {
  const calls = [];
  const source = renderServiceWorker(BASE_OPTIONS);
  const { listeners, context } = loadServiceWorker(source);
  context.fetch = (request) => {
    calls.push(`fetch:${request.url}`);
    return Promise.reject(new Error('hors ligne'));
  };
  const store = new Map([['/offline.html', { body: 'offline' }]]);
  const cache = {
    match: (request) =>
      Promise.resolve(
        store.get(typeof request === 'string' ? request : new URL(request.url).pathname),
      ),
    put: () => Promise.resolve(),
  };
  context.caches = {
    open: () => Promise.resolve(cache),
    match: (request) => cache.match(request),
    keys: () => Promise.resolve([]),
  };
  let responded;
  listeners.fetch({
    request: { method: 'GET', url: 'https://foretmap.test/' },
    respondWith: (promise) => {
      responded = promise;
    },
  });
  const response = await responded;
  assert.deepStrictEqual(response, { body: 'offline' });
  assert.deepStrictEqual(calls, ['fetch:https://foretmap.test/']);

  // Asset haché déjà en cache : aucun appel réseau.
  store.set('/assets/main-Xyz.js', { body: 'bundle' });
  calls.length = 0;
  listeners.fetch({
    request: { method: 'GET', url: 'https://foretmap.test/assets/main-Xyz.js' },
    respondWith: (promise) => {
      responded = promise;
    },
  });
  assert.deepStrictEqual(await responded, { body: 'bundle' });
  assert.deepStrictEqual(calls, []);

  // POST : jamais intercepté.
  let intercepted = false;
  listeners.fetch({
    request: { method: 'POST', url: 'https://foretmap.test/api/zones' },
    respondWith: () => {
      intercepted = true;
    },
  });
  assert.strictEqual(intercepted, false);
});

/**
 * Bac à sable de cache partagé par les cas de révocation : un `Map` derrière l'API `caches`,
 * pour observer ce que le SW y met et ce qu'il en retire.
 */
function cacheSandbox(context, initial = []) {
  const store = new Map(initial);
  const keyOf = (request) =>
    typeof request === 'string' ? request : new URL(request.url).pathname;
  const cache = {
    match: (request) => Promise.resolve(store.get(keyOf(request))),
    put: (request, response) => {
      store.set(keyOf(request), response);
      return Promise.resolve();
    },
    delete: (request) => Promise.resolve(store.delete(keyOf(request))),
  };
  context.caches = {
    open: () => Promise.resolve(cache),
    match: (request) => cache.match(request),
    keys: () => Promise.resolve([]),
  };
  return store;
}

test('révocation : une 401 au rafraîchissement vide l’entrée mise en cache (S8)', async () => {
  // Le constat S8 : la charge du plan restait sur l'appareil après une révocation du code, et
  // le service worker la rejouait indéfiniment — `stale-while-revalidate` ne mémorise que les
  // réponses valides, donc la 401 ne remplaçait jamais le contenu périmé.
  const source = renderServiceWorker({
    ...BASE_OPTIONS,
    product: 'plan',
    apiStaleWhileRevalidate: ['/api/plan/content'],
    apiNetworkFirst: [],
  });
  const { listeners, context } = loadServiceWorker(source, { origin: 'https://plan.test' });
  const stale = {
    ok: true,
    status: 200,
    body: 'plan périmé',
    clone: () => ({ body: 'plan périmé' }),
  };
  const store = cacheSandbox(context, [['/api/plan/content', stale]]);

  // Le code a été révoqué : le serveur refuse.
  context.fetch = () => Promise.resolve({ ok: false, status: 401, clone: () => ({}) });

  let responded;
  listeners.fetch({
    request: { method: 'GET', url: 'https://plan.test/api/plan/content' },
    respondWith: (promise) => {
      responded = promise;
    },
  });
  // Le contenu périmé part une dernière fois — la réponse était déjà rendue quand le réseau
  // a tranché. C'est le coût assumé du hors-ligne, documenté dans le gabarit.
  assert.deepStrictEqual(await responded, stale);

  // …mais l'entrée est retirée : le chargement suivant n'a plus rien à servir.
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(
    store.has('/api/plan/content'),
    false,
    'l’entrée révoquée doit être retirée du cache',
  );
});

test('une réponse en erreur ne devient jamais la réponse hors ligne', async () => {
  // `putInCache` mémorisait toute réponse, 401 et 500 comprises : l'erreur d'un instant se
  // figeait pour la durée du cache.
  const source = renderServiceWorker({ ...BASE_OPTIONS, apiNetworkFirst: ['/api/zones'] });
  const { listeners, context } = loadServiceWorker(source);
  const store = cacheSandbox(context);

  for (const status of [401, 500]) {
    context.fetch = () => Promise.resolve({ ok: false, status, clone: () => ({ status }) });
    let responded;
    listeners.fetch({
      request: { method: 'GET', url: 'https://foretmap.test/api/zones' },
      respondWith: (promise) => {
        responded = promise;
      },
    });
    await responded;
    await new Promise((resolve) => setImmediate(resolve));
    assert.strictEqual(store.has('/api/zones'), false, `une ${status} ne doit pas être mémorisée`);
  }

  // Une réponse valide, elle, est bien mémorisée : la stratégie reste utile.
  const fresh = { ok: true, status: 200, clone: () => ({ body: 'ok' }) };
  context.fetch = () => Promise.resolve(fresh);
  let responded;
  listeners.fetch({
    request: { method: 'GET', url: 'https://foretmap.test/api/zones' },
    respondWith: (promise) => {
      responded = promise;
    },
  });
  await responded;
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(store.has('/api/zones'), 'une réponse valide doit rester mise en cache');
});

/** Réponse factice avec en-têtes (les cas d'images lisent `Date` et `Cache-Control`). */
function imageResponse({ status = 200, body = 'img', date = new Date(), cacheControl = '' } = {}) {
  const headers = new Map([
    ['date', date.toUTCString()],
    ['cache-control', cacheControl],
  ]);
  const response = {
    ok: status >= 200 && status < 300,
    status,
    body,
    headers: { get: (name) => headers.get(String(name).toLowerCase()) || null },
  };
  response.clone = () => response;
  return response;
}

/** Bac à sable à deux caches (principal, images) avec `keys()` dans l'ordre d'ajout. */
function multiCacheSandbox(context) {
  const stores = new Map();
  const keyOf = (request) =>
    typeof request === 'string'
      ? new URL(request, 'https://x.test').pathname
      : new URL(request.url).pathname;
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: (request) => Promise.resolve(store.get(keyOf(request))),
      put: (request, response) => {
        store.set(keyOf(request), response);
        return Promise.resolve();
      },
      delete: (request) => Promise.resolve(store.delete(keyOf(request))),
      keys: () => Promise.resolve([...store.keys()]),
    };
  };
  context.caches = {
    open: (name) => Promise.resolve(open(name)),
    match: (request) => {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(request));
        if (hit) return Promise.resolve(hit);
      }
      return Promise.resolve(undefined);
    },
    keys: () => Promise.resolve([...stores.keys()]),
  };
  return stores;
}

async function fetchThrough(listeners, url) {
  let responded;
  listeners.fetch({
    request: { method: 'GET', url },
    respondWith: (promise) => {
      responded = promise;
    },
  });
  const response = await responded;
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  return response;
}

test('images : cache à part, borné en nombre d’entrées (les plus anciennes sortent)', async () => {
  const { IMAGE_CACHE_MAX_ENTRIES } = require('../src/shared/pwa/swTemplate');
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  const stores = multiCacheSandbox(context);
  context.fetch = (request) => Promise.resolve(imageResponse({ body: request.url }));
  for (let i = 0; i < IMAGE_CACHE_MAX_ENTRIES + 3; i += 1) {
    await fetchThrough(listeners, `https://foretmap.test/uploads/zones/z/${i}.jpg`);
  }
  const images = stores.get('foretmap-foret-images');
  assert.ok(images, 'cache d’images dédié');
  assert.strictEqual(images.size, IMAGE_CACHE_MAX_ENTRIES);
  assert.strictEqual(images.has('/uploads/zones/z/0.jpg'), false, 'la plus ancienne est sortie');
  assert.ok(images.has(`/uploads/zones/z/${IMAGE_CACHE_MAX_ENTRIES + 2}.jpg`));
  assert.strictEqual(stores.has('foretmap-foret-abcdef12'), false, 'rien dans le cache principal');
});

test('images : copie expirée redemandée au réseau, resservie seulement hors ligne', async () => {
  const { IMAGE_CACHE_MAX_AGE_MS } = require('../src/shared/pwa/swTemplate');
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  const stores = multiCacheSandbox(context);
  const old = imageResponse({
    body: 'vieille',
    date: new Date(Date.now() - IMAGE_CACHE_MAX_AGE_MS - 1000),
  });
  stores.set('foretmap-foret-images', new Map([['/uploads/zones/z/1.jpg', old]]));
  let calls = 0;
  context.fetch = () => {
    calls += 1;
    return Promise.resolve(imageResponse({ body: 'neuve' }));
  };
  const fresh = await fetchThrough(listeners, 'https://foretmap.test/uploads/zones/z/1.jpg');
  assert.strictEqual(fresh.body, 'neuve');
  assert.strictEqual(calls, 1);

  stores.get('foretmap-foret-images').set('/uploads/zones/z/1.jpg', old);
  context.fetch = () => Promise.reject(new Error('hors ligne'));
  const offline = await fetchThrough(listeners, 'https://foretmap.test/uploads/zones/z/1.jpg');
  assert.strictEqual(offline.body, 'vieille');
});

test('images : une réponse no-store n’est jamais copiée ; 403/404 purge la copie', async () => {
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  const stores = multiCacheSandbox(context);
  context.fetch = () =>
    Promise.resolve(imageResponse({ body: 'privée', cacheControl: 'private, no-store' }));
  await fetchThrough(listeners, 'https://foretmap.test/api/tasks/t/logs/1/image.jpg');
  assert.strictEqual(stores.get('foretmap-foret-images')?.size || 0, 0);

  const past = imageResponse({ body: 'ancienne', date: new Date(0) });
  for (const status of [403, 404]) {
    stores.set('foretmap-foret-images', new Map([['/uploads/zones/z/9.jpg', past]]));
    context.fetch = () => Promise.resolve(imageResponse({ status }));
    const res = await fetchThrough(listeners, 'https://foretmap.test/uploads/zones/z/9.jpg');
    assert.strictEqual(res.status, status);
    assert.strictEqual(stores.get('foretmap-foret-images').has('/uploads/zones/z/9.jpg'), false);
  }
});

test('images : URL signée des médias d’élèves mise en cache sans sa signature (RG4)', async () => {
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  // Bac à sable indexé par l'URL COMPLÈTE (requête comprise), comme la vraie Cache API.
  const images = new Map();
  const hrefOf = (request) =>
    typeof request === 'string' ? new URL(request).href : new URL(request.url).href;
  const store = {
    match: (request) => Promise.resolve(images.get(hrefOf(request))),
    put: (request, response) => Promise.resolve(images.set(hrefOf(request), response)),
    delete: (request) => Promise.resolve(images.delete(hrefOf(request))),
    keys: () => Promise.resolve([...images.keys()]),
  };
  context.caches = {
    open: () => Promise.resolve(store),
    match: (request) => Promise.resolve(images.get(hrefOf(request))),
    keys: () => Promise.resolve(['foretmap-foret-images']),
  };
  const fetched = [];
  context.fetch = (request) => {
    fetched.push(request.url);
    return Promise.resolve(
      imageResponse({ body: 'avatar', cacheControl: 'private, max-age=3600' }),
    );
  };
  const first = 'https://foretmap.test/uploads/students/s1/avatar-1.jpg?exp=100&sig=aaa';
  const second = 'https://foretmap.test/uploads/students/s1/avatar-1.jpg?exp=200&sig=bbb';
  await fetchThrough(listeners, first);
  // Le réseau reçoit l'URL signée telle quelle ; la clé de cache n'en garde que le chemin.
  assert.deepStrictEqual(fetched, [first]);
  assert.deepStrictEqual(
    [...images.keys()],
    ['https://foretmap.test/uploads/students/s1/avatar-1.jpg'],
  );
  // Nouvelle signature (heure suivante) : même clé, copie resservie sans réseau.
  const again = await fetchThrough(listeners, second);
  assert.strictEqual(again.body, 'avatar');
  assert.strictEqual(fetched.length, 1);
  assert.strictEqual(images.size, 1);
});

test('renderServiceWorker refuse une configuration incomplète', () => {
  assert.throws(() => renderServiceWorker({ ...BASE_OPTIONS, product: '' }), /product/);
  assert.throws(() => renderServiceWorker({ ...BASE_OPTIONS, cacheName: '' }), /cacheName/);
  assert.throws(() => renderServiceWorker({ ...BASE_OPTIONS, precache: null }), /precache/);
  assert.throws(() => renderServiceWorker({ ...BASE_OPTIONS, htmlEntries: [] }), /htmlEntries/);
});

test('renderWebManifest produit les champs attendus pour chaque produit du registre', () => {
  for (const id of Object.keys(PRODUCTS)) {
    const product = PRODUCTS[id];
    const manifest = renderWebManifest(product);
    assert.strictEqual(manifest.name, product.pwa.name, id);
    assert.strictEqual(manifest.short_name, product.pwa.shortName, id);
    assert.strictEqual(manifest.description, product.pwa.description, id);
    assert.strictEqual(manifest.theme_color, product.pwa.themeColor, id);
    assert.strictEqual(manifest.background_color, product.pwa.backgroundColor, id);
    assert.strictEqual(manifest.start_url, product.pwa.startUrl, id);
    assert.strictEqual(manifest.lang, 'fr', id);
    assert.strictEqual(manifest.display, 'standalone', id);
    assert.strictEqual(manifest.scope, '/', id);
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, id);
    const prefix = iconUrlPrefix(product);
    for (const icon of manifest.icons) {
      assert.ok(icon.src.startsWith(prefix), `${id} : ${icon.src} doit commencer par ${prefix}`);
      assert.match(icon.sizes, /^\d+x\d+$/);
      assert.strictEqual(icon.type, 'image/png');
    }
  }
  assert.strictEqual(iconUrlPrefix(PRODUCTS.foret), '/');
  assert.strictEqual(iconUrlPrefix(PRODUCTS.gl), '/gl/');
  assert.strictEqual(iconUrlPrefix(PRODUCTS.plan), '/plan/');
});

test('renderWebManifest : icônes explicites et champs extra sans écrasement', () => {
  const icons = [
    { src: '/plan/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  ];
  const manifest = renderWebManifest(PRODUCTS.plan, {
    icons,
    extra: { name: 'NE DOIT PAS ÉCRASER', shortcuts: [{ name: 'Carte', url: '/?view=map' }] },
  });
  assert.deepStrictEqual(manifest.icons, icons);
  assert.strictEqual(manifest.name, 'Plan Lyautey');
  assert.deepStrictEqual(manifest.shortcuts, [{ name: 'Carte', url: '/?view=map' }]);
  assert.throws(() => renderWebManifest(null), /produit/);
  assert.throws(() => renderWebManifest({ id: 'x' }), /produit/);
});

test('listProductIcons ne garde que les icônes présentes sur disque', () => {
  const present = new Set(['gl/favicon-32.png', 'gl/apple-touch-icon.png']);
  const icons = listProductIcons(PRODUCTS.gl, { exists: (rel) => present.has(rel) });
  assert.deepStrictEqual(
    icons.map((icon) => icon.src),
    ['/gl/apple-touch-icon.png', '/gl/favicon-32.png'].map(
      (src) => `${src}?v=${PRODUCTS.gl.iconVersion}`,
    ),
  );
  assert.deepStrictEqual(listProductIcons(PRODUCTS.foret, { exists: () => false }), []);
});

// ── Délai d'attente du réseau (network-first HTML et API) ──────────────────────────────
//
// Modèle `networkTimeoutSeconds` de Workbox : passé le délai, la copie en cache part si elle
// existe ; sinon on continue d'attendre le réseau. Audit du 25/09/2026, § 1.4.6 et § 2.4.

/** Minuteries pilotées à la main : `fire()` déclenche celles qui sont en attente. */
function fakeTimers() {
  const pending = new Map();
  let next = 1;
  return {
    setTimeout(fn, ms) {
      const id = next;
      next += 1;
      pending.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    delays: () => [...pending.values()].map((t) => t.ms),
    fire() {
      const due = [...pending.entries()];
      pending.clear();
      for (const [, t] of due) t.fn();
    },
  };
}

/** Réponse réseau différée : `resolve(response)` / `reject(err)` à la main. */
function deferredFetch(context) {
  const control = {};
  context.fetch = () =>
    new Promise((resolve, reject) => {
      control.resolve = resolve;
      control.reject = reject;
    });
  return control;
}

const flushMicrotasks = () => new Promise((resolve) => setImmediate(resolve));

function dispatchFetch(listeners, url, authorization) {
  let responded;
  const waited = [];
  const request = { method: 'GET', url };
  if (authorization) {
    request.headers = {
      get(name) {
        return String(name).toLowerCase() === 'authorization' ? authorization : null;
      },
    };
  }
  listeners.fetch({
    request,
    respondWith: (promise) => {
      responded = promise;
    },
    waitUntil: (promise) => waited.push(promise),
  });
  return { responded, waited };
}

/** Clés du bac à sable qui portent l'empreinte d'un compte. */
function partitionedKeys(store) {
  return [...store.keys()].filter((key) => String(key).includes('__fm_sw_user'));
}

test('délai réseau : passé 4 s, la copie en cache est servie (API network-first)', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  const cached = { ok: true, status: 200, body: 'zones en cache' };
  const store = cacheSandbox(context, [['/api/zones', cached]]);
  const network = deferredFetch(context);

  const { responded, waited } = dispatchFetch(listeners, 'https://foretmap.test/api/zones');
  assert.deepStrictEqual(timers.delays(), [DEFAULT_NETWORK_TIMEOUT_SECONDS * 1000]);
  timers.fire(); // le réseau ne répond pas
  assert.deepStrictEqual(await responded, cached);

  // La réponse réseau arrivée en retard rafraîchit quand même le cache (waitUntil).
  const fresh = { ok: true, status: 200, clone: () => ({ body: 'zones fraîches' }) };
  network.resolve(fresh);
  await Promise.all(waited);
  await flushMicrotasks();
  assert.deepStrictEqual(store.get('/api/zones'), { body: 'zones fraîches' });
});

test('délai réseau : sans copie en cache, on continue d’attendre le réseau', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  cacheSandbox(context);
  const network = deferredFetch(context);

  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/api/tasks');
  timers.fire();
  let settled = false;
  responded.then(() => {
    settled = true;
  });
  await flushMicrotasks();
  assert.strictEqual(settled, false, 'rien en cache : la réponse attend le réseau');

  const late = { ok: true, status: 200, clone: () => ({ body: 'tâches' }) };
  network.resolve(late);
  assert.strictEqual(await responded, late);
});

test('délai réseau : un réseau rapide répond, la minuterie est annulée', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(
    renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'network-first' }),
    { timers },
  );
  cacheSandbox(context, [['/', { ok: true, body: 'page en cache' }]]);
  const fresh = { ok: true, status: 200, clone: () => ({ body: 'page' }) };
  context.fetch = () => Promise.resolve(fresh);

  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/');
  assert.strictEqual(await responded, fresh);
  assert.deepStrictEqual(timers.delays(), [], 'minuterie annulée');
});

test('délai réseau : la page HTML en cache part au bout du délai ; sinon la page hors ligne', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(
    renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'network-first' }),
    { timers },
  );
  const store = cacheSandbox(context, [
    ['/', { ok: true, body: 'coquille en cache' }],
    ['/offline.html', { body: 'offline' }],
  ]);
  deferredFetch(context);
  const first = dispatchFetch(listeners, 'https://foretmap.test/');
  timers.fire();
  assert.deepStrictEqual(await first.responded, { ok: true, body: 'coquille en cache' });

  // Réseau coupé net, rien en cache pour cette entrée : repli sur la page hors ligne.
  store.delete('/index.html');
  context.fetch = () => Promise.reject(new Error('hors ligne'));
  const second = dispatchFetch(listeners, 'https://foretmap.test/index.html');
  assert.deepStrictEqual(await second.responded, { body: 'offline' });
});

test('coquille : la page HTML en cache part tout de suite, sans appel réseau ni minuterie', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  cacheSandbox(context, [['/', { ok: true, body: 'coquille de cette version' }]]);
  let fetched = 0;
  context.fetch = () => {
    fetched += 1;
    return new Promise(() => {});
  };
  // Requête ignorée dans la clé : le HTML est statique (`?lti=…`, `?code=…`).
  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/?lti=1');
  assert.deepStrictEqual(await responded, { ok: true, body: 'coquille de cette version' });
  assert.strictEqual(fetched, 0, 'aucun aller-retour réseau avant l’affichage');
  assert.deepStrictEqual(timers.delays(), [], 'aucune minuterie');
});

test('coquille : sans copie, network-first avec délai puis page hors ligne', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  cacheSandbox(context, [['/offline.html', { body: 'offline' }]]);
  context.fetch = () => Promise.reject(new Error('hors ligne'));
  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/index.vite.html');
  assert.deepStrictEqual(await responded, { body: 'offline' });
});

test('coquille : une version en attente fait repasser la navigation par le réseau', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  context.self.registration = { waiting: {} };
  cacheSandbox(context, [['/', { ok: true, body: 'ancienne coquille' }]]);
  const fresh = { ok: true, status: 200, clone: () => ({ body: 'nouvelle page' }) };
  context.fetch = () => Promise.resolve(fresh);
  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/');
  assert.strictEqual(await responded, fresh);
});

test('stale-while-revalidate par motif : la fiche d’un terme part de la copie (U2)', async () => {
  const { listeners, context } = loadServiceWorker(
    renderServiceWorker({
      ...BASE_OPTIONS,
      apiStaleWhileRevalidatePatterns: ['^/api/glossary/terms/[^/]+$'],
    }),
  );
  const cached = { ok: true, status: 200, body: 'fiche en cache' };
  cacheSandbox(context, [['/api/glossary/terms/photosynthese', cached]]);
  context.fetch = () => new Promise(() => {}); // serveur qui redémarre
  const { responded } = dispatchFetch(
    listeners,
    'https://foretmap.test/api/glossary/terms/photosynthese',
  );
  assert.strictEqual(await responded, cached);
  // L'écriture « j'ai appris ce terme » n'est jamais concernée (autre chemin, POST).
  assert.throws(
    () => renderServiceWorker({ ...BASE_OPTIONS, apiStaleWhileRevalidatePatterns: ['('] }),
    SyntaxError,
  );
});

test('coquille : stratégie validée, network-first toujours disponible', () => {
  assert.throws(
    () => renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'cache-only' }),
    TypeError,
  );
  assert.match(renderServiceWorker(BASE_OPTIONS), /const HTML_STRATEGY = "app-shell";/);
  assert.match(
    renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'network-first' }),
    /const HTML_STRATEGY = "network-first";/,
  );
});

test('délai réseau : les scripts non hachés n’ont pas de délai (jamais de version obsolète)', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  cacheSandbox(context, [['/legacy.js', { ok: true, body: 'vieux script' }]]);
  const network = deferredFetch(context);
  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/legacy.js');
  assert.deepStrictEqual(timers.delays(), [], 'aucune minuterie pour un script');
  const fresh = { ok: true, status: 200, clone: () => ({}) };
  network.resolve(fresh);
  assert.strictEqual(await responded, fresh);
});

test('délai réseau : réglable, désactivable (0) et validé', () => {
  assert.match(
    renderServiceWorker({ ...BASE_OPTIONS, networkTimeoutSeconds: 2.5 }),
    /const NETWORK_TIMEOUT_MS = 2500;/,
  );
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(
    renderServiceWorker({ ...BASE_OPTIONS, networkTimeoutSeconds: 0 }),
    { timers },
  );
  cacheSandbox(context);
  deferredFetch(context);
  dispatchFetch(listeners, 'https://foretmap.test/api/zones');
  assert.deepStrictEqual(timers.delays(), []);
  for (const bad of [-1, Number.NaN, '4', Infinity]) {
    assert.throws(
      () => renderServiceWorker({ ...BASE_OPTIONS, networkTimeoutSeconds: bad }),
      /networkTimeoutSeconds/,
    );
  }
});

test('délai réseau : le cache d’un compte n’est pas servi à un autre', async () => {
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), { timers });
  const store = cacheSandbox(context);
  const teacher = { ok: true, status: 200, clone: () => ({ body: 'zones du professeur' }) };
  context.fetch = () => Promise.resolve(teacher);

  const first = dispatchFetch(listeners, 'https://foretmap.test/api/zones', 'Bearer prof');
  assert.strictEqual(await first.responded, teacher);
  await flushMicrotasks();
  assert.strictEqual(partitionedKeys(store).length, 1);

  // L'élève, réseau lent : la copie du professeur ne doit pas partir.
  const network = deferredFetch(context);
  const second = dispatchFetch(listeners, 'https://foretmap.test/api/zones', 'Bearer eleve');
  timers.fire();
  let settled = false;
  second.responded.then(() => {
    settled = true;
  });
  await flushMicrotasks();
  assert.strictEqual(settled, false, 'le cache du professeur ne doit pas répondre à l’élève');

  const student = { ok: true, status: 200, clone: () => ({ body: 'zones de l’élève' }) };
  network.resolve(student);
  assert.strictEqual(await second.responded, student);
  await flushMicrotasks();
  assert.strictEqual(partitionedKeys(store).length, 2);

  // Le professeur, à son tour, retrouve SA copie quand le réseau tarde.
  deferredFetch(context);
  const third = dispatchFetch(listeners, 'https://foretmap.test/api/zones', 'Bearer prof');
  timers.fire();
  assert.deepStrictEqual(await third.responded, { body: 'zones du professeur' });
});

test('visite : la réponse mémorisée d’un compte n’est pas servie tout de suite à un autre', async () => {
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  const store = cacheSandbox(context);
  const teacher = {
    ok: true,
    status: 200,
    clone: () => ({ body: 'lieux réservés du professeur' }),
  };
  context.fetch = () => Promise.resolve(teacher);

  const first = dispatchFetch(listeners, 'https://foretmap.test/api/visit/content', 'Bearer prof');
  assert.strictEqual(await first.responded, teacher);
  await flushMicrotasks();

  let settled = false;
  const network = deferredFetch(context);
  const second = dispatchFetch(
    listeners,
    'https://foretmap.test/api/visit/content',
    'Bearer eleve',
  );
  second.responded.then(() => {
    settled = true;
  });
  await flushMicrotasks();
  assert.strictEqual(settled, false, 'la visite du professeur ne doit pas s’afficher pour l’élève');
  assert.strictEqual(store.size, 1, 'la copie du professeur reste, sous sa clé');

  const student = { ok: true, status: 200, clone: () => ({ body: 'visite de l’élève' }) };
  network.resolve(student);
  assert.strictEqual(await second.responded, student);
});

test('sortie terrain : une lecture marquée est copiée dans le cache terrain, resservie hors ligne', async () => {
  const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  const stores = multiCacheSandbox(context);
  const fresh = { ok: true, status: 200, clone: () => ({ body: 'zones' }) };
  context.fetch = () => Promise.resolve(fresh);
  let responded;
  listeners.fetch({
    request: {
      method: 'GET',
      url: 'https://foretmap.test/api/zones',
      headers: { get: (name) => (name === 'X-Foretmap-Terrain' ? '1' : null) },
    },
    respondWith: (promise) => {
      responded = promise;
    },
    waitUntil: () => {},
  });
  await responded;
  await flushMicrotasks();
  await flushMicrotasks();
  assert.ok(stores.get('foretmap-foret-terrain')?.has('/api/zones'), 'copie terrain');

  // Le cache principal est vidé (mise à jour, purge) : la copie terrain répond encore.
  stores.get('foretmap-foret-abcdef12').clear();
  context.fetch = () => Promise.reject(new Error('hors ligne'));
  const offline = await fetchThrough(listeners, 'https://foretmap.test/api/zones');
  assert.deepStrictEqual(offline, { body: 'zones' });
});

// ── Boîte d'envoi hors ligne : rejeu en arrière-plan (Background Sync) ─────────────────

test('outbox : constantes du SW identiques à celles de la page (src/utils/offlineDb.js)', async () => {
  const page = await import('../src/utils/offlineDb.js');
  const sw = require('../src/shared/pwa/swTemplate');
  assert.strictEqual(sw.OFFLINE_DB_NAME, page.OFFLINE_DB_NAME);
  assert.strictEqual(sw.OFFLINE_DB_VERSION, page.OFFLINE_DB_VERSION);
  assert.deepStrictEqual({ ...sw.OFFLINE_DB_STORES }, { ...page.OFFLINE_DB_STORES });
  assert.strictEqual(sw.OUTBOX_SYNC_TAG, page.OUTBOX_SYNC_TAG);
  assert.strictEqual(sw.OUTBOX_REPLAYED_MESSAGE, page.OUTBOX_REPLAYED_MESSAGE);
});

test('outbox : l’écouteur sync n’existe qu’avec outboxSync', () => {
  const without = loadServiceWorker(renderServiceWorker(BASE_OPTIONS));
  assert.strictEqual(without.listeners.sync, undefined);
  const withSync = loadServiceWorker(renderServiceWorker({ ...BASE_OPTIONS, outboxSync: true }));
  assert.strictEqual(typeof withSync.listeners.sync, 'function');
});

test('outbox : rejoue dans l’ordre, retire succès et refus définitifs, garde le reste', async () => {
  const { IDBFactory } = require('fake-indexeddb');
  const sw = require('../src/shared/pwa/swTemplate');
  const indexedDB = new IDBFactory();
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open(sw.OFFLINE_DB_NAME, sw.OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(sw.OFFLINE_DB_STORES.photos, { keyPath: 'key' });
      req.result.createObjectStore(sw.OFFLINE_DB_STORES.outbox, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const entries = [
    { id: 'c', order: 2, url: '/api/tasks/1/done', body: '{}', token: 't', queued_at: 3 },
    { id: 'a', order: 1, url: '/api/tutorials/1/read', body: '{}', token: 't', queued_at: 1 },
    { id: 'b', order: 2, url: '/api/tasks/2/done', body: '{}', token: 't', queued_at: 2 },
    { id: 'd', order: 3, url: '/api/observations', body: '{}', token: 't', queued_at: 4 },
  ];
  await new Promise((resolve) => {
    const tx = db.transaction(sw.OFFLINE_DB_STORES.outbox, 'readwrite');
    for (const e of entries) tx.objectStore(sw.OFFLINE_DB_STORES.outbox).put(e);
    tx.oncomplete = resolve;
  });
  db.close();

  const { listeners, context } = loadServiceWorker(
    renderServiceWorker({ ...BASE_OPTIONS, outboxSync: true }),
  );
  context.indexedDB = indexedDB;
  const posted = [];
  context.self.clients.matchAll = () =>
    Promise.resolve([{ postMessage: (message) => posted.push(message) }]);
  const calls = [];
  const statuses = {
    '/api/tutorials/1/read': 200,
    '/api/tasks/2/done': 404,
    '/api/tasks/1/done': 503,
  };
  context.fetch = (url, init) => {
    calls.push({
      url,
      replay: init.headers['X-Foretmap-Replay'],
      queued: init.headers['X-Foretmap-Queued-At'],
    });
    const status = statuses[url] || 200;
    return Promise.resolve({ ok: status < 400, status });
  };

  let waited;
  listeners.sync({ tag: sw.OUTBOX_SYNC_TAG, waitUntil: (p) => (waited = p) });
  await assert.rejects(waited, /nouvel essai/);
  // 503 : on s'arrête là, l'observation (ordre 3) attend le prochain essai.
  assert.deepStrictEqual(
    calls.map((c) => c.url),
    ['/api/tutorials/1/read', '/api/tasks/2/done', '/api/tasks/1/done'],
  );
  assert.ok(calls.every((c) => c.replay === 'background-sync'));
  assert.strictEqual(calls[0].queued, '1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(posted)), [
    { type: sw.OUTBOX_REPLAYED_MESSAGE, sent: 1 },
  ]);

  const remaining = await new Promise((resolve) => {
    const req = indexedDB.open(sw.OFFLINE_DB_NAME, sw.OFFLINE_DB_VERSION);
    req.onsuccess = () => {
      const all = req.result
        .transaction(sw.OFFLINE_DB_STORES.outbox, 'readonly')
        .objectStore(sw.OFFLINE_DB_STORES.outbox)
        .getAll();
      all.onsuccess = () => {
        req.result.close();
        resolve(all.result.map((e) => e.id).sort());
      };
    };
  });
  assert.deepStrictEqual(remaining, ['c', 'd']);

  // Autre étiquette : ignorée.
  let other = null;
  listeners.sync({ tag: 'autre', waitUntil: (p) => (other = p) });
  assert.strictEqual(other, null);
});

test('SW du mode dev (public/sw.js) : même délai réseau que le gabarit', async () => {
  const source = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'public', 'sw.js'),
    'utf8',
  );
  assert.match(source, /const NETWORK_TIMEOUT_MS = 4000;/);
  assert.match(source, /__fm_sw_user/);
  assert.match(source, /foretmap-offline-v9/);
  const timers = fakeTimers();
  const { listeners, context } = loadServiceWorker(source, { timers });
  cacheSandbox(context, [['/api/zones', { ok: true, body: 'zones en cache' }]]);
  deferredFetch(context);
  const { responded } = dispatchFetch(listeners, 'https://foretmap.test/api/zones');
  assert.deepStrictEqual(timers.delays(), [4000]);
  timers.fire();
  assert.deepStrictEqual(await responded, { ok: true, body: 'zones en cache' });
});

test('clé de cache : le code d’accès d’un lien (?code=) n’y entre jamais', () => {
  const source = renderServiceWorker({
    ...BASE_OPTIONS,
    product: 'plan',
    htmlEntries: ['/', '/plan.html'],
    apiStaleWhileRevalidate: ['/api/plan/content'],
    apiNetworkFirst: [],
  });
  const { context } = loadServiceWorker(source, { origin: 'https://plan.test' });
  const noHeaders = { get: () => '' };

  // Page ouverte par un QR code porteur du code : la copie hors ligne est rangée sans lui.
  const page = context.cacheKeyFor({
    url: 'https://plan.test/?code=code-du-qr-2026&lieu=m-gym',
    headers: noHeaders,
  });
  assert.strictEqual(typeof page, 'string');
  assert.doesNotMatch(page, /code-du-qr-2026|[?&]code=/);
  assert.match(page, /lieu=m-gym/);

  // Lecture d'API d'un client antérieur qui portait encore le code dans l'adresse.
  const api = context.cacheKeyFor({
    url: 'https://plan.test/api/plan/content?map_id=lyautey&code=code-du-qr-2026',
    headers: noHeaders,
  });
  assert.doesNotMatch(api, /code-du-qr-2026|[?&]code=/);
  assert.match(api, /map_id=lyautey/);

  // Avec jeton : partition par compte, toujours sans le code.
  const signed = context.cacheKeyFor({
    url: 'https://plan.test/api/plan/content?code=code-du-qr-2026',
    headers: { get: (name) => (/authorization/i.test(name) ? 'Bearer abc' : '') },
  });
  assert.doesNotMatch(signed, /code-du-qr-2026/);
  assert.match(signed, /__fm_sw_user=/);

  // Sans code : la requête elle-même, comme avant.
  const plain = { url: 'https://plan.test/api/plan/content', headers: noHeaders };
  assert.strictEqual(context.cacheKeyFor(plain), plain);
});

/**
 * Bac à sable fidèle à la Cache API sur un point : une requête se cherche par son adresse
 * **complète**, requête comprise (`?map=…` ne retrouve pas `/`).
 */
function fullUrlCacheSandbox(context, initial = []) {
  const store = new Map(initial);
  const keyOf = (request) => {
    const url = new URL(
      typeof request === 'string' ? request : request.url,
      'https://foretmap.test',
    );
    return `${url.pathname}${url.search}`;
  };
  const cache = {
    match: (request) => Promise.resolve(store.get(keyOf(request))),
    put: (request, response) => {
      store.set(keyOf(request), response);
      return Promise.resolve();
    },
    delete: (request) => Promise.resolve(store.delete(keyOf(request))),
  };
  context.caches = {
    open: () => Promise.resolve(cache),
    match: (request) => cache.match(request),
    keys: () => Promise.resolve([]),
  };
  return store;
}

test('hors ligne, une adresse avec requête retrouve la coquille précachée, pas la page hors ligne (B3)', async () => {
  const shell = { ok: true, body: 'coquille précachée' };
  const offline = { body: 'offline' };
  // Coquille + version en attente (plan resté ouvert) : la navigation repasse par le réseau.
  {
    const { listeners, context } = loadServiceWorker(renderServiceWorker(BASE_OPTIONS), {
      timers: fakeTimers(),
    });
    context.self.registration = { waiting: {} };
    fullUrlCacheSandbox(context, [
      ['/', shell],
      ['/offline.html', offline],
    ]);
    context.fetch = () => Promise.reject(new Error('hors ligne'));
    const { responded } = dispatchFetch(listeners, 'https://foretmap.test/?map=batiment-a');
    assert.deepStrictEqual(await responded, shell);
  }
  // Réseau d'abord (G&L) : même repli.
  {
    const { listeners, context } = loadServiceWorker(
      renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'network-first' }),
      { timers: fakeTimers() },
    );
    fullUrlCacheSandbox(context, [
      ['/', shell],
      ['/offline.html', offline],
    ]);
    context.fetch = () => Promise.reject(new Error('hors ligne'));
    const { responded } = dispatchFetch(listeners, 'https://foretmap.test/?lti=1');
    assert.deepStrictEqual(await responded, shell);
  }
  // Sans coquille pour ce chemin : la page hors ligne, comme avant.
  {
    const { listeners, context } = loadServiceWorker(
      renderServiceWorker({ ...BASE_OPTIONS, htmlStrategy: 'network-first' }),
      { timers: fakeTimers() },
    );
    fullUrlCacheSandbox(context, [['/offline.html', offline]]);
    context.fetch = () => Promise.reject(new Error('hors ligne'));
    const { responded } = dispatchFetch(listeners, 'https://foretmap.test/index.html?x=1');
    assert.deepStrictEqual(await responded, offline);
  }
});
