'use strict';

/**
 * Jamais le visage de Sélène (garde-fou absolu, `DEC-171`). Aucun test ne sait lire une image :
 * celui-ci oblige à la regarder. Toute image `recit_feuillet-action_*` du dépôt doit être inscrite
 * dans `data/gl/medias-scenes/scenes-relues.json` (fichier, empreinte, date, « visage de Sélène :
 * non ») ; ajoutée ou changée sans l'être, elle échoue ici.
 */

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert');
const { deriveMediaStableKey } = require('../../lib/glAssetManifest');
const { SCENES_DIR, loadReplacedFingerprints } = require('../../lib/glMediasScenesSeed');

const ROOT = path.join(__dirname, '..', '..');
const RELUES = JSON.parse(
  fs.readFileSync(path.join(SCENES_DIR, 'scenes-relues.json'), 'utf8'),
).images;
const parFichier = new Map(RELUES.map((scene) => [scene.fichier, scene]));
const CONSIGNE =
  'regarde-la en grand (jamais le visage de Sélène), puis inscris-la dans data/gl/medias-scenes/scenes-relues.json';

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** Images `recit_feuillet-action_*` du dépôt : suivies par git, ou nouvelles et non ignorées. */
function scenesDuDepot() {
  const sortie = execFileSync(
    'git',
    ['-c', 'core.quotePath=false', 'ls-files', '-co', '--exclude-standard', '-z'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return [...new Set(sortie.split('\0'))].filter(
    (file) =>
      /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file) &&
      deriveMediaStableKey(file).startsWith('recit_feuillet-action_') &&
      fs.existsSync(path.join(ROOT, file)),
  );
}

test('toute scène de page du dépôt a été relue : pas de visage de Sélène', () => {
  const scenes = scenesDuDepot();
  assert.ok(scenes.length >= 5, 'aucune scène lue : le motif ne trouve plus les images');
  for (const file of scenes) {
    const relue = parFichier.get(path.basename(file));
    assert.ok(relue, `${file} n'est pas inscrite : ${CONSIGNE}`);
    assert.strictEqual(
      relue.sha256,
      sha256(path.join(ROOT, file)),
      `${file} a changé : ${CONSIGNE}`,
    );
  }
});

test('la liste relue : une date, « non » partout, un fichier pour chaque ligne', () => {
  for (const scene of RELUES) {
    assert.match(scene.relue_le, /^\d{4}-\d{2}-\d{2}$/, scene.fichier);
    assert.strictEqual(scene.visage_de_selene, 'non', scene.fichier);
    assert.ok(fs.existsSync(path.join(SCENES_DIR, scene.fichier)), scene.fichier);
  }
  assert.strictEqual(parFichier.size, RELUES.length, 'un fichier inscrit deux fois');
});

test('chaque empreinte à remplacer a sa scène, et aucune scène livrée n’y figure', () => {
  const livrees = new Set(RELUES.map((scene) => scene.sha256));
  const cles = new Set(RELUES.map((scene) => deriveMediaStableKey(scene.fichier)));
  const empreintes = loadReplacedFingerprints(SCENES_DIR);
  assert.strictEqual(empreintes.size, 5);
  for (const [key, hashes] of empreintes) {
    assert.ok(cles.has(key), key);
    assert.ok(hashes.size > 0, key);
    for (const hash of hashes) {
      assert.match(hash, /^[0-9a-f]{64}$/, key);
      assert.ok(!livrees.has(hash), key);
    }
  }
});
