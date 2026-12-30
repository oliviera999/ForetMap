'use strict';

/**
 * Les SVG servis depuis `public/` : UTF-8 valide et un seul document. Un accent en latin-1, ou
 * deux `<svg>` collés, et le navigateur n'affiche qu'une image cassée (B5, audit du 30/12/2026).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'public');

/** Erreur de lecture d'un SVG, ou `null`. Contrôle d'équilibre des balises, sans analyseur XML. */
function erreurSvg(octets) {
  let texte;
  try {
    texte = new TextDecoder('utf-8', { fatal: true }).decode(octets);
  } catch {
    return 'n’est pas de l’UTF-8';
  }
  const declare = /^\s*<\?xml[^>]*encoding=["']([^"']+)/i.exec(texte);
  if (declare && !/^utf-?8$/i.test(declare[1])) return `annonce l’encodage ${declare[1]}`;
  const nu = texte
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?[^>]*>/gi, '');
  const pile = [];
  const racines = [];
  for (const [, ferme, nom, vide] of nu.matchAll(
    /<(\/?)([A-Za-z_][\w:.-]*)(?:"[^"]*"|'[^']*'|[^"'>])*?(\/?)>/g,
  )) {
    if (ferme) {
      if (pile.pop() !== nom) return `</${nom}> ne ferme rien`;
      continue;
    }
    if (!pile.length) racines.push(nom);
    if (!vide) pile.push(nom);
  }
  if (pile.length) return `<${pile.at(-1)}> n’est pas fermée`;
  if (racines.length !== 1 || racines[0] !== 'svg') return `racines : ${racines.join(', ')}`;
  return null;
}

test('tout SVG de public/ est de l’UTF-8 valide, en un seul document', () => {
  const fichiers = fs
    .readdirSync(PUBLIC, { recursive: true })
    .filter((f) => String(f).toLowerCase().endsWith('.svg'));
  assert.ok(fichiers.includes(path.join('maps', 'map-foret.svg')), 'les plans sont relus');
  const fautes = fichiers
    .map((f) => [f, erreurSvg(fs.readFileSync(path.join(PUBLIC, f)))])
    .filter(([, erreur]) => erreur)
    .map(([f, erreur]) => `${f} ${erreur}`);
  assert.deepEqual(fautes, []);
});

test('le contrôle attrape les défauts rencontrés', () => {
  assert.match(erreurSvg(Buffer.from('<svg><text>Forêt</text></svg>', 'latin1')), /UTF-8/);
  assert.match(erreurSvg(Buffer.from('<svg></svg><svg></svg>')), /racines/);
  assert.match(erreurSvg(Buffer.from('<svg><g></svg>')), /ne ferme rien/);
  assert.equal(erreurSvg(Buffer.from('<svg><g a="1>2"/><text>Forêt</text></svg>')), null);
});
