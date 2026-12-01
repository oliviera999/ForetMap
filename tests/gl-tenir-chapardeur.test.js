'use strict';

/**
 * « Tenir à deux » v2 — le chapardeur (spec § 13) : au tour tiré, en phase souffle, une unité
 * de la ressource la plus abondante de la bourse la plus pleine part au nid ; l'identité reste
 * privée (plume visible du seul concerné et du prof) ; le nid revient au membre le moins riche
 * de la prochaine équipe découvreuse ; désactivable (`chapardeur` false). Fixtures anonymes.
 *
 * Audit du 02/12/2026 (décision du 01/12) : les absents du tour sont exclus à la prise comme à la
 * rendue (le Retrait reste compté) ; la rendue passe `reserveTeamId` ; sans bénéficiaire, la
 * gemme va à la réserve de la caravane. Choix du prof (§ 13.4, point 4) : réglage
 * `surplus_reserve` coupé et aucun présent qui puisse la recevoir → le nid reste en place
 * jusqu'à la prochaine page.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll, withTransaction } = db;
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
  readPlayerBourses,
  setPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const { redactGameEventsForViewer } = require('../lib/glGameEvents');
const { chapardeurTx, rendreNidTx } = require('../lib/glChapardeur');
const { loadReserve } = require('../lib/glBourses');
const { getGameplaySettings } = require('../lib/glSettings');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(auth(ctx.adminToken)).expect(200);
  await execute('UPDATE gl_game_tenir_state SET chapardeur_round = 1 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  // Le plus riche : joueur 2 (Licornes A) à 2 cœurs / 6 gemmes. Le plus pauvre de Gnomes A : joueur 4.
  await setPlayerBourses(ctx.players[2].id, 2, 6);
  await setPlayerBourses(ctx.players[4].id, 1, 1);
  await ouvrirTourEnJeu(request, app, ctx);
});

test('phase souffle du tour tiré : une gemme part au nid ; payload privé ; plume vue du concerné et du prof seuls', async () => {
  const res = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', dort: true });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(await readPlayerBourses(ctx.players[2].id), { health: 2, power: 5 });
  const state = await queryOne('SELECT nid_json FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const nid = JSON.parse(state.nid_json);
  assert.equal(nid.playerId, ctx.players[2].id);
  assert.equal(nid.ressource, 'power');

  const evt = await queryOne(
    "SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at FROM gl_game_events WHERE game_id = ? AND event_type = 'chapardeur'",
    [ctx.game.id],
  );
  assert.ok(evt);
  const [pub] = redactGameEventsForViewer([{ ...evt, payload: JSON.parse(evt.payload_json) }], {
    kind: 'player',
    playerId: ctx.players[0].id,
  });
  assert.equal(pub.payload.roundNumber, 1);
  assert.equal(pub.payload.playerId, undefined, 'personne ne sait qui');
  assert.equal(pub.payload.ressource, undefined);

  const concerne = await request(app).get(api('/tenir')).set(auth(ctx.players[2].token));
  assert.equal(concerne.body.plume, true);
  const autre = await request(app).get(api('/tenir')).set(auth(ctx.players[0].token));
  assert.equal(autre.body.plume, false);
  assert.equal(autre.body.state.nid, undefined, 'le nid n’est pas servi à un élève');
  const prof = await request(app).get(api('/tenir')).set(auth(ctx.adminToken));
  assert.equal(prof.body.plume, true);
  assert.equal(prof.body.state.nid.playerId, ctx.players[2].id);
});

test('une seule fois par chapitre ; le nid revient au membre le moins riche de l’équipe découvreuse', async () => {
  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'clos' })
    .expect(200);
  await execute('UPDATE gl_game_tenir_state SET chapardeur_round = 2 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  await ouvrirTourEnJeu(request, app, ctx);
  const fouille = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[0].token))
    .send({ x: 0.35, y: 0.3 });
  assert.equal(fouille.status, 201, JSON.stringify(fouille.body));
  const right = fouille.body.question.choices.find((c) => c.text === 'La forêt respire');
  const rep = await request(app)
    .post(api('/chasse/repondre'))
    .set(auth(ctx.players[0].token))
    .send({
      presentationToken: fouille.body.question.presentationToken,
      questionCode: fouille.body.question.questionCode,
      choiceId: right.id,
    });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.equal(rep.body.etat, 'trouvee');
  assert.deepEqual(
    await readPlayerBourses(ctx.players[4].id),
    { health: 1, power: 2 },
    'le nid (une gemme) revient au moins riche',
  );
  const state = await queryOne('SELECT nid_json FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.equal(state.nid_json, null);

  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', dort: true })
    .expect(200);
  const count = await queryOne(
    "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type = 'chapardeur'",
    [ctx.game.id],
  );
  assert.equal(Number(count.c), 1, 'jamais deux fois dans la partie');
});

test('chapardeur coupé pour la partie : il ne passe pas', async () => {
  const autre = await createTenirGame({
    stamp: Date.now() + 1,
    overrides: { chapardeur: false },
  });
  const a = (p) => `/api/gl/games/${autre.game.id}${p}`;
  await request(app).get(a('/tenir')).set(auth(autre.adminToken)).expect(200);
  await execute('UPDATE gl_game_tenir_state SET chapardeur_round = 1 WHERE game_id = ?', [
    autre.game.id,
  ]);
  await ouvrirTourEnJeu(request, app, autre);
  await request(app)
    .post(a('/tenir/tour/phase'))
    .set(auth(autre.adminToken))
    .send({ phase: 'souffle', dort: true })
    .expect(200);
  const count = await queryOne(
    "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type = 'chapardeur'",
    [autre.game.id],
  );
  assert.equal(Number(count.c), 0);
});

// ---------------------------------------------------------------------
// Audit du 02/12 : absents du tour, réserve de la caravane (une partie par test)
// ---------------------------------------------------------------------

let stampNid = Date.now() + 10_000;

after(async () => {
  // Défaut du registre : rétabli pour les autres suites.
  await setGlSetting('gameplay.tenir_surplus_reserve', true);
});

/** Partie au tour 2, toutes les bourses à 1 gemme ; joueurs i → équipe i % 4. */
async function partieNid() {
  const c = await createTenirGame({ stamp: (stampNid += 1) });
  await request(app).get(`/api/gl/games/${c.game.id}/tenir`).set(auth(c.adminToken)).expect(200);
  await execute(
    'UPDATE gl_game_tenir_state SET chapardeur_round = 2, nid_json = NULL WHERE game_id = ?',
    [c.game.id],
  );
  for (const m of c.players) await setPlayerBourses(m.id, 0, 1);
  return c;
}

const absent = (c, player) =>
  execute(
    'INSERT INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, 2, ?)',
    [c.game.id, player.id],
  );

const poserNid = (c, playerId = null) =>
  execute('UPDATE gl_game_tenir_state SET nid_json = ? WHERE game_id = ?', [
    JSON.stringify({ playerId, ressource: 'power', pris_at: '2026-12-01T10:00:00.000Z' }),
    c.game.id,
  ]);

const lireNid = async (c) =>
  (await queryOne('SELECT nid_json FROM gl_game_tenir_state WHERE game_id = ?', [c.game.id]))
    .nid_json;

const membresDe = (c, teamIndex) =>
  c.players.filter((p) => p.teamId === Number(c.teams[teamIndex].id));

async function prendre(c) {
  let pris;
  await withTransaction(async (tx) => {
    pris = await chapardeurTx(tx, {
      gameId: c.game.id,
      roundNumber: 2,
      resolved: { chapardeur: true },
    });
  });
  return pris;
}

async function rendre(c, teamIndex, { roundNumber = 2 } = {}) {
  const settings = await getGameplaySettings();
  let rendu;
  await withTransaction(async (tx) => {
    rendu = await rendreNidTx(tx, {
      gameId: c.game.id,
      teamId: Number(c.teams[teamIndex].id),
      settings,
      roundNumber,
    });
  });
  return rendu;
}

const nidRendus = (c) =>
  queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'nid_rendu' ORDER BY id ASC",
    [c.game.id],
  );

test('prise : la plus riche est absente du tour → la suivante présente est prise', async () => {
  const c = await partieNid();
  await setPlayerBourses(c.players[2].id, 0, 6);
  await setPlayerBourses(c.players[5].id, 0, 5);
  await absent(c, c.players[2]);
  const pris = await prendre(c);
  assert.ok(pris, 'le chapardeur est passé');
  assert.equal(pris.nid.playerId, c.players[5].id);
  assert.deepEqual(await readPlayerBourses(c.players[2].id), { health: 0, power: 6 });
  assert.deepEqual(await readPlayerBourses(c.players[5].id), { health: 0, power: 4 });
});

test('prise : la plus riche en Retrait reste comptée (non-régression)', async () => {
  const c = await partieNid();
  await setPlayerBourses(c.players[2].id, 0, 6);
  await setPlayerBourses(c.players[5].id, 0, 5);
  await execute(
    "INSERT INTO gl_game_retraits (game_id, player_id, motif, entree_at) VALUES (?, ?, 'pause', NOW())",
    [c.game.id, c.players[2].id],
  );
  const pris = await prendre(c);
  assert.equal(pris.nid.playerId, c.players[2].id);
  assert.deepEqual(await readPlayerBourses(c.players[2].id), { health: 0, power: 5 });
});

test('rendue : le moins riche est absent → le moins riche des présents reçoit', async () => {
  const c = await partieNid();
  const [p0, p4, p8] = membresDe(c, 0);
  await setPlayerBourses(p0.id, 0, 3);
  await setPlayerBourses(p4.id, 0, 1);
  await setPlayerBourses(p8.id, 0, 2);
  await absent(c, p4);
  await poserNid(c);
  const rendu = await rendre(c, 0);
  assert.equal(rendu.playerId, p8.id);
  assert.deepEqual(await readPlayerBourses(p8.id), { health: 0, power: 3 });
  assert.deepEqual(
    await readPlayerBourses(p4.id),
    { health: 0, power: 1 },
    'l’absent ne reçoit rien',
  );
  assert.equal(await lireNid(c), null);
});

test('rendue : présents tous au plafond (8) → la gemme va à la réserve de la caravane', async () => {
  const c = await partieNid();
  for (const m of membresDe(c, 0)) await setPlayerBourses(m.id, 0, 8);
  await poserNid(c);
  const rendu = await rendre(c, 0);
  assert.ok(rendu, 'le nid est rendu');
  for (const m of membresDe(c, 0)) {
    assert.deepEqual(await readPlayerBourses(m.id), { health: 0, power: 8 });
  }
  const reserve = await loadReserve(db, c.game.id, Number(c.teams[0].id));
  assert.equal(reserve.power, 1, 'réserve + 1');
  const lignes = await queryAll(
    "SELECT cause, delta_power FROM gl_resource_ledger WHERE game_id = ? AND kind = 'reserve' AND team_id = ?",
    [c.game.id, c.teams[0].id],
  );
  assert.deepEqual(
    lignes.map((l) => [l.cause, Number(l.delta_power)]),
    [['reserve_entree', 1]],
  );
  assert.equal(await lireNid(c), null);
});

test('rendue : tous absents → réserve + 1, `nid_rendu` sans élève, nid vidé', async () => {
  const c = await partieNid();
  const equipe = membresDe(c, 0);
  for (const m of equipe) await absent(c, m);
  await poserNid(c);
  const rendu = await rendre(c, 0);
  assert.ok(rendu, 'le nid est rendu');
  assert.equal(rendu.playerId, null);
  for (const m of equipe) assert.deepEqual(await readPlayerBourses(m.id), { health: 0, power: 1 });
  const reserve = await loadReserve(db, c.game.id, Number(c.teams[0].id));
  assert.equal(reserve.power, 1, 'réserve + 1');
  const [evt] = await nidRendus(c);
  const payload = JSON.parse(evt.payload_json);
  assert.equal(payload.playerId, null);
  assert.equal(payload.reserve, true);
  assert.equal(payload.private, true);
  assert.deepEqual(payload.publicKeys, ['teamId']);
  assert.equal(await lireNid(c), null);
});

test('réserve coupée, tous absents → le nid reste en place jusqu’à la prochaine page', async () => {
  const c = await partieNid();
  await setGlSetting('gameplay.tenir_surplus_reserve', false);
  try {
    const equipe = membresDe(c, 0);
    for (const m of equipe) await absent(c, m);
    await poserNid(c);
    assert.equal(await rendre(c, 0), null, 'rien n’est rendu');
    assert.ok(await lireNid(c), 'le nid reste');
    assert.equal((await nidRendus(c)).length, 0);
    const reserve = await loadReserve(db, c.game.id, Number(c.teams[0].id));
    assert.equal(reserve.power, 0);
    // La page suivante, trouvée par une équipe présente, rend le nid.
    const rendu = await rendre(c, 1);
    assert.ok(rendu?.playerId, 'rendu à la page suivante');
    assert.equal(await lireNid(c), null);
  } finally {
    await setGlSetting('gameplay.tenir_surplus_reserve', true);
  }
});

test('réserve coupée, présents tous au plafond → le nid reste, aucune gemme perdue', async () => {
  const c = await partieNid();
  await setGlSetting('gameplay.tenir_surplus_reserve', false);
  try {
    for (const m of membresDe(c, 0)) await setPlayerBourses(m.id, 0, 8);
    await poserNid(c);
    assert.equal(await rendre(c, 0), null, 'rien n’est rendu');
    assert.ok(await lireNid(c), 'le nid reste');
    for (const m of membresDe(c, 0)) {
      assert.deepEqual(await readPlayerBourses(m.id), { health: 0, power: 8 });
    }
    const reserve = await loadReserve(db, c.game.id, Number(c.teams[0].id));
    assert.equal(reserve.power, 0);
    const lignes = await queryAll(
      "SELECT id FROM gl_resource_ledger WHERE game_id = ? AND cause = 'nid'",
      [c.game.id],
    );
    assert.equal(lignes.length, 0, 'aucune ligne `nid` à 0');
  } finally {
    await setGlSetting('gameplay.tenir_surplus_reserve', true);
  }
});
