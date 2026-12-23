// Point d'entrée cPanel / Passenger (o2switch).
// Écrit un diagnostic immédiat AVANT tout require applicatif,
// puis charge server.js et lance le boot.
const fs = require('fs');
const path = require('path');

const diagPath = path.join(__dirname, 'startup-diag.log');
fs.writeFileSync(
  diagPath,
  [
    `=== app.js ${new Date().toISOString()} ===`,
    `require.main === module: ${require.main === module}`,
    `argv: ${process.argv.join(' ')}`,
    `node: ${process.version}`,
    `cwd: ${process.cwd()}`,
    `PORT env: ${process.env.PORT}`,
    `NODE_ENV: ${process.env.NODE_ENV}`,
    '',
  ].join('\n'),
);

// Cache de compilation de Node, à activer avant le premier `require` applicatif. Tout est
// facultatif : le moindre échec laisse l'application démarrer sans lui (lib/compileCache.js).
let compileCache = null;
let compileCacheTools = null;
try {
  compileCacheTools = require('./lib/compileCache');
  compileCache = compileCacheTools.enableCompileCache(path.join(__dirname, 'tmp', 'compile-cache'));
} catch {
  compileCacheTools = null;
}

/** Ajoute une ligne à `startup.log` (réécrit par `boot()`), sans jamais lever. */
function noteStartup(line) {
  try {
    fs.appendFileSync(path.join(__dirname, 'startup.log'), `${line}\n`);
  } catch {
    // Disque plein ou fichier non inscriptible : l'application continue.
  }
}

try {
  const loadStartedAt = performance.now();
  const { app, boot } = require('./server');
  const loadMs = Math.round(performance.now() - loadStartedAt);
  fs.appendFileSync(diagPath, 'require(./server): OK\n');

  boot({
    // Application prête (base initialisée) : le cache s'écrit une fois, en tâche détachée.
    onReady: () =>
      compileCacheTools?.scheduleCompileCacheFlush(compileCache, { onDone: noteStartup }),
  });
  fs.appendFileSync(diagPath, 'boot(): OK\n');
  noteStartup(`modules chargés en ${loadMs} ms`);
  noteStartup(
    compileCacheTools?.describeCompileCache(compileCache) ||
      'cache de compilation: inactif (lib/compileCache.js illisible)',
  );

  // Export direct de l'app Express (format attendu par Passenger)
  module.exports = app;
} catch (err) {
  fs.appendFileSync(diagPath, `ERREUR: ${err.stack}\n`);
  throw err;
}
