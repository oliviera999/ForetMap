'use strict';

/**
 * Garde « pack mascotte » du cron de déploiement (scripts/auto-deploy-cron.sh) : une source
 * modifiée sans son miroir `lib/visit-pack/` arrête le déploiement avant le `git pull`.
 *
 * La garde compare des **chemins** : une source déplacée la rend muette, sans erreur. C'est ce
 * qui serait arrivé en rangeant `visitMascotState.js` dans `src/shared/mascot/` (audit shared,
 * R13). Le premier test échoue donc dès qu'un chemin surveillé ne mène plus à une source du
 * miroir ; les suivants exécutent réellement le script dans un bac à sable.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { files: MIRROR_FILES } = require('../scripts/sync-visit-pack-server-lib');
const {
  ROOT,
  BASH,
  startFakeServer,
  makeSandbox,
  pushRemoteCommit,
  runCron,
} = require('./helpers/deployCronSandbox');

const skip = !BASH || process.platform === 'win32';

const OLD_SOURCE = 'src/utils/visitMascotState.js';
const SOURCE = 'src/shared/mascot/visitMascotState.js';
const MIRROR = 'lib/visit-pack/visitMascotState.js';
const BLOCKED = /Déploiement bloqué: src\/shared\/mascot\/visitMascotState\.js modifié sans/;

/** Contenu assez long pour que git reconnaisse un déplacement. */
const moduleText = (label) =>
  Array.from({ length: 40 }, (_, i) => `export const ligne${i} = '${label}';\n`).join('');

/** Bac à sable déjà déployé avec `initial`, prêt à recevoir un nouveau commit. */
async function withDeployed(initial, fn) {
  const sandbox = makeSandbox();
  const server = await startFakeServer({ frontend: 'dist' });
  try {
    pushRemoteCommit(sandbox, {
      'scripts/post-deploy-check.js': 'process.exit(0);\n',
      ...initial,
    });
    sandbox.git('pull', '--quiet', '--ff-only', 'origin', sandbox.branch);
    const head = () => sandbox.git('rev-parse', 'HEAD').trim();
    const deploy = () =>
      runCron(sandbox, server.baseUrl, {
        DEPLOY_QUIET_SECONDS: '0',
        DEPLOY_READY_TIMEOUT_SECONDS: '0',
        DEPLOY_RECHECK_DELAY_SECONDS: '0',
        DEPLOY_GL_TENIR_SYNC: '0',
      });
    await fn({ sandbox, head, deploy });
  } finally {
    await server.close();
    fs.rmSync(sandbox.root, { recursive: true, force: true });
  }
}

test('garde pack mascotte : chaque chemin surveillé est une source existante du miroir', () => {
  const script = fs.readFileSync(path.join(ROOT, 'scripts', 'auto-deploy-cron.sh'), 'utf8');
  const watched = [...script.matchAll(/grep -Eq '\(\^\|\/\)(src\/[^']+?)\$'/g)].map((m) =>
    m[1].replaceAll('\\.', '.'),
  );
  assert.deepEqual(watched.sort(), [SOURCE, 'src/utils/mascotPack.js'].sort());
  const mirrorOf = new Map(MIRROR_FILES);
  for (const source of watched) {
    assert.ok(fs.existsSync(path.join(ROOT, source)), `${source} surveillé mais absent`);
    assert.ok(mirrorOf.has(source), `${source} surveillé mais pas copié dans lib/visit-pack/`);
    const mirror = `lib/visit-pack/${mirrorOf.get(source)}`.replaceAll('.', '\\.');
    assert.ok(script.includes(`grep -Eq '^${mirror}$'`), `miroir de ${source} non contrôlé`);
  }
});

test(
  'source modifiée sans son miroir : bloqué avant le pull ; avec : déployé',
  { skip },
  async () => {
    const initial = { [SOURCE]: moduleText('v1'), [MIRROR]: moduleText('v1') };
    await withDeployed(initial, async ({ sandbox, head, deploy }) => {
      const before = head();
      pushRemoteCommit(sandbox, { [SOURCE]: moduleText('v2') });
      const blocked = await deploy();
      assert.equal(blocked.code, 1, blocked.out);
      assert.match(blocked.out, BLOCKED);
      assert.equal(head(), before, 'sources inchangées');

      const fixed = pushRemoteCommit(sandbox, { [MIRROR]: moduleText('v2') });
      const run = await deploy();
      assert.equal(run.code, 0, run.out);
      assert.doesNotMatch(run.out, /Déploiement bloqué/);
      assert.equal(head(), fixed);
    });
  },
);

// Le jour où le déplacement arrive en production, `git diff --name-only` donne le seul nouveau
// chemin (déplacement reconnu) ou les deux (`diff.renames=false`, git ancien) : la garde voit
// la source dans les deux cas.
for (const renames of ['true', 'false']) {
  test(
    `premier déploiement après le déplacement (diff.renames=${renames}) : la garde déclenche`,
    { skip },
    async () => {
      const initial = { [OLD_SOURCE]: moduleText('v1'), [MIRROR]: moduleText('v1') };
      await withDeployed(initial, async ({ sandbox, head, deploy }) => {
        sandbox.git('config', 'diff.renames', renames);
        const before = head();
        pushRemoteCommit(sandbox, { [OLD_SOURCE]: null, [SOURCE]: moduleText('v1') });
        sandbox.git('fetch', '--quiet', 'origin');
        assert.equal(
          sandbox.git('diff', '--name-only', 'HEAD', `origin/${sandbox.branch}`),
          renames === 'true' ? `${SOURCE}\n` : `${SOURCE}\n${OLD_SOURCE}\n`,
        );
        const blocked = await deploy();
        assert.equal(blocked.code, 1, blocked.out);
        assert.match(blocked.out, BLOCKED);
        assert.equal(head(), before);

        // Le bandeau du miroir nomme la source : le vrai lot apporte donc aussi le miroir.
        const moved = pushRemoteCommit(sandbox, {
          [MIRROR]: `/* Source : ${SOURCE} */\n${moduleText('v1')}`,
        });
        const run = await deploy();
        assert.equal(run.code, 0, run.out);
        assert.equal(head(), moved);
      });
    },
  );
}
