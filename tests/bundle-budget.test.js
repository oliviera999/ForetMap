'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

const {
  BUNDLE_BUDGETS,
  TARGET_JS_KB,
  GL_SHELL_ENTRY,
  collectStaticClosure,
  measureClosure,
  checkBudget,
  looksLikeDevBuild,
} = require('../scripts/check-bundle-budget');

const FAKE_MANIFEST = Object.freeze({
  'index.vite.html': {
    file: 'assets/main-A.js',
    css: ['assets/main-A.css'],
    imports: ['_vendor.js', '_shared.js'],
    dynamicImports: ['src/Lazy.jsx'],
  },
  '_vendor.js': { file: 'assets/vendor-B.js' },
  '_shared.js': {
    file: 'assets/shared-C.js',
    css: ['assets/styles-D.css'],
    imports: ['_vendor.js'],
  },
  'src/Lazy.jsx': { file: 'assets/Lazy-E.js', css: ['assets/Lazy-E.css'], imports: ['_shared.js'] },
});

test('budget : fermeture statique de l’entrée, sans les chunks dynamiques', () => {
  const closure = collectStaticClosure(FAKE_MANIFEST, 'index.vite.html');
  assert.deepStrictEqual(closure.js, [
    'assets/main-A.js',
    'assets/vendor-B.js',
    'assets/shared-C.js',
  ]);
  assert.deepStrictEqual(closure.css, ['assets/main-A.css', 'assets/styles-D.css']);
  assert.throws(() => collectStaticClosure(FAKE_MANIFEST, 'absent.html'), /absente/);
});

test('budget : mesure en Ko décodés et dépassement signalé', () => {
  const closure = collectStaticClosure(FAKE_MANIFEST, 'index.vite.html');
  const sizes = {
    'assets/main-A.js': 300 * 1024,
    'assets/vendor-B.js': 200 * 1024,
    'assets/shared-C.js': 10 * 1024,
    'assets/main-A.css': 5 * 1024,
    'assets/styles-D.css': 50 * 1024,
  };
  const measure = measureClosure(closure, (file) => sizes[file]);
  assert.strictEqual(measure.jsBytes, 510 * 1024);
  assert.strictEqual(measure.cssBytes, 55 * 1024);
  assert.deepStrictEqual(checkBudget(measure, { jsKb: 600, cssKb: 60 }), []);
  assert.strictEqual(checkBudget(measure, { jsKb: 500, cssKb: 50 }).length, 2);
});

test('budget : un build de développement est refusé, pas mesuré', () => {
  const closure = { js: ['a.js'], css: [] };
  assert.strictEqual(
    looksLikeDevBuild(closure, () => 'x("In HTML, %s cannot be a child")'),
    true,
  );
  assert.strictEqual(
    looksLikeDevBuild(closure, () => 'minifié'),
    false,
  );
});

test('budget : l’entrée non connectée de ForetMap a un plafond, au-dessus de l’objectif', () => {
  const budget = BUNDLE_BUDGETS['index.vite.html'];
  assert.ok(budget, 'plafond de index.vite.html');
  assert.ok(budget.jsKb >= TARGET_JS_KB);
  assert.strictEqual(TARGET_JS_KB, 400);
});

test('budget : l’écran de connexion de Gnomes & Licornes a son plafond (DEC-125)', () => {
  const budget = BUNDLE_BUDGETS['gl.html'];
  assert.ok(budget, 'plafond de gl.html');
  assert.strictEqual(budget.label, 'Gnomes & Licornes (écran de connexion)');
  // Objectif du lot allege-1 : 600 Ko de JS décodé ; le plafond (cliquet) est en dessous.
  assert.strictEqual(budget.targetJsKb, 600);
  assert.ok(budget.jsKb <= budget.targetJsKb, `plafond ${budget.jsKb} Ko au-dessus de l’objectif`);
  assert.ok(budget.cssKb > 0);
});

test('budget : le shell connecté de Gnomes & Licornes a son plafond (DEC-155)', () => {
  assert.strictEqual(GL_SHELL_ENTRY, 'src/gl/components/app/GLAppShell.jsx');
  const budget = BUNDLE_BUDGETS[GL_SHELL_ENTRY];
  assert.ok(budget, 'plafond du shell connecté');
  assert.strictEqual(budget.label, 'Gnomes & Licornes (shell connecté)');
  // Lot allege-2 : 912,6 Ko de JS et 329,4 Ko de CSS mesurés après (projection-4 fusionné) ;
  // plafond à 5 % au plus.
  assert.ok(budget.jsKb <= Math.ceil(912.6 * 1.05), `plafond JS ${budget.jsKb} Ko trop large`);
  assert.ok(budget.cssKb <= Math.ceil(329.4 * 1.05), `plafond CSS ${budget.cssKb} Ko trop large`);
  // Bien en dessous de la mesure d'avant (1 474,6 Ko) : un retour en arrière échoue.
  assert.ok(budget.jsKb < 1474);
  assert.strictEqual(budget.targetJsKb, null);
});

test('budget : une entrée dynamique se mesure comme une page (fermeture du shell)', () => {
  const manifest = {
    'gl.html': { file: 'assets/gl.js', imports: ['_vendor.js'], dynamicImports: [GL_SHELL_ENTRY] },
    '_vendor.js': { file: 'assets/vendor.js' },
    [GL_SHELL_ENTRY]: {
      file: 'assets/GLAppShell.js',
      css: ['assets/gl-table.css'],
      imports: ['gl.html', '_vendor.js'],
      dynamicImports: ['src/gl/components/GLQcmPopover.jsx'],
    },
    'src/gl/components/GLQcmPopover.jsx': { file: 'assets/GLQcmPopover.js' },
  };
  const closure = collectStaticClosure(manifest, GL_SHELL_ENTRY);
  assert.deepStrictEqual(closure.js, ['assets/GLAppShell.js', 'assets/gl.js', 'assets/vendor.js']);
  assert.deepStrictEqual(closure.css, ['assets/gl-table.css']);
});
