'use strict';

/**
 * Cron de déploiement (scripts/auto-deploy-cron.sh) : keepalive et journal qui tourne.
 * Le script est **réellement exécuté** dans le bac à sable de `tests/helpers/deployCronSandbox.js`
 * (dépôt jetable à jour, aucun commit à déployer), avec un faux `curl` en tête du PATH qui note
 * chacun de ses appels.
 *
 *  - keepalive : un appel à `/api/health` à 10 h, aucun à 23 h, aucun avec
 *    `AUTO_DEPLOY_KEEPALIVE=0`. L'heure est celle d'APP_TIMEZONE : le test choisit un fuseau
 *    `Etc/GMT±N` dans lequel il est 10 h (ou 23 h) au moment du passage ;
 *  - journal (AUTO_DEPLOY_LOG) : au-delà de 5 Mo, ramené à ses 2 000 dernières lignes **dans le
 *    même fichier** (même inode : la crontab l'a ouvert en ajout) ;
 *  - « Aucune mise à jour » : une fois par heure au plus quand le journal existe.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BASH, startFakeServer, makeSandbox, runCron } = require('./helpers/deployCronSandbox');
const { bashPath } = require('./helpers/resolveBash');

const skip = !BASH || process.platform === 'win32';

/** Fuseau `Etc/GMT±N` dans lequel il est `hour` heures maintenant (signe inversé par POSIX). */
function zoneWhereItIs(hour) {
  let offset = (((hour - new Date().getUTCHours()) % 24) + 24) % 24;
  if (offset > 14) offset -= 24;
  if (offset === 0) return 'Etc/GMT';
  return offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
}

/** Évite de lancer un passage dans les toutes dernières secondes d'une heure. */
async function awayFromHourBoundary() {
  const now = new Date();
  if (now.getUTCMinutes() === 59 && now.getUTCSeconds() >= 55) {
    await new Promise((resolve) => setTimeout(resolve, 6000));
  }
}

/** Faux `curl` : note ses arguments dans `curl.log` et réussit. */
function fakeCurl(sandbox) {
  const bin = path.join(sandbox.root, 'fake-bin');
  const logFile = path.join(sandbox.root, 'curl.log');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/sh\necho "$*" >> "${logFile}"\nexit 0\n`, {
    mode: 0o755,
  });
  return {
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    calls: () =>
      fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean) : [],
  };
}

async function withSandbox(fn) {
  const sandbox = makeSandbox();
  // Sans `dist/index.vite.html`, le passage n'interroge pas `/api/health` pour le front : le
  // keepalive est alors le seul appel de `curl`.
  fs.rmSync(path.join(sandbox.app, 'dist'), { recursive: true, force: true });
  const server = await startFakeServer({ frontend: 'dist' });
  try {
    await fn(sandbox, server);
  } finally {
    await server.close();
    fs.rmSync(sandbox.root, { recursive: true, force: true });
  }
}

test(
  'keepalive : un appel à /api/health à 10 h, avant la recherche de mise à jour',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const curl = fakeCurl(sandbox);
      await awayFromHourBoundary();
      const run = await runCron(sandbox, server.baseUrl, {
        PATH: curl.PATH,
        AUTO_DEPLOY_KEEPALIVE: '1',
        APP_TIMEZONE: zoneWhereItIs(10),
      });
      assert.equal(run.code, 0, run.out);
      const calls = curl.calls();
      assert.equal(calls.length, 1, calls.join('\n'));
      assert.match(calls[0], /-fsS --max-time 20 /);
      assert.ok(calls[0].endsWith(`${server.baseUrl}/api/health`), calls[0]);
      assert.match(run.out, /Aucune mise à jour/);
    });
  },
);

test('keepalive : aucun appel à 23 h', { skip }, async () => {
  await withSandbox(async (sandbox, server) => {
    const curl = fakeCurl(sandbox);
    await awayFromHourBoundary();
    const run = await runCron(sandbox, server.baseUrl, {
      PATH: curl.PATH,
      AUTO_DEPLOY_KEEPALIVE: '1',
      APP_TIMEZONE: zoneWhereItIs(23),
    });
    assert.equal(run.code, 0, run.out);
    assert.deepEqual(curl.calls(), []);
  });
});

test('keepalive : coupé par AUTO_DEPLOY_KEEPALIVE=0, même à 10 h', { skip }, async () => {
  await withSandbox(async (sandbox, server) => {
    const curl = fakeCurl(sandbox);
    await awayFromHourBoundary();
    const run = await runCron(sandbox, server.baseUrl, {
      PATH: curl.PATH,
      AUTO_DEPLOY_KEEPALIVE: '0',
      APP_TIMEZONE: zoneWhereItIs(10),
    });
    assert.equal(run.code, 0, run.out);
    assert.deepEqual(curl.calls(), []);
  });
});

test(
  'journal de 6 Mo : retombe sous 1 Mo, mêmes dernières lignes, même inode',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const logFile = path.join(sandbox.root, 'logs', 'foretmap-auto-deploy.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      const line = (i) =>
        `[2026-12-08 07:00:00] Aucune mise à jour (HEAD=${String(i).padStart(40, '0')}).\n`;
      const fd = fs.openSync(logFile, 'w');
      let i = 0;
      while (fs.fstatSync(fd).size < 6 * 1024 * 1024) {
        fs.writeSync(fd, Array.from({ length: 1000 }, () => line(i++)).join(''));
      }
      fs.closeSync(fd);
      const before = fs.statSync(logFile);
      assert.ok(before.size > 6 * 1024 * 1024);

      const run = await runCron(sandbox, server.baseUrl, { AUTO_DEPLOY_LOG: bashPath(logFile) });
      assert.equal(run.code, 0, run.out);
      const after = fs.statSync(logFile);
      assert.equal(after.ino, before.ino, 'le journal doit garder son inode');
      assert.ok(after.size < 1024 * 1024, `taille après : ${after.size}`);
      const lines = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
      assert.equal(lines.length, 2000);
      assert.equal(`${lines.at(-1)}\n`, line(i - 1));
      // Aucun fichier temporaire laissé à côté du journal.
      assert.deepEqual(
        fs
          .readdirSync(path.dirname(logFile))
          .filter((f) => f.startsWith('foretmap-auto-deploy.log.')),
        [],
      );

      // Sous 5 Mo : le journal n'est plus touché.
      fs.appendFileSync(logFile, 'ligne ajoutée\n');
      const kept = fs.readFileSync(logFile, 'utf8');
      const again = await runCron(sandbox, server.baseUrl, { AUTO_DEPLOY_LOG: bashPath(logFile) });
      assert.equal(again.code, 0, again.out);
      assert.equal(fs.readFileSync(logFile, 'utf8'), kept);
    });
  },
);

test(
  '« Aucune mise à jour » : une fois par heure quand le journal existe, à chaque passage sinon',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const logFile = path.join(sandbox.root, 'logs', 'foretmap-auto-deploy.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, '');
      const env = { AUTO_DEPLOY_LOG: bashPath(logFile) };

      const first = await runCron(sandbox, server.baseUrl, env);
      assert.equal(first.code, 0, first.out);
      assert.match(first.out, /Aucune mise à jour/);
      const stamp = path.join(path.dirname(logFile), '.foretmap-auto-deploy.no-update.stamp');
      assert.ok(fs.existsSync(stamp), 'repère posé à côté du journal');

      const second = await runCron(sandbox, server.baseUrl, env);
      assert.equal(second.code, 0, second.out);
      assert.doesNotMatch(second.out, /Aucune mise à jour/);
      // Le reste du passage s'écrit comme avant.
      assert.match(second.out, /Fetch de origin\//);

      // Repère vieux de plus d'une heure : la ligne revient.
      const old = new Date(Date.now() - 61 * 60 * 1000);
      fs.utimesSync(stamp, old, old);
      const third = await runCron(sandbox, server.baseUrl, env);
      assert.match(third.out, /Aucune mise à jour/);

      // Journal absent : comportement d'avant, la ligne à chaque passage.
      const absent = { AUTO_DEPLOY_LOG: bashPath(path.join(sandbox.root, 'nulle-part.log')) };
      for (let k = 0; k < 2; k += 1) {
        const run = await runCron(sandbox, server.baseUrl, absent);
        assert.match(run.out, /Aucune mise à jour/);
      }
    });
  },
);
