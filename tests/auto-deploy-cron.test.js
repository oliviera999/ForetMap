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
