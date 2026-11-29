'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

/**
 * Gnomes & Licornes, décision 27 du 24/11 (lot ecrans-2) : une question ne se lit jamais avec
 * sa réponse visible sur le plateau, derrière ou à côté. Garde-fous CSS, sur le modèle de
 * `tests/visit-map-animations-css.test.js`.
 */

const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8');

/** Corps de la première règle dont le sélecteur est exactement `selector`. */
function ruleBody(css, selector) {
  const re = new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`);
  const m = re.exec(css);
  assert.ok(m, `${selector} introuvable`);
  const start = m.index + m[0].length;
  return css.slice(start, css.indexOf('}', start));
}

/** Opacité d'un fond `rgba(r, g, b, a)` (1 pour une couleur pleine), ou `null`. */
function opaciteDuFond(body) {
  const m = /background(?:-color)?:\s*([^;]+);/.exec(body);
  if (!m) return null;
  const rgba = /rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/.exec(m[1]);
  if (rgba) return Number(rgba[1]);
  return /transparent/.test(m[1]) ? 0 : 1;
}

test('fenêtre de question d’une case : fond presque opaque et flouté', () => {
  const body = ruleBody(read('src/gl/styles/gl-theme.css'), '.gl-qcm-popover-overlay');
  const opacite = opaciteDuFond(body);
  assert.ok(opacite != null && opacite >= 0.9, `fond trop transparent : ${opacite}`);
  assert.match(body, /(^|\s|;)backdrop-filter:\s*[^;]*blur\(/);
  assert.match(body, /-webkit-backdrop-filter:\s*[^;]*blur\(/);
});

test('écran d’équipe : le plateau se floute pendant une question, sans transition réduite', () => {
  const css = read('src/gl/styles/gl-tenir.css');
  const body = ruleBody(css, '.gl-tenir-ecran__plateau.is-question-ouverte');
  assert.match(body, /filter:\s*[^;]*blur\(/);
  assert.match(body, /pointer-events:\s*none/);
  // Le nom de classe ne prend pas un mot du jeu.
  assert.doesNotMatch(css, /\.gl-tenir-ecran__plateau\.is-[a-z-]*voile/);
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.gl-tenir-ecran__plateau\s*\{\s*transition:\s*none;/,
  );
});

test('le fond des fiches de zone ne change pas (ce n’est pas une fenêtre de question)', () => {
  const zone = ruleBody(read('src/gl/styles/gl-theme.css'), '.gl-zone-content-popover-overlay');
  assert.doesNotMatch(zone, /backdrop-filter/);
});
