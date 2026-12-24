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
 *  - appels répétés jusqu'au passage suivant (`AUTO_DEPLOY_KEEPALIVE_INTERVAL`, 15 s par défaut) :
 *    après la recherche de mise à jour, verrou rendu, sans jamais toucher au verrou d'un autre
 *    passage. Les tests raccourcissent l'intervalle et la durée (`FAST_LOOP`) ;
 *  - journal (AUTO_DEPLOY_LOG) : au-delà de 5 Mo, ramené à ses 2 000 dernières lignes **dans le
 *    même fichier** (même inode : la crontab l'a ouvert en ajout) ;
 *  - « Aucune mise à jour » : une fois par heure au plus quand le journal existe ;
 *  - catalogues « Tenir à deux » (chantier G&L « finitions », DEC-123) : à chaque déploiement
 *    d'un nouveau commit, `scripts/gl-tenir-sync.js` (ici un faux, qui note son passage) est
 *    lancé une fois, après `db:migrate` et avant le redémarrage ; `DEPLOY_GL_TENIR_SYNC=0` le
 *    saute ; un passage sans nouveau commit ne le lance pas ; son échec alerte sans rollback ;
 *    un catalogue synchronisé sur un déploiement « sans impact processus » demande le
 *    redémarrage.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  BASH,
  startFakeServer,
  makeSandbox,
  pushRemoteCommit,
  runCron,
} = require('./helpers/deployCronSandbox');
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

/**
 * Faux `curl` : note ses arguments dans `curl.log` et réussit. `onSecondCall` : commandes shell
 * exécutées au deuxième appel, le premier de la boucle.
 */
function fakeCurl(sandbox, { onSecondCall = ':' } = {}) {
  const bin = path.join(sandbox.root, 'fake-bin');
  const logFile = path.join(sandbox.root, 'curl.log');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(
    path.join(bin, 'curl'),
    `#!/bin/sh
if [ -d "${sandbox.root}/lock" ]; then echo pris; else echo libre; fi >> "${sandbox.root}/lock.log"
echo "$*" >> "${logFile}"
if [ "$(wc -l < "${logFile}")" -eq 2 ]; then ${onSecondCall}; fi
exit 0
`,
    { mode: 0o755 },
  );
  return {
    /** Verrou pris ou libre au moment de chaque appel. */
    locks: () => fs.readFileSync(path.join(sandbox.root, 'lock.log'), 'utf8').trim().split('\n'),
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
  'keepalive : intervalle 0, un seul appel à /api/health à 10 h, avant la recherche de mise à jour',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const curl = fakeCurl(sandbox);
      await awayFromHourBoundary();
      const run = await runCron(sandbox, server.baseUrl, {
        PATH: curl.PATH,
        AUTO_DEPLOY_KEEPALIVE: '1',
        AUTO_DEPLOY_KEEPALIVE_INTERVAL: '0',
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

/** Boucle raccourcie : un appel par seconde, 6 s de passage au plus. */
const FAST_LOOP = {
  AUTO_DEPLOY_KEEPALIVE: '1',
  AUTO_DEPLOY_KEEPALIVE_INTERVAL: '1',
  AUTO_DEPLOY_KEEPALIVE_MIN_INTERVAL: '1',
  AUTO_DEPLOY_KEEPALIVE_MAX_SECONDS: '6',
};

test(
  'keepalive répété : plusieurs appels à 10 h, verrou rendu, rien de plus au journal',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const curl = fakeCurl(sandbox);
      await awayFromHourBoundary();
      const startedAt = Date.now();
      const run = await runCron(sandbox, server.baseUrl, {
        ...FAST_LOOP,
        PATH: curl.PATH,
        APP_TIMEZONE: zoneWhereItIs(10),
      });
      const elapsedMs = Date.now() - startedAt;
      assert.equal(run.code, 0, run.out);
      const calls = curl.calls();
      assert.ok(calls.length >= 3 && calls.length <= 6, calls.join('\n'));
      for (const call of calls) assert.ok(call.endsWith(`${server.baseUrl}/api/health`), call);
      // Le délai de `curl` tient dans ce qu'il reste du passage.
      for (const call of calls.slice(1)) {
        const maxTime = Number(/--max-time (\d+) /.exec(call)[1]);
        assert.ok(maxTime >= 1 && maxTime <= 5, call);
      }
      assert.ok(elapsedMs < 10000, `durée du passage : ${elapsedMs} ms`);
      // Premier appel sous verrou, avant la recherche de mise à jour ; les suivants sans.
      assert.deepEqual(curl.locks(), ['pris', ...calls.slice(1).map(() => 'libre')]);
      assert.ok(!fs.existsSync(path.join(sandbox.root, 'lock')));
      assert.match(run.out.trim().split('\n').at(-1), /Aucune mise à jour/);
    });
  },
);

test(
  'keepalive répété : le verrou pris par un autre passage arrête la boucle et reste en place',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const lock = path.join(sandbox.root, 'lock');
      const curl = fakeCurl(sandbox, { onSecondCall: `mkdir "${lock}"` });
      await awayFromHourBoundary();
      const run = await runCron(sandbox, server.baseUrl, {
        ...FAST_LOOP,
        PATH: curl.PATH,
        APP_TIMEZONE: zoneWhereItIs(10),
      });
      assert.equal(run.code, 0, run.out);
      assert.equal(curl.calls().length, 2, curl.calls().join('\n'));
      assert.ok(fs.existsSync(lock), "verrou de l'autre passage supprimé");
    });
  },
);

test(
  "keepalive répété : interrompu par un signal, il laisse le verrou d'un autre passage",
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const lock = path.join(sandbox.root, 'lock');
      const curl = fakeCurl(sandbox, { onSecondCall: `mkdir "${lock}"; kill -TERM "$PPID"` });
      await awayFromHourBoundary();
      const run = await runCron(sandbox, server.baseUrl, {
        ...FAST_LOOP,
        PATH: curl.PATH,
        APP_TIMEZONE: zoneWhereItIs(10),
      });
      assert.notEqual(run.code, 0, 'le passage doit avoir été interrompu');
      assert.equal(curl.calls().length, 2, curl.calls().join('\n'));
      assert.ok(fs.existsSync(lock), "verrou de l'autre passage supprimé");
    });
  },
);

test(
  'keepalive répété : 15 s par défaut ou si la valeur est invalide, jamais moins de 5 s',
  { skip },
  async () => {
    await withSandbox(async (sandbox, server) => {
      const curl = fakeCurl(sandbox);
      // Faux `sleep` : note l'attente demandée et échoue aussitôt. La boucle doit alors s'arrêter,
      // pas tourner à vide.
      const sleepLog = path.join(sandbox.root, 'sleep.log');
      fs.writeFileSync(
        path.join(sandbox.root, 'fake-bin', 'sleep'),
        `#!/bin/sh\necho "$1" >> "${sleepLog}"\nexit 1\n`,
        { mode: 0o755 },
      );
      await awayFromHourBoundary();
      const cases = [
        [undefined, '15'],
        ['', '15'],
        ['abc', '15'],
        ['-3', '15'],
        ['1.5', '15'],
        ['99999999999999999999', '15'],
        ['3', '5'],
        ['08', '8'],
        ['30', '30'],
      ];
      for (const [value, expected] of cases) {
        fs.rmSync(sleepLog, { force: true });
        const run = await runCron(sandbox, server.baseUrl, {
          PATH: curl.PATH,
          AUTO_DEPLOY_KEEPALIVE: '1',
          ...(value === undefined ? {} : { AUTO_DEPLOY_KEEPALIVE_INTERVAL: value }),
          APP_TIMEZONE: zoneWhereItIs(10),
        });
        assert.equal(run.code, 0, run.out);
        assert.equal(fs.readFileSync(sleepLog, 'utf8'), `${expected}\n`, `valeur : ${value}`);
      }
    });
  },
);

test('keepalive répété : pas de boucle quand un commit attend', { skip }, async () => {
  await withSandbox(async (sandbox, server) => {
    const curl = fakeCurl(sandbox);
    pushRemoteCommit(sandbox, { 'server.js': '// v2\n' });
    await awayFromHourBoundary();
    const run = await runCron(sandbox, server.baseUrl, {
      ...FAST_LOOP,
      PATH: curl.PATH,
      DEPLOY_QUIET_SECONDS: '180',
      APP_TIMEZONE: zoneWhereItIs(10),
    });
    assert.equal(run.code, 0, run.out);
    assert.match(run.out, /Accalmie non atteinte/);
    assert.equal(curl.calls().length, 1, curl.calls().join('\n'));
  });
});

test('keepalive : aucun appel à 23 h', { skip }, async () => {
  await withSandbox(async (sandbox, server) => {
    const curl = fakeCurl(sandbox);
    await awayFromHourBoundary();
    const run = await runCron(sandbox, server.baseUrl, {
      ...FAST_LOOP,
      PATH: curl.PATH,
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
      ...FAST_LOOP,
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

// --- Catalogues « Tenir à deux » (DEC-123) -------------------------------------------------

/**
 * Bac à sable de déploiement : faux `gl-tenir-sync.js`, faux `post-deploy-check.js` (réussit) et
 * `package.json` dont `db:migrate` note son passage — tous non suivis par git. La trace
 * (`trace.log`) dit l'ordre : `migrate`, puis `sync restart=<absent|present>` (le repère
 * `tmp/restart.txt`, que le cron pose pour redémarrer sans DEPLOY_SECRET, n'existe pas encore
 * quand la synchronisation passe avant le redémarrage).
 */
function fakeDeployScripts(sandbox) {
  const trace = path.join(sandbox.root, 'trace.log');
  const restartFile = path.join(sandbox.app, 'tmp', 'restart.txt');
  fs.writeFileSync(
    path.join(sandbox.app, 'scripts', 'gl-tenir-sync.js'),
    `const fs = require('fs');
const etat = fs.existsSync(${JSON.stringify(restartFile)}) ? 'present' : 'absent';
fs.appendFileSync(${JSON.stringify(trace)}, 'sync restart=' + etat + '\\n');
const mode = process.env.TEST_SYNC_MODE || 'rien';
if (mode === 'echec') {
  console.error('[gl:tenir:sync] ÉCHEC : base injoignable ou illisible (ECONNREFUSED).');
  process.exit(1);
}
if (mode === 'touche') {
  console.log('[gl:tenir:sync] fichier=reglages-defaut status=synchronise upserted=1 desactives=0 errorsTotal=0');
} else if (mode === 'erreur') {
  console.log('[gl:tenir:sync] fichier=olu-lignes status=erreur upserted=0 desactives=0 errorsTotal=1 — illisible');
} else {
  console.log('[gl:tenir:sync] Catalogues : rien à synchroniser.');
}
`,
  );
  fs.writeFileSync(path.join(sandbox.app, 'scripts', 'post-deploy-check.js'), 'process.exit(0);\n');
  fs.writeFileSync(
    path.join(sandbox.app, 'package.json'),
    JSON.stringify({
      name: 'bac-a-sable',
      private: true,
      scripts: {
        'db:migrate': `node -e "require('fs').appendFileSync(${JSON.stringify(trace).replace(/"/g, '\\"')}, 'migrate\\n')"`,
      },
    }),
  );
  return {
    restartFile,
    trace: () =>
      fs.existsSync(trace) ? fs.readFileSync(trace, 'utf8').split('\n').filter(Boolean) : [],
  };
}

async function withDeploySandbox(fn) {
  const sandbox = makeSandbox();
  const server = await startFakeServer({ frontend: 'dist' });
  try {
    const prevSha = sandbox.git('rev-parse', 'HEAD').trim();
    await fn({ sandbox, server, prevSha, fakes: fakeDeployScripts(sandbox) });
  } finally {
    await server.close();
    fs.rmSync(sandbox.root, { recursive: true, force: true });
  }
}

const DEPLOY_FAST = {
  DEPLOY_QUIET_SECONDS: '0',
  DEPLOY_READY_TIMEOUT_SECONDS: '0',
  DEPLOY_RECHECK_DELAY_SECONDS: '0',
};

test(
  'catalogues : synchronisés une fois, après la migration et avant le redémarrage',
  { skip },
  async () => {
    await withDeploySandbox(async ({ sandbox, server, fakes }) => {
      const remoteSha = pushRemoteCommit(sandbox, {
        'server.js': '// nouvelle version\n',
        'migrations/999_essai.sql': 'SELECT 1;\n',
      });
      const run = await runCron(sandbox, server.baseUrl, {
        ...DEPLOY_FAST,
        DEPLOY_AUTO_MIGRATE: '1',
        TEST_SYNC_MODE: 'touche',
      });
      assert.equal(run.code, 0, run.out);
      assert.deepEqual(fakes.trace(), ['migrate', 'sync restart=absent']);
      assert.ok(fs.existsSync(fakes.restartFile), 'redémarrage fait après la synchronisation');
      assert.match(run.out, /Synchronisation des catalogues « Tenir à deux »/);
      assert.match(run.out, /fichier=reglages-defaut status=synchronise/);
      assert.match(run.out, /Déploiement terminé avec succès/);
      assert.equal(sandbox.git('rev-parse', 'HEAD').trim(), remoteSha);
      assert.doesNotMatch(run.alerts, /catalogues|Catalogues|Rollback/);
    });
  },
);

test(
  'catalogues : lancés aussi sans migration ; DEPLOY_GL_TENIR_SYNC=0 les saute',
  { skip },
  async () => {
    await withDeploySandbox(async ({ sandbox, server, fakes }) => {
      pushRemoteCommit(sandbox, { 'server.js': '// v2\n' });
      const run = await runCron(sandbox, server.baseUrl, DEPLOY_FAST);
      assert.equal(run.code, 0, run.out);
      assert.deepEqual(fakes.trace(), ['sync restart=absent']);
    });
    await withDeploySandbox(async ({ sandbox, server, fakes }) => {
      pushRemoteCommit(sandbox, { 'server.js': '// v2\n' });
      const run = await runCron(sandbox, server.baseUrl, {
        ...DEPLOY_FAST,
        DEPLOY_GL_TENIR_SYNC: '0',
      });
      assert.equal(run.code, 0, run.out);
      assert.deepEqual(fakes.trace(), []);
      assert.doesNotMatch(run.out, /Synchronisation des catalogues/);
      assert.match(run.out, /Déploiement terminé avec succès/);
    });
  },
);

test('catalogues : un passage sans nouveau commit ne les lance pas', { skip }, async () => {
  await withDeploySandbox(async ({ sandbox, server, fakes }) => {
    const run = await runCron(sandbox, server.baseUrl, {
      ...DEPLOY_FAST,
      TEST_SYNC_MODE: 'touche',
    });
    assert.equal(run.code, 0, run.out);
    assert.match(run.out, /Aucune mise à jour/);
    assert.deepEqual(fakes.trace(), []);
  });
});

test('catalogues : un échec du script alerte, sans rollback', { skip }, async () => {
  await withDeploySandbox(async ({ sandbox, server, fakes }) => {
    const remoteSha = pushRemoteCommit(sandbox, { 'server.js': '// v2\n' });
    const run = await runCron(sandbox, server.baseUrl, { ...DEPLOY_FAST, TEST_SYNC_MODE: 'echec' });
    assert.equal(run.code, 0, run.out);
    assert.deepEqual(fakes.trace(), ['sync restart=absent']);
    assert.match(run.out, /Synchronisation des catalogues en échec \(code 1\)/);
    assert.match(run.out, /Déploiement terminé avec succès/);
    assert.doesNotMatch(run.out, /ROLLBACK/);
    assert.equal(sandbox.git('rev-parse', 'HEAD').trim(), remoteSha);
    assert.match(run.alerts, /Synchronisation catalogues ÉCHEC/);
    assert.ok(fs.existsSync(fakes.restartFile), 'le redémarrage prévu a lieu quand même');
  });
});

test(
  'catalogues : un fichier en erreur est dit et alerté, le déploiement continue',
  { skip },
  async () => {
    await withDeploySandbox(async ({ sandbox, server }) => {
      pushRemoteCommit(sandbox, { 'server.js': '// v2\n' });
      const run = await runCron(sandbox, server.baseUrl, {
        ...DEPLOY_FAST,
        TEST_SYNC_MODE: 'erreur',
      });
      assert.equal(run.code, 0, run.out);
      assert.match(run.out, /fichier=olu-lignes status=erreur/);
      assert.match(run.alerts, /Catalogues en erreur.*fichier=olu-lignes status=erreur/);
      assert.match(run.out, /Déploiement terminé avec succès/);
    });
  },
);

test(
  'catalogues : déploiement sans impact processus — un fichier synchronisé demande le redémarrage, rien à synchroniser non',
  { skip },
  async () => {
    await withDeploySandbox(async ({ sandbox, server, fakes }) => {
      pushRemoteCommit(sandbox, { 'README.md': '# doc\n' });
      const run = await runCron(sandbox, server.baseUrl, {
        ...DEPLOY_FAST,
        TEST_SYNC_MODE: 'touche',
      });
      assert.equal(run.code, 0, run.out);
      assert.match(run.out, /Redémarrage différé/);
      assert.match(run.out, /Catalogue\(s\) synchronisé\(s\) : redémarrage demandé/);
      assert.ok(fs.existsSync(fakes.restartFile), 'redémarrage par tmp/restart.txt');
    });
    await withDeploySandbox(async ({ sandbox, server, fakes }) => {
      pushRemoteCommit(sandbox, { 'README.md': '# doc\n' });
      const run = await runCron(sandbox, server.baseUrl, {
        ...DEPLOY_FAST,
        TEST_SYNC_MODE: 'rien',
      });
      assert.equal(run.code, 0, run.out);
      assert.deepEqual(fakes.trace(), ['sync restart=absent']);
      assert.match(run.out, /Aucun redémarrage applicatif/);
      assert.ok(!fs.existsSync(fakes.restartFile), 'aucun redémarrage');
    });
  },
);
