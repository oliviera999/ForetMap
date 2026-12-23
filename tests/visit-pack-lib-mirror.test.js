'use strict';

/**
 * Miroir `lib/visit-pack/` (scripts/sync-visit-pack-server-lib.js) et repli de
 * `lib/visitMascotRegistry.js`. En production « runtime », `src/` est absent et seul le miroir
 * est lu ; sur un dépôt complet sans miroir, le registre se rabat sur `src/`. Les deux chemins
 * sont exercés pour de bon, dans une copie qui ne contient que l'un ou l'autre : le registre
 * avale l'échec d'import et rend une liste vide, une rupture serait donc muette.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { files, renderMirror } = require('../scripts/sync-visit-pack-server-lib');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Dossier jetable contenant les chemins `rels` du dépôt et les `extra` ({ chemin: contenu }). */
function withCopy(rels, extra, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foretmap-visit-pack-'));
  try {
    for (const rel of rels) {
      fs.cpSync(path.join(ROOT, rel), path.join(dir, rel), { recursive: true });
    }
    for (const [rel, content] of Object.entries(extra)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), content);
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Exécute `code` dans un processus neuf, depuis `dir`, et rend le JSON qu'il écrit. */
function runJson(dir, code) {
  const child = spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

const REGISTRY_FILES = ['lib/visitMascotRegistry.js', 'lib/mascotRegistryMerge.js'];
/** Le catalogue livré ne lit pas la base : ses deux dépendances serveur sont remplacées. */
const REGISTRY_STUBS = {
  'database.js': 'module.exports = { queryAll: async () => [] };\n',
  'lib/visitMascotBuiltinSeed.js':
    'module.exports = { listDeletedBuiltinCatalogIds: async () => new Set() };\n',
};
const READ_REGISTRY = `
  const registry = require('./lib/visitMascotRegistry.js');
  (async () => {
    process.stdout.write(JSON.stringify({
      entries: await registry.listStaticVisitMascotEntries(),
      defaultId: await registry.getBuiltinDefaultVisitMascotId(),
    }));
  })();
`;

test('chaque fichier de lib/visit-pack/ est le rendu exact de sa source', () => {
  for (const [source, name] of files) {
    assert.equal(
      read(`lib/visit-pack/${name}`),
      renderMirror(source, read(source)),
      `lib/visit-pack/${name} périmé : npm run sync:visit-pack-lib`,
    );
  }
});

test('hors bandeau et chemins d’import, le miroir est la source, ligne à ligne', () => {
  const withoutPaths = (text) => text.replace(/(from\s+)'\.[^']*'/g, "$1'…'");
  for (const [source, name] of files) {
    const mirror = read(`lib/visit-pack/${name}`).split('\n').slice(2).join('\n');
    assert.equal(withoutPaths(mirror), withoutPaths(read(source)), name);
  }
});

test('un import relatif vers un module hors du miroir arrête la génération', () => {
  assert.throws(
    () => renderMirror('src/shared/mascot/visitMascotState.js', "import x from './absent.js';\n"),
    /src\/shared\/mascot\/absent\.js, absent du miroir/,
  );
});

test('miroir seul, sans src/ : les modules et le registre se chargent', () => {
  withCopy(['lib/visit-pack', ...REGISTRY_FILES], REGISTRY_STUBS, (dir) => {
    // Zod est la seule dépendance du miroir ; il vient des modules du serveur.
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
    const urls = files.map(
      ([, name]) => pathToFileURL(path.join(dir, 'lib', 'visit-pack', name)).href,
    );
    const counts = runJson(
      dir,
      `Promise.all(${JSON.stringify(urls)}.map((u) => import(u))).then((mods) =>
        process.stdout.write(JSON.stringify(mods.map((m) => Object.keys(m).length))));`,
    );
    assert.equal(counts.length, files.length);
    assert.ok(
      counts.every((count) => count > 0),
      counts.join(', '),
    );
    const { entries, defaultId } = runJson(dir, READ_REGISTRY);
    assert.ok(entries.length > 0);
    assert.ok(entries.some((entry) => entry.id === defaultId));
  });
});

test('miroir absent : le registre se rabat réellement sur src/, même catalogue', () => {
  const viaMirror = withCopy(['lib/visit-pack', ...REGISTRY_FILES], REGISTRY_STUBS, (dir) =>
    runJson(dir, READ_REGISTRY),
  );
  const viaSrc = withCopy(
    ['src/shared/mascot', 'src/shared/platform', ...REGISTRY_FILES],
    REGISTRY_STUBS,
    (dir) => {
      assert.equal(fs.existsSync(path.join(dir, 'lib', 'visit-pack')), false);
      return runJson(dir, READ_REGISTRY);
    },
  );
  assert.ok(viaSrc.entries.length > 0, 'repli sur src/ muet : liste vide');
  assert.deepEqual(viaSrc, viaMirror);
});

test('ni miroir ni src/ : liste vide, aucune exception', () => {
  withCopy(REGISTRY_FILES, REGISTRY_STUBS, (dir) => {
    assert.deepEqual(runJson(dir, READ_REGISTRY), { entries: [], defaultId: '' });
  });
});
