'use strict';

/** Chargeurs au premier besoin (`lib/lazyModules.js`) : `sharp` optionnel, `adm-zip`. */

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const logger = require('../lib/logger');
const { createSharpLoader, getAdmZip } = require('../lib/lazyModules');

/** Remplace `require('sharp')` par un échec le temps de `fn` ; rend les avertissements écrits. */
function withoutSharp(fn) {
  const originalLoad = Module._load;
  const originalWarn = logger.warn;
  const warnings = [];
  let attempts = 0;
  Module._load = function patchedLoad(request, ...rest) {
    if (request === 'sharp') {
      attempts += 1;
      throw new Error('binaires absents');
    }
    return originalLoad.call(this, request, ...rest);
  };
  logger.warn = (fields, message) => warnings.push({ fields, message });
  try {
    fn();
  } finally {
    Module._load = originalLoad;
    logger.warn = originalWarn;
  }
  return { warnings, attempts };
}

test('sharp absent : null, un seul avertissement, propre au module, aucune nouvelle tentative', () => {
  const first = createSharpLoader('vignettes non générées');
  const second = createSharpLoader('images refusées');
  const { warnings, attempts } = withoutSharp(() => {
    assert.equal(first(), null);
    assert.equal(first(), null);
    assert.equal(second(), null);
  });
  assert.equal(attempts, 2);
  assert.deepEqual(
    warnings.map((w) => w.message),
    ['vignettes non générées', 'images refusées'],
  );
  assert.equal(warnings[0].fields.err.message, 'binaires absents');
  assert.equal(first(), null, 'l’échec est mémorisé');
});

test('sharp présent : même module partagé ; simuler son absence ne touche qu’un chargeur', () => {
  const first = createSharpLoader('a');
  const second = createSharpLoader('b');
  assert.equal(first(), require('sharp'));
  assert.equal(second(), first());
  first.simulateUnavailable(true);
  assert.equal(first(), null);
  assert.equal(second(), require('sharp'));
  first.simulateUnavailable(false);
  assert.equal(first(), require('sharp'));
});

test('adm-zip : même module à chaque appel', () => {
  assert.equal(getAdmZip(), require('adm-zip'));
  assert.equal(getAdmZip(), getAdmZip());
});

test('les modules d’images et d’archives ne chargent ni sharp ni adm-zip à leur import', () => {
  const { execFileSync } = require('node:child_process');
  const script = `
    for (const m of ['imageMetadata', 'imageThumb', 'glBrandImages', 'visitMascotPackThumbnail',
      'contentLibraryBulk', 'mascotPackArchive', 'accounts/personalDataExport']) {
      require('./lib/' + m);
    }
    const loaded = Object.keys(require.cache).filter((f) => /node_modules.(sharp|adm-zip)./.test(f));
    process.stdout.write('charges:' + loaded.length);
    process.exit(0);`;
  const out = execFileSync(process.execPath, ['-e', script], {
    cwd: require('node:path').join(__dirname, '..'),
    encoding: 'utf8',
  });
  assert.match(out, /charges:0$/);
});
