'use strict';

/**
 * Gnomes & Licornes — le plateau sort de la nuit (décision I9 de l'addendum 2, 24/11/2026 ;
 * chantier « décisions », lot ecrans-6.3). Le plateau peint n'est plus posé sur le bleu ciel de
 * ForêtMap (`#e0f2fe`, liseré `#bae6fd`, codés en dur) : fond sombre à la couleur du monde
 * (`--gl-color-primary`, posée par le thème du chapitre) vers `#04191b`, liseré doré à 40 %.
 * Garde-fou CSS sur le modèle de `tests/visit-map-animations-css.test.js`.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8');

/** Corps de la première règle dont le sélecteur est exactement `selector`. */
function ruleBody(css, selector) {
  const re = new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}\\s*\\{`);
  const m = re.exec(css);
  assert.ok(m, `règle ${selector} introuvable`);
  const start = css.indexOf('{', m.index);
  return css.slice(start, css.indexOf('}', start) + 1);
}

const css = read('src/gl/styles/gl-theme.css');

test('.gl-board : plus de bleu ciel de ForêtMap', () => {
  const body = ruleBody(css, '.gl-board');
  assert.doesNotMatch(body, /#e0f2fe/i);
  assert.doesNotMatch(body, /#bae6fd/i);
});

test('.gl-board : fond sombre à la couleur du monde, liseré doré', () => {
  const body = ruleBody(css, '.gl-board');
  assert.match(
    body,
    /background:\s*radial-gradient\(\s*120% 90% at 50% 45%,\s*var\(--gl-color-primary\) 0%,\s*#04191b 100%\s*\)/,
  );
  assert.match(body, /border:\s*1px solid rgba\(201, 162, 39, 0\.4\)/);
});

test('les boutons d’affichage du plateau ne portent plus le liseré bleu ciel', () => {
  assert.doesNotMatch(ruleBody(css, '.gl-board-action--display'), /#bae6fd/i);
});
