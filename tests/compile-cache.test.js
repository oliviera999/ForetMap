'use strict';

/**
 * Cache de compilation de Node au démarrage (`app.js`, `lib/compileCache.js`).
 *
 *  - `app.js` est réellement exécuté dans un dossier jetable, avec un faux `server.js` : il démarre
 *    avec le cache, et tout autant quand le cache est impossible (dossier remplacé par un fichier,
 *    API absente, cache coupé, fichiers abîmés, module illisible, journal non inscriptible) ;
 *  - le nettoyage ne touche que `tmp/compile-cache` ;
 *  - le vrai `app.js`, sur la base de test : `boot({ onReady })` déclenche l'écriture du cache.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const nodeModule = require('node:module');
const { spawn, spawnSync } = require('node:child_process');
const {
  enableCompileCache,
  describeCompileCache,
  pruneCompileCache,
  scheduleCompileCacheFlush,
} = require('../lib/compileCache');

const ROOT = path.join(__dirname, '..');
const skip = typeof nodeModule.flushCompileCache !== 'function' && 'Node sans cache de compilation';

let root;
before(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foretmap-compile-cache-')));
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

/** Application jetable : le vrai `app.js` et un faux `server.js` aussitôt prêt. */
function makeApp(name) {
  const dir = path.join(root, name);
  fs.mkdirSync(path.join(dir, 'lib'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'app.js'), path.join(dir, 'app.js'));
  fs.copyFileSync(
    path.join(ROOT, 'lib', 'compileCache.js'),
    path.join(dir, 'lib', 'compileCache.js'),
  );
  fs.writeFileSync(path.join(dir, 'lib', 'metier.js'), 'module.exports = () => 42;\n');
  fs.writeFileSync(
    path.join(dir, 'server.js'),
    `const fs = require('fs');
const path = require('path');
const metier = require('./lib/metier');
function boot({ onReady } = {}) {
  try {
    fs.writeFileSync(path.join(__dirname, 'startup.log'), '=== DÉMARRAGE ===\\n');
  } catch {}
  console.log('démarré', metier());
  setImmediate(() => onReady());
  if (process.env.TEST_HOLD_MS) setTimeout(() => {}, Number(process.env.TEST_HOLD_MS));
}
module.exports = { app: {}, boot };
`,
  );
  return {
    dir,
    cache: path.join(dir, 'tmp', 'compile-cache'),
    log: () => fs.readFileSync(path.join(dir, 'startup.log'), 'utf8'),
  };
}

function start(app, { env = {}, args = [] } = {}) {
  const childEnv = { ...process.env, ...env };
  for (const key of ['NODE_COMPILE_CACHE', 'NODE_DISABLE_COMPILE_CACHE']) {
    if (!(key in env)) delete childEnv[key];
  }
  const run = spawnSync(process.execPath, [...args, 'app.js'], {
    cwd: app.dir,
    env: childEnv,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /démarré 42/);
  return run;
}

function cacheFiles(app) {
  return fs
    .readdirSync(app.cache, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));
}

test('app.js : cache rempli au premier démarrage, relu au second', { skip }, () => {
  const app = makeApp('normal');
  start(app);
  assert.match(app.log(), /^modules chargés en \d+ ms$/m);
  assert.match(app.log(), /^cache de compilation: actif, 0 fichier\(s\) au départ/m);
  const filled = cacheFiles(app).length;
  assert.ok(filled >= 2, `fichiers : ${filled}`);
  start(app);
  assert.match(
    app.log(),
    new RegExp(`cache de compilation: actif, ${filled} fichier\\(s\\) au départ`),
  );
  // Un module modifié réécrit son fichier : rien ne s'accumule d'une version à l'autre.
  fs.writeFileSync(path.join(app.dir, 'lib', 'metier.js'), 'module.exports = () => 40 + 2;\n');
  start(app);
  assert.equal(cacheFiles(app).length, filled);
});

test(
  "app.js : une fois prêt, écrit le cache et retire l'ancienne version de Node",
  { skip },
  () => {
    const app = makeApp('pret');
    const old = path.join(app.cache, 'v20.0.0-x64-abcdef-0');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, '0a1b2c3d'), 'x');
    const restart = path.join(app.dir, 'tmp', 'restart.txt');
    fs.writeFileSync(restart, 'témoin');
    const before = fs.statSync(restart);
    // Reste en vie au-delà du délai d'écriture (3 s).
    start(app, { env: { TEST_HOLD_MS: '4000' } });
    assert.match(
      app.log(),
      /cache de compilation: écrit en \d+ ms, [1-9]\d* fichier\(s\), 1 ancien\(s\)/,
    );
    assert.equal(app.log().match(/écrit en/g).length, 1);
    assert.ok(!fs.existsSync(old));
    assert.equal(fs.readFileSync(restart, 'utf8'), 'témoin');
    assert.equal(fs.statSync(restart).mtimeMs, before.mtimeMs);
  },
);

test('app.js démarre sans cache quand il est impossible', { skip }, async (t) => {
  await t.test('un fichier à la place du dossier', () => {
    const app = makeApp('fichier');
    fs.mkdirSync(path.dirname(app.cache));
    fs.writeFileSync(app.cache, 'x');
    start(app);
    assert.match(app.log(), /cache de compilation: inactif \(Cannot create cache directory/);
    assert.equal(fs.readFileSync(app.cache, 'utf8'), 'x');
  });
  await t.test('API absente (Node ancien)', () => {
    const app = makeApp('api-absente');
    const preload = path.join(app.dir, 'preload.js');
    fs.writeFileSync(
      preload,
      "const m = require('node:module'); delete m.enableCompileCache; delete m.flushCompileCache;\n",
    );
    start(app, { args: ['-r', preload] });
    assert.match(app.log(), /cache de compilation: inactif \(absent de Node v/);
  });
  await t.test('API qui lève', () => {
    const app = makeApp('api-leve');
    const preload = path.join(app.dir, 'preload.js');
    fs.writeFileSync(
      preload,
      "require('node:module').enableCompileCache = () => { throw new Error('refus'); };\n",
    );
    start(app, { args: ['-r', preload] });
    assert.match(app.log(), /cache de compilation: inactif \(refus\)/);
  });
  await t.test('coupé par NODE_DISABLE_COMPILE_CACHE=1', () => {
    const app = makeApp('coupe');
    start(app, { env: { NODE_DISABLE_COMPILE_CACHE: '1' } });
    assert.match(app.log(), /cache de compilation: inactif \(Disabled by/);
    assert.ok(!fs.existsSync(app.cache));
  });
  await t.test('fichiers de cache abîmés', () => {
    const app = makeApp('abime');
    start(app);
    const files = cacheFiles(app);
    files.forEach((file, i) =>
      i % 2 ? fs.truncateSync(file, 10) : fs.writeFileSync(file, 'n’importe quoi'.repeat(50)),
    );
    start(app);
    assert.match(app.log(), /cache de compilation: actif/);
  });
  await t.test('lib/compileCache.js illisible', () => {
    const app = makeApp('module-illisible');
    fs.writeFileSync(path.join(app.dir, 'lib', 'compileCache.js'), 'ceci n’est pas du code');
    start(app);
    assert.match(app.log(), /cache de compilation: inactif \(lib\/compileCache\.js illisible\)/);
  });
  await t.test('startup.log non inscriptible', () => {
    const app = makeApp('journal');
    fs.mkdirSync(path.join(app.dir, 'startup.log'));
    start(app);
  });
});

test('nettoyage : borné au dossier du cache, liens non suivis, vidé au-delà de la borne', async () => {
  const dir = path.join(root, 'nettoyage', 'compile-cache');
  const current = path.join(dir, 'v22.0.0-x64-11111111-0');
  const outside = path.join(root, 'nettoyage', 'ailleurs');
  fs.mkdirSync(current, { recursive: true });
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'garde'), 'x');
  fs.symlinkSync(outside, path.join(dir, 'lien'));
  for (let i = 0; i < 25; i += 1) fs.mkdirSync(path.join(dir, `v20.${i}.0-x64-0-0`));
  for (let i = 0; i < 5; i += 1) fs.writeFileSync(path.join(current, `f${i}`), 'x');
  const cache = { active: true, dir, current };

  // Au plus vingt entrées par démarrage ; le reste au suivant.
  assert.deepEqual(await pruneCompileCache(cache), { files: 5, staleDirs: 20, emptied: false });
  assert.deepEqual(await pruneCompileCache(cache), { files: 5, staleDirs: 6, emptied: false });
  assert.deepEqual(fs.readdirSync(dir), [path.basename(current)]);
  assert.ok(fs.existsSync(path.join(outside, 'garde')));

  // Node écrit ailleurs (NODE_COMPILE_CACHE) : rien n'est touché.
  const elsewhere = { active: true, dir: outside, current };
  assert.deepEqual(await pruneCompileCache(elsewhere, { maxFiles: 1 }), {
    files: 0,
    staleDirs: 0,
    emptied: false,
  });
  // Le dossier du cache est lui-même un lien : rien n'est touché.
  const link = path.join(root, 'nettoyage', 'cache-lie');
  fs.symlinkSync(dir, link);
  const linked = { active: true, dir: link, current: path.join(link, path.basename(current)) };
  assert.equal((await pruneCompileCache(linked, { maxFiles: 1 })).emptied, false);
  assert.equal(fs.readdirSync(current).length, 5);

  assert.deepEqual(await pruneCompileCache(cache, { maxFiles: 4 }), {
    files: 5,
    staleDirs: 0,
    emptied: true,
  });
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('écriture : une seule fois, un échec est dit et ne se propage pas', async () => {
  const api = {
    calls: 0,
    flushCompileCache() {
      this.calls += 1;
      throw new Error('ENOSPC: no space left on device');
    },
  };
  const cache = { active: true, dir: path.join(root, 'x'), current: path.join(root, 'x', 'v') };
  // La minuterie d'écriture est `unref` : sans celle-ci, plus rien ne retiendrait le processus.
  let hold;
  const line = await new Promise((resolve, reject) => {
    hold = setTimeout(() => reject(new Error('aucune écriture')), 5000);
    assert.equal(scheduleCompileCacheFlush(cache, { api, delayMs: 1, onDone: resolve }), true);
    assert.equal(scheduleCompileCacheFlush(cache, { api, delayMs: 1, onDone: resolve }), false);
  });
  clearTimeout(hold);
  assert.match(line, /écriture ou nettoyage en échec \(ENOSPC/);
  assert.equal(api.calls, 1);
  // Cache inactif ou jamais chargé : rien à programmer, une ligne lisible quand même.
  assert.equal(scheduleCompileCacheFlush(null), false);
  assert.equal(scheduleCompileCacheFlush(enableCompileCache(root, { api: {} })), false);
  assert.match(describeCompileCache(null), /inactif \(non chargé\)/);
});

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

test('vrai app.js : base prête, le cache est écrit une fois', { skip }, async () => {
  await require('../database').initSchema();
  const port = await freePort();
  const logFile = path.join(ROOT, 'startup.log');
  fs.rmSync(logFile, { force: true });
  const env = { ...process.env, PORT: String(port) };
  delete env.NODE_COMPILE_CACHE;
  delete env.NODE_DISABLE_COMPILE_CACHE;
  const child = spawn(process.execPath, ['app.js'], { cwd: ROOT, env, stdio: 'ignore' });
  const exited = new Promise((resolve) => child.on('exit', resolve));
  try {
    const deadline = Date.now() + 60000;
    let log = '';
    while (!/écrit en|en échec|ERREUR/.test(log) && Date.now() < deadline) {
      assert.equal(child.exitCode, null, `arrêt inattendu :\n${log}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
      log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    }
    assert.match(log, /^modules chargés en \d+ ms$/m);
    assert.match(log, /^cache de compilation: actif/m);
    assert.match(log, /^initDatabase: OK/m);
    assert.match(log, /^cache de compilation: écrit en \d+ ms, \d{3,} fichier\(s\)/m);
  } finally {
    child.kill('SIGTERM');
    await exited;
  }
});
