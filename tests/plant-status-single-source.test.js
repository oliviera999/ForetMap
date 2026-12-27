'use strict';

/**
 * Statut UICN et origine des fiches : le serveur (`lib/plant*Status.js`) et l'écran
 * (`src/utils/plant*Status.js`) lisent leurs valeurs et leurs libellés dans le même
 * référentiel (`src/shared/enums/biodivEnums.js`). Une liste recopiée à la main d'un côté
 * ferait échouer ce test. Les colonnes SQL sont comparées par `tests/enums-referential.test.js`.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const importer = (...p) => import(pathToFileURL(path.join(__dirname, '..', ...p)).href);

for (const { nom, prefixe } of [
  { nom: 'plantIucnStatus', prefixe: 'IUCN_STATUS' },
  { nom: 'plantOriginStatus', prefixe: 'ORIGIN_STATUS' },
]) {
  test(`${nom} : serveur et écran lisent le référentiel partagé`, async () => {
    const serveur = require(`../lib/${nom}`);
    const refServeur = require('../lib/shared/biodivEnums')[`${prefixe}_ENUM`];
    const ecran = await importer('src', 'utils', `${nom}.js`);
    const refEcran = (await importer('src', 'shared', 'enums', 'biodivEnums.js'))[
      `${prefixe}_ENUM`
    ];

    assert.strictEqual(serveur[`${prefixe}_VALUES`], refServeur.values);
    assert.strictEqual(serveur[`${prefixe}_LABELS`], refServeur.labels);
    assert.strictEqual(ecran[`${prefixe}_VALUES`], refEcran.values);
    assert.strictEqual(ecran[`${prefixe}_LABELS`], refEcran.labels);
    assert.deepStrictEqual([...refEcran.values], [...refServeur.values]);
    assert.deepStrictEqual({ ...refEcran.labels }, { ...refServeur.labels });
  });

  test(`${nom} : chaque alias d’import mène à une valeur du référentiel`, () => {
    const serveur = require(`../lib/${nom}`);
    for (const [alias, valeur] of Object.entries(serveur[`${prefixe}_ALIASES`])) {
      assert.ok(serveur[`${prefixe}_VALUES`].includes(valeur), `${alias} → ${valeur}`);
    }
  });
}
