'use strict';

/**
 * Matières de la table de jeu G&L (`data/gl/medias-table/`, DEC-119), semées au démarrage
 * par `lib/glMediasTableSeed.js`. Contrôle statique du dossier : les 66 images du kit (41 du 24/11, 5 médaillons d'Olu et 20 cartes du 16/12) sont
 * là, chacune sous une clé distincte, et chaque clé que le front demande par
 * `img('GL_…')` dans `src/gl/` a son fichier — sinon elle resterait sur son repli.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert');
const { listSeedableFiles, DEFAULT_DIR } = require('../../lib/glMediasTableSeed');
const { deriveMediaStableKey } = require('../../lib/glAssetManifest');

const FILES = listSeedableFiles(DEFAULT_DIR);
const KEYS = FILES.map((name) => deriveMediaStableKey(name));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(jsx?|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('les 66 images du kit, sous des clés distinctes préfixées GL_', () => {
  assert.strictEqual(FILES.length, 66, FILES.join(', '));
  for (const name of FILES) assert.match(name, /^GL_[a-z0-9_]+\.(png|webp)$/, name);
  assert.strictEqual(new Set(KEYS).size, KEYS.length, 'deux fichiers donneraient la même clé');
});

test('chaque clé complète demandée par img("GL_…") dans src/gl a son fichier', () => {
  const src = path.join(__dirname, '..', '..', 'src', 'gl');
  const demanded = new Set();
  for (const file of walk(src)) {
    const text = fs.readFileSync(file, 'utf8');
    // Clés littérales complètes seulement (les gabarits `GL_symbole_${…}` sont exclus).
    for (const m of text.matchAll(
      /['"`](GL_(?:table|cadre|gemme|icone|olu|plume|sac|symbole|veillee|socle|plaque|pierre)_?[a-z0-9_]*)['"`]/g,
    )) {
      demanded.add(deriveMediaStableKey(m[1]));
    }
  }
  assert.ok(demanded.size > 0, 'aucune clé trouvée : le motif ne lit plus le front');
  const manquantes = [...demanded].filter((key) => !KEYS.includes(key));
  assert.deepStrictEqual(manquantes, []);
});
