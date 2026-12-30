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
const crypto = require('crypto');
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
const { registerMediaStableKey, updateMediaKeyMeta } = require('../lib/glAssetManifest');
const { publicUploadThumbRelativePath } = require('../lib/imageThumb');
const {
  seedGlMediasTable,
  isDisabledByEnv,
  listSeedableFiles,
  DEFAULT_DIR,
  FINGERPRINTS_FILE,
} = require('../lib/glMediasTableSeed');
const {
  SCENES_DIR,
  MONDES_DIR,
  REPLACED_FINGERPRINTS_FILE,
  loadReplacedFingerprints,
} = require('../lib/glMediasScenesSeed');
const sharp = require('sharp');
const { biomeAssetSlug } = require('../lib/glBiomesRegistry');

const KEYS_PATH = path.join(UPLOADS_DIR, 'media-library', '_keys.json');
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const seededFiles = listSeedableFiles(DEFAULT_DIR);
const seededKeys = seededFiles.map((name) => deriveMediaStableKey(name));
const scenesKeys = listSeedableFiles(SCENES_DIR).map((name) => deriveMediaStableKey(name));
const mondesKeys = listSeedableFiles(MONDES_DIR).map((name) => deriveMediaStableKey(name));
const toutesLesCles = [...seededKeys, ...scenesKeys, ...mondesKeys];
let originalKeys = null;
const tempDirs = [];

function writeKeys(index) {
  fs.mkdirSync(path.dirname(KEYS_PATH), { recursive: true });
  fs.writeFileSync(KEYS_PATH, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
}

/** Retire de l'index (et du disque) tout ce qui répond aux clés semées. */
function purgeSeededKeys() {
  const index = loadMediaKeyIndex();
  for (const key of toutesLesCles) {
    const rel = index[key]?.relativePath;
    if (rel && (!originalKeys?.[key] || originalKeys[key].relativePath !== rel)) {
      deleteMediaLibraryItem(rel, { skipManifestSync: true });
    }
  }
  const after = loadMediaKeyIndex();
  for (const key of toutesLesCles) delete after[key];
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
  // Les scènes des pages de Sélène suivent le même passage (DEC-171).
  assert.deepStrictEqual(bilan.scenes.inserted, scenesKeys);
  assert.deepStrictEqual(bilan.scenes.failed, []);
  for (const key of scenesKeys) assert.strictEqual(manifest[key], key);
  // Les scènes des mondes refaites aussi.
  assert.deepStrictEqual(bilan.mondes.inserted, mondesKeys);
  assert.deepStrictEqual(bilan.mondes.failed, []);
  for (const key of mondesKeys) assert.strictEqual(manifest[key], key);
});

test('second passage : rien n’est réécrit (inserted 0, replaced 0)', async () => {
  const before = loadMediaKeyIndex();
  const bilan = await seedGlMediasTable({ ignoreEnv: true });
  assert.deepStrictEqual(bilan.inserted, []);
  assert.deepStrictEqual(bilan.replaced, []);
  assert.deepStrictEqual(bilan.replaceFailed, []);
  assert.deepStrictEqual(bilan.scenes.kept, scenesKeys);
  assert.deepStrictEqual(bilan.scenes.replaced, []);
  assert.deepStrictEqual(bilan.mondes.kept, mondesKeys);
  assert.deepStrictEqual(bilan.mondes.replaced, []);
  // Une clé qui a des empreintes de PNG est « gardée » (son fichier est le WebP), les autres
  // sont « passées ».
  assert.strictEqual(bilan.skipped.length + bilan.kept.length, seededKeys.length);
  const afterIndex = loadMediaKeyIndex();
  for (const key of seededKeys) {
    assert.strictEqual(afterIndex[key].relativePath, before[key].relativePath, key);
  }
});

test('une clé déjà posée avec un autre fichier l’emporte (image remplacée à la main)', async () => {
  const dir = makeTempDir({
    'GL_test_seed_remplacee.webp': fs.readFileSync(path.join(DEFAULT_DIR, 'GL_socle.webp')),
    'GL_test_seed_neuve.webp': fs.readFileSync(path.join(DEFAULT_DIR, 'GL_socle.webp')),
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

// ── Remplacement prudent des PNG livrés par les WebP (lot medias-2, DEC-154) ──

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

async function pngFixture(color) {
  return sharp({ create: { width: 24, height: 24, channels: 4, background: color } })
    .png()
    .toBuffer();
}

async function fingerprintOf(png) {
  const raw = await sharp(png).ensureAlpha().raw().toBuffer();
  return { fichier: sha256(png), pixels: sha256(raw), largeur: 24, hauteur: 24 };
}

test('clé présente avec un PNG livré → remplacée ; empreinte inconnue → gardée ; second passage → rien', async () => {
  const livre = await pngFixture({ r: 10, g: 120, b: 40, alpha: 0.8 });
  const retouche = await pngFixture({ r: 200, g: 20, b: 20, alpha: 1 });
  const webp = await sharp(livre).webp({ quality: 85 }).toBuffer();
  const dir = makeTempDir({
    'GL_test_webp_livre.webp': webp,
    'GL_test_webp_retouche.webp': webp,
    [FINGERPRINTS_FILE]: JSON.stringify({
      images: {
        GL_test_webp_livre: [await fingerprintOf(livre)],
        GL_test_webp_retouche: [await fingerprintOf(livre)],
      },
    }),
  });
  // Semis d'avant : les PNG livrés, ré-encodés à l'enregistrement (octets différents).
  const ancien = await saveMediaFromBuffer(livre, 'image/png', 'GL_test_webp_livre.png', {
    app: 'gl',
    skipManifestSync: true,
  });
  assert.notStrictEqual(
    sha256(fs.readFileSync(path.join(UPLOADS_DIR, ancien.relativePath))),
    sha256(livre),
    'le fichier semé a été ré-encodé : la comparaison par pixels est nécessaire',
  );
  const manuelle = await saveMediaFromBuffer(retouche, 'image/png', 'GL_test_webp_retouche.png', {
    app: 'gl',
    skipManifestSync: true,
  });
  try {
    const bilan = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(bilan.replaced, ['test_webp_livre']);
    assert.deepStrictEqual(bilan.kept, ['test_webp_retouche']);
    assert.deepStrictEqual(bilan.replaceFailed, []);
    assert.deepStrictEqual(bilan.inserted, []);

    const remplacee = resolveMediaByStableKey('test_webp_livre');
    assert.notStrictEqual(remplacee.url, ancien.url);
    assert.match(remplacee.relativePath, /\.webp$/);
    assert.strictEqual(loadMediaKeyIndex().test_webp_livre.app, 'gl');
    assert.strictEqual(loadMediaKeyIndex().test_webp_livre.originalName, 'GL_test_webp_livre.webp');
    assert.strictEqual(resolveMediaByStableKey('test_webp_retouche').url, manuelle.url);

    const second = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(second.replaced, []);
    assert.deepStrictEqual(second.kept.sort(), ['test_webp_livre', 'test_webp_retouche']);
    assert.strictEqual(resolveMediaByStableKey('test_webp_livre').url, remplacee.url);
  } finally {
    for (const key of ['test_webp_livre', 'test_webp_retouche']) {
      const media = resolveMediaByStableKey(key);
      if (media) deleteMediaLibraryItem(media.relativePath, { skipManifestSync: true });
    }
    for (const media of [ancien, manuelle]) {
      deleteMediaLibraryItem(media.relativePath, { skipManifestSync: true });
    }
  }
});

test('sans fichier d’empreintes, une clé présente n’est jamais remplacée', async () => {
  const livre = await pngFixture({ r: 30, g: 30, b: 160, alpha: 1 });
  const dir = makeTempDir({
    'GL_test_webp_sans_table.webp': await sharp(livre).webp().toBuffer(),
  });
  const ancien = await saveMediaFromBuffer(livre, 'image/png', 'GL_test_webp_sans_table.png', {
    app: 'gl',
    skipManifestSync: true,
  });
  try {
    const bilan = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(bilan.skipped, ['test_webp_sans_table']);
    assert.deepStrictEqual(bilan.replaced, []);
    assert.strictEqual(resolveMediaByStableKey('test_webp_sans_table').url, ancien.url);
  } finally {
    deleteMediaLibraryItem(ancien.relativePath, { skipManifestSync: true });
  }
});

// ── Scènes des pages de Sélène refaites sans son visage (lot fonds-1, DEC-171) ──

test('scène : ancienne empreinte → remplacée et effacée ; autre image → gardée ; second passage → rien', async () => {
  const jpeg = (r) =>
    sharp({ create: { width: 64, height: 36, channels: 3, background: { r, g: 90, b: 60 } } })
      .jpeg()
      .toBuffer();
  const neuve = await sharp(await jpeg(20))
    .webp()
    .toBuffer();
  const poser = async (r, nom) =>
    saveMediaFromBuffer(await jpeg(r), 'image/jpeg', nom, { app: 'gl', skipManifestSync: true });
  const surDisque = (rel) => path.join(UPLOADS_DIR, rel);
  const ancienne = await poser(200, 'GL_test_scene_ancienne.jpg');
  const partagee = await poser(180, 'GL_test_scene_partagee.jpg');
  const manuelle = await poser(120, 'GL_test_scene_manuelle.jpg');
  registerMediaStableKey('test_scene_autre_cle', partagee.relativePath, 'autre.jpg', { app: 'gl' });
  updateMediaKeyMeta('test_scene_ancienne', { recitCaption: 'La rivière', recitOrder: 3 });
  const empreinte = (media) => sha256(fs.readFileSync(surDisque(media.relativePath)));
  const vignette = surDisque(publicUploadThumbRelativePath(ancienne.relativePath));
  assert.ok(fs.existsSync(vignette), 'la vignette de l’ancienne image existe');
  const scenesDir = makeTempDir({
    'GL_test_scene_ancienne.webp': neuve,
    'GL_test_scene_manuelle.webp': neuve,
    'GL_test_scene_neuve.webp': neuve,
    'GL_test_scene_partagee.webp': neuve,
    [REPLACED_FINGERPRINTS_FILE]: JSON.stringify({
      images: {
        test_scene_ancienne: [empreinte(ancienne)],
        test_scene_partagee: [empreinte(partagee)],
        test_scene_manuelle: ['0'.repeat(64)],
      },
    }),
  });
  const dir = makeTempDir({});
  try {
    const { scenes } = await seedGlMediasTable({ ignoreEnv: true, dir, scenesDir });
    assert.deepStrictEqual(scenes.inserted, ['test_scene_neuve']);
    assert.deepStrictEqual(scenes.replaced, ['test_scene_ancienne', 'test_scene_partagee']);
    assert.deepStrictEqual(scenes.kept, ['test_scene_manuelle']);
    assert.deepStrictEqual(scenes.failed, []);

    const entree = loadMediaKeyIndex().test_scene_ancienne;
    assert.match(entree.relativePath, /\.webp$/);
    assert.strictEqual(entree.recitCaption, 'La rivière', 'légende gardée');
    assert.strictEqual(entree.recitOrder, 3, 'ordre gardé');
    assert.ok(fs.existsSync(surDisque(entree.relativePath)));
    // L'adresse de l'ancienne image est publique : fichier et vignette ont disparu.
    assert.deepStrictEqual(scenes.deletedFiles, [ancienne.relativePath]);
    assert.ok(!fs.existsSync(surDisque(ancienne.relativePath)));
    assert.ok(!fs.existsSync(vignette));
    // Encore désigné par une autre clé : le fichier reste, et le journal le dit.
    assert.deepStrictEqual(scenes.undeletedFiles, [partagee.relativePath]);
    assert.ok(fs.existsSync(surDisque(partagee.relativePath)));
    assert.strictEqual(
      resolveMediaByStableKey('test_scene_manuelle').relativePath,
      manuelle.relativePath,
    );

    const second = (await seedGlMediasTable({ ignoreEnv: true, dir, scenesDir })).scenes;
    assert.deepStrictEqual([second.inserted, second.replaced, second.failed], [[], [], []]);
    assert.strictEqual(second.kept.length, 4);
    assert.strictEqual(loadMediaKeyIndex().test_scene_ancienne.relativePath, entree.relativePath);
  } finally {
    for (const [key, entry] of Object.entries(loadMediaKeyIndex())) {
      if (key.startsWith('test_scene_')) {
        deleteMediaLibraryItem(entry.relativePath, { skipManifestSync: true });
      }
    }
  }
});

test('monde : ancienne empreinte → remplacée, l’ancien fichier reste ; image posée à la main → gardée', async () => {
  const jpeg = (r) =>
    sharp({ create: { width: 64, height: 36, channels: 3, background: { r, g: 90, b: 60 } } })
      .jpeg()
      .toBuffer();
  const neuve = await sharp(await jpeg(20))
    .webp()
    .toBuffer();
  const poser = async (r, nom) =>
    saveMediaFromBuffer(await jpeg(r), 'image/jpeg', nom, { app: 'gl', skipManifestSync: true });
  const surDisque = (rel) => path.join(UPLOADS_DIR, rel);
  const ancienne = await poser(200, 'GL_test_monde_ancienne.jpg');
  const manuelle = await poser(120, 'GL_test_monde_manuelle.jpg');
  const mondesDir = makeTempDir({
    'GL_test_monde_ancienne.webp': neuve,
    'GL_test_monde_manuelle.webp': neuve,
    [REPLACED_FINGERPRINTS_FILE]: JSON.stringify({
      images: {
        test_monde_ancienne: [sha256(fs.readFileSync(surDisque(ancienne.relativePath)))],
        test_monde_manuelle: ['0'.repeat(64)],
      },
    }),
  });
  const dir = makeTempDir({});
  try {
    const { mondes, scenes } = await seedGlMediasTable({ ignoreEnv: true, dir, mondesDir });
    assert.strictEqual(scenes, null, 'un dossier choisi ne déclenche pas les autres semis');
    assert.deepStrictEqual(mondes.replaced, ['test_monde_ancienne']);
    assert.deepStrictEqual(mondes.kept, ['test_monde_manuelle']);
    assert.deepStrictEqual([mondes.failed, mondes.deletedFiles], [[], []]);
    const posee = resolveMediaByStableKey('test_monde_ancienne');
    assert.match(posee.relativePath, /\.webp$/);
    assert.ok(fs.existsSync(surDisque(ancienne.relativePath)), 'rien à cacher : l’original reste');
    assert.strictEqual(
      resolveMediaByStableKey('test_monde_manuelle').relativePath,
      manuelle.relativePath,
    );
    const second = (await seedGlMediasTable({ ignoreEnv: true, dir, mondesDir })).mondes;
    assert.deepStrictEqual([second.inserted, second.replaced, second.failed], [[], [], []]);
  } finally {
    for (const [key, entry] of Object.entries(loadMediaKeyIndex())) {
      if (key.startsWith('test_monde_')) {
        deleteMediaLibraryItem(entry.relativePath, { skipManifestSync: true });
      }
    }
    if (fs.existsSync(surDisque(ancienne.relativePath))) {
      fs.unlinkSync(surDisque(ancienne.relativePath));
    }
  }
});

test('mondes : chaque empreinte à remplacer a son image dans le dépôt', () => {
  const empreintes = loadReplacedFingerprints(MONDES_DIR);
  assert.ok(empreintes.size > 0);
  for (const [key, hashes] of empreintes) {
    assert.ok(mondesKeys.includes(key), `${key} : image absente de data/gl/medias-mondes/`);
    for (const hash of hashes) assert.match(hash, /^[0-9a-f]{64}$/, key);
  }
});

test('mondes : une image du dépôt n’est jamais celle qu’elle remplace, et reste légère', () => {
  for (const [key, hashes] of loadReplacedFingerprints(MONDES_DIR)) {
    const octets = fs.readFileSync(path.join(MONDES_DIR, `GL_${key}.webp`));
    const hash = crypto.createHash('sha256').update(octets).digest('hex');
    assert.ok(![...hashes].includes(hash), `${key} : l’image livrée est celle à remplacer`);
    assert.ok(octets.length <= 300 * 1024, `${key} : plus de 300 Ko`);
  }
});

test('Écosystèmes : Sahara, Méditerranée et lande montrent leur carte illustrée refaite', () => {
  for (const [biome, key] of [
    ['sahara', 'biome_sahara'],
    ['foret_mediterraneenne', 'biome_foret-mediterraneenne'],
    ['landes', 'biome_landes-atlantiques'],
  ]) {
    assert.strictEqual(biomeAssetSlug(biome, 'biome'), key);
    assert.ok(mondesKeys.includes(key), `${key} : image absente du dépôt`);
  }
});

test('matière retouchée : l’ancienne version servie est remplacée une fois, une autre image est gardée', async () => {
  const image = (r) =>
    sharp({
      create: { width: 40, height: 40, channels: 4, background: { r, g: 80, b: 40, alpha: 1 } },
    })
      .webp()
      .toBuffer();
  const poser = async (r, nom) =>
    saveMediaFromBuffer(await image(r), 'image/webp', nom, { app: 'gl', skipManifestSync: true });
  const surDisque = (rel) => path.join(UPLOADS_DIR, rel);
  const ancienne = await poser(210, 'GL_test_retouche_ancienne.webp');
  const manuelle = await poser(130, 'GL_test_retouche_manuelle.webp');
  const neuve = await image(20);
  const dir = makeTempDir({
    'GL_test_retouche_ancienne.webp': neuve,
    'GL_test_retouche_manuelle.webp': neuve,
    [REPLACED_FINGERPRINTS_FILE]: JSON.stringify({
      images: {
        test_retouche_ancienne: [sha256(fs.readFileSync(surDisque(ancienne.relativePath)))],
        test_retouche_manuelle: ['0'.repeat(64)],
      },
    }),
  });
  try {
    const premier = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual(premier.retouched, ['test_retouche_ancienne']);
    assert.deepStrictEqual(premier.skipped, ['test_retouche_manuelle']);
    assert.notStrictEqual(
      resolveMediaByStableKey('test_retouche_ancienne').relativePath,
      ancienne.relativePath,
    );
    assert.strictEqual(
      resolveMediaByStableKey('test_retouche_manuelle').relativePath,
      manuelle.relativePath,
    );
    const second = await seedGlMediasTable({ ignoreEnv: true, dir });
    assert.deepStrictEqual([second.retouched, second.inserted, second.failed], [[], [], []]);
  } finally {
    for (const [key, entry] of Object.entries(loadMediaKeyIndex())) {
      if (key.startsWith('test_retouche_')) {
        deleteMediaLibraryItem(entry.relativePath, { skipManifestSync: true });
      }
    }
    if (fs.existsSync(surDisque(ancienne.relativePath))) {
      fs.unlinkSync(surDisque(ancienne.relativePath));
    }
  }
});

test('matières : chaque empreinte retouchée a son image, qui n’est plus celle d’avant', () => {
  const empreintes = loadReplacedFingerprints(DEFAULT_DIR);
  assert.ok(empreintes.size > 0);
  for (const [key, hashes] of empreintes) {
    const fichier = path.join(DEFAULT_DIR, `GL_${key}.webp`);
    assert.ok(fs.existsSync(fichier), `${key} : image absente de data/gl/medias-table/`);
    assert.ok(!hashes.has(sha256(fs.readFileSync(fichier))), key);
    for (const hash of hashes) assert.match(hash, /^[0-9a-f]{64}$/, key);
  }
});
