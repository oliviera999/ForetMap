'use strict';

/**
 * Vérification après redémarrage par le cron de déploiement (scripts/auto-deploy-cron.sh,
 * `wait_for_app_ready` et `post_deploy_verified`). Le script est **réellement exécuté** dans le
 * bac à sable de `tests/helpers/deployCronSandbox.js`, avec un faux `post-deploy-check.js` qui
 * échoue ses N premiers appels.
 *
 * Incident du 09/12/2026 : le démarrage à froid qui suit `POST /api/admin/restart` a duré 11 s ;
 * la première sonde de `post-deploy-check` (délai 10 s) a échoué, le cron est revenu sur la
 * version précédente puis l'a redéployée deux minutes plus tard — trois redémarrages par
 * déploiement, et l'ancienne version servie entre deux.
 *  - le cron attend que `/api/ready` réponde 200 avant de vérifier ;
 *  - une vérification en échec est rejouée une fois avant le rollback ;
 *  - deux échecs de suite : rollback, comme avant.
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

const skip = !BASH;

const FAST = {
  DEPLOY_SECRET: 'bon',
  DEPLOY_QUIET_SECONDS: '0',
  DEPLOY_READY_POLL_SECONDS: '0',
  DEPLOY_RECHECK_DELAY_SECONDS: '0',
};

/** Faux `post-deploy-check.js` (non suivi par git) : échoue ses `failures` premiers appels. */
function fakePostDeployCheck(sandbox, failures) {
  const counter = path.join(sandbox.root, 'post-check.count');
  fs.writeFileSync(
    path.join(sandbox.app, 'scripts', 'post-deploy-check.js'),
    `const fs = require('fs');
const f = ${JSON.stringify(counter)};
const n = (fs.existsSync(f) ? Number(fs.readFileSync(f, 'utf8')) : 0) + 1;
fs.writeFileSync(f, String(n));
console.log('[faux post-deploy-check] appel ' + n);
process.exit(n <= ${failures} ? 1 : 0);
`,
  );
  return () => (fs.existsSync(counter) ? Number(fs.readFileSync(counter, 'utf8')) : 0);
}

async function withDeploy({ readyFailures = 0, checkFailures = 0 }, fn) {
  const sandbox = makeSandbox();
  const server = await startFakeServer({ frontend: 'dist', restartStatus: 200, readyFailures });
  try {
    const prevSha = sandbox.git('rev-parse', 'HEAD').trim();
    const remoteSha = pushRemoteCommit(sandbox, { 'server.js': '// nouvelle version\n' });
    const checkCalls = fakePostDeployCheck(sandbox, checkFailures);
    const run = await runCron(sandbox, server.baseUrl, FAST);
    const head = sandbox.git('rev-parse', 'HEAD').trim();
    const restarts = server.hits.filter((h) => h === 'POST /api/admin/restart').length;
    await fn({ run, head, prevSha, remoteSha, restarts, checkCalls: checkCalls(), server });
  } finally {
    await server.close();
    fs.rmSync(sandbox.root, { recursive: true, force: true });
  }
}

test(
  'démarrage à froid : attente de /api/ready, puis un seul redémarrage, pas de rollback',
  { skip },
  async () => {
    await withDeploy(
      { readyFailures: 3 },
      async ({ run, head, remoteSha, restarts, checkCalls, server }) => {
        assert.equal(run.code, 0, run.out);
        assert.match(run.out, /Application prête \(GET \/api\/ready\)/);
        assert.match(run.out, /Déploiement terminé avec succès/);
        assert.doesNotMatch(run.out, /ROLLBACK/);
        assert.equal(head, remoteSha);
        assert.equal(restarts, 1);
        assert.equal(checkCalls, 1);
        // La vérification ne part qu'après la réponse 200 de /api/ready.
        const readyHits = server.hits.filter((h) => h === 'GET /api/ready').length;
        assert.equal(readyHits, 4);
      },
    );
  },
);

test(
  'vérification en échec une fois : rejouée, pas de rollback ni de second redémarrage',
  { skip },
  async () => {
    await withDeploy(
      { checkFailures: 1 },
      async ({ run, head, remoteSha, restarts, checkCalls }) => {
        assert.equal(run.code, 0, run.out);
        assert.match(run.out, /nouvelle vérification dans 0 s avant de conclure/);
        assert.match(run.out, /Déploiement terminé avec succès/);
        assert.doesNotMatch(run.out, /ROLLBACK/);
        assert.equal(head, remoteSha);
        assert.equal(restarts, 1);
        assert.equal(checkCalls, 2);
        assert.doesNotMatch(run.alerts, /Post-deploy-check ÉCHEC|Rollback/);
      },
    );
  },
);

test('vérification en échec deux fois : rollback, comme avant', { skip }, async () => {
  await withDeploy({ checkFailures: 2 }, async ({ run, head, prevSha, restarts, checkCalls }) => {
    assert.equal(run.code, 1, run.out);
    assert.match(run.out, /ROLLBACK vers/);
    assert.match(run.out, /Rollback OK/);
    assert.equal(head, prevSha);
    assert.equal(restarts, 2);
    assert.equal(checkCalls, 3);
    assert.match(run.alerts, /Post-deploy-check ÉCHEC/);
    assert.match(run.alerts, /Rollback réussi/);
  });
});
