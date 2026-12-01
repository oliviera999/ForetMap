'use strict';

/**
 * S11 (audit G&L du 19/11/2026, repris au lot 5 du 30/11) : après le geste du prof sur une
 * bourse, la route émettait « le dernier évènement de la partie », relu hors transaction. Un
 * évènement écrit par une autre requête entre le commit et cette relecture était émis à sa place
 * (et le `vitality_change` jamais). Rejeu déterministe : `withTransaction` est enveloppé AVANT le
 * chargement des routes pour insérer un évènement concurrent juste après le commit ; l'émission
 * temps réel est capturée de la même façon. Couvre aussi « hors Tenir, rien ne change » : le
 * payload d'une partie classique n'est pas marqué privé. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

// Enveloppes posées avant `require('../server')` : les routes déstructurent ces fonctions au
// chargement.
const database = require('../database');
const realtime = require('../lib/realtime');

let apresCommit = null;
const withTransactionOrigine = database.withTransaction;
database.withTransaction = async (...args) => {
  const out = await withTransactionOrigine(...args);
  if (apresCommit) {
    const hook = apresCommit;
    apresCommit = null;
    await hook();
  }
  return out;
};
const emis = [];
const emitOrigine = realtime.emitGlGameEvent;
realtime.emitGlGameEvent = (gameId, payload) => {
  emis.push({ gameId: Number(gameId), payload });
  return emitOrigine(gameId, payload);
};

const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = database;
const { createTenirGame, setGlSetting } = require('./helpers/glTenirFixtures');
const {
  createGlAdmin,
  createGlClass,
  createGlGameWithTeams,
  createGlPlayer,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

function evenementConcurrent(gameId) {
  return async () => {
    await execute(
      `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
       VALUES (?, NULL, 'mj', 'concurrent', 'narration', ?, NOW())`,
      [gameId, JSON.stringify({ text: 'évènement concurrent' })],
    );
  };
}

for (const cible of ['player', 'team']) {
  test(`vitality/${cible} : l'évènement émis est le vitality_change du geste, pas le dernier de la partie`, async () => {
    const eleve = ctx.players[0];
    emis.length = 0;
    apresCommit = evenementConcurrent(ctx.game.id);
    const res = await request(app)
      .post(`/api/gl/games/${ctx.game.id}/vitality/${cible}`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send(
        cible === 'player'
          ? { playerId: eleve.id, powerDelta: 1, reason: 'geste de test S11' }
          : { teamId: eleve.teamId, powerDelta: 1, reason: 'geste de test S11' },
      );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(apresCommit, null, 'l’évènement concurrent a bien été inséré');
    const concurrent = await queryOne(
      "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'narration' ORDER BY id DESC LIMIT 1",
      [ctx.game.id],
    );
    const geste = await queryOne(
      "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'vitality_change' ORDER BY id DESC LIMIT 1",
      [ctx.game.id],
    );
    assert.ok(Number(concurrent.id) > Number(geste.id), 'le concurrent est bien le dernier');
    const pourLaPartie = emis.filter((e) => e.gameId === Number(ctx.game.id));
    assert.equal(pourLaPartie.length, 1, JSON.stringify(pourLaPartie));
    assert.equal(pourLaPartie[0].payload.eventType, 'vitality_change');
    assert.equal(Number(pourLaPartie[0].payload.id), Number(geste.id));
    // Partie « Tenir » : l'évènement est privé (S13), son delta reste public.
    assert.equal(pourLaPartie[0].payload.payload.private, true);
    assert.deepEqual(pourLaPartie[0].payload.payload.publicKeys, ['healthDelta', 'powerDelta']);
  });
}

test('hors « Tenir » : le payload de vitality_change est inchangé (ni private ni publicKeys)', async () => {
  const stamp = Date.now();
  await setGlSetting('gameplay.vitality_enabled', true);
  const admin = await createGlAdmin({
    email: `mj.vitalite.s11.${stamp}@ecole.local`,
    displayName: 'MJ',
  });
  const cls = await createGlClass({
    name: `Classe S11 ${stamp}`,
    school: 'Ecole',
    adminId: admin.id,
  });
  const chapter = await queryOne("SELECT id FROM gl_chapters WHERE slug = 'foret-magique' LIMIT 1");
  const seed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    name: `Partie S11 ${stamp}`,
    createdBy: admin.id,
    status: 'live',
    teams: [{ name: 'Équipe', type: 'gnome', color: '#65a30d' }],
  });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `s11-${stamp}` });
  await assignPlayerToGameTeam({
    gameId: seed.game.id,
    teamId: seed.teams[0].id,
    playerId: player.id,
  });
  const { adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.game.manage', 'gl.event.emit'],
  });
  emis.length = 0;
  apresCommit = evenementConcurrent(seed.game.id);
  const res = await request(app)
    .post(`/api/gl/games/${seed.game.id}/vitality/player`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ playerId: player.id, healthDelta: 1, reason: 'soin' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const pourLaPartie = emis.filter((e) => e.gameId === Number(seed.game.id));
  assert.equal(pourLaPartie.length, 1);
  assert.equal(pourLaPartie[0].payload.eventType, 'vitality_change');
  const payload = pourLaPartie[0].payload.payload;
  assert.equal(payload.private, undefined);
  assert.equal(payload.publicKeys, undefined);
  assert.equal(payload.reason, 'soin');
  assert.equal(payload.results.length, 1);
});
