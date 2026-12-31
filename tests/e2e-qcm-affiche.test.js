'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { memeChoix, choixAffiche } = require('../e2e/helpers/qcmAffiche');

const BRUTS = [
  'Il reste actif ; le dire endormi est inexact',
  'La « mue » : il change de peau',
  'Le lichen, «algue et champignon»',
  'Où va-t-il ?',
  'Un texte sans signe double',
];

async function affiches() {
  const url = pathToFileURL(path.join(__dirname, '../src/gl/utils/glGuillemets.js')).href;
  const { typographieInsecable } = await import(url);
  return BRUTS.map((t) => typographieInsecable(t));
}

test('un choix lu en base se retrouve parmi les choix affichés, espaces insécables comprises', async () => {
  const ecran = await affiches();
  assert.notDeepEqual(ecran, BRUTS, 'l’écran change bien des espaces');
  BRUTS.forEach((brut, rang) => {
    assert.deepEqual(choixAffiche(ecran, brut), { rang, texte: ecran[rang] });
  });
});

test('un autre choix reste un autre choix, et un choix absent se dit', async () => {
  const ecran = await affiches();
  assert.equal(memeChoix(ecran[0], BRUTS[1]), false);
  assert.throws(() => choixAffiche(ecran, 'Une réponse absente'), /absent de l'écran/);
});
