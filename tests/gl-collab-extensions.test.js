'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');

let adminToken = '';
let playerToken = '';
let gameId = null;
let chapterId = null;
const stamp = Date.now();

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({
    email: `gl.collab.${stamp}@ecole.local`,
    displayName: 'MJ Collab',
  });
  const cls = await createGlClass({
    name: `Classe Collab ${stamp}`,
    school: 'Ecole',
    adminId: admin.id,
  });
  const chapter = await queryOne("SELECT id FROM gl_chapters WHERE slug = 'foret-magique' LIMIT 1");
  chapterId = Number(chapter.id);
  const gameSeed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId,
    createdBy: admin.id,
    teams: [{ name: 'Equipe Collab', type: 'gnome' }],
  });
  gameId = Number(gameSeed.game.id);

  const player = await createGlPlayer({
    classId: cls.id,
    pseudo: `collab-player-${stamp}`,
    password: 'motdepasse123',
  });
  const tokens = await signTokens({
    adminId: admin.id,
    adminPermissions: [
      'gl.read',
      'gl.content.manage',
      'gl.team.manage',
      'gl.game.manage',
      'gl.settings.manage',
    ],
    playerId: player.id,
    playerPseudo: `collab-player-${stamp}`,
    playerPermissions: ['gl.read', 'gl.action.request'],
  });
  adminToken = tokens.adminToken;
  playerToken = tokens.playerToken;
});

test('commentaires de contexte retirés : route absente, ancien réglage sans effet', async () => {
  const cle = 'modules.context_comments_enabled';
  const staff = (method, url) =>
    request(app)[method](url).set('Authorization', `Bearer ${adminToken}`);
  await staff('get', `/api/gl/context-comments?contextType=gl_game&contextId=${gameId}`).expect(
    404,
  );
  await staff('post', '/api/gl/context-comments')
    .send({ contextType: 'gl_game', contextId: String(gameId), body: 'Coucou' })
    .expect(404);

  // Valeur laissée en base par une version d'avant.
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_by, updated_at)
     VALUES (?, 'false', NULL, NOW()) ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)`,
    [cle],
  );
  try {
    const config = await request(app).get('/api/gl/auth/config').expect(200);
    assert.ok(config.body.modules && !('contextCommentsEnabled' in config.body.modules));
    await staff('get', '/api/gl/admin/settings').expect(200);
    await staff('put', '/api/gl/admin/settings/modules.forum_enabled')
      .send({ value: true })
      .expect(200);
    // La clé retirée est inconnue, comme toute autre, et la ligne ancienne n'est pas touchée.
    await staff('put', `/api/gl/admin/settings/${cle}`).send({ value: true }).expect(400);
    const row = await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [cle]);
    assert.equal(row.value_json, 'false');
  } finally {
    await execute('DELETE FROM gl_settings WHERE `key` = ?', [cle]);
  }
});

test('GL forum: crée un sujet, ajoute un post, verrouille en MJ', async () => {
  const thread = await request(app)
    .post('/api/gl/forum/threads')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ title: `Sujet test ${stamp}`, body: 'Premier message' })
    .expect(201);
  const threadId = thread.body?.id;
  assert.ok(threadId);

  await request(app)
    .post(`/api/gl/forum/threads/${threadId}/posts`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ body: 'Réponse MJ' })
    .expect(201);

  const detail = await request(app)
    .get(`/api/gl/forum/threads/${threadId}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual((detail.body?.posts || []).length, 2);

  await request(app)
    .patch(`/api/gl/forum/threads/${threadId}/lock`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ locked: true })
    .expect(200);

  await request(app)
    .post(`/api/gl/forum/threads/${threadId}/posts`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ body: 'Post bloqué ?' })
    .expect(409);
});

test('GL tutorials: CRUD admin + accusé de lecture joueur', async () => {
  const created = await request(app)
    .post('/api/gl/tutorials')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      slug: `tuto-collab-${stamp}`,
      title: 'Tutoriel collab',
      bodyMarkdown: '# Bienvenue',
      chapterId,
    })
    .expect(201);
  const tutorialId = created.body?.id;
  assert.ok(tutorialId);

  await request(app)
    .post(`/api/gl/learning/tutorials/${tutorialId}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ confirm: true })
    .expect(200);

  const reads = await request(app)
    .get('/api/gl/tutorials/me/read-ids')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok((reads.body?.ids || []).includes(tutorialId));

  await request(app)
    .delete(`/api/gl/tutorials/${tutorialId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

test('GL journal: GET /api/gl/journal/games/:id liste les évènements', async () => {
  const res = await request(app)
    .get(`/api/gl/journal/games/${gameId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.ok(Array.isArray(res.body?.events));
  assert.strictEqual(typeof res.body?.total, 'number');
});

test('GL kingdom-map: CRUD zones avec points %', async () => {
  const points = [
    { x: 10, y: 10 },
    { x: 90, y: 10 },
    { x: 50, y: 90 },
  ];
  const created = await request(app)
    .post('/api/gl/kingdom-map/zones')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ chapterId, label: 'Royaume du Nord', points, color: '#0ea5e9' })
    .expect(201);
  const zoneId = created.body?.id;
  assert.ok(zoneId);
  assert.deepStrictEqual(created.body?.points, points);

  const listed = await request(app)
    .get(`/api/gl/kingdom-map/zones?chapterId=${chapterId}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok((listed.body?.zones || []).some((zone) => zone.id === zoneId));

  const updated = await request(app)
    .put(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ label: 'Royaume renommé' })
    .expect(200);
  assert.strictEqual(updated.body?.label, 'Royaume renommé');

  const reshapedPoints = [
    { x: 12, y: 12 },
    { x: 88, y: 15 },
    { x: 48, y: 84 },
    { x: 18, y: 62 },
  ];
  const updatedPoints = await request(app)
    .put(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ points: reshapedPoints })
    .expect(200);
  assert.deepStrictEqual(updatedPoints.body?.points, reshapedPoints);

  await request(app)
    .delete(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

test('GL kingdom-map: refuse points hors plage', async () => {
  await request(app)
    .post('/api/gl/kingdom-map/zones')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      chapterId,
      label: 'Hors plage',
      points: [
        { x: -1, y: 50 },
        { x: 50, y: 50 },
        { x: 50, y: 150 },
      ],
    })
    .expect(400);
});

test('GL kingdom-map: musique de zone — CRUD musicUrl et musicVolume', async () => {
  const points = [
    { x: 20, y: 20 },
    { x: 80, y: 20 },
    { x: 50, y: 80 },
  ];
  const musicUrl = '/uploads/media-library/audio/2026/05/test-ambiance.mp3';
  const musicUrl2 = '/uploads/media-library/audio/2026/05/test-ambiance-2.mp3';
  const created = await request(app)
    .post('/api/gl/kingdom-map/zones')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      chapterId,
      label: 'Zone musicale',
      points,
      musicUrl,
      musicVolume: 0.55,
    })
    .expect(201);
  const zoneId = created.body?.id;
  assert.strictEqual(created.body?.musicUrl, musicUrl);
  assert.deepStrictEqual(created.body?.musicUrls, [musicUrl]);
  assert.strictEqual(created.body?.musicVolume, 0.55);

  const updated = await request(app)
    .put(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ musicVolume: 0.9 })
    .expect(200);
  assert.strictEqual(updated.body?.musicVolume, 0.9);
  assert.strictEqual(updated.body?.musicUrl, musicUrl);

  const playlist = await request(app)
    .put(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ musicUrls: [musicUrl, musicUrl2] })
    .expect(200);
  assert.deepStrictEqual(playlist.body?.musicUrls, [musicUrl, musicUrl2]);
  assert.strictEqual(playlist.body?.musicUrl, musicUrl);

  const cleared = await request(app)
    .put(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ musicUrl: null })
    .expect(200);
  assert.strictEqual(cleared.body?.musicUrl, null);
  assert.deepStrictEqual(cleared.body?.musicUrls, []);

  await request(app)
    .delete(`/api/gl/kingdom-map/zones/${zoneId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

test('GL kingdom-map: refuse musicUrl invalide', async () => {
  const points = [
    { x: 15, y: 15 },
    { x: 85, y: 15 },
    { x: 50, y: 85 },
  ];
  await request(app)
    .post('/api/gl/kingdom-map/zones')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      chapterId,
      label: 'Zone audio invalide',
      points,
      musicUrl: '/uploads/media-library/image/2026/05/not-audio.mp3',
    })
    .expect(400);
});
