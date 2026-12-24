'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { PRODUCTS } = require('../lib/products');
const {
  FORET_STATIC_ASSETS,
  PWA_PROFILES,
  collectEntryFiles,
  htmlEntriesForProduct,
  precacheHash,
  buildProductPwa,
  buildPwa,
} = require('../scripts/build-pwa');

/** Faux manifeste Rollup : trois entrées, un chunk partagé, un import dynamique à exclure. */
const FAKE_VITE_MANIFEST = Object.freeze({
  'index.vite.html': {
    file: 'assets/main-AAA.js',
    src: 'index.vite.html',
    isEntry: true,
    css: ['assets/main-AAA.css'],
    imports: ['_react-vendor-RRR.js', '_icons-III.js'],
    dynamicImports: ['src/components/Lazy.jsx'],
  },
  'gl.html': {
    file: 'assets/gl-GGG.js',
    src: 'gl.html',
    isEntry: true,
    css: ['assets/gl-GGG.css'],
    imports: ['_react-vendor-RRR.js'],
  },
  'plan.html': {
    file: 'assets/plan-PPP.js',
    src: 'plan.html',
    isEntry: true,
    css: ['assets/plan-PPP.css'],
    imports: ['_react-vendor-RRR.js'],
  },
  '_react-vendor-RRR.js': { file: 'assets/react-vendor-RRR.js', imports: ['_scheduler-SSS.js'] },
  '_scheduler-SSS.js': { file: 'assets/scheduler-SSS.js' },
  '_icons-III.js': { file: 'assets/icons-III.js', css: ['assets/icons-III.css'] },
  'src/components/Lazy.jsx': {
    file: 'assets/Lazy-LLL.js',
    isDynamicEntry: true,
    css: ['assets/Lazy-LLL.css'],
  },
});

function makeTempDirs() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'foretmap-build-pwa-'));
  const distDir = path.join(base, 'dist');
  const publicDir = path.join(base, 'public');
  fs.mkdirSync(path.join(distDir, '.vite'), { recursive: true });
  fs.mkdirSync(path.join(publicDir, 'gl'), { recursive: true });
  fs.mkdirSync(path.join(publicDir, 'gl', 'logo'), { recursive: true });
  fs.mkdirSync(path.join(publicDir, 'plan'), { recursive: true });
  // Fichiers statiques « présents » : un sous-ensemble volontairement partiel.
  for (const rel of [
    'pwa-icon-192.png',
    'pwa-icon-512.png',
    'pwa-maskable-512.png',
    'icon.svg',
    'favicon.ico',
    'offline.html',
    'gl/favicon.svg',
    'gl/logo/gl-logo-clair.svg',
    'gl/favicon-32.png',
    'gl/apple-touch-icon.png',
    'plan/favicon.svg',
    'plan/pwa-icon-192.png',
    'plan/pwa-icon-512.png',
    'plan/pwa-maskable-512.png',
  ]) {
    fs.writeFileSync(path.join(publicDir, rel), 'x');
  }
  fs.writeFileSync(
    path.join(publicDir, 'manifest.json'),
    JSON.stringify({
      name: 'ANCIEN NOM',
      shortcuts: [{ name: 'Carte', url: '/?view=map' }],
      screenshots: [{ src: '/pwa-screenshot-wide.png', sizes: '1280x720', type: 'image/png' }],
      categories: ['education'],
    }),
  );
  return { base, distDir, publicDir };
}

test('FORET_STATIC_ASSETS reste aligné sur STATIC_ASSETS de public/sw.js', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  const start = source.indexOf('const STATIC_ASSETS = [');
  const block = source.slice(start, source.indexOf('];', start));
  const listed = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual([...FORET_STATIC_ASSETS], listed);
});

test("les captures d'installation ne sont pas précachées (inutiles hors ligne)", () => {
  assert.ok(FORET_STATIC_ASSETS.every((url) => !url.startsWith('/pwa-screenshot-')));
});

test('collectEntryFiles suit les imports statiques (récursifs) et ignore les chunks dynamiques', () => {
  const files = collectEntryFiles(FAKE_VITE_MANIFEST, 'index.vite.html');
  assert.deepStrictEqual(files, [
    '/assets/main-AAA.js',
    '/assets/main-AAA.css',
    '/assets/react-vendor-RRR.js',
    '/assets/scheduler-SSS.js',
    '/assets/icons-III.js',
    '/assets/icons-III.css',
  ]);
  assert.ok(!files.includes('/assets/Lazy-LLL.js'));
  assert.deepStrictEqual(collectEntryFiles(FAKE_VITE_MANIFEST, 'absent.html'), []);
  assert.deepStrictEqual(collectEntryFiles(null, 'gl.html'), []);
});

test('collectEntryFiles({ includeDynamic }) ajoute les chunks dynamiques après le graphe statique', () => {
  const files = collectEntryFiles(FAKE_VITE_MANIFEST, 'index.vite.html', { includeDynamic: true });
  assert.deepStrictEqual(files, [
    '/assets/main-AAA.js',
    '/assets/main-AAA.css',
    '/assets/react-vendor-RRR.js',
    '/assets/scheduler-SSS.js',
    '/assets/icons-III.js',
    '/assets/icons-III.css',
    '/assets/Lazy-LLL.js',
    '/assets/Lazy-LLL.css',
  ]);
});

test('htmlEntriesForProduct : ForetMap garde /index.html, les autres produits non', () => {
  assert.deepStrictEqual(htmlEntriesForProduct(PRODUCTS.foret), [
    '/',
    '/index.html',
    '/index.vite.html',
  ]);
  assert.deepStrictEqual(htmlEntriesForProduct(PRODUCTS.gl), ['/', '/gl.html']);
  assert.deepStrictEqual(htmlEntriesForProduct(PRODUCTS.plan), ['/', '/plan.html']);
});

test('precacheHash : stable, 8 hexadécimaux, sensible au contenu et au produit', () => {
  const a = precacheHash('foret', ['/a', '/b']);
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.strictEqual(a, precacheHash('foret', ['/a', '/b']));
  assert.notStrictEqual(a, precacheHash('foret', ['/a', '/c']));
  assert.notStrictEqual(a, precacheHash('gl', ['/a', '/b']));
});

test('precacheHash : la politique d’API entre dans le nom du cache (S8)', () => {
  // Sans cela, retirer une route de l'allowlist ne changeait pas le nom du cache tant qu'aucun
  // bundle ne bougeait : la politique changeait, les réponses déjà mémorisées restaient sur
  // l'appareil. `activate` ne purge que les caches dont le nom diffère — une purge qui dépend
  // d'un changement sans rapport n'est pas une purge.
  const precache = ['/', '/assets/main.js'];
  const avec = precacheHash('plan', precache, {
    apiStaleWhileRevalidate: ['/api/plan/content'],
    apiNetworkFirst: [],
  });
  const sans = precacheHash('plan', precache, {
    apiStaleWhileRevalidate: [],
    apiNetworkFirst: [],
  });
  assert.match(avec, /^[0-9a-f]{8}$/);
  assert.notStrictEqual(avec, sans, 'changer l’allowlist doit changer le nom du cache');

  // La stratégie compte autant que la liste : déplacer une route de SWR vers network-first
  // change ce qui est servi hors ligne.
  const versNetworkFirst = precacheHash('plan', precache, {
    apiStaleWhileRevalidate: [],
    apiNetworkFirst: ['/api/plan/content'],
  });
  assert.notStrictEqual(avec, versNetworkFirst);
  assert.notStrictEqual(sans, versNetworkFirst);

  // Et le hash reste stable à politique égale (sinon chaque build purgerait tout le monde).
  assert.strictEqual(
    avec,
    precacheHash('plan', precache, {
      apiStaleWhileRevalidate: ['/api/plan/content'],
      apiNetworkFirst: [],
    }),
  );
});

test('buildProductPwa : seuls les bundles de la bonne entrée sont précachés', () => {
  const exists = () => true;
  const gl = buildProductPwa(PRODUCTS.gl, { viteManifest: FAKE_VITE_MANIFEST, exists });
  assert.ok(gl.precache.includes('/assets/gl-GGG.js'));
  assert.ok(gl.precache.includes('/assets/gl-GGG.css'));
  assert.ok(gl.precache.includes('/assets/react-vendor-RRR.js'));
  assert.ok(!gl.precache.includes('/assets/main-AAA.js'));
  assert.ok(!gl.precache.includes('/assets/plan-PPP.js'));
  assert.ok(!gl.precache.includes('/assets/icons-III.js'));
  const version = `?v=${PRODUCTS.gl.iconVersion}`;
  assert.ok(gl.precache.includes('/gl.html') && gl.precache.includes(`/gl/favicon.svg${version}`));
  assert.ok(gl.precache.includes(`/gl/logo/gl-logo-clair.svg${version}`));
  assert.ok(gl.precache.includes('/offline.html'));
  assert.match(gl.cacheName, /^foretmap-gl-[0-9a-f]{8}$/);
  assert.ok(gl.serviceWorker.includes(gl.cacheName));

  const plan = buildProductPwa(PRODUCTS.plan, { viteManifest: FAKE_VITE_MANIFEST, exists });
  assert.ok(plan.precache.includes('/plan.html') && plan.precache.includes('/assets/plan-PPP.js'));
  assert.ok(plan.precache.includes('/plan/pwa-icon-192.png'));
  assert.ok(!plan.precache.includes('/assets/gl-GGG.js'));
  assert.notStrictEqual(plan.cacheName, gl.cacheName);

  const foret = buildProductPwa(PRODUCTS.foret, { viteManifest: FAKE_VITE_MANIFEST, exists });
  for (const url of FORET_STATIC_ASSETS) assert.ok(foret.precache.includes(url), url);
  assert.ok(foret.precache.includes('/assets/icons-III.css'));
  // Écrans chargés à la demande : précachés pour ForetMap (ouverts hors ligne sur le terrain).
  assert.ok(foret.precache.includes('/assets/Lazy-LLL.js'));
  assert.ok(foret.precache.includes('/assets/Lazy-LLL.css'));
  assert.ok(foret.serviceWorker.includes('"/api/visit/content"'));
  assert.ok(foret.serviceWorker.includes('"/api/zones"'));
  // Glossaire de la Visite : même stratégie que son contenu (audit UI/UX U2).
  assert.ok(foret.serviceWorker.includes('"/api/glossary/terms"'));
  assert.ok(foret.serviceWorker.includes('"^/api/glossary/terms/[^/]+$"'));
});

test('ForetMap hors ligne : réglages publics, projets et tutoriels en cache, jamais la sonde', () => {
  const foret = buildProductPwa(PRODUCTS.foret, {
    viteManifest: FAKE_VITE_MANIFEST,
    exists: () => true,
  });
  for (const route of ['/api/settings/public', '/api/task-projects', '/api/tutorials']) {
    assert.ok(foret.serviceWorker.includes(`"${route}"`), route);
  }
  // Catalogue + tutoriels : stale-while-revalidate (affichage immédiat, refresh fond).
  assert.ok(foret.serviceWorker.includes('"/api/plants"'));
  // La sonde du polling différentiel doit refléter l'état réel du serveur.
  assert.ok(!foret.serviceWorker.includes('/api/sync-state'));
});

test('ForetMap : plants et tutorials en SWR, pas les lectures par compte', () => {
  const profile = PWA_PROFILES.foret;
  assert.ok(profile.apiStaleWhileRevalidate.includes('/api/plants'));
  assert.ok(profile.apiStaleWhileRevalidate.includes('/api/tutorials'));
  assert.ok(!profile.apiNetworkFirst.includes('/api/plants'));
  assert.ok(!profile.apiNetworkFirst.includes('/api/tutorials'));
  assert.ok(profile.apiNetworkFirst.includes('/api/tutorials/me/read-ids'));
  assert.ok(profile.apiNetworkFirst.includes('/api/tasks'));
  assert.ok(profile.apiNetworkFirst.includes('/api/species-observations/me'));

  const foret = buildProductPwa(PRODUCTS.foret, {
    viteManifest: FAKE_VITE_MANIFEST,
    exists: () => true,
  });
  // Ordre dans le SW : bloc SWR puis NF — plants doit apparaître dans le premier bloc.
  const swrIdx = foret.serviceWorker.indexOf('API_STALE_WHILE_REVALIDATE');
  const nfIdx = foret.serviceWorker.indexOf('API_NETWORK_FIRST');
  const plantsIdx = foret.serviceWorker.indexOf('"/api/plants"');
  const tutorialsIdx = foret.serviceWorker.indexOf('"/api/tutorials"');
  assert.ok(swrIdx >= 0 && nfIdx > swrIdx);
  assert.ok(plantsIdx > swrIdx && plantsIdx < nfIdx);
  assert.ok(tutorialsIdx > swrIdx && tutorialsIdx < nfIdx);
});

test('buildPwa écrit les SW et manifests de tous les produits + copies sw.js/manifest.json', () => {
  const { distDir, publicDir } = makeTempDirs();
  fs.writeFileSync(
    path.join(distDir, '.vite', 'manifest.json'),
    JSON.stringify(FAKE_VITE_MANIFEST),
  );
  const logs = [];
  const { written, builds } = buildPwa({ distDir, publicDir, log: (m) => logs.push(m) });
  const names = written.map((file) => path.basename(file)).sort();
  assert.deepStrictEqual(names, [
    'manifest-enov.webmanifest',
    'manifest-foret.webmanifest',
    'manifest-gl.webmanifest',
    'manifest-plan.webmanifest',
    'manifest-staff.webmanifest',
    'manifest.json',
    'sw-enov.js',
    'sw-foret.js',
    'sw-gl.js',
    'sw-plan.js',
    'sw-staff.js',
    'sw.js',
  ]);
  for (const name of names) assert.ok(fs.existsSync(path.join(distDir, name)), name);

  // Délai d'attente du réseau (piste D) : le même pour les quatre produits, et le SW rendu
  // reste du JavaScript valide pour chacun.
  for (const name of names.filter((n) => n.endsWith('.js'))) {
    const sw = fs.readFileSync(path.join(distDir, name), 'utf8');
    assert.match(sw, /const NETWORK_TIMEOUT_MS = 4000;/, name);
    assert.doesNotThrow(() => new Function(sw), name);
  }

  // Le plan des personnels précache sa coquille mais **aucune** API : sa charge contient des
  // lieux internes et des consignes filtrées par rôle, qu'un service worker garderait sur
  // l'appareil après un changement de rôle ou un prêt de téléphone.
  const staffSw = fs.readFileSync(path.join(distDir, 'sw-staff.js'), 'utf8');
  assert.ok(!staffSw.includes('/api/staff-plan/content'));
  assert.ok(!staffSw.includes('/api/plan/content'));
  assert.ok(builds.staff.precache.includes('/staff.html'));

  // Plan e-nov : charge publique, gardée hors ligne comme celle du plan public — et jamais
  // celle d'un autre plan.
  const enovSw = fs.readFileSync(path.join(distDir, 'sw-enov.js'), 'utf8');
  assert.ok(enovSw.includes('/api/enov/content'));
  assert.ok(!enovSw.includes('/api/plan/content'));
  assert.ok(!enovSw.includes('/api/staff-plan/content'));
  assert.ok(builds.enov.precache.includes('/enov.html'));

  // Copies ForetMap identiques aux fichiers nommés.
  assert.strictEqual(
    fs.readFileSync(path.join(distDir, 'sw.js'), 'utf8'),
    fs.readFileSync(path.join(distDir, 'sw-foret.js'), 'utf8'),
  );
  assert.strictEqual(
    fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'),
    fs.readFileSync(path.join(distDir, 'manifest-foret.webmanifest'), 'utf8'),
  );

  // Manifest ForetMap : nom du registre, extras (raccourcis/captures) de public/manifest.json.
  const foretManifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'));
  assert.strictEqual(foretManifest.name, PRODUCTS.foret.pwa.name);
  assert.deepStrictEqual(foretManifest.shortcuts, [{ name: 'Carte', url: '/?view=map' }]);
  assert.ok(Array.isArray(foretManifest.screenshots));
  assert.deepStrictEqual(foretManifest.categories, ['education']);
  assert.deepStrictEqual(
    foretManifest.icons.map((icon) => icon.src),
    ['/pwa-icon-192.png', '/pwa-icon-512.png', '/pwa-maskable-512.png'],
  );

  // Manifest GL : icônes limitées aux fichiers présents, pas d'extras ForetMap.
  const glManifest = JSON.parse(
    fs.readFileSync(path.join(distDir, 'manifest-gl.webmanifest'), 'utf8'),
  );
  assert.strictEqual(glManifest.name, 'Gnomes & Licornes');
  assert.deepStrictEqual(
    glManifest.icons.map((icon) => icon.src),
    ['/gl/apple-touch-icon.png', '/gl/favicon-32.png'].map(
      (src) => `${src}?v=${PRODUCTS.gl.iconVersion}`,
    ),
  );
  assert.strictEqual(glManifest.shortcuts, undefined);

  // SW GL : bundles GL seulement ; SW plan : bundles plan seulement ; icônes plan absentes filtrées.
  const swGl = fs.readFileSync(path.join(distDir, 'sw-gl.js'), 'utf8');
  assert.ok(swGl.includes('"/assets/gl-GGG.js"') && !swGl.includes('"/assets/main-AAA.js"'));
  const swPlan = fs.readFileSync(path.join(distDir, 'sw-plan.js'), 'utf8');
  assert.ok(swPlan.includes('"/assets/plan-PPP.js"') && !swPlan.includes('"/assets/gl-GGG.js"'));
  assert.ok(swPlan.includes('"/plan/favicon.svg"'));
  assert.ok(!swPlan.includes('"/plan/favicon-16.png"'), 'icône absente du disque : non précachée');
  assert.ok(builds.plan.precache.includes('/plan/pwa-icon-512.png'));
  assert.ok(logs.some((m) => m.includes('[build-pwa] plan')));
});

test('buildPwa échoue proprement sans manifeste Vite', () => {
  const { distDir, publicDir } = makeTempDirs();
  assert.throws(() => buildPwa({ distDir, publicDir }), /manifeste Vite introuvable/);
});

// ── Activation du service worker sur tous les produits (audit du 20/12/2026, B3) ─────────
//
// Le build produisait un service worker et un manifest par produit, mais seul ForêtMap
// enregistrait le sien : G&L, le Plan, le plan des personnels et e-nov n'en avaient aucun
// d'actif (« plan mémorisé sur cet appareil » jamais tenu), et `gl.html` ne liait pas son
// manifest.

const REPO_ROOT = path.join(__dirname, '..');

/** Script d'entrée (`/src/…/main.jsx`) déclaré par une entrée HTML Vite. */
function entryScriptOf(htmlSource) {
  const match = /<script type="module" src="\/(src\/[^"]+)"><\/script>/.exec(htmlSource);
  return match ? match[1] : null;
}

test('chaque entrée HTML lie le manifest et son script enregistre le service worker du produit', () => {
  for (const product of Object.values(PRODUCTS)) {
    const html = fs.readFileSync(path.join(REPO_ROOT, product.htmlEntry), 'utf8');
    assert.match(
      html,
      /<link rel="manifest" href="\/manifest\.json" \/>/,
      `${product.htmlEntry} : manifest non lié`,
    );
    const script = entryScriptOf(html);
    assert.ok(script, `${product.htmlEntry} : script d'entrée introuvable`);
    const source = fs.readFileSync(path.join(REPO_ROOT, script), 'utf8');
    assert.match(
      source,
      /import \{ registerServiceWorker \} from '(\.\.?\/)+shared\/pwa\/registerServiceWorker\.js';/,
      `${script} : registerServiceWorker non importé`,
    );
    // Même appel que ForêtMap : `/sw.js` préfixé par la base de l'application, servi selon le
    // host par `lib/pwaRoutes.js` (scope = la racine du produit).
    assert.ok(
      source.includes("registerServiceWorker({ swUrl: withAppBase('/sw.js') });"),
      `${script} : service worker non enregistré`,
    );
  }
});

test('G&L : HTML en réseau d’abord ; les plans gardent la coquille (hors ligne avec requête)', () => {
  const gl = buildProductPwa(PRODUCTS.gl, { viteManifest: FAKE_VITE_MANIFEST, exists: () => true });
  assert.match(gl.serviceWorker, /const HTML_STRATEGY = "network-first";/);
  for (const id of ['foret', 'plan', 'staff', 'enov']) {
    const built = buildProductPwa(PRODUCTS[id], {
      viteManifest: FAKE_VITE_MANIFEST,
      exists: () => true,
    });
    assert.match(built.serviceWorker, /const HTML_STRATEGY = "app-shell";/, id);
  }
});

test('plans : la purge à la déconnexion vise exactement les API gardées hors ligne', async () => {
  const { PLAN_CACHED_API_PATHS } = await import('../src/shared/pwa/planCachePurge.js');
  const cached = ['plan', 'enov', 'staff'].flatMap((id) => [
    ...(PWA_PROFILES[id].apiStaleWhileRevalidate || []),
    ...(PWA_PROFILES[id].apiNetworkFirst || []),
  ]);
  assert.deepEqual([...PLAN_CACHED_API_PATHS].sort(), cached.sort());
});

test('G&L : aucune lecture de partie, de joueur ou de temps réel en cache ; pas d’entrée morte', () => {
  const profile = PWA_PROFILES.gl;
  const cached = [
    ...profile.apiStaleWhileRevalidate,
    ...profile.apiNetworkFirst,
    ...(profile.apiStaleWhileRevalidatePatterns || []),
    ...(profile.apiNetworkFirstPatterns || []),
  ];
  const forbidden = [
    '/api/gl/games',
    '/api/gl/auth',
    '/api/gl/player-journal',
    '/api/gl/journal',
    '/api/gl/voyageur',
    '/api/gl/rewards',
    '/api/gl/market',
    '/api/gl/learning',
    '/api/gl/class-link',
    '/api/gl/admin',
    '/socket.io',
  ];
  for (const entry of cached) {
    for (const prefix of forbidden) {
      assert.ok(!entry.includes(prefix), `${entry} : lecture propre à une partie ou à un joueur`);
    }
  }
  // Chaque entrée exacte est lue par le front G&L : une entrée que rien n'appelle finit par
  // mentir sur ce qui est caché (`/api/gl/maps`, `/api/gl/settings/public`, retirées).
  const glSources = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|jsx)$/.test(entry.name)) glSources.push(fs.readFileSync(full, 'utf8'));
    }
  };
  walk(path.join(REPO_ROOT, 'src', 'gl'));
  for (const entry of [...profile.apiStaleWhileRevalidate, ...profile.apiNetworkFirst]) {
    assert.ok(
      glSources.some((source) => source.includes(`'${entry}'`)),
      `${entry} : aucun appel dans src/gl`,
    );
  }
});
