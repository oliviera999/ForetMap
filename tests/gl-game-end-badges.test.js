'use strict';

// Badges individuels à la clôture d'une partie (`POST /api/gl/games/:id/end`) : chaque membre est
// évalué tout de suite, en « Tenir à deux » comme en partie classique, sans attendre la passe de
// nuit ; l'échec d'un élève ne prive pas les autres et ne retient pas la clôture.
require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlGameWithTeams,
  createGlPlayer,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const { initSchema, execute, queryOne, queryAll } = db;
const stamp = Date.now();
const CHAPITRE = 'voyage.chapitres.1';

before(async () => {
  await initSchema();
});

const badgesDeFin = (playerIds) =>
  queryAll(
    `SELECT player_id, source_type, source_ref FROM gl_player_rewards
      WHERE reward_key = ? AND player_id IN (${playerIds.map(() => '?').join(', ')})`,
    [CHAPITRE, ...playerIds],
  );

const clore = (gameId, token) =>
  request(app)
    .post(`/api/gl/games/${gameId}/end`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);

test('partie classique : « Grande voyageuse / Grand voyageur » tombe à la clôture, pour chaque membre', async () => {
  const admin = await createGlAdmin({ email: `fin.badges.${stamp}@ecole.local` });
  const classe = await createGlClass({
    name: `Classe fin badges ${stamp}`,
    adminId: admin.id,
  });
  const slug = `fin-badges-${stamp}`;
  await execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, order_index, created_at, updated_at)
     VALUES (?, 'Fin badges', 2, 0, NOW(), NOW())`,
    [slug],
  );
  const chapitre = await queryOne('SELECT id FROM gl_chapters WHERE slug = ?', [slug]);
  const { game, teams } = await createGlGameWithTeams({
    classId: classe.id,
    chapterId: Number(chapitre.id),
    createdBy: admin.id,
    name: `Partie fin badges ${stamp}`,
    status: 'live',
    teams: [
      { name: 'Equipe A', type: 'gnome' },
      { name: 'Equipe B', type: 'unicorn' },
    ],
  });
  const ids = [];
  for (const [i, team] of teams.entries()) {
    const joueur = await createGlPlayer({
      classId: classe.id,
      pseudo: `joueur-fin-${i}-${stamp}`,
    });
    await assignPlayerToGameTeam({ gameId: game.id, teamId: team.id, playerId: joueur.id });
    ids.push(Number(joueur.id));
  }
  assert.equal((await badgesDeFin(ids)).length, 0);

  const { adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.game.manage'],
  });
  await clore(game.id, adminToken);

  const badges = await badgesDeFin(ids);
  assert.deepEqual(
    badges.map((b) => Number(b.player_id)).sort((a, b) => a - b),
    ids,
  );
  for (const b of badges) {
    assert.equal(b.source_type, 'game_ended');
    assert.equal(b.source_ref, String(game.id));
  }
});

test('« Tenir à deux » : l’échec d’un élève ne prive pas les autres, et la clôture aboutit', async () => {
  const ctx = await createTenirGame({ stamp: stamp + 1 });
  const ids = ctx.players.map((p) => Number(p.id));
  // Panne simulée à la lecture des badges du premier élève évalué.
  const reelle = db.queryAll;
  let enPanne = null;
  db.queryAll = (sql, params) => {
    if (/SELECT reward_key FROM gl_player_rewards/.test(sql)) {
      if (enPanne == null) enPanne = Number(params[0]);
      if (Number(params[0]) === enPanne) return Promise.reject(new Error('panne simulée'));
    }
    return reelle(sql, params);
  };
  try {
    await clore(ctx.game.id, ctx.adminToken);
  } finally {
    db.queryAll = reelle;
  }
  const recus = (await badgesDeFin(ids)).map((b) => Number(b.player_id)).sort((a, b) => a - b);
  assert.ok(ids.includes(enPanne));
  assert.deepEqual(
    recus,
    ids.filter((id) => id !== enPanne).sort((a, b) => a - b),
  );
  const partie = await queryOne('SELECT status FROM gl_games WHERE id = ?', [ctx.game.id]);
  assert.equal(partie.status, 'ended');
});
