'use strict';

/**
 * Bande blanche des images de juin 2026 (`lib/glMediasBandesTrim.js`), sur des images de synthèse.
 * La médiathèque est un dossier et un index de clés : l'index d'origine est restitué à la fin.
 */

require('./helpers/setup');
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { UPLOADS_DIR } = require('../lib/uploads');
const {
  saveMediaFromBuffer,
  resolveMediaByStableKey,
  deleteMediaLibraryItem,
  syncAssetManifests,
} = require('../lib/mediaLibrary');
const { publicUploadThumbRelativePath } = require('../lib/imageThumb');
const { trimGlMediasBandes, loadBandes, BACKUP_DIR } = require('../lib/glMediasBandesTrim');
const { seedGlMediasTable } = require('../lib/glMediasTableSeed');

const stamp = `${process.pid}-${Date.now()}`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-bandes-'));
const aSupprimer = new Set();
const sha = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const lire = (key) =>
  fs.readFileSync(path.join(UPLOADS_DIR, resolveMediaByStableKey(key).relativePath));
const cle = (nom) => `test-bande-${nom}-${stamp}`;

/** Une image verte de 120 × 80 dont 12 px à droite et 8 px en bas sont blancs. */
async function poserImage(nom) {
  const vert = await sharp({
    create: { width: 108, height: 72, channels: 3, background: '#2f7d32' },
  })
    .png()
    .toBuffer();
  const jpeg = await sharp({
    create: { width: 120, height: 80, channels: 3, background: '#ffffff' },
  })
    .composite([{ input: vert, left: 0, top: 0 }])
    .jpeg({ quality: 95 })
    .toBuffer();
  const pose = await saveMediaFromBuffer(jpeg, null, `${cle(nom)}.jpg`, {
    app: 'gl',
    stableKey: cle(nom),
    skipManifestSync: true,
  });
  aSupprimer.add(pose.relativePath);
  return { octets: lire(cle(nom)), relativePath: pose.relativePath };
}

function ecrireReleve(images) {
  const file = path.join(dossier, `${Object.keys(images).join('-').slice(0, 60)}.json`);
  fs.writeFileSync(file, JSON.stringify({ images }));
  return file;
}

after(() => {
  for (const rel of aSupprimer) deleteMediaLibraryItem(rel, { skipManifestSync: true });
  syncAssetManifests();
  fs.rmSync(dossier, { recursive: true, force: true });
});

test('rognage, transparence, image changée à la main, image en panne, second passage', async () => {
  const backupDir = path.join(dossier, 'copies');
  const rognee = await poserImage('rognage');
  const plateau = await poserImage('plateau');
  const changee = await poserImage('changee');
  const enPanne = await poserImage('en-panne');
  const file = ecrireReleve({
    // La première échoue : les autres passent quand même.
    [cle('en-panne')]: [sha(enPanne.octets), 999, 80, 12, 8, 'rognage'],
    [cle('rognage')]: [sha(rognee.octets), 120, 80, 12, 8, 'rognage'],
    [cle('plateau')]: [sha(plateau.octets), 120, 80, 12, 8, 'transparence'],
    [cle('changee')]: ['0'.repeat(64), 120, 80, 12, 8, 'rognage'],
    [cle('absente')]: ['1'.repeat(64), 120, 80, 12, 8, 'rognage'],
  });
  // Par le semis du démarrage, qui resynchronise les manifestes.
  const vide = fs.mkdtempSync(path.join(dossier, 'vide-'));
  const semis = { dir: vide, bandes: { file, backupDir }, ignoreEnv: true };
  const { bandes: bilan } = await seedGlMediasTable(semis);
  assert.deepEqual(bilan.trimmed, [cle('rognage'), cle('plateau')]);
  assert.deepEqual(bilan.kept, [cle('changee')]);
  assert.deepEqual(bilan.missing, [cle('absente')]);
  assert.deepEqual(bilan.failed, [cle('en-panne')]);

  const nouvelle = resolveMediaByStableKey(cle('rognage'));
  aSupprimer.add(nouvelle.relativePath);
  aSupprimer.add(resolveMediaByStableKey(cle('plateau')).relativePath);
  assert.match(nouvelle.relativePath, /\.webp$/);
  assert.ok(
    fs.existsSync(path.join(UPLOADS_DIR, publicUploadThumbRelativePath(nouvelle.relativePath))),
  );
  const coupee = await sharp(lire(cle('rognage'))).metadata();
  assert.deepEqual([coupee.format, coupee.width, coupee.height], ['webp', 108, 72]);

  const { data, info } = await sharp(lire(cle('plateau')))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [120, 80], 'un plateau garde ses dimensions');
  for (let y = 0; y < 80; y += 1) {
    for (let x = 0; x < 120; x += 1) {
      const attendu = x >= 108 || y >= 72 ? 0 : 255;
      assert.equal(data[(y * 120 + x) * 4 + 3], attendu, `alpha en ${x}, ${y}`);
    }
  }

  // Intactes : l'image changée à la main, celle en panne, et les anciens fichiers.
  assert.equal(sha(lire(cle('changee'))), sha(changee.octets));
  assert.equal(sha(lire(cle('en-panne'))), sha(enPanne.octets));
  assert.ok(fs.existsSync(path.join(UPLOADS_DIR, rognee.relativePath)));
  const copies = fs.readdirSync(backupDir).sort();
  assert.deepEqual(copies, [`${cle('plateau')}.jpg`, `${cle('rognage')}.jpg`]);
  assert.equal(sha(fs.readFileSync(path.join(backupDir, copies[1]))), sha(rognee.octets));

  const second = await trimGlMediasBandes({ file, backupDir });
  assert.deepEqual(second.trimmed, []);
  assert.equal(resolveMediaByStableKey(cle('rognage')).relativePath, nouvelle.relativePath);
});

test('le relevé livré : 108 rognages, 5 plateaux en transparence, copies hors du dossier public', () => {
  const bandes = [...loadBandes()];
  assert.equal(bandes.length, 113);
  const plateaux = bandes.filter(([, b]) => b.geste === 'transparence').map(([key]) => key);
  assert.equal(plateaux.length, 5);
  assert.deepEqual(
    bandes
      .filter(([key]) => key.startsWith('plateau-'))
      .map(([key]) => key)
      .sort(),
    plateaux.sort(),
    'un plateau ne se rogne jamais',
  );
  assert.ok(path.relative(UPLOADS_DIR, BACKUP_DIR).startsWith('..'));
});

test('une ligne mal formée du relevé est écartée', () => {
  const file = ecrireReleve({
    a: ['court', 120, 80, 12, 8, 'rognage'],
    b: ['0'.repeat(64), 120, 80, 120, 8, 'rognage'],
    c: ['0'.repeat(64), 120, 80, 12, 8, 'autre'],
    d: ['0'.repeat(64), 120, 80, 12, 8, 'rognage'],
  });
  assert.deepEqual([...loadBandes(file).keys()], ['d']);
});
