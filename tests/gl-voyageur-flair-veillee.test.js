'use strict';

/**
 * Audit G&L du 30/11/2026, constat S7 (lot 13) : le Flair est une fouille « en veillée »
 * (règles § 10). Un tour ouvert (phase autre que `clos`) ou une partie qui n'est pas `live`
 * le refuse (409 `FLAIR_HORS_VEILLEE`) sans consommer la charge ; tour clos → il part.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne } = db;
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');
const { invalidateModulesCache } = require('../lib/glSettings');

let ctx;
let stamp;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const phase = (body) =>
  request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/tour/phase`)
    .set(auth(ctx.adminToken))
    .send(body);

async function addAcks(pid, count) {
  for (let i = 0; i < count; i += 1) {
    await execute(
      `INSERT IGNORE INTO gl_learning_acknowledgements (reader_user_type, reader_user_id, target_type, target_code)
       VALUES ('gl_player', ?, 'species', ?)`,
      [String(pid), `flair-veillee-${stamp}-${i}`],
    );
  }
}

const usages = async (pid) =>
  Number(
    (
      await queryOne(
        "SELECT uses_count FROM gl_voyageur_spell_uses WHERE player_id = ? AND spell_code = 'flair'",
        [pid],
      )
    )?.uses_count || 0,
  );

const cast = (p) =>
  request(app)
    .post('/api/gl/voyageur/spells/flair/cast')
    .set(auth(p.token))
    .send({ x: 0.35, y: 0.3 });

before(async () => {
  await initSchema();
  stamp = Date.now();
  await execute(
    "INSERT INTO gl_settings (`key`, value_json, updated_at) VALUES ('modules.voyageur_enabled', 'true', NOW()) ON DUPLICATE KEY UPDATE value_json = 'true'",
  );
  invalidateModulesCache();
  ctx = await createTenirGame({ stamp });
  await importExempleChasse(db, { game: ctx.game });
  for (const p of ctx.players.slice(0, 2)) await addAcks(p.id, 30); // niveau ≥ 4
});

test('S7 : phase `jeu` → 409 FLAIR_HORS_VEILLEE, charge intacte', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  const p = ctx.players[0];
  const res = await cast(p);
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, 'FLAIR_HORS_VEILLEE');
  assert.equal(await usages(p.id), 0, 'la charge n’est pas consommée');
  const me = await request(app).get('/api/gl/voyageur/me').set(auth(p.token));
  assert.equal(me.body.grimoire.find((s) => s.code === 'flair').charged, true);
});

test('S7 : partie en pause, tour clos → 409 FLAIR_HORS_VEILLEE, charge intacte', async () => {
  await phase({ phase: 'souffle', dort: true }).expect(200);
  await phase({ phase: 'clos' }).expect(200);
  await execute("UPDATE gl_games SET status = 'paused' WHERE id = ?", [ctx.game.id]);
  const p = ctx.players[1];
  const res = await cast(p);
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, 'FLAIR_HORS_VEILLEE');
  assert.equal(await usages(p.id), 0);
  await execute("UPDATE gl_games SET status = 'live' WHERE id = ?", [ctx.game.id]);
});

test('S7 : tour clos, partie en cours → 200, la charge part', async () => {
  const p = ctx.players[0];
  const res = await cast(p);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(['froid', 'tiede', 'tiède', 'chaud'].includes(res.body.effect.verdict));
  assert.equal(await usages(p.id), 1);
});
