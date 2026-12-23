'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { loadDefaultHelpConfig, normalizeHelpConfig, PANEL_IDS } = require('../lib/helpContent');
const { resetBrandCache } = require('../lib/brand');

test('loadDefaultHelpConfig contient tooltips, panneaux et hints carte', () => {
  const defaults = loadDefaultHelpConfig();
  assert.ok(defaults.tooltips['header.userBadge']?.text);
  assert.ok(defaults.panels.map?.title);
  assert.equal(typeof defaults.mapCanvasHints.drawZoneMin, 'string');
  assert.ok(defaults.realtime.live);
});

test('normalizeHelpConfig fusionne avec les défauts', () => {
  const normalized = normalizeHelpConfig({
    quickTips: { map: 'Astuce carte custom' },
  });
  assert.equal(normalized.quickTips.map, 'Astuce carte custom');
  assert.ok(normalized.tooltips['map.zoomIn']?.text);
  assert.ok(PANEL_IDS.includes('tasks'));
});

test('normalizeHelpConfig garde les items de panneau', () => {
  const normalized = normalizeHelpConfig({
    panels: {
      visit: {
        title: 'Visite perso',
        items: [{ text: 'Ligne 1' }],
      },
    },
  });
  assert.equal(normalized.panels.visit.title, 'Visite perso');
  assert.equal(normalized.panels.visit.items[0].text, 'Ligne 1');
});

test('les défauts d’aide portent le nom du logiciel installé, sans jeton oublié', () => {
  const saved = process.env.FORETMAP_BRAND_APP_NAME;
  const logoutTextFor = (appName) => {
    if (appName === undefined) delete process.env.FORETMAP_BRAND_APP_NAME;
    else process.env.FORETMAP_BRAND_APP_NAME = appName;
    resetBrandCache();
    const defaults = loadDefaultHelpConfig();
    assert.ok(!JSON.stringify(defaults).includes('{app}'));
    // Jeton rempli par le front : il doit traverser le serveur intact.
    assert.match(defaults.mapCanvasHints.drawZoneReady, /\{count\}/);
    return defaults.tooltips['header.logout'].text;
  };
  try {
    assert.equal(logoutTextFor(undefined), 'Quitter ForêtMap proprement.');
    assert.equal(logoutTextFor('EdenMap'), 'Quitter EdenMap proprement.');
    assert.equal(logoutTextFor(''), 'Quitter l’application proprement.');
  } finally {
    logoutTextFor(saved);
  }
});
