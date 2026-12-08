'use strict';

/**
 * Audit du 01/12/2026, S3 (décision du prof du 01/12) — le Relais (SL044) ne fait venir
 * qu'une équipe **strictement derrière** le lanceur. Sans équipe derrière lui (égalité de case
 * comprise), ou quand le lanceur est au camp (§ 13.4, point 4 : refusé), le sort n'est pas
 * proposé, le pot ne s'ouvre pas et le lancement est refusé, avant tout débit — 409
 * `SPELL_AUCUNE_CIBLE` sans équipe derrière, 409 `SPELL_DEPUIS_CAMP` depuis le camp (audit du
 * 02/12, S28 : le motif dit vrai). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu, setPlayerBourses } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();

const MESSAGE = 'Aucune équipe derrière vous : rien n’est dépensé.';
const MESSAGE_CAMP =
  'Votre équipe est déjà au camp : le Relais ne se lance pas d’ici. Rien n’est dépensé.';
const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));

async function partie() {
  // Plateau 2 : le Relais y est ouvert ; équipes 0 et 1 : gnomes (le Relais est un sort gnome).
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 2 });
  for (const p of c.players) await setPlayerBourses(p.id, 3, 3);
  await ouvrirTourEnJeu(request, app, c);
  return c;
}

/** Pose les quatre équipes : `cases[i]` est l'index de case de l'équipe `i`. */
async function poser(c, cases) {
  for (let i = 0; i < cases.length; i += 1) {
    await db.execute(
      'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = NULL, position_y_pct = NULL WHERE id = ?',
      [c.markers[cases[i]].id, c.teams[i].id],
    );
  }
}

async function caseDe(c, i) {
  const row = await db.queryOne('SELECT position_marker_id AS m FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return c.markers.findIndex((m) => Number(m.id) === Number(row.m));
}

const sortsServis = async (c, i, jeton) =>
  (
    await request(app)
      .get(api(c, `/tenir/sorts?teamId=${c.teams[i].id}`))
      .set(auth(jeton))
  ).body.moments.flatMap((m) => m.sorts.map((s) => s.code));

const ouvrirPot = (c, i, jeton) =>
  request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(jeton))
    .send({ spellCode: 'SL044', teamId: c.teams[i].id });

async function bourses(c) {
  const rows = await db.queryAll(
    `SELECT p.id, p.power_points FROM gl_players p
       INNER JOIN gl_team_members tm ON tm.player_id = p.id
      WHERE tm.game_id = ? ORDER BY p.id ASC`,
    [c.game.id],
  );
  return rows.map((r) => `${r.id}:${r.power_points}`);
}

before(async () => {
  await db.initSchema();
});

test('S3 : une équipe derrière le lanceur → le Relais est proposé et le pot s’ouvre (témoin)', async () => {
  const c = await partie();
  await poser(c, [4, 6, 1, 7]);
  const eleve = membres(c, 0)[0];
  assert.ok((await sortsServis(c, 0, eleve.token)).includes('SL044'));
  const pot = await ouvrirPot(c, 0, eleve.token);
  assert.equal(pot.status, 201, JSON.stringify(pot.body));
});

test('S3 : aucune équipe derrière → non proposé, pot refusé 409 SPELL_AUCUNE_CIBLE', async () => {
  const c = await partie();
  // Lanceur en 1 : toutes les autres équipes sont devant lui.
  await poser(c, [1, 6, 3, 7]);
  const eleve = membres(c, 0)[0];
  for (const jeton of [eleve.token, c.adminToken]) {
    const codes = await sortsServis(c, 0, jeton);
    assert.ok(codes.length > 0, 'des sorts sont servis');
    assert.ok(!codes.includes('SL044'), codes.join(' '));
    const refus = await ouvrirPot(c, 0, jeton);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_AUCUNE_CIBLE');
    assert.equal(refus.body.error, MESSAGE);
  }
  const pots = await db.queryOne(
    "SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ? AND spell_code = 'SL044'",
    [c.game.id],
  );
  assert.equal(Number(pots.n), 0, 'aucun pot ouvert');
});

test('S3 : égalité de case → refusé (une équipe sur la case du lanceur n’est pas derrière)', async () => {
  const c = await partie();
  await poser(c, [4, 4, 6, 7]);
  const eleve = membres(c, 0)[0];
  assert.ok(!(await sortsServis(c, 0, eleve.token)).includes('SL044'));
  const refus = await ouvrirPot(c, 0, eleve.token);
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_AUCUNE_CIBLE');
});

test('S3, S28 : lanceur au camp → non proposé et refusé au bon motif (SPELL_DEPUIS_CAMP)', async () => {
  const c = await partie();
  const camp = c.markers.length - 1;
  await poser(c, [camp, 2, 3, 4]);
  const eleve = membres(c, 0)[0];
  assert.ok(!(await sortsServis(c, 0, eleve.token)).includes('SL044'));
  // Audit du 02/12, S28 : une liste chargée avant l'arrivée, ou l'assistant du prof, peut encore
  // le demander — le refus dit la vraie raison, pour l'élève comme pour le prof.
  for (const jeton of [eleve.token, c.adminToken]) {
    const refus = await ouvrirPot(c, 0, jeton);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_DEPUIS_CAMP');
    assert.equal(refus.body.error, MESSAGE_CAMP);
  }
  assert.equal(await caseDe(c, 1), 2, 'personne ne bouge');
});

test('S28 : pot ouvert avant l’arrivée du lanceur au camp → lancement 409 SPELL_DEPUIS_CAMP, rien n’est débité', async () => {
  const c = await partie();
  const camp = c.markers.length - 1;
  await poser(c, [4, 6, 1, 7]);
  const eleve = membres(c, 0)[0];
  const pot = await ouvrirPot(c, 0, eleve.token);
  assert.equal(pot.status, 201, JSON.stringify(pot.body));

  // Le lanceur arrive au camp avant le lancement.
  await poser(c, [camp, 6, 1, 7]);
  const avant = await bourses(c);
  const refus = await request(app)
    .post(api(c, `/spell-casts/drafts/${pot.body.draft.id}/launch`))
    .set(auth(eleve.token));
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_DEPUIS_CAMP');
  assert.equal(refus.body.error, MESSAGE_CAMP);
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const statut = await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    pot.body.draft.id,
  ]);
  assert.equal(statut.status, 'collecting');
  assert.equal(await caseDe(c, 2), 1, 'personne ne bouge');
});

test('S3 : l’équipe derrière passe devant après le pot → lancement 409, rien n’est débité', async () => {
  const c = await partie();
  await poser(c, [4, 6, 1, 7]);
  const eleve = membres(c, 0)[0];
  const pot = await ouvrirPot(c, 0, eleve.token);
  assert.equal(pot.status, 201, JSON.stringify(pot.body));

  // L'équipe en 1 jette et passe en 9 : plus personne n'est derrière le lanceur.
  await poser(c, [4, 6, 9, 7]);
  const avant = await bourses(c);
  const refus = await request(app)
    .post(api(c, `/spell-casts/drafts/${pot.body.draft.id}/launch`))
    .set(auth(eleve.token));
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_AUCUNE_CIBLE');
  assert.equal(refus.body.error, MESSAGE);
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const statut = await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    pot.body.draft.id,
  ]);
  assert.equal(statut.status, 'collecting');
  assert.deepEqual(
    [await caseDe(c, 0), await caseDe(c, 1), await caseDe(c, 2), await caseDe(c, 3)],
    [4, 6, 9, 7],
    'personne ne bouge',
  );
});
