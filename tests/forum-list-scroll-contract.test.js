'use strict';

/**
 * Contrat de défilement des listes du forum et des commentaires contextuels (1er décembre 2026).
 *
 * Défaut fermé ici, invisible au build et aux tests de rendu : sur grand écran, la liste des
 * sujets et celle des messages sont des grilles plafonnées par `max-height`. Leurs cartes
 * portent `overflow: hidden`, donc un minimum automatique nul ; une rangée `auto` se comprimait
 * alors pour tenir dans le plafond au lieu de faire défiler la liste. Dès qu'un fil dépassait
 * la hauteur disponible, chaque message était réduit à son en-tête et le texte disparaissait.
 * `grid-auto-rows: max-content` interdit cette compression.
 *
 * Aucune base de données requise : ce sont des lectures de feuilles de style.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8');

/** Corps de la première règle dont le sélecteur est exactement `selector`. */
function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
  assert.ok(match, `règle ${selector} introuvable`);
  return match[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
}

const LISTS = [
  ['src/shared/styles/forum.css', '.forum-thread-list'],
  ['src/shared/styles/forum.css', '.forum-post-list'],
  ['src/index.css', '.context-comments-list'],
];

for (const [file, selector] of LISTS) {
  test(`${selector} : liste plafonnée qui défile sans comprimer ses cartes`, () => {
    const body = ruleBody(read(file), selector);
    assert.match(body, /display:grid;/);
    assert.match(body, /max-height:clamp\(/);
    assert.match(body, /overflow:auto;/);
    assert.match(body, /grid-auto-rows:max-content;/);
  });
}
