'use strict';

/** Temps de réflexion : calcul commun G&L / ForetMap et lecture du réglage ForetMap. */

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../lib/shared/tempsDeReflexionCore');
const { resteDeDebat } = require('../lib/shared/glMainCore');
const { PEDAGO_SETTINGS } = require('../lib/settings/pedago');
const { scopePublicSettings } = require('../lib/publicSettingsScope');
const { castValue } = require('../lib/shared/settingsRegistryCore');

test('G&L et ForetMap partagent le même calcul', () => {
  assert.equal(resteDeDebat, core.resteAvantReponse);
  assert.equal(core.resteAvantReponse({ delaiSecondes: 3, ecouleMs: 1200 }), 2);
  assert.equal(core.resteAvantReponse({ delaiSecondes: 3, ecouleMs: 3000 }), 0);
  assert.equal(core.resteAvantReponse({ delaiSecondes: 0 }), 0);
});

test('lireDelaiReflexion : défaut 3 s, 0 gardé, borné à 30', () => {
  assert.deepEqual([undefined, null, '', 'x'].map(core.lireDelaiReflexion), [3, 3, 3, 3]);
  assert.deepEqual([0, '0', 5, 90, -2].map(core.lireDelaiReflexion), [0, 0, 5, 30, 0]);
});

test('le réglage est public, 3 s par défaut, refusé hors de 0–30', () => {
  const meta = PEDAGO_SETTINGS['learning.gating.reflection_seconds'];
  assert.equal(meta.scope, 'public');
  assert.equal(meta.default, 3);
  assert.equal(castValue(meta, 0), 0);
  assert.equal(castValue(meta, 30), 30);
  assert.throws(() => castValue(meta, 31), /max 30/);
  assert.throws(() => castValue(meta, -1), /min 0/);
});

test('le réglage sort pour ForetMap seul, sans le reste de `learning`', () => {
  const nested = { learning: { gating: { reflection_seconds: 5, enabled: true } } };
  assert.deepEqual(scopePublicSettings(nested, 'foret'), {
    learning: { gating: { reflection_seconds: 5 } },
  });
  for (const produit of ['gl', 'plan', 'staff', 'enov']) {
    assert.deepEqual(scopePublicSettings(nested, produit), {}, produit);
  }
});
