'use strict';

// Chantier G&L « pages », lot feuille-1 (DEC-182) : une seule façon de pâlir. L'encre s'éclaircit,
// jamais sous 55 % ; une page toute pâle se lit encore (contraste 4,5 pour 1).

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert');
const {
  opaciteDeLEncre,
  palissementBorne,
  ENCRE_PALIE,
  PAPIER_DE_LA_FEUILLE,
} = require('../lib/shared/glPagePalissementCore');

const canaux = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (rvb) => {
  const [r, v, b] = rvb.map((c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};
const contraste = (a, b) => {
  const [clair, fonce] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (fonce + 0.05);
};

test('l’opacité de l’encre suit 1 − 0,45 × pâlissement / 100', () => {
  assert.strictEqual(opaciteDeLEncre(0), 1);
  assert.strictEqual(opaciteDeLEncre(10), 0.955);
  assert.strictEqual(opaciteDeLEncre(50), 0.775);
  assert.strictEqual(opaciteDeLEncre(100), 0.55);
});

test('une valeur absente ou hors bornes ne vide jamais la page', () => {
  for (const v of [null, undefined, '', 'abc', NaN, -20]) assert.strictEqual(opaciteDeLEncre(v), 1);
  assert.strictEqual(opaciteDeLEncre(900), 0.55);
  assert.strictEqual(palissementBorne('30'), 30);
});

test('à 100 % de pâlissement, la page garde un contraste de 4,5 pour 1', () => {
  const papier = canaux(PAPIER_DE_LA_FEUILLE);
  const part = opaciteDeLEncre(100);
  const encre = canaux(ENCRE_PALIE).map((c, i) => c * part + papier[i] * (1 - part));
  const mesure = contraste(encre, papier);
  assert.ok(mesure >= 4.5, `contraste mesuré : ${mesure.toFixed(2)}`);
});

test('la feuille emploie ce papier et cette encre', () => {
  const css = fs.readFileSync(
    path.join(__dirname, '..', 'src/gl/styles/gl-page-feuille.css'),
    'utf8',
  );
  assert.ok(css.includes(`--feuille-papier: ${PAPIER_DE_LA_FEUILLE}`));
  assert.equal(ENCRE_PALIE, '#000000');
  assert.ok(css.includes('--feuille-encre-palie: black'));
});
