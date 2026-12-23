'use strict';

/**
 * Chantier « pages », lot partage-1, étape 1 (DEC-177) : une page tenue entre dans les quatre
 * carnets, absents compris. Seuls les lecteurs gagnent leur gemme ; ni la Lumière, ni les
 * compteurs « page trouvée » des autres ne bougent. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { loadVoyageurCounts } = require('../lib/glVoyageur');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
  readPlayerBourses,
  setPlayerBourses,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const ZONE = 'cz-p1-01';
let ctx;
let page;

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await importExempleChasse(db, { game: ctx.game });
  await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir`)
    .set(auth(ctx.adminToken))
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  const zone = await db.queryOne(
    'SELECT id, feuillet_code FROM gl_chasse_zones WHERE zone_key = ?',
    [ZONE],
  );
  page = String(zone.feuillet_code);
  await db.execute(
    `UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ?, trouvee_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [ctx.teams[0].id, ctx.game.id, zone.id],
  );
  // L'exemple range aussi cette page chez le Passeur : on repart de carnets vides.
  await db.execute('DELETE FROM gl_game_feuillet_states WHERE game_id = ? AND feuillet_code = ?', [
    ctx.game.id,
    page,
  ]);
  for (const p of ctx.players) {
    await db.execute(
      'DELETE FROM gl_player_feuillet_states WHERE player_id = ? AND feuillet_code = ?',
      [p.id, page],
    );
    await setPlayerBourses(p.id, 4, 2);
  }
});

test('page tenue : dans les quatre carnets, sans une gemme de plus que celle des lecteurs', async () => {
  const licorne = ctx.players[2];
  const lumiere = () =>
    db.queryOne(
      "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type LIKE 'lumiere%'",
      [ctx.game.id],
    );
  const avant = await lumiere();
  const ouverte = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/chasse/pages/${ZONE}/ouvrir`)
    .set(auth(licorne.token))
    .expect(200);
  const { question } = ouverte.body;
  const tenue = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/chasse/pages/${ZONE}/tenir`)
    .set(auth(licorne.token))
    .send({
      presentationToken: question.presentationToken,
      questionCode: question.questionCode,
      choiceId: question.choices.find((c) => c.text === 'Que la forêt respire').id,
    });
  assert.equal(tenue.body.correct, true, JSON.stringify(tenue.body));

  const etats = await db.queryAll(
    `SELECT team_id, status, discovered_source FROM gl_game_feuillet_states
      WHERE game_id = ? AND feuillet_code = ? ORDER BY team_id`,
    [ctx.game.id, page],
  );
  assert.deepEqual(
    etats.map((e) => [Number(e.team_id), e.status, e.discovered_source]),
    ctx.teams
      .map((t) =>
        Number(t.id) === licorne.teamId
          ? [Number(t.id), 'held', 'lecture']
          : [Number(t.id), 'discovered', 'caravane'],
      )
      .sort((a, b) => a[0] - b[0]),
  );
  for (const p of ctx.players) {
    const etat = await db.queryOne(
      'SELECT acquired_via FROM gl_player_feuillet_states WHERE player_id = ? AND feuillet_code = ?',
      [p.id, page],
    );
    const lecteur = p.teamId === licorne.teamId;
    assert.equal(etat.acquired_via, lecteur ? 'decouverte' : 'caravane');
    assert.equal((await readPlayerBourses(p.id)).power, lecteur ? 3 : 2, p.pseudo);
    if (lecteur) continue;
    assert.equal((await loadVoyageurCounts(db, p.id)).feuillets_found, 0);
    assert.equal(await TENIR_BADGE_SOURCES.carnet_personnel_pages(db, p.id), 0);
    assert.equal(await TENIR_BADGE_SOURCES.feuillets_lus(db, p.id), 0);
  }
  assert.deepEqual(await lumiere(), avant);
});
