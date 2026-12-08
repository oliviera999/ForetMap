'use strict';

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { initSchema, execute, queryAll } = require('../database');
const {
  getGameplaySettings,
  invalidateGameplayCache,
  setGameplayCacheForTests,
  DEFAULT_GAMEPLAY,
  camelKeyFor,
  settingKeyForCamel,
} = require('../lib/glSettings');

/** Lignes `gameplay.%` présentes avant la suite, remises en sortie (T5, audit du 02/12). */
let sauvegarde = [];

before(async () => {
  await initSchema();
  sauvegarde = await queryAll(
    "SELECT `key`, value_json, updated_by, updated_at FROM gl_settings WHERE `key` LIKE 'gameplay.%'",
  );
  await execute("DELETE FROM gl_settings WHERE `key` LIKE 'gameplay.%'");
  invalidateGameplayCache();
});

after(async () => {
  // La suite vide les réglages de jeu pour éprouver les défauts : elle les remet tels quels,
  // pour que les fichiers suivants voient la base que les migrations ont posée.
  await execute("DELETE FROM gl_settings WHERE `key` LIKE 'gameplay.%'");
  for (const row of sauvegarde) {
    await execute(
      'INSERT INTO gl_settings (`key`, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)',
      [row.key, row.value_json, row.updated_by, row.updated_at],
    );
  }
  invalidateGameplayCache();
});

test('glSettings mappe bien les clés camel <-> SQL', () => {
  assert.strictEqual(camelKeyFor('gameplay.turns_enabled'), 'turnsEnabled');
  assert.strictEqual(settingKeyForCamel('scoringEnabled'), 'gameplay.scoring_enabled');
});

test('glSettings retourne les valeurs par défaut si table vide', async () => {
  const settings = await getGameplaySettings({ forceRefresh: true });
  assert.deepStrictEqual(settings, DEFAULT_GAMEPLAY);
});

test('invalidateGameplayCache recharge depuis la BDD', async () => {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.turns_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateGameplayCache();
  const settings = await getGameplaySettings();
  assert.strictEqual(settings.turnsEnabled, true);
});

test('setGameplayCacheForTests surcharge le cache en mémoire', async () => {
  setGameplayCacheForTests({ narrationEnabled: true });
  const settings = await getGameplaySettings();
  assert.strictEqual(settings.narrationEnabled, true);
  setGameplayCacheForTests(null);
});
