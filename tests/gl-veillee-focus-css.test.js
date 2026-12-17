'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

/**
 * Gnomes & Licornes, chantier « projection », lot flou-1 (audit du 16/12, B8) : au clavier, les
 * éléments de la veillée sans anneau propre prennent celui du thème (`.gl-btn:focus-visible`).
 */

const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8');

test('veillée : un anneau de focus au jeton du thème pour les tuiles, colonnes et « Autres défis »', () => {
  const css = read('src/gl/styles/gl-veillee.css');
  const m = /\.gl-veillee-plein\s*:is\(([^)]*)\):focus-visible\s*\{([^}]*)\}/.exec(css);
  assert.ok(m, 'règle :focus-visible de la veillée introuvable');
  for (const cible of [
    'summary',
    '.gl-veillee-tuile__bouton',
    '.gl-veillee-colonne__cible',
    '.gl-trame-fleche__retirer',
  ]) {
    assert.ok(m[1].includes(cible), `${cible} sans anneau`);
  }
  // Même couleur, même épaisseur que l'anneau des boutons du thème.
  const theme = read('src/gl/styles/gl-theme.css');
  const bouton = /\.gl-btn:focus-visible,[^{]*\{([^}]*)\}/.exec(theme);
  assert.ok(bouton, 'anneau des boutons du thème introuvable');
  const anneau = (body) => /outline:\s*([^;]+);/.exec(body)?.[1].trim();
  assert.equal(anneau(m[2]), anneau(bouton[1]));
  assert.equal(anneau(m[2]), '2px solid var(--gl-border-focus)');
  assert.match(m[2], /outline-offset:\s*2px/);
});
