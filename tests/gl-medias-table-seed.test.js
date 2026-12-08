'use strict';

/**
 * Semis des matières de la table de jeu G&L (`lib/glMediasTableSeed.js`, DEC-119).
 *
 * La médiathèque est un dossier (`uploads/media-library/`) et un index de clés
 * (`_keys.json`), sans table. « Base vide » se simule donc en retirant de l'index les clés
 * semées ; l'index d'origine est restitué à la fin, et chaque fichier écrit est supprimé.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { UPLOADS_DIR } = require('../lib/uploads');
const {
  saveMediaFromBuffer,
  deriveMediaStableKey,
  resolveMediaByStableKey,
  loadMediaKeyIndex,
  syncAssetManifests,
  deleteMediaLibraryItem,
} = require('../lib/mediaLibrary');
const {
  seedGlMediasTable,
  isDisabledByEnv,
  listSeedableFiles,
  DEFAULT_DIR,
} = require('../lib/glMediasTableSeed');

const KEYS_PATH = path.join(UPLOADS_DIR, 'media-library', '_keys.json');
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const seededFiles = listSeedableFiles(DEFAULT_DIR);
const seededKeys = seededFiles.map((name) => deriveMediaStableKey(name));
let originalKeys = null;
const tempDirs = [];

function writeKeys(index) {
  fs.mkdirSync(path.dirname(KEYS_PATH), { recursive: true });
  fs.writeFileSync(KEYS_PATH, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
}

/** Retire de l'index (et du disque) tout ce qui répond aux clés semées. */
function purgeSeededKeys() {
  const index = loadMediaKeyIndex();
  for (const key of seededKeys) {
    const rel = index[key]?.relativePath;
    if (rel && (!originalKeys?.[key] || originalKeys[key].relativePath !== rel)) {
      deleteMediaLibraryItem(rel, { skipManifestSync: true });
    }
  }
  const after = loadMediaKeyIndex();
  for (const key of seededKeys) delete after[key];
  writeKeys(after);
}

function makeTempDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-medias-table-'));
  tempDirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

before(() => {
  originalKeys = fs.existsSync(KEYS_PATH) ? loadMediaKeyIndex() : null;
  purgeSeededKeys();
});

after(() => {
  purgeSeededKeys();
  if (originalKeys) writeKeys(originalKeys);
  else if (fs.existsSync(KEYS_PATH)) fs.unlinkSync(KEYS_PATH);
  syncAssetManifests();
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

test('désactivé en test sans GL_MEDIAS_TABLE_SEED=1, et partout avec GL_MEDIAS_TABLE_SEED=0', async () => {
  const saved = process.env.GL_MEDIAS_TABLE_SEED;
  try {
    delete process.env.GL_MEDIAS_TABLE_SEED;
    assert.strictEqual(isDisabledByEnv(), true, 'NODE_ENV=test : désactivé par défaut');
    process.env.GL_MEDIAS_TABLE_SEED = '1';
    assert.strictEqual(isDisabledByEnv(), false);
    process.env.GL_MEDIAS_TABLE_SEED = '0';
    assert.strictEqual(isDisabledByEnv(), true);
    const bilan = await seedGlMediasTable();
    assert.strictEqual(bilan.disabled, true);
    assert.deepStrictEqual(bilan.inserted, []);
  } finally {
    if (saved === undefined) delete process.env.GL_MEDIAS_TABLE_SEED;
    else process.env.GL_MEDIAS_TABLE_SEED = saved;
  }
});

test('médiathèque sans ces clés : toutes résolvent après le semis, dans la médiathèque G&L', async () => {
  assert.ok(seededKeys.length > 0);
  for (const key of seededKeys) assert.strictEqual(resolveMediaByStableKey(key), null, key);

  const bilan = await seedGlMediasTable({ ignoreEnv: true });
  assert.strictEqual(bilan.disabled, false);
  assert.deepStrictEqual(bilan.failed, []);
  assert.strictEqual(bilan.inserted.length, seededKeys.length);
  assert.ok(Number.isFinite(bilan.durationMs));

  const index = loadMediaKeyIndex();
  for (const [i, key] of seededKeys.entries()) {
    const resolved = resolveMediaByStableKey(key);
    assert.ok(resolved?.url?.startsWith('/uploads/media-library/image/'), key);
    assert.ok(fs.existsSync(path.join(UPLOADS_DIR, resolved.relativePath)), key);
    assert.strictEqual(index[key].app, 'gl', `${key} : médiathèque G&L`);
    assert.strictEqual(index[key].originalName, seededFiles[i]);
    // Le front cherche par `img('GL_…')` : la clé préfixée résout aussi.
    assert.strictEqual(
      resolveMediaByStableKey(seededFiles[i].replace(/\.\w+$/, ''))?.url,
      resolved.url,
    );
  }
  const manifest = JSON.parse(
    fs.readFileSync(path.join(UPLOADS_DIR, 'media-library', '_manifest.images.json'), 'utf8'),
  );
  assert.strictEqual(manifest.table_bois, 'table_bois', 'manifeste des images resynchronisé');
});

test('second passage : rien n’est réécrit (inserted 0)', async () => {
  const before = loadMediaKeyIndex();
  const bilan = await seedGlMediasTable({ ignoreEnv: true });
  assert.deepStrictEqual(bilan.inserted, []);
  assert.strictEqual(bilan.skipped.length, seededKeys.length);
  const afterIndex = loadMediaKeyIndex();
  for (const key of seededKeys) {
    assert.strictEqual(afterIndex[key].relativePath, before[key].relativePath, key);
  }
});

test('une clé déjà posée avec un autre fichier l’emporte (image remplacée à la main)', async () => {
  const dir = makeTempDir({
    'GL_test_seed_remplacee.png': fs.readFileSync(path.join(DEFAULT_DIR, 'GL_socle.png')),
    'GL_test_seed_neuve.png': fs.readFileSync(path.join(DEFAULT_DIR, 'GL_socle.png')),
  });
  const manuelle = await saveMediaFromBuffer(PNG_1PX, 'image/png', 'GL_test_seed_remplacee.png', {
    app: 'gl',
    skipManifestSync: true,
  });
  try {
    const bilan = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(bilan.skipped, ['test_seed_remplacee']);
    assert.deepStrictEqual(bilan.inserted, ['test_seed_neuve']);
    assert.strictEqual(resolveMediaByStableKey('test_seed_remplacee').url, manuelle.url);
  } finally {
    const neuve = resolveMediaByStableKey('test_seed_neuve');
    if (neuve) deleteMediaLibraryItem(neuve.relativePath, { skipManifestSync: true });
    deleteMediaLibraryItem(manuelle.relativePath, { skipManifestSync: true });
  }
});

test('un fichier illisible est compté en échec, les suivants passent ; le reste est ignoré', async () => {
  const dir = makeTempDir({
    'GL_test_seed_casse.png': Buffer.from('ceci n’est pas une image'),
    'GL_test_seed_saine.png': PNG_1PX,
    'notes.txt': 'pas une image à semer',
  });
  try {
    const bilan = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(bilan.failed, ['test_seed_casse']);
    assert.deepStrictEqual(bilan.inserted, ['test_seed_saine']);
    assert.strictEqual(resolveMediaByStableKey('test_seed_casse'), null);
  } finally {
    const saine = resolveMediaByStableKey('test_seed_saine');
    if (saine) deleteMediaLibraryItem(saine.relativePath, { skipManifestSync: true });
  }
});

test('dossier source absent : aucun échec, rien de semé', async () => {
  const bilan = await seedGlMediasTable({
    ignoreEnv: true,
    dir: path.join(os.tmpdir(), `gl-medias-table-absent-${Date.now()}`),
  });
  assert.strictEqual(bilan.disabled, false);
  assert.deepStrictEqual(
    { inserted: bilan.inserted, skipped: bilan.skipped, failed: bilan.failed },
    { inserted: [], skipped: [], failed: [] },
  );
});

test('deux appels simultanés partagent le même passage', async () => {
  const dir = makeTempDir({ 'GL_test_seed_course.png': PNG_1PX });
  try {
    const [a, b] = await Promise.all([
      seedGlMediasTable({ ignoreEnv: true, dir }),
      seedGlMediasTable({ ignoreEnv: true, dir }),
    ]);
    assert.strictEqual(a, b);
    assert.deepStrictEqual(a.inserted, ['test_seed_course']);
  } finally {
    const course = resolveMediaByStableKey('test_seed_course');
    if (course) deleteMediaLibraryItem(course.relativePath, { skipManifestSync: true });
  }
});
