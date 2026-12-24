#!/usr/bin/env node
/**
 * Génère, après `vite build`, un service worker et un manifest PWA PAR PRODUIT du registre
 * (`lib/products.js`) à partir du gabarit `src/shared/pwa/swTemplate.js` et du manifeste
 * Rollup `dist/.vite/manifest.json` (`build.manifest: true` dans vite.config.js) :
 *   - `dist/<swFile>` (ex. `sw-foret.js`) : précache = fichiers statiques du produit + bundles
 *     JS/CSS hachés de SON entrée HTML (imports statiques uniquement, pas les chunks
 *     dynamiques) ; nom de cache `foretmap-<produit>-<hash>` recalculé à chaque build ;
 *   - `dist/<manifestFile>` (ex. `manifest-foret.webmanifest`) ;
 *   - `dist/sw.js` et `dist/manifest.json` : copies ForetMap (compatibilité des précaches
 *     historiques et des liens `<link rel="manifest" href="/manifest.json">`).
 * `/sw.js` et `/manifest.json` sont ensuite servis selon le host par `lib/pwaRoutes.js`.
 *
 * Usage : node scripts/build-pwa.js   (enchaîné par scripts/build-safe.js après le build Vite)
 * Le module exporte ses fonctions pour tests/build-pwa.test.js (génération en mémoire).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { PRODUCTS, PRODUCT_IDS, DEFAULT_PRODUCT_ID } = require('../lib/products');
const {
  renderServiceWorker,
  renderWebManifest,
  listProductIcons,
  iconUrlPrefix,
  ICON_CANDIDATES,
} = require('../src/shared/pwa/swTemplate');

const TAG = '[build-pwa]';
const OFFLINE_PATH = '/offline.html';

/**
 * Précache statique ForetMap : reprise à l'identique de `STATIC_ASSETS` de `public/sw.js`
 * (tests/build-pwa.test.js vérifie que les deux listes restent alignées).
 */
const FORET_STATIC_ASSETS = Object.freeze([
  '/',
  '/index.html',
  '/index.vite.html',
  '/offline.html',
  '/manifest.json',
  '/app-logo-n3.png',
  '/icon.svg',
  '/favicon-n3.png',
  '/favicon.ico',
  '/pwa-icon-192.png',
  '/pwa-icon-512.png',
  '/pwa-maskable-512.png',
]);

/**
 * Profil hors ligne par produit : fichiers statiques précachés (hors bundles, hors HTML
 * d'entrée ajoutés automatiquement) et listes d'API.
 *
 * Lot 8 du plan de convergence (audit plan §8.8) : le **plan** et **G&L** branchent leurs
 * lectures. `stale-while-revalidate` pour ce qui doit rester consultable sans réseau et ne
 * change que rarement (la charge du plan, les contenus G&L) ; `network-first` pour ce qui doit
 * être frais dès qu'il y a du réseau. Les écritures ne sont jamais mises en cache.
 */
const PWA_PROFILES = Object.freeze({
  foret: Object.freeze({
    staticPrecache: FORET_STATIC_ASSETS,
    /**
     * Écrans chargés à la demande (stats, plantes, carnet, tutoriels, forum, pédagogie…)
     * précachés eux aussi (~1,3 Mo, une fois par version). Sans eux, ouvrir hors ligne un
     * écran jamais visité échouait : l'élève sur le terrain, en mode avion, perdait la page.
     */
    precacheDynamicImports: true,
    /**
     * Le glossaire suit la même stratégie que le contenu de la Visite (audit UI/UX du
     * 19/11/2026, U2) : pendant un redémarrage du serveur, l'index des termes et la fiche
     * d'un mot déjà ouverte répondent depuis la copie au lieu de rester sans effet. Lecture
     * publique, identique pour tout lecteur (`routes/glossary.js`, statut `actif` seulement).
     */
    apiStaleWhileRevalidate: Object.freeze([
      '/api/maps',
      '/api/visit/content',
      '/api/glossary/terms',
      // Catalogue et tutoriels : réponse immédiate depuis la copie, refresh en fond
      // (lot perf cache). Restent cloisonnés `__fm_sw_user` tant qu'un Bearer est présent.
      '/api/plants',
      '/api/tutorials',
    ]),
    apiStaleWhileRevalidatePatterns: Object.freeze(['^/api/glossary/terms/[^/]+$']),
    /**
     * `/api/settings/public` : sans copie, un démarrage hors ligne attendait l'échec de cette
     * requête avant de charger les données. `/api/task-projects` reste network-first
     * (état volatile). `/api/sync-state` n'y figure **jamais** : la sonde doit refléter
     * l'état réel du serveur. `tutorials/me/read-ids` reste NF (données par compte).
     */
    apiNetworkFirst: Object.freeze([
      '/api/zones',
      '/api/map/markers',
      '/api/tasks',
      '/api/task-projects',
      '/api/settings/public',
      // Sans elles, hors ligne : tutoriels liés vus « non lus » (la tâche ne pouvait plus être
      // marquée faite sans réseau) et « Mes observations » en erreur.
      '/api/tutorials/me/read-ids',
      '/api/species-observations/me',
    ]),
    /**
     * Lectures par lieu ou par document, gardées pour la sortie terrain
     * (`src/services/fieldTripPrep.js`) : listes de photos des zones et repères, aperçu d'un
     * tutoriel, documents PDF déposés ou fournis avec les tutoriels.
     */
    apiNetworkFirstPatterns: Object.freeze([
      '^/api/zones/[^/]+/photos$',
      '^/api/map/markers/[^/]+/photos$',
      '^/api/tutorials/\\d+/view$',
      '^/uploads/.+\\.pdf$',
      '^/tutos/.+\\.pdf$',
    ]),
    // Rejeu en arrière-plan des écritures gardées hors ligne (Background Sync).
    outboxSync: true,
  }),
  gl: Object.freeze({
    // Adresses versionnées, comme les pages les demandent (`gl.html`, `GLLogo`).
    staticPrecache: Object.freeze(
      [
        '/gl/favicon.svg',
        '/gl/logo/gl-logo-clair.svg',
        '/gl/logo/gl-logotype-tresse-fonce.svg',
      ].map((url) => `${url}?v=${PRODUCTS.gl.iconVersion}`),
    ),
    /**
     * HTML en **réseau d'abord** (pas en coquille d'application) : le jeu ne vit qu'avec le
     * serveur, et ses écrans sont chargés à la demande (≈ 3 Mo de chunks dynamiques, non
     * précachés). Une coquille servie depuis le cache après un déploiement référencerait des
     * chunks que le serveur n'a plus ; en réseau d'abord, une page ouverte en ligne est
     * toujours celle du serveur — comme avant l'activation du service worker (audit du
     * 20/12/2026, B3) — et la copie ne sert que hors ligne ou après 4 s sans réponse.
     */
    htmlStrategy: 'network-first',
    /**
     * Contenus éditoriaux du jeu (aide, narrateur) : consultables sans réseau, rafraîchis en
     * arrière-plan. Lectures identiques pour tout joueur ; avec un jeton, la copie est
     * cloisonnée par compte (`__fm_sw_user`) et purgée à la déconnexion (`useGLSession`).
     * `/api/gl/content/pages` et `/api/gl/settings/public` n'y figurent plus : aucune route
     * ne les sert (une entrée qui ne sert rien finit par mentir sur ce qui est caché).
     */
    apiStaleWhileRevalidate: Object.freeze(['/api/gl/content/help', '/api/gl/content/narrator']),
    /**
     * Liste des chapitres (même charge pour tout lecteur) : réseau d'abord, le cache n'est
     * qu'un filet. Aucune lecture d'état de partie, de joueur ou de temps réel n'est mise en
     * cache. `/api/gl/maps` n'y figure plus : la route n'existe pas.
     */
    apiNetworkFirst: Object.freeze(['/api/gl/chapters']),
  }),
  plan: Object.freeze({
    // Toutes les icônes candidates du dossier `/plan/` + favicons (celles présentes seulement).
    staticPrecache: Object.freeze([
      '/plan/favicon.ico',
      '/plan/favicon.svg',
      ...ICON_CANDIDATES.map((icon) => `/plan/${icon.file}`),
    ]),
    // La charge du plan est l'application : sans elle, il n'y a rien à afficher. Elle doit
    // donc rester disponible hors ligne, quitte à dater d'une visite précédente.
    // `/api/map-routes` n'y figure plus : le plan reçoit ses parcours dans
    // `/api/plan/content`, il n'a jamais appelé cette route (`docs/AUDIT_PARCOURS_2026-09.md`
    // §2.9 e). Une entrée d'allowlist qui ne sert rien finit par mentir sur ce qui est caché.
    apiStaleWhileRevalidate: Object.freeze(['/api/plan/content', '/api/plan/settings']),
    apiNetworkFirst: Object.freeze([]),
  }),
  staff: Object.freeze({
    // Icônes partagées avec le plan public (`assetsDir: 'plan'`) ; SVG staff = copie du plan.
    staticPrecache: Object.freeze([
      '/staff/favicon.svg',
      '/plan/favicon.ico',
      ...ICON_CANDIDATES.map((icon) => `/plan/${icon.file}`),
    ]),
    /**
     * Aucune API mise en cache, contrairement au plan public — et c'est le point du produit.
     * La charge de la surface personnels contient des lieux retirés du plan public et des
     * consignes internes, filtrés selon le rôle du lecteur. Un service worker qui la garde
     * hors ligne la laisserait sur l'appareil après un changement de rôle, une révocation ou
     * un prêt de téléphone, et la rejouerait telle quelle. La coquille (HTML, JS, CSS) reste
     * précachée : l'application s'ouvre hors réseau et dit qu'elle ne peut pas charger.
     */
    apiStaleWhileRevalidate: Object.freeze([]),
    apiNetworkFirst: Object.freeze([]),
  }),
  enov: Object.freeze({
    // Icônes partagées avec le plan public (`assetsDir: 'plan'`) ; SVG enov = copie du plan.
    staticPrecache: Object.freeze([
      '/enov/favicon.svg',
      '/enov/logo-enov.png',
      '/plan/favicon.ico',
      ...ICON_CANDIDATES.map((icon) => `/plan/${icon.file}`),
    ]),
    // Charge publique, comme celle du plan public : consultable hors ligne (une visite de
    // jury dans un couloir sans réseau), rafraîchie en arrière-plan.
    apiStaleWhileRevalidate: Object.freeze(['/api/enov/content', '/api/enov/settings']),
    apiNetworkFirst: Object.freeze([]),
  }),
});

/** Entrées HTML servies en network-first pour un produit (`/`, `/index.html` pour ForetMap, entrée Vite). */
function htmlEntriesForProduct(product) {
  const entries = ['/', `/${product.htmlEntry}`];
  if (product.id === DEFAULT_PRODUCT_ID) entries.splice(1, 0, '/index.html');
  return entries;
}

/**
 * Fichiers (JS + CSS) d'une entrée du manifeste Vite, imports statiques suivis récursivement.
 * Par défaut les chunks dynamiques sont ignorés (chargés à la demande, mis en cache-first au
 * premier accès) ; `includeDynamic` les suit aussi, récursivement.
 * @param {Record<string, { file: string, css?: string[], imports?: string[], dynamicImports?: string[] }>} viteManifest
 * @param {string} entryKey Clé du manifeste (ex. `gl.html`).
 * @param {{ includeDynamic?: boolean }} [options]
 * @returns {string[]} URLs absolues (`/assets/...`), sans doublon, entrée en premier.
 */
function collectEntryFiles(viteManifest, entryKey, { includeDynamic = false } = {}) {
  const manifest = viteManifest && typeof viteManifest === 'object' ? viteManifest : {};
  const entry = manifest[entryKey];
  if (!entry) return [];
  const seen = new Set();
  const files = [];
  const push = (file) => {
    if (!file) return;
    const url = `/${String(file).replace(/^\/+/, '')}`;
    if (seen.has(url)) return;
    seen.add(url);
    files.push(url);
  };
  const visited = new Set();
  const dynamicQueue = [];
  const visit = (key) => {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) return;
    push(chunk.file);
    for (const css of chunk.css || []) push(css);
    for (const imported of chunk.imports || []) visit(imported);
    if (includeDynamic) dynamicQueue.push(...(chunk.dynamicImports || []));
  };
  visit(entryKey);
  // Les chunks dynamiques après tout le graphe statique : l'ordre du précache reste lisible
  // (coquille d'abord) et identique à celui d'avant pour la partie statique.
  while (dynamicQueue.length > 0) visit(dynamicQueue.shift());
  return files;
}

/**
 * Hash court et stable du **contenu mis en cache** : la liste d'URL précachées et la politique
 * d'API. Le nom du cache en dérive, et `activate` supprime tout cache dont le nom diffère —
 * changer l'un ou l'autre purge donc les appareils au prochain chargement.
 *
 * La politique d'API est entrée dans le hash au lot G de `docs/AUDIT_SECURITE_2026-09-22.md`
 * (constat **S8**). Sans elle, retirer une route de l'allowlist ne changeait pas le nom du
 * cache tant qu'aucun bundle ne bougeait : la route disparaissait de la politique, mais les
 * réponses déjà mémorisées restaient sur l'appareil et continuaient d'être servies. Une purge
 * qui dépend d'un changement sans rapport n'est pas une purge.
 *
 * @param {string} product
 * @param {string[]} precache
 * @param {{ apiStaleWhileRevalidate?: string[], apiNetworkFirst?: string[] }} [apiPolicy]
 */
/**
 * Schéma de la clé des réponses mémorisées au fil de l'eau. Le changer purge les caches
 * déjà installés (le nom du cache en dépend) : sans cela, une réponse enregistrée avant
 * le cloisonnement par compte — sous l'URL seule — resterait servie à la visite anonyme.
 */
const RUNTIME_CACHE_SCHEMA = 'auth-partition-v1';

function precacheHash(product, precache, apiPolicy) {
  const parts = [product, precache.join('\n'), RUNTIME_CACHE_SCHEMA];
  if (apiPolicy) {
    parts.push(
      `swr:${[...(apiPolicy.apiStaleWhileRevalidate || [])].join(',')}`,
      `nf:${[...(apiPolicy.apiNetworkFirst || [])].join(',')}`,
    );
    if (apiPolicy.apiStaleWhileRevalidatePatterns?.length) {
      parts.push(`swrp:${[...apiPolicy.apiStaleWhileRevalidatePatterns].join(',')}`);
    }
    if (apiPolicy.apiNetworkFirstPatterns?.length) {
      parts.push(`nfp:${[...apiPolicy.apiNetworkFirstPatterns].join(',')}`);
    }
  }
  return crypto.createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 8);
}

/**
 * Configuration complète (SW + manifest) d'un produit.
 * @param {import('../lib/products').ProductDefinition} product
 * @param {object} ctx
 * @param {object} ctx.viteManifest Manifeste Rollup.
 * @param {(relativePath: string) => boolean} ctx.exists Test d'existence d'un fichier statique (chemin relatif au dossier public).
 * @param {object} [ctx.foretManifestExtra] Champs supplémentaires du manifest ForetMap historique (raccourcis, captures…).
 */
function buildProductPwa(product, { viteManifest, exists, foretManifestExtra }) {
  const profile = PWA_PROFILES[product.id] || {
    staticPrecache: [],
    apiStaleWhileRevalidate: [],
    apiNetworkFirst: [],
  };
  const htmlEntries = htmlEntriesForProduct(product);
  const bundles = collectEntryFiles(viteManifest, product.htmlEntry, {
    includeDynamic: !!profile.precacheDynamicImports,
  });
  const staticPrecache = profile.staticPrecache.filter(
    (url) =>
      url === '/' ||
      url === '/manifest.json' ||
      url.endsWith('.html') ||
      exists(url.slice(1).split('?')[0]),
  );
  const precache = [
    ...new Set([...htmlEntries, OFFLINE_PATH, '/manifest.json', ...staticPrecache, ...bundles]),
  ];
  const cacheName = `foretmap-${product.id}-${precacheHash(product.id, precache, {
    apiStaleWhileRevalidate: profile.apiStaleWhileRevalidate,
    apiStaleWhileRevalidatePatterns: profile.apiStaleWhileRevalidatePatterns,
    apiNetworkFirst: profile.apiNetworkFirst,
    apiNetworkFirstPatterns: profile.apiNetworkFirstPatterns,
  })}`;
  const serviceWorker = renderServiceWorker({
    product: product.id,
    cacheName,
    precache,
    htmlEntries,
    apiStaleWhileRevalidate: [...profile.apiStaleWhileRevalidate],
    apiStaleWhileRevalidatePatterns: [...(profile.apiStaleWhileRevalidatePatterns || [])],
    apiNetworkFirst: [...profile.apiNetworkFirst],
    apiNetworkFirstPatterns: [...(profile.apiNetworkFirstPatterns || [])],
    outboxSync: !!profile.outboxSync,
    offlinePath: OFFLINE_PATH,
    ...(profile.htmlStrategy ? { htmlStrategy: profile.htmlStrategy } : {}),
  });
  const icons = listProductIcons(product, { exists });
  const manifest = renderWebManifest(product, {
    icons,
    extra: product.id === DEFAULT_PRODUCT_ID ? foretManifestExtra : undefined,
  });
  return { product, cacheName, precache, bundles, serviceWorker, manifest };
}

/** Lit un JSON si présent, sinon `null` (jamais d'exception : les extras sont optionnels). */
function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Génère tous les fichiers PWA dans `distDir`.
 * @param {object} [options]
 * @param {string} [options.distDir] Dossier de sortie (défaut `dist/`).
 * @param {string} [options.publicDir] Dossier statique source (défaut `public/`).
 * @param {object} [options.viteManifest] Manifeste Rollup déjà chargé (défaut : `distDir/.vite/manifest.json`).
 * @param {Record<string, object>} [options.products] Registre (défaut `lib/products.js`).
 * @param {(message: string) => void} [options.log]
 * @returns {{ written: string[], builds: Record<string, ReturnType<typeof buildProductPwa>> }}
 */
function buildPwa({
  distDir = path.resolve(__dirname, '..', 'dist'),
  publicDir = path.resolve(__dirname, '..', 'public'),
  viteManifest,
  products = PRODUCTS,
  log = () => {},
} = {}) {
  const manifestPath = path.join(distDir, '.vite', 'manifest.json');
  const loadedManifest = viteManifest || readJsonIfExists(manifestPath);
  if (!loadedManifest) {
    throw new Error(`${TAG} manifeste Vite introuvable : ${manifestPath} (build.manifest: true ?)`);
  }
  const exists = (relativePath) =>
    fs.existsSync(path.join(publicDir, relativePath)) ||
    fs.existsSync(path.join(distDir, relativePath));
  const foretManifestExtra = readJsonIfExists(path.join(publicDir, 'manifest.json')) || undefined;

  fs.mkdirSync(distDir, { recursive: true });
  const written = [];
  const builds = {};
  const write = (fileName, content) => {
    const target = path.join(distDir, fileName);
    fs.writeFileSync(target, content, 'utf8');
    written.push(target);
  };

  for (const id of Object.keys(products)) {
    const product = products[id];
    const built = buildProductPwa(product, {
      viteManifest: loadedManifest,
      exists,
      foretManifestExtra,
    });
    builds[id] = built;
    if (built.bundles.length === 0) {
      log(
        `${TAG} ${id} : aucune entrée « ${product.htmlEntry} » dans le manifeste Vite (précache statique seul).`,
      );
    }
    const manifestJson = `${JSON.stringify(built.manifest, null, 2)}\n`;
    write(product.swFile, built.serviceWorker);
    write(product.manifestFile, manifestJson);
    if (id === DEFAULT_PRODUCT_ID) {
      write('sw.js', built.serviceWorker);
      write('manifest.json', manifestJson);
    }
    log(
      `${TAG} ${id} : ${built.cacheName} (${built.precache.length} URL précachées, ${built.bundles.length} bundles)`,
    );
  }
  return { written, builds };
}

function main() {
  try {
    const { written } = buildPwa({ log: (message) => console.log(message) });
    console.log(`${TAG} ${written.length} fichier(s) écrit(s) dans dist/.`);
  } catch (error) {
    console.error(`${TAG} ${error.message}`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = {
  FORET_STATIC_ASSETS,
  PWA_PROFILES,
  PRODUCT_IDS,
  OFFLINE_PATH,
  htmlEntriesForProduct,
  collectEntryFiles,
  precacheHash,
  buildProductPwa,
  buildPwa,
  iconUrlPrefix,
};
