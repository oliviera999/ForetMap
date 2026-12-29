/** E2E Playwright : sous Windows, l’env peut ne pas atteindre `node` ; le flag CLI est propagé par `npm run`. */
if (process.argv.includes('--foretmap-e2e-no-rate-limit')) {
  process.env.E2E_DISABLE_RATE_LIMIT = '1';
}

const express = require('express');
const http = require('http');
const fs = require('fs');
const cors = require('cors');
const { createPermissionsPolicyMiddleware, describeCorsPolicy } = require('./lib/securityHeaders');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
const {
  initDatabase,
  isApplicationDatabaseReady,
  endPool,
  getDataWriteVersion,
  getSyncDomainVersions,
  queryOne,
} = require('./database');
const { validateEnv } = require('./lib/env');
const logger = require('./lib/logger');
// Jobs quotidiens (tâches récurrentes, archivage, purge des notifications, rappels) :
// liste nommée partagée avec `foretmap_ops run_cron` (lancement à la demande).
const { runDailyJobs } = require('./lib/dailyJobs');
const { initRealtime, shutdownRealtime, runDetached } = require('./lib/realtime');
const { checkCriticalAdminAccount } = require('./lib/rbac');
const {
  recordBoot,
  recordStop,
  recordCrash,
  recordExit,
  resolveStopReason,
  registerTracedSignalHandlers,
  startRssTick,
  startHeartbeat,
} = require('./lib/bootJournal');
const { createDatabaseInitRetry } = require('./lib/databaseInitRetry');
const { assignRequestId } = require('./lib/requestId');
const { createHttpRequestLogMiddleware } = require('./lib/httpRequestLog');
const { parseBearerToken, JWT_SECRET, requirePermission } = require('./middleware/requireTeacher');
const { verifyJwtToken } = require('./lib/auth/jwtPipeline');
const { varyOnProductOverride } = require('./lib/productResolver');
const { resolveSecureProductId } = require('./lib/surfaceAccess');
const { PRODUCT_IDS, getProduct, listAuthRateLimitPaths } = require('./lib/products');
const { buildiotCors, isBuildiotApiPath, isExternalSiteOrigin } = require('./lib/buildiot/cors');
const usageRouters = require('./routes/usage');
const { registerPwaRoutes } = require('./lib/pwaRoutes');
const { registerRobotsRoutes } = require('./lib/robotsRoutes');
const { generalLimiter, authLimiter, glGuestIssueLimiter } = require('./lib/rateLimit');
const { CSP_REPORT_PATH, buildPolicyTable, resolveCspVariant } = require('./lib/csp');
const { cspReportHandler, BODY_LIMIT: CSP_BODY_LIMIT } = require('./lib/cspReport');

const healthRouter = require('./routes/health');
const { createAdminOpsRouter } = require('./routes/admin-ops');
const authRouter = require('./routes/auth');
const buildiotRouter = require('./routes/buildiot');
const zonesRouter = require('./routes/zones');
const mapsRouter = require('./routes/maps');
const mapRouter = require('./routes/map');
const mapCategoriesRouter = require('./routes/map-categories');
const plantsRouter = require('./routes/plants');
const tasksRouter = require('./routes/tasks');
const schoolCalendarRouter = require('./routes/school-calendar');
const taskProjectsRouter = require('./routes/task-projects');
const tutorialsRouter = require('./routes/tutorials');
const visitRouter = require('./routes/visit');
const planRouter = require('./routes/plan');
const staffPlanRouter = require('./routes/staff-plan');
const enovPlanRouter = require('./routes/enov-plan');
const mapRoutesRouter = require('./routes/map-routes');
const statsRouter = require('./routes/stats');
const studentsRouter = require('./routes/students');
const usersRouter = require('./routes/users');
const observationsRouter = require('./routes/observations');
const speciesObservationsRouter = require('./routes/species-observations');
const userJournalRouter = require('./routes/user-journal');
const auditRouter = require('./routes/audit');
const rbacRouter = require('./routes/rbac');
const settingsRouter = require('./routes/settings');
const adminMoodleRouter = require('./routes/admin/moodle');
const ltiRouter = require('./routes/lti');
const referenceDocsRouter = require('./routes/reference-docs');
const mediaLibraryRouter = require('./routes/media-library');
const forumRouter = require('./routes/forum');
const contextCommentsRouter = require('./routes/context-comments');
const notificationsRouter = require('./routes/notifications');
const groupsRouter = require('./routes/groups');
const glAuthRouter = require('./routes/gl/auth');
const glContentRouter = require('./routes/gl/content');
const glGamesRouter = require('./routes/gl/games');
const glClassLinkRouter = require('./routes/gl/class-link');
const glChaptersRouter = require('./routes/gl/chapters');
const glMascotsRouter = require('./routes/gl/mascots');
const glAdminRouter = require('./routes/gl/admin');
const glReferenceDocsRouter = require('./routes/gl/reference-docs');
const glContextCommentsRouter = require('./routes/gl/context-comments');
const glForumRouter = require('./routes/gl/forum');
const glMarketRouter = require('./routes/gl/market');
const glTutorialsRouter = require('./routes/gl/tutorials');
const glJournalRouter = require('./routes/gl/journal');
const glPlayerJournalRouter = require('./routes/gl/player-journal');
const glKingdomMapRouter = require('./routes/gl/kingdom-map');
const glSpeciesRouter = require('./routes/gl/species');
const glFoodWebRouter = require('./routes/gl/food-web');
const glSpellsRouter = require('./routes/gl/spells');
const glGlossaryRouter = require('./routes/gl/glossary').router;
const glQcmRouter = require('./routes/gl/qcm').router;
const glLearningRouter = require('./routes/gl/learning');
const glLearningLinksRouter = require('./routes/gl/learning-links');
const glLoreRouter = require('./routes/gl/lore').router;
const glStatsRouter = require('./routes/gl/stats');
const glVoyageurRouter = require('./routes/gl/voyageur');
const glossaryRouter = require('./routes/glossary');
const quizRouter = require('./routes/quiz');
const curriculumRouter = require('./routes/curriculum');
const learningLinksRouter = require('./routes/learning-links');
const learningGatingRouter = require('./routes/learning-gating');
const foodWebRouter = require('./routes/food-web');
const cladesRouter = require('./routes/clades');
const idKeysRouter = require('./routes/id-keys');
const individualsRouter = require('./routes/individuals');
const pedagoSessionsRouter = require('./routes/pedago-sessions');
const rewardsRouter = require('./routes/rewards');
const fresquesRouter = require('./routes/fresques');

const app = express();

/** Arrêt gracieux en cours (redémarrage deploy, SIGTERM, etc.). */
let shutdownInProgress = false;

/** Boucle de reprise de `initDatabase()` (voir `lib/databaseInitRetry.js`), posée par `boot()`. */
let databaseInitRetry = null;

/**
 * État de l'initialisation BDD pour `GET /api/admin/diagnostics` : c'est lui qui distingue
 * « le service redémarre » (transitoire) de « le service est debout mais n'a jamais réussi à
 * joindre MySQL » — deux situations que l'utilisateur voit pareil, et que le journal de cycle
 * de vie ne peut pas départager puisque le process, lui, n'est jamais tombé.
 */
function getDatabaseInitState() {
  if (databaseInitRetry) return databaseInitRetry.getState();
  return {
    ready: isApplicationDatabaseReady(),
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
    nextRetryMs: null,
    stopped: false,
  };
}

/** Derrière nginx / Passenger / load balancer : IP client pour rate-limit et logs. */
function configureTrustProxy() {
  const raw = String(process.env.FORETMAP_TRUST_PROXY || '').trim();
  if (raw === '0' || raw.toLowerCase() === 'false') return;
  if (raw) {
    if (/^\d+$/.test(raw)) {
      app.set('trust proxy', parseInt(raw, 10));
      return;
    }
    app.set('trust proxy', raw);
    return;
  }
  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
}
configureTrustProxy();

function parseCorsOriginsFromEnv() {
  const raw = String(process.env.FRONTEND_ORIGINS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => String(part || '').trim())
    .filter(Boolean);
}

function buildCorsOptions() {
  if (process.env.NODE_ENV !== 'production') return {};
  // Les sites externes (`buildiot.`) n'ouvrent que leur propre API (`/api/buildiot`, CORS
  // dédié de `lib/buildiot/cors.js`) : ils sont retirés du CORS général.
  const multi = parseCorsOriginsFromEnv().filter((origin) => !isExternalSiteOrigin(origin));
  if (multi.length > 0) return { origin: multi };
  if (process.env.FRONTEND_ORIGIN) return { origin: process.env.FRONTEND_ORIGIN };
  // En prod sans origine configuree, on desactive CORS cross-origin (origin: false)
  // au lieu de tout refleter (Access-Control-Allow-Origin: *). Seules les requetes
  // same-origin passent ; les deploiements multi-origines configurent FRONTEND_ORIGINS.
  return { origin: false };
}

const corsOpts = buildCorsOptions();
const generalCors = cors(corsOpts);
// `/api/buildiot` a son propre CORS (origines buildiot seulement, avec identifiants pour le
// cookie de session) : le CORS général ne s'y applique pas. Monté ici, avant le limiteur et le
// verrou de disponibilité, pour que la pré-vérification `OPTIONS` réponde tout de suite.
app.use((req, res, next) =>
  isBuildiotApiPath(req.path) ? buildiotCors(req, res, next) : generalCors(req, res, next),
);
// La politique CORS effective au journal de démarrage : un opérateur doit pouvoir la constater
// sans relire `buildCorsOptions()` (lot L de l'audit sécurité 2026-09-22).
logger.info({ cors: describeCorsPolicy(corsOpts) }, 'Politique CORS');
// `Permissions-Policy` : helmet ne la pose pas. Montée ici pour couvrir HTML, assets et API.
app.use(createPermissionsPolicyMiddleware());
// Référencement par produit (lot J de l'audit sécurité, constat S9) : `/robots.txt` servi selon
// le host, et `X-Robots-Tag: noindex` sur toute réponse d'un produit non référençable (plan
// public, plan des personnels). Monté ICI, avec les autres en-têtes : plus bas, la garde de
// disponibilité `/api` et `express.static` répondraient sans que l'en-tête soit posé.
registerRobotsRoutes(app, { resolveProductFromRequest: resolveSecureProductId, getProduct });
// En-tetes de securite (nosniff, frameguard, HSTS, referrer-policy, etc.).
// CSP laisse au middleware dedie ci-dessous (`lib/csp.js`) : le CSP par defaut de helmet
// casserait la SPA (styles inline, Rive). COEP/CORP desactives : /uploads et
// photos externes plantes doivent rester chargeables.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
  }),
);

app.use(
  compression({
    filter: (req, res) => {
      const p = String(req.path || '').split('?')[0];
      if (p === '/socket.io' || p.startsWith('/socket.io/')) return false;
      if (p.includes('/import/template') || /\/export$/.test(p)) return false;
      return compression.filter(req, res);
    },
  }),
);
app.use(assignRequestId);
// Horloge de simulation G&L : `X-GL-Sim-Clock` n'est lu que si GL_SIM_ALLOW=1 et hors production.
app.use('/api/gl', require('./lib/glClock').simClockMiddleware);

// Rate-limiting : limiteurs et helpers factorisés dans lib/rateLimit.js (montages inchangés).
app.use('/api/', generalLimiter);

// Chemins d'authentification de tous les produits (registre `lib/products.js`).
for (const authPath of listAuthRateLimitPaths()) {
  app.use(authPath, authLimiter);
}
// « Découvrir sans compte » (G&L) : compteur par IP à part des connexions (audit du 14/12, M6).
app.use('/api/gl/auth/guest', glGuestIssueLimiter);

/** Santé / readiness : toujours joignables pendant boot ou redémarrage. */
function isApiAvailabilityExemptPath(originalUrl) {
  const p = String(originalUrl || '').split('?')[0];
  // Le collecteur CSP est exempté du verrou de readiness : il ne touche pas la base, et un
  // navigateur qui reçoit 503 réessaie — on ajouterait du trafic pendant une panne.
  return (
    p === '/api/health' || p === '/api/health/db' || p === '/api/ready' || p === CSP_REPORT_PATH
  );
}

/**
 * Endpoints d'exploitation en **lecture seule** (secret `DEPLOY_SECRET`) exemptés du seul
 * verrou de readiness BDD : quand MySQL est indisponible, c'est précisément le moment où
 * l'opérateur a besoin de lire les diagnostics et les logs. Leurs handlers savent déjà
 * répondre sans base (`database: { ok: false }`). Le verrou de redémarrage, lui, reste
 * appliqué : le process est en train de disparaître.
 */
function isApiDatabaseGateExemptPath(pathname) {
  return (
    pathname === '/api/admin/diagnostics' ||
    pathname === '/api/admin/logs' ||
    // Rapport de santé (jeton MCP_HEALTH_TOKEN) : il doit pouvoir dire « base injoignable ».
    pathname === '/api/health/report'
  );
}

app.use('/api', (req, res, next) => {
  const pathname = String(req.originalUrl || req.url || '').split('?')[0];
  if (isApiAvailabilityExemptPath(pathname)) return next();
  if (shutdownInProgress) {
    // Retry-After guide la boucle de retry du client (plancher de délai entre tentatives).
    return res.status(503).set('Retry-After', '2').type('application/json').json({
      error: 'Service en redémarrage — réessayez dans quelques secondes.',
      code: 'SERVICE_RESTARTING',
    });
  }
  if (!isApplicationDatabaseReady() && !isApiDatabaseGateExemptPath(pathname)) {
    return res.status(503).set('Retry-After', '2').type('application/json').json({
      error: 'Service non prêt — initialisation en cours.',
      code: 'SERVICE_NOT_READY',
    });
  }
  return next();
});

// Connecteur Claude (MCP distant, `lib/mcp/`) : `/mcp`, `/oauth/*`, `/.well-known/oauth-*`.
// **La position compte** : hors de `/api/` (donc hors du limiteur général, avec son limiteur
// dédié), avant les parseurs de corps généraux (corps propres : JSON 1 Mo pour `/mcp`,
// formulaire 32 ko pour `/oauth/token`), avant la CSP de l'application (les pages de
// consentement posent la leur) et avant le fallback SPA. Désactivé par défaut
// (`MCP_ENABLED`) ; servi sur l'hôte ForetMap seulement. Voir docs/MCP.md.
const { mountMcp } = require('./lib/mcp');
const { rejectMcpTokensOnApi } = require('./lib/mcp/oauth/bearer');
mountMcp(app, { resolveProductId: resolveSecureProductId });
// Isolation des jetons : un jeton d'accès du connecteur n'ouvre aucune route `/api/*`
// (ForetMap comme G&L) ; un JWT applicatif n'ouvre pas `/mcp` (refusé par `lib/mcp/oauth/bearer.js`).
app.use('/api', rejectMcpTokensOnApi);

// Collecteur des signalements CSP. **La position compte** : après le limiteur `/api/` (un
// navigateur emballé reste borné) et après le verrou de readiness (dont il est exempté ci-dessus),
// mais **avant** les parseurs de corps généraux — sinon un signalement serait lu avec la limite
// générale (2 Mo par défaut, 25 Mo sur les préfixes médias) au lieu de 16 ko, sur un endpoint sans
// authentification. Les navigateurs postent en `application/csp-report` ou
// `application/reports+json`, qu'`express.json()` ne reconnaît pas par défaut : d'où le parseur
// dédié, qui couvre ici les trois types.
app.post(
  CSP_REPORT_PATH,
  express.json({
    type: ['application/csp-report', 'application/reports+json', 'application/json'],
    limit: CSP_BODY_LIMIT,
  }),
  cspReportHandler,
);

// JSON : défaut bas (2mb) pour limiter les pics LVE ; préfixes médias/imports à 25mb
// montés d'abord (voir lib/jsonBodyLimit.js). Surcharges :
// FORETMAP_JSON_BODY_LIMIT, FORETMAP_JSON_BODY_LIMIT_LARGE.
const { mountJsonBodyParsers, resolveJsonBodyTier } = require('./lib/jsonBodyLimit');
mountJsonBodyParsers(app);
app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
    // Tracé avec le niveau appliqué : si une route légitime a besoin de plus que son
    // niveau, la ligne de log donne directement le chemin et le palier à corriger
    // (voir `lib/jsonBodyLimit.js`) au lieu d'un 413 inexplicable.
    logger.warn(
      {
        requestId: req.requestId,
        path: req.path,
        method: req.method,
        tier: resolveJsonBodyTier(req.originalUrl || req.url),
        msg: 'json_body_too_large',
      },
      'Corps de requête au-delà de la limite du niveau',
    );
    return res.status(413).json({
      error: 'Fichier ou lot trop volumineux pour le serveur.',
      code: 'PAYLOAD_TOO_LARGE',
      hint: 'Réduisez la taille ou utilisez l’import multipart depuis Contenus → Bibliothèque.',
    });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Corps JSON invalide pour la requête' });
  }
  return next(err);
});
// Politique imposée (cf. `lib/csp.js`) : choisie selon le chemin (vue tutoriel, intro GL) et
// le réglage `privacy.external_assets_mode` (domaines Google Fonts seulement en mode externe).
const CSP_POLICIES = buildPolicyTable({ reportPath: CSP_REPORT_PATH });
const { getSettingValue: getCspSettingValue } = require('./lib/settings');
const { createCspAssetsModeCache } = require('./lib/cspAssetsModeCache');
// Audit 19/11/2026 (S4) : ne jamais attendre une base qui ne répond plus. Ce middleware précède
// les statiques et `/api/health` : la lecture (cache mémoire de lib/settings, invalidé à
// l'écriture) est attendue 50 ms au plus, sinon la dernière valeur connue est servie.
const cspAssetsMode = createCspAssetsModeCache({
  readMode: () => getCspSettingValue('privacy.external_assets_mode', 'local'),
  isReady: isApplicationDatabaseReady,
  onError: (err) => logger.debug({ err }, 'CSP : lecture du mode des ressources externes en échec'),
});
app.use((req, res, next) => {
  const variant = resolveCspVariant(req.path);
  const productId = resolveSecureProductId(req);
  cspAssetsMode.resolve().then((mode) => {
    const byProduct = CSP_POLICIES[productId] || CSP_POLICIES.foret;
    res.setHeader('Content-Security-Policy', byProduct[mode][variant]);
    next();
  });
});

app.use(createHttpRequestLogMiddleware());

const { resolveFrontendMode } = require('./lib/spaFallback');
const distDir = path.join(__dirname, 'dist');
const distSpaIndex = fs.existsSync(path.join(distDir, 'index.vite.html'))
  ? path.join(distDir, 'index.vite.html')
  : path.join(distDir, 'index.html');
const distGlIndex = path.join(distDir, 'gl.html');
/** Entrée HTML de chaque produit dans `dist/` (registre `lib/products.js`). */
const distIndexByProduct = Object.fromEntries(
  PRODUCT_IDS.map((id) => [id, path.join(distDir, getProduct(id).htmlEntry)]),
);
const serveDist = process.env.NODE_ENV === 'production' && fs.existsSync(distSpaIndex);
// Décision prise une fois pour toutes au démarrage : exposée par `GET /api/health` (`frontend`)
// pour que le cron redémarre un serveur resté sur la page d'aide (lib/spaFallback.js).
app.locals.frontendMode = resolveFrontendMode({
  nodeEnv: process.env.NODE_ENV,
  distIndexPresent: fs.existsSync(distSpaIndex),
});
if (app.locals.frontendMode === 'missing') {
  logger.error(
    { distDir },
    'dist/ absent au démarrage en production : la page d’aide au déploiement remplace le site jusqu’au prochain redémarrage',
  );
}
const staticRoot = serveDist ? distDir : path.join(__dirname, 'public');
// Service worker et manifest PWA par produit (lot 1) : `/sw.js` et `/manifest.json` servent
// `dist/sw-<produit>.js` / `dist/manifest-<produit>.webmanifest` selon le host (générés par
// `scripts/build-pwa.js`), voir `lib/pwaRoutes.js`.
// Audit 19/11/2026 (S7) : produit résolu par `resolveSecureProductId` partout (HTML, manifest,
// `/sw.js`, favicon) — l'en-tête `X-Foretmap-Product` n'est plus honoré en production.
registerPwaRoutes(app, {
  staticRoot,
  distDir,
  serveDist,
  resolveProductFromRequest: resolveSecureProductId,
  getProduct,
  logger,
});
const {
  createDistStaticServeOptions,
  createPublicStaticServeOptions,
} = require('./lib/staticCacheHeaders');
// Jeux de cartes « fresque » (`public/fresques/<deckId>/`, lot 1) : lus et validés une fois au
// démarrage ; un identifiant hors registre est refusé par `/api/fresques` sans toucher au disque.
const { loadFresqueDecks } = require('./lib/fresqueDecks');
logger.info({ decks: [...loadFresqueDecks().keys()] }, 'Jeux de fresque chargés');
const staticServeOptions = serveDist
  ? createDistStaticServeOptions(distDir)
  : createPublicStaticServeOptions();
// L'entrée HTML d'un produit demandée sur le host d'un autre (ex. /index.vite.html sur gl.*,
// /gl.html sur planlyautey.*) est redirigée vers la racine : chaque host ne sert que son entrée.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const pathname = String(req.path || '').split('?')[0];
  const basename = pathname.startsWith('/') ? pathname.slice(1) : pathname;
  if (!basename || basename.includes('/')) return next();
  const owner = PRODUCT_IDS.find((id) => getProduct(id).htmlEntry === basename);
  if (!owner) return next();
  if (resolveSecureProductId(req) === owner) return next();
  return res.redirect(302, '/');
});
// Avant express.static : /favicon.ico sert l'icône du produit résolu (dossier `assetsDir`),
// sauf si `shareFaviconWith` pointe vers un autre produit.
app.get('/favicon.ico', (req, res) => {
  const product = getProduct(resolveSecureProductId(req));
  varyOnProductOverride(res);
  const faviconProduct = product.shareFaviconWith ? getProduct(product.shareFaviconWith) : product;
  if (faviconProduct.assetsDir) {
    const productFavicon = path.join(staticRoot, faviconProduct.assetsDir, 'favicon.ico');
    if (fs.existsSync(productFavicon)) {
      // Un PNG rangé sous le nom favicon.ico se sert comme un PNG.
      const head = Buffer.alloc(8);
      const fd = fs.openSync(productFavicon, 'r');
      try {
        fs.readSync(fd, head, 0, 8, 0);
      } finally {
        fs.closeSync(fd);
      }
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      res.type(isPng ? 'image/png' : 'image/vnd.microsoft.icon');
      return res.sendFile(productFavicon, { dotfiles: 'allow' });
    }
  }
  const foretFavicon = path.join(staticRoot, 'favicon.ico');
  if (fs.existsSync(foretFavicon)) {
    return res.sendFile(foretFavicon, { dotfiles: 'allow' });
  }
  return res.status(204).end();
});
app.use(express.static(staticRoot, staticServeOptions));
const { publicImageCacheControlForPath } = require('./lib/httpImageCache');
const uploadsStaticRoot = path.join(__dirname, 'uploads');
/** Extensions servies en ligne sous `/uploads` : images raster, audio, vidéo, PDF, données. */
const UPLOADS_INLINE_SAFE_RE =
  /\.(jpe?g|png|gif|webp|avif|ico|bmp|mp3|ogg|oga|opus|wav|m4a|aac|flac|mp4|m4v|webm|ogv|mov|pdf|json|txt|csv|riv)$/i;
// Familles privées : refusées en accès direct pour que l'autorisation portée par les routes
// API ne soit pas contournable — servies par route (`observations/`, `task-logs/`,
// `user-journal/`, `gl-player-journal/`) ou lisibles par URL signée à durée limitée (avatars d'élèves, forum,
// commentaires, tâches). Cf. lib/uploadsPrivatePaths.js et lib/uploadsSignedUrls.js.
const { createPrivateUploadsGuard } = require('./lib/uploadsPrivatePaths');
const { signedUploadCacheControl } = require('./lib/httpImageCache');
app.use('/uploads', createPrivateUploadsGuard());
app.use(
  '/uploads',
  express.static(uploadsStaticRoot, {
    index: false,
    setHeaders(res, filePath) {
      const lower = String(filePath || '').toLowerCase();
      if (res.locals?.signedUpload) {
        // Média d'élève lu par URL signée : jamais de cache partagé (proxy, CDN), ni d'index.
        res.setHeader('Cache-Control', signedUploadCacheControl());
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      } else if (/\.(jpe?g|png|gif|webp|avif|svg|ico|bmp)$/i.test(lower)) {
        res.setHeader('Cache-Control', publicImageCacheControlForPath(filePath));
      }
      // Neutralisation XSS SVG stocke : un SVG uploade peut contenir un <script>
      // qui s'execute lors d'une navigation directe vers son URL (CSP helmet desactivee).
      // On force une CSP stricte + telechargement uniquement pour les .svg ; les images
      // raster restent servies inline, et les SVG via <img src> s'affichent toujours.
      if (lower.endsWith('.svg')) {
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        );
        res.setHeader('Content-Disposition', 'attachment');
      } else if (!UPLOADS_INLINE_SAFE_RE.test(lower)) {
        // Tout ce qui n'est ni une image raster, ni un média, ni un document inerte est
        // téléchargé, jamais rendu : un `.html` déposé par une route mal gardée ne doit pas
        // s'exécuter avec l'origine de l'application (audit du 25/09/2026, N1).
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader('Content-Disposition', 'attachment');
      }
    },
  }),
);
// C5 (audit 2026-09) : une fiche `.html` sous `/tutos` servie telle quelle s'exécuterait
// avec l'origine de l'application — en contournant l'assainissement de
// `GET /api/tutorials/:id/view`. Une page HTML demandée directement est donc redirigée
// vers sa vue assainie quand la fiche existe, et proposée en téléchargement sinon —
// jamais rendue brute sur notre origine. Les autres fichiers (PDF, images…) sont servis
// comme avant.
app.use('/tutos', (req, res, next) => {
  const cleanPath = String(req.path || '').split(/[?#]/)[0];
  if (!/\.html?$/i.test(cleanPath)) return next();
  const sourceFilePath = `/tutos${cleanPath}`;
  Promise.resolve(
    isApplicationDatabaseReady()
      ? queryOne('SELECT id FROM tutorials WHERE source_file_path = ? AND is_active = 1 LIMIT 1', [
          sourceFilePath,
        ])
      : null,
  )
    .catch(() => null)
    .then((row) => {
      if (row?.id) return res.redirect(302, `/api/tutorials/${row.id}/view`);
      res.setHeader('Content-Disposition', 'attachment');
      return next();
    });
});
app.use('/tutos', express.static(path.join(__dirname, 'tutos')));
const { mediaRouter: mediaRelayRouter, fontsRouter: localFontsRouter } = require('./routes/media');
app.use('/fonts', localFontsRouter);

// Routes de santé / readiness (extraites dans routes/health.js — chemins absolus, ordre inchangé)
app.use(healthRouter);

// Version de l'app (pied de page frontend)
const startupVersion = require(path.join(__dirname, 'package.json')).version;
app.get('/api/version', (req, res) => {
  // `startupVersion` est lu une fois au boot ; le process redemarre a chaque deploy,
  // donc pas de relecture disque (fs.readFileSync) sur ce endpoint appele a chaque page.
  res.json({ version: startupVersion });
});

// Sonde de fraîcheur pour le polling différentiel du client (audit charge serveur,
// piste 4) : `writes` = compteur global d'écritures SQL du process, `bootId` = identité
// du process (un redémarrage remet le compteur à zéro → le client refait un cycle
// complet). Aucune donnée métier, aucune requête SQL : coût quasi nul.
const serverBootId = `${Date.now().toString(36)}-${process.pid}`;
app.get('/api/sync-state', (req, res) => {
  // Sonde réservée aux sessions : elle expose l'identité du process et le rythme des
  // écritures, alors que toutes les autres routes de données exigent un jeton. La
  // vérification s'arrête à la **signature** — pas d'hydratation rôles/permissions/groupes,
  // qui coûterait les requêtes SQL que cette sonde existe précisément pour éviter.
  const token = parseBearerToken(req);
  if (!token) return res.status(401).json({ error: 'Token requis' });
  try {
    const claims = verifyJwtToken(token, JWT_SECRET);
    // Isolement produit : un jeton GL n'a rien à lire des compteurs ForetMap.
    if (String(claims?.product || 'foret').toLowerCase() === 'gl') {
      return res.status(403).json({ error: 'Jeton hors produit' });
    }
  } catch (_) {
    return res.status(401).json({ error: 'Token invalide' });
  }
  // `domains` : compteurs par domaine du cycle fetchAll — le client ne refetche que
  // les domaines dont le compteur a bougé (repli : tout refetcher si absent/invalide).
  return res.json({
    bootId: serverBootId,
    writes: getDataWriteVersion(),
    domains: getSyncDomainVersions(),
  });
});

// Endpoints d'exploitation admin protégés par DEPLOY_SECRET (extraits dans routes/admin-ops.js —
// chemins absolus, ordre inchangé) : restart, logs, diagnostics, oauth-debug.
app.use(createAdminOpsRouter({ gracefulShutdown, getDatabaseInitState }));

app.use('/api/gl/auth', glAuthRouter);
// Avant glAdminRouter : préfixe plus spécifique, monté à part pour ne pas alourdir routes/gl/admin.js.
app.use('/api/gl/admin/reference-docs', glReferenceDocsRouter);
// « Tenir à deux » : exports CSV par classe (Team Spirit, badges), gl.game.manage.
app.use('/api/gl/admin', require('./routes/gl/admin-tenir-exports'));
app.use('/api/gl/admin', require('./routes/gl/admin-demo'));
// « Tenir à deux » : état et synchronisation des catalogues data/gl/tenir, gl.content.manage.
app.use('/api/gl/admin', require('./routes/gl/admin-tenir-catalogues'));
app.use('/api/gl/admin', glAdminRouter);
app.use('/api/gl/content', glContentRouter);
app.use('/api/gl/chapters', glChaptersRouter);
app.use('/api/gl/mascots', glMascotsRouter);
app.use('/api/gl', glSpeciesRouter);
app.use('/api/gl', glFoodWebRouter);
app.use('/api/gl', glSpellsRouter);
app.use('/api/gl', glGlossaryRouter);
app.use('/api/gl', glQcmRouter);
app.use('/api/gl', glGamesRouter);
// « Tenir à deux », lot 2 : lien de classe (QR permanent) et sessions d'équipe des tablettes.
app.use('/api/gl', glClassLinkRouter);
app.use('/api/gl/context-comments', glContextCommentsRouter);
app.use('/api/gl/forum', glForumRouter);
app.use('/api/gl/market', glMarketRouter);
app.use('/api/gl/learning', glLearningRouter);
app.use('/api/gl/learning-links', glLearningLinksRouter);
app.use('/api/gl/stats', glStatsRouter);
app.use('/api/gl/voyageur', glVoyageurRouter);
// « Tenir à deux » : badges individuels sur le moteur commun (joueur, vitrine et badge décerné du MJ).
app.use('/api/gl/rewards', require('./routes/gl/rewards'));
app.use('/api/gl/tutorials', glTutorialsRouter);
app.use('/api/gl/journal', glJournalRouter);
app.use('/api/gl/player-journal', glPlayerJournalRouter);
app.use('/api/gl/kingdom-map', glKingdomMapRouter);
app.use('/api/gl/lore', glLoreRouter);
// Les marges du copiste : notes au crayon reparues pour la caravane (« Mon sac », console du prof).
app.use('/api/gl/copiste', require('./routes/gl/copiste'));
// L'album d'Olu : une page au camp de chaque monde (« Mon sac », console du prof).
app.use('/api/gl/olu', require('./routes/gl/olu'));

app.use('/api', (req, res, next) => {
  // Frontière stricte : ne sauter la garde que pour /api/gl et /api/gl/*, pas pour
  // /api/glossary (qui commence aussi par « /gl ») ni une future route /api/gl*.
  const path = String(req.path || '');
  if (path === '/gl' || path.startsWith('/gl/')) return next();
  const token = parseBearerToken(req);
  if (!token || !JWT_SECRET) return next();
  try {
    const claims = verifyJwtToken(token, JWT_SECRET);
    const product = String(claims.product || 'foret').toLowerCase();
    if (product === 'gl') {
      return res
        .status(403)
        .json({ error: 'Session Gnomes & Licornes non autorisée sur cette API' });
    }
    // Ce token « foret » vient d'être vérifié avec le même secret que le middleware
    // de route : on mémorise les claims (liés au token exact) pour que
    // `requireTeacher` évite un second `jwt.verify` par requête authentifiée.
    req.verifiedForetJwt = { token, claims };
  } catch (_) {
    // Les routes protégées gèrent ensuite le cas token invalide.
  }
  return next();
});

// Compteur d'usage anonyme (public) et sa lecture admin — lot 1, `lib/usage.js`.
app.use('/api/usage', usageRouters.publicRouter);
app.use('/api/admin/usage', usageRouters.adminRouter);
// Suivi utilisateurs admin : présence, activité légère, passage identifié.
app.use('/api/admin', require('./routes/userTracking'));
app.use('/api/auth', authRouter);
// Site externe buildiot (guides de soudure) : avancement par carte, `routes/buildiot.js`.
app.use('/api/buildiot', buildiotRouter);
app.use('/api/lti', ltiRouter);
app.use('/api/zones', zonesRouter);
app.use('/api/maps', mapsRouter);
app.use('/api/map-categories', mapCategoriesRouter);
// Parcours de carte (lot 8) : lecture publique, écriture `zones.manage`.
app.use('/api/map-routes', mapRoutesRouter);
app.use('/api/map', mapRouter);
app.use('/api/plants', plantsRouter);
app.use('/api/glossary', glossaryRouter);
app.use('/api/quiz', quizRouter);
// Notions des programmes (lot 8) : lecture publique, rattachements sous `plants.manage`.
app.use('/api/curriculum', curriculumRouter);
app.use('/api/learning-links', learningLinksRouter);
app.use('/api/learning/gating', learningGatingRouter);
app.use('/api/food-web', foodWebRouter);
app.use('/api/clades', cladesRouter);
app.use('/api/id-keys', idKeysRouter);
app.use('/api/individuals', individualsRouter);
app.use('/api/pedago-sessions', pedagoSessionsRouter);
app.use('/api/rewards', rewardsRouter);
app.use('/api/fresques', fresquesRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/school-calendar', schoolCalendarRouter);
app.use('/api/task-projects', taskProjectsRouter);
app.use('/api/tutorials', tutorialsRouter);
app.use('/api/visit', visitRouter);
// Plan Lyautey (lot 4) : charge publique, sans session.
app.use('/api/plan', planRouter);
// Plan des personnels (proflyautey) : même noyau de charge, surface `staff`, lecteur identifié.
app.use('/api/staff-plan', staffPlanRouter);
// Plan e-nov (enov.*) : même noyau de charge, surface `enov`, lieux labellisés mis en avant.
app.use('/api/enov', enovPlanRouter);
app.use('/api/stats', statsRouter);
app.use('/api/students', studentsRouter);
// Avatar par défaut d'un compte (SVG généré par le serveur, URL signée) — `lib/defaultAvatar.js`.
app.use('/api/users', usersRouter);
// Ancien carnet (`observation_logs`) : 410 Gone depuis la migration 307 (retrait, temps 1 et 2).
app.use('/api/observations', observationsRouter);
// Observations d'espèces validées par un enseignant (migration 307).
app.use('/api/species-observations', speciesObservationsRouter);
app.use('/api/user-journal', userJournalRouter);
app.use('/api/audit', auditRouter);
app.use('/api/rbac', rbacRouter);
app.use('/api/admin/reference-docs', referenceDocsRouter);
// Lien Moodle (docs/AUDIT_MOODLE_IDENTITES_2026-09.md §13) : limiteur strict sur les routes qui
// parlent à Moodle ou lancent une exécution, le reste sous le limiteur général.
app.use('/api/admin/integrations/moodle/check', authLimiter);
app.use('/api/admin/integrations/moodle/runs', authLimiter);
app.use('/api/admin/integrations/moodle', adminMoodleRouter);
app.use('/api/settings', settingsRouter);
// Le restart GUI (/api/settings/admin/system/restart) partage l'arrêt gracieux
// de /api/admin/restart (drain HTTP, Socket.IO, pool MySQL).
settingsRouter.setRestartShutdownHandler(gracefulShutdown);
app.use('/api/media-library', mediaLibraryRouter);
app.use('/api/media', mediaRelayRouter);
app.use('/api/forum', forumRouter);
app.use('/api/context-comments', contextCommentsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/groups', groupsRouter);

// Docs locales (Markdown) accessibles depuis l'onglet "À propos". Seul le README reste
// public : le CHANGELOG décrit chaque correctif de sécurité et `API.md` cartographie routes et
// permissions — avec `/api/version`, un tiers savait exactement quelles failles restaient
// ouvertes sur l'instance (audit sécurité 2026-09-29).
app.get('/README.md', (req, res) => {
  res.type('text/markdown; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'README.md'), { dotfiles: 'allow' });
});
app.get('/CHANGELOG.md', requirePermission('admin.settings.read'), (req, res) => {
  res.type('text/markdown; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'CHANGELOG.md'), { dotfiles: 'allow' });
});

const allowedDocFiles = new Set([
  'API.md',
  'LOCAL_DEV.md',
  'EVOLUTION.md',
  'VERSIONING.md',
  'MASCOT_PACK.md',
]);

app.get('/docs/:file', requirePermission('admin.settings.read'), (req, res) => {
  const file = req.params.file;
  if (!allowedDocFiles.has(file)) return res.status(404).json({ error: 'Document introuvable' });
  res.type('text/markdown; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'docs', file), { dotfiles: 'allow' });
});

// Liste centralisée des problèmes potentiels du site (audit interne) : réservée aux
// détenteurs de `admin.settings.read` — ce document recense des faiblesses connues et ne
// doit pas être servi publiquement.
app.get('/api/site-issues', requirePermission('admin.settings.read'), (req, res) => {
  res.type('text/markdown; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'docs', 'SITE_ISSUES.md'), { dotfiles: 'allow' });
});
app.get('/api/site-issues.json', requirePermission('admin.settings.read'), (req, res) => {
  res.type('application/json; charset=utf-8');
  res.sendFile(path.resolve(__dirname, 'docs', 'SITE_ISSUES.json'), { dotfiles: 'allow' });
});

// Fallback SPA (build Vite en prod, sinon page d'aide locale)
const { createSpaFallbackHandler, registerSpaFallbackRoutes } = require('./lib/spaFallback');
registerSpaFallbackRoutes(
  app,
  createSpaFallbackHandler({
    serveDist,
    distSpaIndex,
    distGlIndex,
    distIndexByProduct,
    deployHelpPath: path.resolve(__dirname, 'public', 'deploy-help.html'),
    resolveProductFromRequest: resolveSecureProductId,
    logger,
  }),
);

// Gestion d'erreurs centralisée (pour les routes qui font next(err))
app.use((err, req, res, _next) => {
  logger.error(
    { err, path: req.path, method: req.method, requestId: req.requestId },
    'Erreur serveur',
  );
  const status = Number(err?.status) || 500;
  const expose = Boolean(err?.expose) && typeof err?.message === 'string' && err.message.trim();
  const message = status >= 500 && !expose ? 'Erreur serveur' : err?.message || 'Requête invalide';
  const originalUrl = String(req.originalUrl || req.url || '');
  if (originalUrl.startsWith('/api')) {
    res.type('application/json');
  }
  const body = { error: message };
  if (expose && err?.code) body.code = err.code;
  res.status(status).json(body);
});

// Ne pas utiliser process.env.IP — sur o2switch il contient l'IP publique du serveur,
// ce qui ferait écouter l'app sur une interface que Passenger ne peut pas joindre.
// On écoute sur 0.0.0.0 (toutes interfaces) pour que Passenger puisse se connecter.
const port = process.env.PORT || process.env.ALWAYSDATA_HTTPD_PORT || 3000;

/** Référence serveur HTTP (null tant que `startServer()` n’a pas été appelé — ex. tests supertest). */
let httpServer = null;
let recurringJobFirstTimeoutId = null;
let recurringJobIntervalId = null;
let shutdownHandlersRegistered = false;

function parseShutdownTimeoutMs() {
  const raw = String(process.env.FORETMAP_SHUTDOWN_TIMEOUT_MS || '').trim();
  const n = parseInt(raw, 10);
  if (Number.isFinite(n) && n >= 3000 && n <= 120000) return n;
  return 12000;
}

const SHUTDOWN_TIMEOUT_MS = parseShutdownTimeoutMs();

function cancelRecurringTaskSpawn() {
  if (recurringJobFirstTimeoutId != null) {
    clearTimeout(recurringJobFirstTimeoutId);
    recurringJobFirstTimeoutId = null;
  }
  if (recurringJobIntervalId != null) {
    clearInterval(recurringJobIntervalId);
    recurringJobIntervalId = null;
  }
}

function registerGracefulShutdownHandlersOnce() {
  if (shutdownHandlersRegistered) return;
  shutdownHandlersRegistered = true;
  // SIGTERM et SIGINT comme avant, plus les signaux jusque-là non suivis (SIGHUP, SIGQUIT,
  // SIGXCPU… liste motivée dans lib/bootJournal.js, `TRACED_SIGNALS`) : même arrêt maîtrisé,
  // motif écrit dans le journal au lieu d'un « arrêt sans trace ».
  registerTracedSignalHandlers((signal) => gracefulShutdown(signal));
  // Dernière chance : une sortie sans arrêt tracé. Passenger arrête une application Node en
  // fermant son entrée standard, et son chargeur appelle `process.exit(0)` sans aucun signal
  // (motif `passenger-stdin`). Écriture synchrone, best-effort, sans effet sur la sortie.
  process.once('exit', (code) => {
    try {
      recordExit(code);
    } catch {
      // Ne jamais gêner la sortie du processus.
    }
  });
}

function gracefulShutdown(reason) {
  if (shutdownInProgress) return;
  shutdownInProgress = true;
  const signal = typeof reason === 'string' ? reason : 'shutdown';
  // Trace persistante AVANT toute fermeture : c'est elle qui distingue plus tard un
  // redémarrage de déploiement d'un arrêt subi (voir lib/bootJournal.js). Un signal qui suit
  // un `touch tmp/restart.txt` du cron est journalisé `restart-file`.
  recordStop(resolveStopReason(signal));
  logger.info({ signal, msg: 'graceful_shutdown_start' }, 'Arrêt gracieux');

  const forceTimer = setTimeout(() => {
    logger.error({ msg: 'graceful_shutdown_timeout' }, 'Timeout arrêt gracieux');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  if (typeof forceTimer.unref === 'function') forceTimer.unref();

  cancelRecurringTaskSpawn();

  shutdownRealtime()
    .catch((err) => logger.warn({ err }, 'Fermeture Socket.IO'))
    .then(
      () =>
        new Promise((resolve) => {
          if (!httpServer) {
            resolve();
            return;
          }
          httpServer.close((err) => {
            if (err) logger.warn({ err }, 'server.close');
            resolve();
          });
        }),
    )
    .then(() => {
      if (httpServer != null) return endPool();
      return Promise.resolve();
    })
    .catch((err) => logger.warn({ err }, 'Fermeture pool MySQL'))
    .finally(() => {
      clearTimeout(forceTimer);
      logger.info({ signal, msg: 'graceful_shutdown_end' }, 'Process terminé après arrêt gracieux');
      process.exit(0);
    });
}

function startServer() {
  // AVANT listen() : un SIGTERM reçu pendant le démarrage (Passenger recycle un process
  // qui met du temps à ouvrir son port) trouvait sinon le gestionnaire par défaut — arrêt
  // sans trace, donc démarrage suivant classé « process tué sans signal » et verdict
  // `hard_kills` mensonger dans prod:uptime-report (voir lib/bootJournal.js).
  registerGracefulShutdownHandlersOnce();
  httpServer = http.createServer(app);
  initRealtime(httpServer);
  httpServer.listen(port, '0.0.0.0', () => {
    logger.info(`ForêtMap lancé sur port ${port}`);
  });
  httpServer.on('error', (err) => {
    // Tracé comme un arrêt maîtrisé : sans cela, le démarrage suivant conclurait à tort
    // à un process tué sans signal (voir lib/bootJournal.js).
    recordStop('listen_error');
    logger.error({ err }, 'Impossible de démarrer le serveur HTTP');
    process.exit(1);
  });
  return httpServer;
}

process.on('uncaughtException', (err) => {
  recordCrash('uncaughtException', err);
  logger.fatal({ err }, 'Exception non capturée — arrêt du process');
  setTimeout(() => process.exit(1), 50);
});
// Audit code ForetMap 26/11/2026, S5=B : journaliser sans tuer le process (rejet détaché) ;
// `uncaughtException` garde le fail-fast. Les chemins fire-and-forget passent par `runDetached`.
process.on('unhandledRejection', (reason) => {
  recordCrash('unhandledRejection', reason);
  logger.fatal(
    { err: reason },
    'Promesse rejetée non gérée — process maintenu (audit 26/11, S5=B)',
  );
});

// ── Fonction de démarrage — appelable depuis app.js (Passenger) ou directement ──
let booted = false;
const RECURRING_TASK_JOB_MS = 24 * 60 * 60 * 1000;

function scheduleRecurringTaskSpawn() {
  if (
    String(process.env.NODE_ENV || '')
      .trim()
      .toLowerCase() === 'test'
  )
    return;
  if (String(process.env.FORETMAP_DISABLE_RECURRING_TASK_JOB || '').trim() === '1') {
    logger.info('Job tâches récurrentes désactivé (FORETMAP_DISABLE_RECURRING_TASK_JOB=1)');
    return;
  }
  const jitter = 45000 + Math.floor(Math.random() * 120000);
  // Chaque job est tracé dans `scheduled_job_runs` (lib/scheduledJobs.js, migration 325) :
  // `foretmap_cron_status` y lit la dernière exécution et les retards. Traçage best-effort,
  // sans effet sur le job lui-même. Liste et lancement : `lib/dailyJobs.js`.
  recurringJobFirstTimeoutId = setTimeout(() => {
    recurringJobFirstTimeoutId = null;
    runDailyJobs();
  }, jitter);
  recurringJobIntervalId = setInterval(runDailyJobs, RECURRING_TASK_JOB_MS);
  logger.info(
    { jitterMs: jitter },
    'Planification jobs quotidiens (tâches récurrentes + archivage auto)',
  );
}

/**
 * @param {{ onReady?: () => void }} [options] `onReady` : appelé une fois la base initialisée,
 *   en tâche détachée (un échec est journalisé, il n'arrête rien).
 */
function boot({ onReady = null } = {}) {
  if (booted) return;
  booted = true;

  // Dès la première ligne du démarrage : la fenêtre « process lancé, port pas encore
  // ouvert » doit elle aussi laisser une trace d'arrêt (voir startServer ci-dessus).
  registerGracefulShutdownHandlersOnce();

  const diagPath = path.join(__dirname, 'startup.log');
  const diagLines = [
    `=== DÉMARRAGE ${new Date().toISOString()} ===`,
    `node: ${process.version}`,
    `cwd: ${process.cwd()}`,
    `__dirname: ${__dirname}`,
    `PORT: ${process.env.PORT}  ← port utilisé pour listen()`,
    `IP env: ${process.env.IP}  ← ignoré désormais, listen sur 0.0.0.0`,
    `NODE_ENV: ${process.env.NODE_ENV}`,
    `DB_HOST: ${process.env.DB_HOST}`,
    `DB_USER: ${process.env.DB_USER}`,
    `DB_NAME: ${process.env.DB_NAME}`,
    `DB_PASS set: ${!!process.env.DB_PASS}`,
    `public/deploy-help.html exists: ${fs.existsSync(path.join(__dirname, 'public', 'deploy-help.html'))}`,
    `dist/index.vite.html exists: ${fs.existsSync(path.join(__dirname, 'dist', 'index.vite.html'))}`,
    `dist/index.html exists (legacy): ${fs.existsSync(path.join(__dirname, 'dist', 'index.html'))}`,
    `appelé via: ${require.main === module ? 'node server.js' : 'require (Passenger / app.js)'}`,
  ];
  fs.writeFileSync(diagPath, diagLines.join('\n') + '\n', 'utf8');

  // `startup.log` ci-dessus est écrasé à chaque démarrage : il ne garde aucune histoire.
  // Le journal de cycle de vie, lui, est cumulatif — il qualifie l'arrêt précédent
  // (déploiement / arrêt hébergeur / crash / process tué) et alimente le verdict de
  // GET /api/admin/diagnostics (champ `restarts`).
  const bootEntry = recordBoot({ version: startupVersion });
  if (bootEntry) {
    logger.info(
      {
        previousStop: bootEntry.previousStop,
        previousStopReason: bootEntry.previousStopReason,
        downtimeMs: bootEntry.downtimeMs,
        msg: 'boot_journal',
      },
      'Démarrage enregistré au journal de cycle de vie',
    );
    // Relevé périodique de la RSS maximale (best-effort, borné) : un process tué sans signal
    // (plafond mémoire LVE) ne laisse aucune trace d'arrêt ; le démarrage suivant pourra au
    // moins être rapproché de la dernière mémoire connue (`maxRssMbBeforeKill`).
    startRssTick();
    // Battement : dernière minute de vie connue (une valeur réécrite), pour dater la mort
    // d'un processus disparu sans trace au démarrage suivant.
    startHeartbeat();
  }

  try {
    validateEnv();
    fs.appendFileSync(diagPath, 'validateEnv: OK\n');
  } catch (e) {
    fs.appendFileSync(diagPath, `validateEnv ERREUR: ${e.message}\n`);
    // Idem : une configuration invalide est une cause connue, pas un process tué.
    recordStop('env_invalid');
    logger.error({ err: e }, "Variables d'environnement invalides");
    process.exit(1);
  }

  startServer();
  fs.appendFileSync(diagPath, `startServer appelé sur PORT=${process.env.PORT || 3000}\n`);

  // Un échec ici n'est plus définitif : sans reprise, le process restait en vie avec
  // `applicationDatabaseReady` faux, donc tout /api/* en 503 SERVICE_NOT_READY jusqu'à un
  // redémarrage manuel (cf. lib/databaseInitRetry.js).
  databaseInitRetry = createDatabaseInitRetry({
    initDatabase,
    shouldStop: () => shutdownInProgress,
    onReady: ({ attempts }) => {
      fs.appendFileSync(diagPath, `initDatabase: OK (tentative ${attempts})\n`);
      logger.info({ attempts }, 'BDD initialisée');
      // Première lecture du mode CSP dès que la base répond (sans bloquer : S4).
      runDetached(() => cspAssetsMode.refresh(), 'Rafraîchissement du cache CSP en échec', {
        scope: 'csp_assets_mode',
      });
      // Matières de la table de jeu G&L (`lib/glMediasTableSeed.js`, DEC-119) : `initSchema()`
      // ne tourne en prod qu'avec une migration, le semis est donc aussi lancé ici. Détaché :
      // il ne touche pas la base et n'a pas à retarder la disponibilité ; après le premier
      // démarrage, il ne fait plus que lire l'index des clés de la médiathèque.
      runDetached(
        () => require('./lib/glMediasTableSeed').seedGlMediasTable(),
        'Semis des matières de la table de jeu en échec',
        { scope: 'gl_medias_table_seed' },
      );
      scheduleRecurringTaskSpawn();
      if (onReady) {
        runDetached(() => onReady(), 'Suite du démarrage en échec', { scope: 'boot_on_ready' });
      }
      checkCriticalAdminAccount()
        .then((state) => {
          // Identifiant seulement : l'e-mail de l'administrateur n'a rien à faire dans un
          // journal relu à chaque démarrage (RG6, audit RGPD du 30/09/2026). Même règle pour
          // l'anomalie, dont l'état porte les adresses candidates.
          if (state?.ok) {
            logger.info({ adminId: state.teacherId }, 'Contrôle admin critique OK');
            return;
          }
          logger.warn({ reason: state?.reason || null }, 'Contrôle admin critique en anomalie');
        })
        .catch((err) => {
          logger.warn({ err }, 'Contrôle admin critique en échec');
        });
    },
    onAttemptFailed: ({ attempts, error, nextRetryMs }) => {
      // `startup.log` est écrasé à chaque démarrage : on n'y écrit que le premier échec
      // (la boucle peut durer). La suite passe par Pino, échantillonnée pour ne pas noyer
      // le tampon de `GET /api/admin/logs` avec une ligne par minute.
      if (attempts === 1) {
        fs.appendFileSync(diagPath, `initDatabase ERREUR: ${error?.message || error}\n`);
      }
      const noisy = attempts <= 5 || attempts % 10 === 0;
      if (!noisy) return;
      logger.error(
        { err: error, attempts, nextRetryMs, msg: 'database_init_retry' },
        'Init BDD en échec — /api/* en 503 tant que la base est injoignable ; nouvelle tentative programmée',
      );
    },
  });
  runDetached(() => databaseInitRetry.start(), 'Boucle de reprise init BDD en échec', {
    scope: 'database_init_retry',
  });
}

if (require.main === module) {
  boot();
}

/** Tests uniquement : simuler un redémarrage applicatif. */
function setShutdownInProgressForTests(value) {
  if (
    String(process.env.NODE_ENV || '')
      .trim()
      .toLowerCase() !== 'test'
  )
    return;
  shutdownInProgress = !!value;
}

module.exports = { app, boot, setShutdownInProgressForTests };
