'use strict';

/**
 * `scripts/gl-tenir-sync.js` (chantier G&L « finitions », lot deploie-1, DEC-123) : le script
 * que le cron de déploiement lance après chaque déploiement.
 *  - une ligne par fichier touché, ou « Catalogues : rien à synchroniser » ;
 *  - `GL_TENIR_SYNC=0` : rien n'est fait ; `--dry-run` : rien n'est écrit ;
 *  - code 0 même si un fichier est en erreur, 1 seulement si la base est injoignable ;
 *  - `reglages-defaut` synchronisé, même en `force: true` (bouton de la console, outil MCP),
 *    **garde** une valeur `gameplay.tenir_*` déjà en base et insère une clé absente : seul
 *    `npm run gl:import:tenir -- --forcer` écrase.
 * Fixtures anonymes (`data/gl/tenir/exemple`).
 */

require('./helpers/setup');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { initSchema, queryOne, execute } = db;
const { IMPORT_ORDER } = require('../lib/glTenirImport');
const { syncTenirCatalogues, readStoredHashes, HASH_KEY } = require('../lib/glTenirSync');
const { main, formatSyncLines, isDisabled } = require('../scripts/gl-tenir-sync');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');

let tmpDir;

function capture() {
  const out = [];
  const err = [];
  return { out, err, say: (m) => out.push(m), warn: (m) => err.push(m) };
}

async function settingValue(key) {
  const row = await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [key]);
  return row ? JSON.parse(String(row.value_json)) : undefined;
}

before(async () => {
  await initSchema();
  await ensureTenirCorpus();
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tenir-sync-script-'));
  for (const name of IMPORT_ORDER) {
    fs.copyFileSync(path.join(EXEMPLE, `${name}.json`), path.join(tmpDir, `${name}.json`));
  }
});

after(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('formatSyncLines : une ligne par fichier touché, rien pour a_jour / absent', () => {
  assert.deepEqual(
    formatSyncLines({
      files: [
        { fichier: 'sorts', status: 'a_jour' },
        { fichier: 'titres', status: 'absent' },
      ],
    }),
    ['[gl:tenir:sync] Catalogues : rien à synchroniser.'],
  );
  const lines = formatSyncLines({
    files: [
      { fichier: 'reglages-defaut', status: 'a_jour' },
      { fichier: 'sorts', status: 'synchronise', upserted: 3, desactives: 1, errorsTotal: 0 },
      {
        fichier: 'olu-lignes',
        status: 'erreur',
        upserted: 0,
        desactives: 0,
        errorsTotal: 1,
        errors: ['ER_LOCK_WAIT_TIMEOUT : délai\ndépassé'],
      },
    ],
  });
  assert.deepEqual(lines, [
    '[gl:tenir:sync] fichier=sorts status=synchronise upserted=3 desactives=1 errorsTotal=0',
    '[gl:tenir:sync] fichier=olu-lignes status=erreur upserted=0 desactives=0 errorsTotal=1 — ER_LOCK_WAIT_TIMEOUT : délai dépassé',
  ]);
});

test('GL_TENIR_SYNC=0 : rien n’est fait, code 0, la base n’est pas consultée', async () => {
  assert.equal(isDisabled({ GL_TENIR_SYNC: '0' }), true);
  assert.equal(isDisabled({ GL_TENIR_SYNC: '1' }), false);
  assert.equal(isDisabled({}), false);
  const io = capture();
  const piege = {
    queryOne: () => {
      throw new Error('ne doit pas être appelée');
    },
  };
  const code = await main([], { db: piege, env: { GL_TENIR_SYNC: '0' }, ...io });
  assert.equal(code, 0);
  assert.deepEqual(io.out, ['[gl:tenir:sync] Synchronisation désactivée (GL_TENIR_SYNC=0).']);
});

test('base injoignable : code 1 et une ligne d’échec', async () => {
  const io = capture();
  const injoignable = {
    queryOne: async () => {
      const err = new Error('connect ECONNREFUSED 127.0.0.1:3306');
      err.code = 'ECONNREFUSED';
      throw err;
    },
    queryAll: async () => [],
    execute: async () => ({}),
  };
  const code = await main([], { db: injoignable, env: {}, dossier: tmpDir, ...io });
  assert.equal(code, 1);
  assert.deepEqual(io.out, []);
  assert.match(io.err.join('\n'), /ÉCHEC : base injoignable.*ECONNREFUSED/);
});

test('par empreinte : le premier passage synchronise, le second n’a rien à faire ; --dry-run n’écrit rien', async () => {
  await execute('DELETE FROM gl_settings WHERE `key` = ?', [HASH_KEY]);

  const essai = capture();
  assert.equal(await main(['--dry-run'], { db, env: {}, dossier: tmpDir, ...essai }), 0);
  assert.match(essai.out[0], /Essai à blanc/);
  assert.ok(essai.out.some((l) => /status=dry_run/.test(l)));
  assert.deepEqual(await readStoredHashes(db), {}, 'aucune empreinte mémorisée en essai');

  const premier = capture();
  assert.equal(await main([], { db, env: {}, dossier: tmpDir, ...premier }), 0);
  assert.ok(
    premier.out.some((l) => /^\[gl:tenir:sync\] fichier=sorts status=synchronise /.test(l)),
  );
  assert.equal(
    premier.out.filter((l) => /status=synchronise/.test(l)).length,
    IMPORT_ORDER.length,
    premier.out.join('\n'),
  );

  const second = capture();
  assert.equal(await main([], { db, env: {}, dossier: tmpDir, ...second }), 0);
  assert.deepEqual(second.out, ['[gl:tenir:sync] Catalogues : rien à synchroniser.']);
});

test('un fichier illisible : rapporté en erreur, les autres passent, code 0', async () => {
  const fichier = path.join(tmpDir, 'olu-lignes.json');
  const original = fs.readFileSync(fichier, 'utf8');
  fs.writeFileSync(fichier, '{ illisible');
  try {
    const io = capture();
    assert.equal(await main([], { db, env: {}, dossier: tmpDir, ...io }), 0);
    assert.equal(io.out.length, 1, io.out.join('\n'));
    assert.match(
      io.out[0],
      /^\[gl:tenir:sync\] fichier=olu-lignes status=erreur .*errorsTotal=1 — /,
    );
  } finally {
    fs.writeFileSync(fichier, original);
  }
});

test('reglages-defaut en force: true garde une valeur déjà en base et insère une clé absente (jamais forcer)', async () => {
  const json = JSON.parse(fs.readFileSync(path.join(EXEMPLE, 'reglages-defaut.json'), 'utf8'));
  const cleGardee = 'gameplay.tenir_des_count';
  const cleAbsente = 'gameplay.tenir_marche_annonces';
  assert.equal(json.defaut.des_count, 2, 'fixture : des_count vaut 2 dans le fichier');
  assert.equal(json.defaut.marche_annonces, false, 'fixture : marche_annonces vaut false');

  const origine = await settingValue(cleGardee);
  // En base : une valeur différente du fichier, et une clé absente.
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)`,
    [cleGardee, JSON.stringify(3)],
  );
  await execute('DELETE FROM gl_settings WHERE `key` = ?', [cleAbsente]);

  const result = await syncTenirCatalogues(db, {
    force: true,
    fichier: 'reglages-defaut',
    dossier: EXEMPLE,
  });
  assert.equal(result.files[0].status, 'synchronise');
  assert.equal(await settingValue(cleGardee), 3, 'la valeur posée en base est gardée');
  assert.equal(await settingValue(cleAbsente), false, 'la clé absente est insérée');

  // Remise à la valeur d'origine pour les suites suivantes.
  if (origine === undefined) await execute('DELETE FROM gl_settings WHERE `key` = ?', [cleGardee]);
  else {
    await execute('UPDATE gl_settings SET value_json = ? WHERE `key` = ?', [
      JSON.stringify(origine),
      cleGardee,
    ]);
  }
});
