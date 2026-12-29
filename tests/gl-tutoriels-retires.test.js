'use strict';

/**
 * T21 (audit des transferts FM ↔ G&L, 29/12/2026) — le module Tutoriels de G&L est retiré.
 *
 * La table `gl_tutorials` reste (retour arrière du code possible) et de vieilles valeurs
 * `tutorial` peuvent traîner en base : accusés, liens de QCM, politiques, verrous, imports du
 * journal, réglages. Aucun lecteur ne doit tomber dessus.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');
const { getGlModulesSettings, getGameplaySettings } = require('../lib/glSettings');
const { setGlSetting } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const REF = String(stamp).slice(-9);
const QUESTION = `T21${String(stamp).slice(-8)}`;
const CANAUX = 'gameplay.lore_feuillet_acquisition_channels';
let adminToken = '';
let playerToken = '';
let playerId = null;

const get = (path, token) =>
  request(app)
    .get(path)
    .set('Authorization', `Bearer ${token || adminToken}`);

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `t21.admin.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe T21 ${stamp}`, adminId: admin.id });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `joueur-a-${stamp}` });
  playerId = Number(player.id);
  ({ adminToken, playerToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage', 'gl.settings.manage', 'gl.players.manage'],
    playerId,
  }));

  await execute(
    `INSERT INTO gl_learning_acknowledgements
       (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'tutorial', ?, NOW())`,
    [String(playerId), REF],
  );
  await execute(
    `INSERT INTO gl_resource_question_links
       (question_dataset, resource_type, resource_ref, question_code, is_gating, status)
     VALUES ('qcm', 'tutorial', ?, ?, 1, 'approved')`,
    [REF, QUESTION],
  );
  await execute(
    `INSERT INTO gl_resource_gating_cooldowns
       (reader_user_type, reader_user_id, resource_type, resource_ref, locked_until)
     VALUES ('gl_player', ?, 'tutorial', ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))`,
    [String(playerId), REF],
  );
  await execute(
    `INSERT INTO gl_player_journal_imports (player_id, resource_type, resource_ref, title, created_at)
     VALUES (?, 'tutorial', ?, 'Titre gardé', NOW())`,
    [playerId, REF],
  );
  await setGlSetting('modules.tutorials_enabled', true);
  await setGlSetting(CANAUX, ['tutorial', 'species']);
});

after(async () => {
  await execute("DELETE FROM gl_resource_question_links WHERE resource_type = 'tutorial'", []);
  await execute("DELETE FROM gl_resource_gating_cooldowns WHERE resource_type = 'tutorial'", []);
  await execute("DELETE FROM gl_learning_acknowledgements WHERE target_type = 'tutorial'", []);
  await execute('DELETE FROM gl_settings WHERE `key` IN (?, ?)', [
    'modules.tutorials_enabled',
    CANAUX,
  ]);
});

test('les routes du module n’existent plus ; la table, si', async () => {
  await get('/api/gl/tutorials').expect(404);
  await request(app)
    .post(`/api/gl/learning/tutorials/${REF}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ confirm: true })
    .expect(404);
  await request(app)
    .post(`/api/gl/learning/mark/tutorial/${REF}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ confirm: true })
    .expect(400);
  const row = await queryOne('SELECT COUNT(*) AS n FROM gl_tutorials', []);
  assert.ok(row, 'la table gl_tutorials reste en place');
});

test('ancien accusé, ancien verrou, ancien import : les écrans de l’élève répondent', async () => {
  const me = await get('/api/gl/learning/me', playerToken).expect(200);
  assert.equal(me.body.tutorial_ids, undefined);
  assert.deepEqual(me.body.species_codes, []);

  const stats = await get('/api/gl/stats/me', playerToken).expect(200);
  assert.equal(stats.body.stats.species_learned, 0);
  assert.equal('tutorials_read' in stats.body.stats, false);

  const journal = await get('/api/gl/player-journal/me', playerToken).expect(200);
  const importe = journal.body.imports.find((i) => i.resourceType === 'tutorial');
  assert.equal(importe?.title, 'Titre gardé', 'le titre figé reste affiché');
  await get('/api/gl/player-journal/me/imports/refs', playerToken).expect(200);
});

test('ancien lien et ancien verrou : l’écran du prof les liste et peut les ôter', async () => {
  const liste = await get(`/api/gl/learning-links?questionCode=${QUESTION}`).expect(200);
  const lien = liste.body.links.find((l) => l.resource_ref === REF);
  assert.equal(lien?.resource_type, 'tutorial');
  await get('/api/gl/learning-links/locks').expect(200);
  const reglages = await get('/api/gl/learning-links/settings').expect(200);
  assert.ok(!reglages.body.resource_types.includes('tutorial'));
  await request(app)
    .delete(`/api/gl/learning-links/${lien.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

test('anciens réglages : ignorés à la lecture, refusés à l’écriture', async () => {
  const modules = await getGlModulesSettings();
  assert.equal('tutorialsEnabled' in modules, false);
  const gameplay = await getGameplaySettings();
  assert.deepEqual(gameplay.loreFeuilletAcquisitionChannels, ['species']);
  await get('/api/gl/admin/settings').expect(200);
  await get('/api/gl/auth/config').expect(200);
  await request(app)
    .put('/api/gl/admin/settings/modules.tutorials_enabled')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ value: true })
    .expect(400);
});
