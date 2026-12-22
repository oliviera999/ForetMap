'use strict';

/**
 * Le prologue côté partie (chantier « pages », lot voies-1, étape 5, DEC-167) : chaque page
 * `ep-IV-*` entre dans les quatre carnets la veille de s'en servir. Marche par marche, deux tours
 * le même jour, « Ouvrir la suite », le camp avant la séance 5, une partie sans escalier, un
 * autre plateau. Le temps passe par SQL, comme dans `gl-escalier-marche-par-jour.test.js`.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { countPagesSemaine } = require('../lib/glChasse');
const { cloreTenirPartieTx } = require('../lib/glSeuil');
const { isoWeekOf } = require('../lib/glTenir');
const { getGameplaySettings } = require('../lib/glSettings');
const { createTenirGame, ensureFeuillet, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const PAGES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `ep-IV-0${n}`);
const IV = (...ns) => ns.map((n) => `ep-IV-0${n}`);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const stamp = Date.now();
let n = 0;

async function partie(options = {}) {
  n += 1;
  return createTenirGame({ stamp: stamp + n, playerCount: 4, ...options });
}

/** Pages du prologue d'une partie : les mêmes dans les quatre carnets et chez chaque élève. */
async function recues(ctx) {
  const lignes = await db.queryAll(
    `SELECT team_id, feuillet_code, status, discovered_source FROM gl_game_feuillet_states
      WHERE game_id = ? AND feuillet_code LIKE 'ep-IV-%' ORDER BY feuillet_code`,
    [ctx.game.id],
  );
  const parEquipe = ctx.teams.map((t) =>
    lignes.filter((l) => Number(l.team_id) === Number(t.id)).map((l) => l.feuillet_code),
  );
  for (const liste of parEquipe) assert.deepEqual(liste, parEquipe[0], 'les mêmes pages partout');
  for (const l of lignes) {
    assert.equal(l.discovered_source, 'prologue');
    assert.equal(l.status, 'discovered');
  }
  const eleves = await db.queryAll(
    `SELECT p.player_id, p.feuillet_code, p.acquired_via FROM gl_player_feuillet_states p
       JOIN gl_team_members tm ON tm.player_id = p.player_id AND tm.game_id = ?
      WHERE p.feuillet_code LIKE 'ep-IV-%'`,
    [ctx.game.id],
  );
  assert.equal(eleves.length, ctx.players.length * parEquipe[0].length);
  assert.ok(eleves.every((e) => e.acquired_via === 'prologue'));
  return parEquipe[0];
}

async function unTour(ctx) {
  await ouvrirTourEnJeu(request, app, ctx);
  for (const phase of ['souffle', 'clos']) {
    const r = await request(app)
      .post(`/api/gl/games/${ctx.game.id}/tenir/tour/phase`)
      .set(auth(ctx.adminToken))
      .send({ phase, ...(phase === 'souffle' ? { dort: true } : {}) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
}

/** Treize heures passent pour la partie. */
async function lendemain(ctx) {
  const id = ctx.game.id;
  await db.execute('UPDATE gl_games SET created_at = created_at - INTERVAL 13 HOUR WHERE id = ?', [
    id,
  ]);
  await db.execute(
    `UPDATE gl_game_events SET created_at = created_at - INTERVAL 13 HOUR
      WHERE game_id = ? AND event_type = 'escalier_pas'`,
    [id],
  );
  await db.execute(
    `UPDATE gl_game_rounds SET ended_at = ended_at - INTERVAL 13 HOUR
      WHERE game_id = ? AND ended_at IS NOT NULL`,
    [id],
  );
}

async function toutesAuCamp(ctx) {
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
    ctx.markers.at(-1).id,
    ctx.game.id,
  ]);
}

const ESCALIER = { escalier: true, escalier_pas: 1 };

before(async () => {
  await db.initSchema();
  for (const code of PAGES) {
    await ensureFeuillet(code, 1, 'savane');
    await db.execute("UPDATE gl_lore_feuillets SET liasse = 'IV' WHERE feuillet_code = ?", [code]);
  }
});

test('avec l’escalier, marche par marche : chaque page la veille de s’en servir', async () => {
  const ctx = await partie({ overrides: ESCALIER });
  assert.deepEqual(await recues(ctx), []);

  await ouvrirTourEnJeu(request, app, ctx);
  assert.deepEqual(await recues(ctx), IV(1), 'ouverture du premier tour');
  for (const phase of ['souffle', 'clos']) {
    await request(app)
      .post(`/api/gl/games/${ctx.game.id}/tenir/tour/phase`)
      .set(auth(ctx.adminToken))
      .send({ phase, ...(phase === 'souffle' ? { dort: true } : {}) })
      .expect(200);
  }
  assert.deepEqual(await recues(ctx), IV(1), 'le jour de la création, aucune marche');

  const suite = [IV(1, 5), IV(1, 2, 3, 5), IV(1, 2, 3, 5, 6), IV(1, 2, 3, 4, 5, 6)];
  for (const attendu of suite) {
    await lendemain(ctx);
    await unTour(ctx);
    assert.deepEqual(await recues(ctx), attendu);
    await unTour(ctx);
    assert.deepEqual(await recues(ctx), attendu, 'second tour du même jour : rien de plus');
  }
  await lendemain(ctx);
  await unTour(ctx);
  assert.deepEqual(await recues(ctx), IV(1, 2, 3, 4, 5, 6, 7), 'escalier déjà monté');
  await lendemain(ctx);
  await unTour(ctx);
  assert.deepEqual(await recues(ctx), IV(1, 2, 3, 4, 5, 6, 7), 'la huitième attend le camp');

  // Le grand livre des bourses ne connaît que le chapardeur, qui passe à certains tours.
  const causes = await db.queryAll(
    'SELECT DISTINCT cause FROM gl_resource_ledger WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.deepEqual(
    causes.map((c) => c.cause).filter((c) => c !== 'chapardeur'),
    [],
    'aucune gemme, aucun cœur',
  );
  const semaine = isoWeekOf(new Date());
  for (const p of ctx.players) {
    assert.equal(await countPagesSemaine(db, p.id, semaine), 0, 'hors de la limite de la semaine');
  }
});

test('« Ouvrir la suite » donne aussi la page de la marche', async () => {
  const ctx = await partie({ overrides: ESCALIER });
  await ouvrirTourEnJeu(request, app, ctx);
  await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/escalier/suite`)
    .set(auth(ctx.adminToken))
    .send({ pas: 1 })
    .expect(200);
  assert.deepEqual(await recues(ctx), IV(1, 5));
});

test('toutes les équipes au camp avant la séance 5 : ce qui manque, puis la dernière page', async () => {
  const ctx = await partie({ overrides: ESCALIER });
  await unTour(ctx);
  await toutesAuCamp(ctx);
  await unTour(ctx);
  assert.deepEqual(await recues(ctx), PAGES);
});

test('partie finie : les huit pages ; une partie jamais jouée n’en donne aucune', async () => {
  const settings = await getGameplaySettings();
  const clore = (ctx) =>
    db.withTransaction((tx) =>
      cloreTenirPartieTx(tx, { gameId: ctx.game.id, actorId: ctx.admin.id, settings }),
    );
  const jouee = await partie({ overrides: ESCALIER });
  await unTour(jouee);
  await clore(jouee);
  assert.deepEqual(await recues(jouee), PAGES);

  const vierge = await partie({ overrides: ESCALIER });
  await clore(vierge);
  assert.deepEqual(await recues(vierge), []);
});

test('sans escalier : la même suite, aux tours clos de jours différents', async () => {
  const ctx = await partie();
  await unTour(ctx);
  assert.deepEqual(await recues(ctx), IV(1));
  const suite = [
    IV(1, 5),
    IV(1, 2, 3, 5),
    IV(1, 2, 3, 5, 6),
    IV(1, 2, 3, 4, 5, 6),
    IV(1, 2, 3, 4, 5, 6, 7),
  ];
  for (const attendu of suite) {
    await lendemain(ctx);
    await unTour(ctx);
    assert.deepEqual(await recues(ctx), attendu);
    await unTour(ctx);
    assert.deepEqual(await recues(ctx), attendu, 'second tour du même jour : rien de plus');
  }
});

test('ailleurs qu’au plateau 1, aucun prologue', async () => {
  const ctx = await partie({ plateau: 2 });
  await unTour(ctx);
  await toutesAuCamp(ctx);
  await unTour(ctx);
  assert.deepEqual(await recues(ctx), []);
});
