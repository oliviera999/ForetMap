'use strict';

// Mondes visités d'un élève : GET /api/gl/biomes/visited. Fixtures anonymes.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const slug = (i) => `mv${i}_${stamp}`;
let admin;
let classId;
const mondes = [];

async function lire(token) {
  const res = await request(app)
    .get('/api/gl/biomes/visited')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.worlds;
}

async function eleve(nom, parties) {
  const player = await createGlPlayer({ classId, pseudo: `${nom}-${stamp}` });
  for (const { gameId, teamId } of parties) {
    await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });
  }
  return signTokens({
    adminId: admin.id,
    playerId: player.id,
    playerPseudo: player.pseudo,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  });
}

before(async () => {
  await initSchema();
  admin = await createGlAdmin({ email: `mv.${stamp}@ecole.local`, displayName: 'MJ Mondes' });
  classId = (await createGlClass({ name: `Classe MV ${stamp}`, adminId: admin.id })).id;
  // 0 : terminé ; 1 : en cours ; 2 : brouillon ; 3 : terminé, sans biome.
  for (const [i, status] of ['ended', 'live', 'draft', 'ended'].entries()) {
    const biomeSlugs = i === 3 ? [] : [slug(i)];
    for (const s of biomeSlugs) {
      await execute('INSERT INTO gl_biomes (slug, nom, order_index) VALUES (?, ?, 999)', [
        s,
        `Biome ${i}`,
      ]);
    }
    const { chapter } = await createGlChapterWithMarker({
      slug: `mv-${i}-${stamp}`,
      title: `Monde ${i}`,
      biomeSlugs,
    });
    await execute('UPDATE gl_chapters SET order_index = ? WHERE id = ?', [10 - i, chapter.id]);
    const { game, teams } = await createGlGameWithTeams({
      classId,
      chapterId: chapter.id,
      createdBy: admin.id,
      name: `Partie MV ${i} ${stamp}`,
      status,
      teams: [{ name: 'Equipe' }],
    });
    mondes.push({ chapterId: Number(chapter.id), gameId: game.id, teamId: teams[0].id });
  }
});

test('mondes des parties jouées, dans l’ordre du voyage, sans brouillon ni monde sans biome', async () => {
  const { playerToken } = await eleve('joueur-a', mondes);
  assert.deepEqual(await lire(playerToken), [
    {
      chapterId: mondes[1].chapterId,
      title: 'Monde 1',
      plateauNumber: null,
      biomes: [{ slug: slug(1), nom: 'Biome 1' }],
    },
    {
      chapterId: mondes[0].chapterId,
      title: 'Monde 0',
      plateauNumber: null,
      biomes: [{ slug: slug(0), nom: 'Biome 0' }],
    },
  ]);
});

test('chacun les siens : un élève sans partie, ou le prof, n’en a aucun', async () => {
  const { playerToken, adminToken } = await eleve('joueur-b', []);
  assert.deepEqual(await lire(playerToken), []);
  assert.deepEqual(await lire(adminToken), []);
});

test('sans connexion : refusé', async () => {
  const res = await request(app).get('/api/gl/biomes/visited');
  assert.equal(res.status, 401);
});
