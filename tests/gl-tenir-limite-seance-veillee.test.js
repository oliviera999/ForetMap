'use strict';

/**
 * Audit du 02/12/2026, S26 (décision du prof du 01/12 : **inchangé**) — un sort lancé en veillée
 * compte, pour les limites « par séance », dans la séance de la veillée (son
 * `cast_round_number`), même s'il vaut toute la séance suivante (S4). Ce test fige ce
 * comportement : il est vert sur `main` et doit le rester tant que la décision tient.
 *
 * - « Question » (SL004, 1 par séance et par équipe) au tour 1 par l'équipe 0 → lancé ;
 * - en veillée 1, l'équipe 0 → 409 `SPELL_LIMITE`, avant tout débit ;
 * - en veillée 1, l'équipe 3 → lancé (compté au tour 1) ;
 * - au tour 2, l'équipe 3 → lancé encore (deux « Question » d'elle attendent le prof dans la
 *   séance 2 : c'est l'asymétrie acceptée) ; un troisième → 409.
 *
 * Exception documentée : le Mentorat traite la veillée comme la séance suivante
 * (`seanceCourante`, `lib/glLettreMentorat.js`). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll } = require('../database');
const { createTenirGame, ouvrirTourEnJeu, setPlayerBourses } = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const membres = (i) => ctx.players.filter((p) => Number(p.teamId) === Number(ctx.teams[i].id));
const phase = (body) =>
  request(app).post(api('/tenir/tour/phase')).set(auth(ctx.adminToken)).send(body);

const ouvrirPot = (i) =>
  request(app)
    .post(api('/spell-casts/drafts'))
    .set(auth(membres(i)[0].token))
    .send({ spellCode: 'SL004', teamId: ctx.teams[i].id });

async function lancer(i) {
  const d = await ouvrirPot(i);
  assert.equal(d.status, 201, JSON.stringify(d.body));
  const l = await request(app)
    .post(api(`/spell-casts/drafts/${d.body.draft.id}/launch`))
    .set(auth(membres(i)[0].token));
  assert.equal(l.status, 200, JSON.stringify(l.body));
  return Number(d.body.draft.id);
}

async function bourses() {
  const rows = await queryAll(
    `SELECT p.id, p.power_points FROM gl_players p
       INNER JOIN gl_team_members tm ON tm.player_id = p.id
      WHERE tm.game_id = ? ORDER BY p.id ASC`,
    [ctx.game.id],
  );
  return rows.map((r) => `${r.id}:${r.power_points}`);
}

/** Clôt le tour courant et recule sa clôture d'une minute (horodatages à la seconde). */
async function clore() {
  assert.equal((await phase({ phase: 'souffle', dort: true })).status, 200);
  assert.equal((await phase({ phase: 'clos' })).status, 200);
  await execute(
    `UPDATE gl_game_rounds SET ended_at = ended_at - INTERVAL 1 MINUTE
      WHERE game_id = ? AND round_number = (SELECT current_round_number FROM gl_games WHERE id = ?)`,
    [ctx.game.id, ctx.game.id],
  );
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  for (const p of ctx.players) await setPlayerBourses(p.id, 5, 8);
});

test('S26 : un sort de veillée compte dans la séance de la veillée pour les limites « par séance »', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  // Tour 1 : l'équipe 0 lance « Question » pendant le jeu.
  const pendant = await lancer(0);
  await execute(
    'UPDATE gl_spell_cast_drafts SET cast_at = NOW() - INTERVAL 2 MINUTE WHERE id = ?',
    [pendant],
  );
  await clore();

  // Veillée du tour 1 : l'équipe 0 l'a déjà lancé cette séance → refus avant tout débit.
  const avant = await bourses();
  const refus = await ouvrirPot(0);
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_LIMITE');
  assert.deepEqual(await bourses(), avant, 'rien n’est débité');

  // Veillée du tour 1 : l'équipe 3 ne l'a pas lancé → accepté, compté au tour 1.
  const veillee = await lancer(3);
  const ligne = await queryAll(
    'SELECT cast_round_number AS r FROM gl_spell_cast_drafts WHERE id = ?',
    [veillee],
  );
  assert.equal(Number(ligne[0].r), 1, 'compté dans la séance de la veillée');

  // Tour 2 : l'équipe 3 le relance (asymétrie acceptée), puis un troisième est refusé.
  await ouvrirTourEnJeu(request, app, ctx);
  await lancer(3);
  const troisieme = await ouvrirPot(3);
  assert.equal(troisieme.status, 409, JSON.stringify(troisieme.body));
  assert.equal(troisieme.body.code, 'SPELL_LIMITE');
});
