'use strict';

const fs = require('fs');
const { varyOnProductOverride } = require('./productResolver');

/** Version majeure Express (4 vs 5) — syntaxe wildcard différente pour le fallback SPA. */
const EXPRESS_MAJOR = Number(String(require('express/package.json').version).split('.')[0] || 0);

/**
 * Index SPA à servir : hors production, la page d'aide au déploiement ; en production,
 * l'entrée HTML du produit résolu (`distIndexByProduct`, construit depuis `lib/products.js`)
 * si elle existe dans `dist/`, sinon l'entrée ForetMap (`distSpaIndex`). `distGlIndex` reste
 * accepté pour compatibilité (équivaut à `distIndexByProduct.gl`).
 */
function resolveSpaIndexPath(req, options) {
  const {
    serveDist,
    distSpaIndex,
    distGlIndex,
    distIndexByProduct,
    deployHelpPath,
    resolveProductFromRequest,
  } = options;
  let indexPath = deployHelpPath;
  if (serveDist) {
    const product = resolveProductFromRequest(req);
    const byProduct = {
      ...(distGlIndex ? { gl: distGlIndex } : {}),
      ...(distIndexByProduct || {}),
    };
    const candidate = byProduct[product];
    indexPath = candidate && fs.existsSync(candidate) ? candidate : distSpaIndex;
  }
  return indexPath;
}

/**
 * Préfixes de fichiers statiques : un chemin **avec extension** qui y arrive au fallback est un
 * fichier absent, pas une route de la SPA.
 *
 * Audit ForetMap du 19/11/2026 (S6) : le fallback répondait `200 text/html` (l'index) pour une
 * image d'`/uploads` supprimée ou un chunk `/assets/*.js` disparu après déploiement — le service
 * worker mettait le HTML en cache comme une image, et le navigateur levait une erreur MIME au
 * lieu d'un 404. Les routes SPA sans extension (`/gl/intro`, `/assets` seul…) gardent l'index.
 */
const STATIC_FILE_PREFIXES = Object.freeze([
  '/assets/',
  '/uploads/',
  '/tutos/',
  '/fonts/',
  '/gl/intro/',
  '/gl/paysage/',
  '/gl/sons/',
  '/sons/',
]);
const FILE_EXTENSION_RE = /\.[A-Za-z0-9]{1,10}$/;

/**
 * @param {string} pathname
 * @returns {boolean} vrai pour un fichier statique attendu sous un préfixe connu
 */
function isMissingStaticFilePath(pathname) {
  const p = String(pathname || '');
  if (!STATIC_FILE_PREFIXES.some((prefix) => p.startsWith(prefix))) return false;
  const lastSegment = p.slice(p.lastIndexOf('/') + 1);
  return FILE_EXTENSION_RE.test(lastSegment);
}

function createSpaFallbackHandler(options) {
  const { logger } = options;
  return (req, res) => {
    if (isMissingStaticFilePath(req.path)) {
      // Pas de cache : le fichier peut réapparaître au prochain déploiement.
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).type('text/plain; charset=utf-8').send('Fichier introuvable');
    }
    varyOnProductOverride(res);
    const indexPath = resolveSpaIndexPath(req, options);
    res.sendFile(indexPath, { dotfiles: 'allow' }, (err) => {
      if (err) {
        logger.error(
          {
            err,
            path: req.path,
            resolvedPath: indexPath,
            code: err.code,
            requestId: req.requestId,
          },
          'Envoi index.html en échec',
        );
        if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
      }
    });
  };
}

/**
 * 404 JSON pour les chemins `/api` qu'aucun routeur n'a servis.
 *
 * Sans cette garde, le wildcard ci-dessous attrapait aussi `/api/…` et renvoyait
 * **`200 text/html`** — l'index de la SPA — pour un endpoint supprimé ou mal orthographié.
 * Trois dégâts : le client recevait un succès puis `res.json()` échouait sur `<!doctype
 * html>` avec un message qui ne désignait pas la cause ; la supervision ne pouvait pas
 * distinguer « endpoint disparu » de « tout va bien », les deux étant des `200` ; et un
 * sondage de l'API concluait à tort qu'une route inexistante était exposée sans
 * authentification (piège vécu à l'audit du 26/08, §2.2).
 *
 * Monté en `use` et non en `get` : un POST vers un chemin inconnu doit lui aussi répondre
 * en JSON, comme le fait déjà le gestionnaire d'erreurs central pour les `next(err)`.
 */
function apiNotFoundHandler(req, res) {
  res.status(404).json({ error: 'Route introuvable' });
}

/**
 * Fallback SPA : GET / explicite + wildcard selon Express 4 ou 5.
 * Express 5 : `/{*splat}` (racine + sous-chemins).
 * Express 4 : `*` (historique) — `/` est couvert par la route explicite.
 *
 * L'ordre compte : la garde `/api` doit précéder le wildcard. Elle est posée ici plutôt
 * que dans `server.js` pour qu'elle suive le fallback si son point de montage bouge — les
 * deux ne se raisonnent que l'un par rapport à l'autre.
 */
function registerSpaFallbackRoutes(app, handler) {
  app.use('/api', apiNotFoundHandler);
  app.get('/', handler);
  if (EXPRESS_MAJOR >= 5) {
    app.get('/{*splat}', handler);
  } else {
    app.get('*', handler);
  }
}

/**
 * État du front, figé au démarrage comme `serveDist` (server.js) :
 *  - `dist`    : production, `dist/` présent — le build est servi ;
 *  - `missing` : production **sans** `dist/` au démarrage — la page d'aide au déploiement est
 *                servie à la place du site, et le reste jusqu'au prochain démarrage, même si
 *                `dist/` revient entre-temps (incident du 27/09/2026) ;
 *  - `dev`     : hors production (Vite sert le front).
 * Exposé par `GET /api/health` pour que le cron de déploiement repère un serveur bloqué sur la
 * page d'aide et le redémarre (scripts/auto-deploy-cron.sh).
 *
 * @param {{ nodeEnv?: string, distIndexPresent: boolean }} params
 * @returns {'dist'|'missing'|'dev'}
 */
function resolveFrontendMode({ nodeEnv, distIndexPresent }) {
  if (nodeEnv !== 'production') return 'dev';
  return distIndexPresent ? 'dist' : 'missing';
}

module.exports = {
  EXPRESS_MAJOR,
  resolveFrontendMode,
  resolveSpaIndexPath,
  createSpaFallbackHandler,
  registerSpaFallbackRoutes,
  apiNotFoundHandler,
  isMissingStaticFilePath,
  STATIC_FILE_PREFIXES,
};
