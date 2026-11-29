'use strict';

/**
 * Chantier G&L « décisions », lot moteur-1, étape 3 (décision 18 du 23/11) — au tableau, l'ordre
 * du tour ne boucle plus : après la dernière équipe, « équipe suivante » est refusée
 * (409 `FIN_DE_L_ORDRE`, « Toutes les équipes ont joué. ») sans rien écrire ; le prof passe au
 * voile par le geste de phase.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    ctx.game.id,
  ]);
});

async function compteEvenements() {
  const row = await queryOne('SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ?', [
    ctx.game.id,
  ]);
  return Number(row.n);
}

test('4 équipes : 3 « suivante » amènent la 4e ; une 4e « suivante » est refusée sans rien écrire', async () => {
  const ouvert = await request(app).post(api('/tenir/tour/ouvrir')).set(auth(ctx.adminToken));
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  const ordre = ouvert.body.ordre.map(Number);
  assert.equal(ordre.length, 4);
  assert.equal(ouvert.body.equipeActiveId, ordre[0]);
  const jeu = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'jeu' });
  assert.equal(jeu.status, 200, JSON.stringify(jeu.body));

  for (let i = 1; i < 4; i += 1) {
    const res = await request(app)
      .post(api('/tenir/tour/equipe-suivante'))
      .set(auth(ctx.adminToken));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.equipeActiveId, ordre[i]);
  }

  // Arrivée en suspens de la dernière équipe : le refus ne doit pas l'appliquer.
  const derniere = ordre[3];
  const team = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [derniere]);
  const ins = await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'arrivee_suspendue', ?, ?, NOW())`,
    [
      ctx.game.id,
      derniere,
      JSON.stringify({
        markerId: ctx.markers[3].id,
        fromMarkerId: team.position_marker_id,
        index: 3,
        total: 3,
        faces: [1, 2],
        mode: 'serveur',
      }),
    ],
  );
  const avant = await compteEvenements();

  const refus = await request(app)
    .post(api('/tenir/tour/equipe-suivante'))
    .set(auth(ctx.adminToken));
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'FIN_DE_L_ORDRE');
  assert.equal(refus.body.error, 'Toutes les équipes ont joué.');

  const round = await queryOne(
    'SELECT equipe_active_id, phase FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  assert.equal(Number(round.equipe_active_id), derniere, 'l’équipe active ne change pas');
  assert.equal(round.phase, 'jeu');
  const game = await queryOne('SELECT current_team_id FROM gl_games WHERE id = ?', [ctx.game.id]);
  assert.equal(Number(game.current_team_id), derniere);
  assert.equal(await compteEvenements(), avant, 'aucun évènement écrit');
  const suspens = await queryOne('SELECT payload_json FROM gl_game_tenir_effets WHERE id = ?', [
    ins.insertId,
  ]);
  const payload = JSON.parse(suspens.payload_json);
  assert.equal(payload.issue, undefined, 'l’arrivée reste en suspens');
  const pos = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [derniere]);
  assert.equal(pos.position_marker_id, team.position_marker_id, 'la mascotte n’a pas bougé');

  // Le prof passe au voile : le geste de phase, lui, applique l'arrivée restée en suspens.
  const souffle = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', faces: [2] });
  assert.equal(souffle.status, 200, JSON.stringify(souffle.body));
  const apres = await queryOne('SELECT payload_json FROM gl_game_tenir_effets WHERE id = ?', [
    ins.insertId,
  ]);
  assert.ok(JSON.parse(apres.payload_json).issue, 'l’arrivée se règle au passage au voile');
});
