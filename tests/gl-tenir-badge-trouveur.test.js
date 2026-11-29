'use strict';

/**
 * « Tenir à deux » — l'élève saisi pour la fouille (`PUT …/tenir/tour/operateurs`) et le
 * compteur hérité `pages_trouvees_operateur` (badge `trouveur` de `gl_tenir_badges`).
 *
 * Depuis le 24/11/2026, l'Éclaireuse ou l'Éclaireur fouille : les noms techniques
 * (`operateurs_json`, rôle `operateur`, source `pages_trouvees_operateur`) sont historiques et
 * désignent l'élève qui fouille. Ce test épingle le calcul, qui n'a pas changé : une page
 * trouvée compte pour l'élève saisi à ce tour, pas pour ses coéquipiers. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let ctx;
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), playerCount: 8 });
  await ouvrirTourEnJeu(request, app, ctx);
});

after(async () => {
  await db.execute('DELETE FROM gl_game_events WHERE game_id = ?', [ctx.game.id]);
});

async function pageTrouvee(teamId, roundNumber) {
  await db.execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'team', ?, 'page_trouvee', ?, NOW())`,
    [ctx.game.id, teamId, `equipe-${teamId}`, JSON.stringify({ roundNumber })],
  );
}

test('l’élève saisi pour la fouille : clé et rôle historiques, réservés au prof', async () => {
  const team = ctx.teams[0];
  const [saisi] = ctx.players.filter((p) => p.teamId === Number(team.id));
  const eleve = await request(app)
    .put(api('/tenir/tour/operateurs'))
    .set(auth(saisi.token))
    .send({ teamId: team.id, playerId: saisi.id });
  assert.equal(eleve.status, 403);

  const prof = await request(app)
    .put(api('/tenir/tour/operateurs'))
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id, playerId: saisi.id });
  assert.equal(prof.status, 200, JSON.stringify(prof.body));
  assert.deepEqual(prof.body.operateurs[String(team.id)], {
    playerId: saisi.id,
    role: 'operateur',
  });
  // Un élève ne lit pas qui est saisi ; le prof, si.
  const vueEleve = await request(app).get(api('/tenir/tour')).set(auth(saisi.token));
  assert.equal(vueEleve.body.round.operateurs, null);
  const vueProf = await request(app).get(api('/tenir/tour')).set(auth(ctx.adminToken));
  assert.equal(Number(vueProf.body.round.operateurs[String(team.id)].playerId), saisi.id);
});

test('`pages_trouvees_operateur` : les pages du tour comptent pour l’élève saisi, pas pour ses coéquipiers', async () => {
  const team = ctx.teams[0];
  const [saisi, autre] = ctx.players.filter((p) => p.teamId === Number(team.id));
  const autreEquipe = ctx.teams[1];
  const round = await db.queryOne('SELECT current_round_number AS r FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  const tour = Number(round.r);
  assert.ok(tour > 0);

  await pageTrouvee(team.id, tour);
  await pageTrouvee(team.id, tour);
  // Une page d'une autre équipe, et une page d'un tour où personne n'était saisi : hors compte.
  await pageTrouvee(autreEquipe.id, tour);
  await pageTrouvee(team.id, tour + 7);

  assert.equal(await TENIR_BADGE_SOURCES.pages_trouvees_operateur(db, saisi.id), 2);
  assert.equal(await TENIR_BADGE_SOURCES.pages_trouvees_operateur(db, autre.id), 0);

  // La saisie retirée (playerId nul), plus rien ne compte pour ce tour.
  const retire = await request(app)
    .put(api('/tenir/tour/operateurs'))
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id, playerId: null });
  assert.equal(retire.status, 200);
  assert.equal(retire.body.operateurs[String(team.id)], undefined);
  assert.equal(await TENIR_BADGE_SOURCES.pages_trouvees_operateur(db, saisi.id), 0);
});
