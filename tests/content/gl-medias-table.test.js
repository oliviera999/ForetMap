'use strict';

/**
 * Matières de la table de jeu G&L (`data/gl/medias-table/`, DEC-119), semées au démarrage
 * par `lib/glMediasTableSeed.js`. Contrôle statique du dossier : les 87 images du kit (41 du 24/11, 7 dessins au trait des cases du 02/01/2027, 5 médaillons d'Olu et 20 cartes du
 * 16/12, 14 matières du 22/12 : une table par monde, la toile claire, la page) sont là, chacune sous une clé distincte, et chaque clé que le front demande par
 * `img('GL_…')` dans `src/gl/` a son fichier — sinon elle resterait sur son repli. Depuis le
 * lot `medias-2` (`DEC-154`), toutes sont en WebP ; `empreintes-png.json` garde l'empreinte de
 * chaque PNG livré auparavant, pour que le semis remplace en prod ceux qui n'ont pas été retouchés.
 * Depuis le lot `icones-1` (`DEC-164`), une icône `GL_icone_…` encore à peindre peut être demandée
 * par le front (elle garde son émoji de repli) à condition d'être listée dans `ICONES_A_FAIRE.md`.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert');
const {
  listSeedableFiles,
  loadPngFingerprints,
  DEFAULT_DIR,
} = require('../../lib/glMediasTableSeed');
const { deriveMediaStableKey } = require('../../lib/glAssetManifest');

const FILES = listSeedableFiles(DEFAULT_DIR);
const KEYS = FILES.map((name) => deriveMediaStableKey(name));

/**
 * Clés des icônes « à faire » : la première colonne des tableaux de `ICONES_A_FAIRE.md`
 * (`| \`GL_icone_…\` | …`), ramenées à la clé stable.
 */
function loadIconesAFaire(dir) {
  const text = fs.readFileSync(path.join(dir, 'ICONES_A_FAIRE.md'), 'utf8');
  const keys = new Set();
  for (const m of text.matchAll(/^\|\s*`(GL_icone_[a-zA-Z0-9_]+)`\s*\|/gm)) {
    keys.add(deriveMediaStableKey(m[1]));
  }
  return keys;
}

const A_FAIRE = loadIconesAFaire(DEFAULT_DIR);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(jsx?|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('les 87 images du kit, sous des clés distinctes préfixées GL_', () => {
  assert.strictEqual(FILES.length, 87, FILES.join(', '));
  for (const name of FILES) assert.match(name, /^GL_[a-z0-9_]+\.webp$/, `${name} : en WebP`);
  assert.strictEqual(new Set(KEYS).size, KEYS.length, 'deux fichiers donneraient la même clé');
});

test('chaque clé complète demandée par img("GL_…") dans src/gl a son fichier', () => {
  const src = path.join(__dirname, '..', '..', 'src', 'gl');
  const demanded = new Set();
  for (const file of walk(src)) {
    const text = fs.readFileSync(file, 'utf8');
    // Clés littérales complètes seulement (les gabarits `GL_symbole_${…}` sont exclus).
    for (const m of text.matchAll(
      /['"`](GL_(?:table|cadre|gemme|icone|olu|plume|sac|symbole|trait|veillee|socle|plaque|pierre|page)_?[a-z0-9_]*)['"`]/g,
    )) {
      demanded.add(deriveMediaStableKey(m[1]));
    }
  }
  assert.ok(demanded.size > 0, 'aucune clé trouvée : le motif ne lit plus le front');
  // Une clé qui finit par `_` est un préfixe de gabarit (`GL_icone_sort_` + code), pas une clé.
  const manquantes = [...demanded].filter(
    (key) => !key.endsWith('_') && !KEYS.includes(key) && !A_FAIRE.has(key),
  );
  assert.deepStrictEqual(manquantes, [], 'clé sans fichier et absente de ICONES_A_FAIRE.md');
});

test('une table par monde, en largeur et en hauteur (DEC-173)', () => {
  for (const monde of [1, 2, 3, 4]) {
    for (const key of [`table_p${monde}`, `table_p${monde}_portrait`]) {
      assert.ok(KEYS.includes(key), key);
    }
  }
});

test('ICONES_A_FAIRE.md : des icônes GL_icone_… seulement, aucune autre matière', () => {
  assert.ok(A_FAIRE.size > 0, 'aucune clé lue : le motif ne lit plus ICONES_A_FAIRE.md');
  for (const key of A_FAIRE) assert.match(key, /^icone_[a-z0-9_]+$/, key);
});

test('une empreinte pour chacun des 44 PNG livrés, et son WebP du même nom', () => {
  const table = loadPngFingerprints(DEFAULT_DIR);
  assert.strictEqual(table.size, 44, [...table.keys()].join(', '));
  for (const [name, entry] of table) {
    assert.ok(FILES.includes(`${name}.webp`), `${name} : le WebP du même nom existe`);
    assert.ok(entry.fichiers.size > 0 && entry.pixels.size > 0, name);
  }
});
