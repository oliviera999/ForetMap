'use strict';

/**
 * P10 (audit G&L du 19/11/2026, repris au lot 5 du 30/11) — repères numérotés : la destination
 * d'un déplacement joueur est celle du dernier jet (GL4). Le jet est « en attente » tant
 * qu'aucun `move` de l'équipe ne le suit. Un déplacement automatique d'effet de case
 * (`payload.source = 'marker_effect'`) ou un déplacement de sort (`payload.spell`) ne doit pas
 * consommer ce jet : sinon l'équipe ne peut plus avancer pour le tour (« Lancez les dés avant de
 * déplacer la mascotte »). La destination reste calculée depuis la position courante. Un `move`
 * du MJ continue, lui, de consommer le jet. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne, withTransaction } = require('../database');
const {
  invalidateGameplayCache,
  invalidateModulesCache,
  setGameplayCacheForTests,
  setModulesCacheForTests,
} = require('../lib/glSettings');
const { sortMarkersByPath, targetMarkerAfterDice } = require('../lib/shared/glBoardPathCore');
const { applyMarkerEffectAutoMoveTx } = require('../lib/glMarkerEffectAutoMove');
const {
  createGlAdmin,
  createGlClass,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  createGlPlayer,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

let ctx;

before(async () => {
  await initSchema();
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const admin = await createGlAdmin({ email: `p10.mj.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe P10 ${stamp}` });
  const { chapter } = await createGlChapterWithMarker({
    slug: `p10-ch-${stamp}`,
    title: `Chapitre P10 ${stamp}`,
    markerLabel: 'Départ',
  });
  await execute('UPDATE gl_chapter_markers SET order_index = 0 WHERE chapter_id = ?', [chapter.id]);
  for (let i = 1; i <= 40; i += 1) {
    await execute(
      `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description, order_index)
       VALUES (?, ?, 40, 'point', ?, 'case', ?)`,
      [chapter.id, 1 + i * 2, `Case ${i}`, i],
    );
  }
  const { game, teams } = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: chapter.id,
    createdBy: admin.id,
    status: 'live',
    teams: [{ name: 'Équipe P10' }],
  });
  await execute(
    "UPDATE gl_games SET board_movement_mode = 'numbered_path', board_path_start_index = 0 WHERE id = ?",
    [game.id],
  );
  const player = await createGlPlayer({ classId: cls.id, pseudo: `p10-${stamp}` });
  await assignPlayerToGameTeam({ gameId: game.id, teamId: teams[0].id, playerId: player.id });
  const { playerToken, adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.game.manage', 'gl.event.emit'],
    playerId: player.id,
    playerPseudo: player.pseudo,
    teamId: teams[0].id,
  });
  const markers = sortMarkersByPath(
    await queryAll(
      'SELECT id, order_index, label, x_pct, y_pct FROM gl_chapter_markers WHERE chapter_id = ?',
      [chapter.id],
    ),
  );
  ctx = {
    gameId: Number(game.id),
    teamId: Number(teams[0].id),
    game: await queryOne('SELECT * FROM gl_games WHERE id = ?', [game.id]),
    markers,
    playerToken,
    adminToken,
  };
  setGameplayCacheForTests({ mascotMoveActor: 'players', turnsEnabled: false });
  setModulesCacheForTests({ virtualDiceEnabled: true });
});

after(() => {
  invalidateGameplayCache();
  invalidateModulesCache();
});

async function placer(markerIndex) {
  await execute(
    'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = NULL, position_y_pct = NULL WHERE id = ?',
    [ctx.markers[markerIndex].id, ctx.teamId],
  );
}

async function lancer() {
  const roll = await request(app)
    .post(`/api/gl/games/${ctx.gameId}/teams/${ctx.teamId}/dice-roll`)
    .set(auth(ctx.playerToken))
    .send({ count: 1 });
  assert.equal(roll.status, 201, JSON.stringify(roll.body));
  return Number(roll.body.payload.total);
}

async function destinationDepuisPositionCourante(total) {
  const team = await queryOne('SELECT id, position_marker_id FROM gl_teams WHERE id = ?', [
    ctx.teamId,
  ]);
  return targetMarkerAfterDice(ctx.markers, team, total, 0).marker;
}

function deplacer(markerId) {
  return request(app)
    .post(`/api/gl/games/${ctx.gameId}/teams/${ctx.teamId}/move`)
    .set(auth(ctx.playerToken))
    .send({ markerId });
}

test('jet, puis déplacement automatique d’effet de case : le jet reste en attente, la destination part de la position courante', async () => {
  await placer(0);
  const total = await lancer();
  const origin = ctx.markers[0];
  let autoMove;
  await withTransaction(async (tx) => {
    autoMove = await applyMarkerEffectAutoMoveTx(tx, {
      gameId: ctx.gameId,
      teamId: ctx.teamId,
      game: ctx.game,
      chapterMarkers: ctx.markers,
      moveDelta: 2,
      settings: { markerEffectAutoMoveEnabled: true },
      actorType: 'mj',
      actorId: 'test',
      originMarkerId: origin.id,
    });
  });
  assert.equal(autoMove?.applied, true, 'déplacement automatique appliqué');
  assert.equal(Number(autoMove.targetMarkerId), Number(ctx.markers[2].id));

  const cible = await destinationDepuisPositionCourante(total);
  assert.equal(Number(cible.id), Number(ctx.markers[2 + total].id));
  // L'ancienne destination (calculée avant l'auto-déplacement) n'est plus admise.
  const ancienne = ctx.markers[total];
  if (Number(ancienne.id) !== Number(cible.id)) {
    const refus = await deplacer(ancienne.id);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
  }
  const res = await deplacer(cible.id);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  // Le jet est consommé par ce déplacement joueur.
  const encore = await deplacer(ctx.markers[2 + total + 1].id);
  assert.equal(encore.status, 409);
});

test('jet, puis déplacement d’un sort sur l’équipe : le jet reste en attente', async () => {
  await placer(0);
  const total = await lancer();
  // Déplacement de sort tel que l'écrit `lib/glSpellEffectsApply.js` (payload.spell).
  await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'mj', 'test', 'move', ?, NOW())`,
    [
      ctx.gameId,
      ctx.teamId,
      JSON.stringify({ markerId: Number(ctx.markers[1].id), index: 1, spell: 'SORT-TEST' }),
    ],
  );
  await placer(1);
  const cible = await destinationDepuisPositionCourante(total);
  assert.equal(Number(cible.id), Number(ctx.markers[1 + total].id));
  const res = await deplacer(cible.id);
  assert.equal(res.status, 201, JSON.stringify(res.body));
});

test('jet, puis déplacement du MJ : le jet est consommé (comportement inchangé)', async () => {
  await placer(0);
  const total = await lancer();
  const mj = await request(app)
    .post(`/api/gl/games/${ctx.gameId}/events`)
    .set(auth(ctx.adminToken))
    .send({ teamId: ctx.teamId, eventType: 'move', payload: { markerId: ctx.markers[3].id } });
  assert.equal(mj.status, 201, JSON.stringify(mj.body));
  const cible = await destinationDepuisPositionCourante(total);
  const res = await deplacer(cible.id);
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.match(res.body.error, /Lancez les dés/);
});
