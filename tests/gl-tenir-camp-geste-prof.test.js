'use strict';

/**
 * Lot J du quatrième circuit (audit du 03/12/2026, § 13.4 point 1 ; choix du prof du 02/12) —
 * camp atteint par un geste du prof dans une partie « Tenir ».
 *
 * Le prof choisit : avec `compterArrivee: true`, le geste qui pose l'équipe sur la dernière case
 * (déplacement manuel `POST …/events` `move`, case « avance de N » présentée ou appliquée) vaut
 * arrivée, comme S27 (sorts) et M25 (case) : « un seul dé » effacé, Avant-garde, un évènement
 * `arrivee_camp`, la case du camp ne se joue pas. Sans le paramètre : simple correction de
 * position, comme avant. Jamais deux fois, ni pour une équipe déjà arrivée. En jeu classique,
 * le paramètre est ignoré. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();

const camp = (c) => c.markers.length - 1;

async function partie(options = {}) {
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 3, ...options });
  await ouvrirTourEnJeu(request, app, c);
  return c;
}

const poser = (c, i, index) =>
  db.execute(
    'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = NULL, position_y_pct = NULL WHERE id = ?',
    [c.markers[index].id, c.teams[i].id],
  );

const poserUnDe = (c, i) =>
  db.execute('UPDATE gl_teams SET un_de_prochain_tour = 1, un_de_round = 1 WHERE id = ?', [
    c.teams[i].id,
  ]);

async function indexDe(c, i) {
  const t = await db.queryOne('SELECT position_marker_id AS m FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return c.markers.findIndex((m) => Number(m.id) === Number(t.m));
}

async function unDe(c, i) {
  const t = await db.queryOne('SELECT un_de_prochain_tour AS u FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return Number(t.u) === 1;
}

async function premiereArrivee(c) {
  const s = await db.queryOne(
    'SELECT premiere_arrivee_team_id AS t FROM gl_game_tenir_state WHERE game_id = ?',
    [c.game.id],
  );
  return s?.t != null ? Number(s.t) : null;
}

async function evenements(c, type, i = null) {
  const rows = await db.queryAll(
    `SELECT team_id, payload_json FROM gl_game_events
      WHERE game_id = ? AND event_type = ? ${i != null ? 'AND team_id = ?' : ''} ORDER BY id ASC`,
    i != null ? [c.game.id, type, c.teams[i].id] : [c.game.id, type],
  );
  return rows.map((r) => ({ teamId: Number(r.team_id), ...JSON.parse(r.payload_json || '{}') }));
}

/** Déplacement manuel du prof (`move` du MJ) vers la case `index`. */
const deplacer = (c, i, index, extra = {}) =>
  request(app)
    .post(api(c, '/events'))
    .set(auth(c.adminToken))
    .send({
      teamId: c.teams[i].id,
      eventType: 'move',
      payload: { markerId: c.markers[index].id },
      ...extra,
    });

/**
 * Case « avance de 3 » trois cases avant le camp : la case `Étape 2` du corpus partagé, modifiée
 * le temps du test et restaurée dans un `finally`.
 */
async function avecCaseQuiMeneAuCamp(c, fn) {
  const index = camp(c) - 3;
  const id = c.markers[index].id;
  const avant = await db.queryOne(
    'SELECT event_type, description, event_config_json FROM gl_chapter_markers WHERE id = ?',
    [id],
  );
  await db.execute(
    'UPDATE gl_chapter_markers SET event_type = ?, description = ?, event_config_json = ? WHERE id = ?',
    [
      'behavior',
      'Un vent porte la caravane.',
      JSON.stringify({
        version: 2,
        effects: {
          neutral: { label: null, deltaPv: 0, deltaGems: 0, deltaMove: 3, passTurn: false },
        },
      }),
      id,
    ],
  );
  try {
    return await fn({ index, markerId: id });
  } finally {
    await db.execute(
      'UPDATE gl_chapter_markers SET event_type = ?, description = ?, event_config_json = ? WHERE id = ?',
      [avant.event_type, avant.description, avant.event_config_json, id],
    );
  }
}

before(async () => {
  await db.initSchema();
});

// ---------------------------------------------------------------------------------------------
// Déplacement manuel (`POST …/events`, `move` du MJ)
// ---------------------------------------------------------------------------------------------

test('déplacement manuel au camp avec `compterArrivee` → arrivée (dé effacé, Avant-garde, un `arrivee_camp`)', async () => {
  const c = await partie();
  await poser(c, 0, camp(c) - 2);
  await poserUnDe(c, 0);
  const effetsAvant = (await evenements(c, 'marker_effect', 0)).length;

  const res = await deplacer(c, 0, camp(c), { compterArrivee: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(await indexDe(c, 0), camp(c));
  assert.equal(await unDe(c, 0), false, '« un seul dé » effacé');
  assert.equal(await premiereArrivee(c), Number(c.teams[0].id), 'Avant-garde notée');
  const arrivees = await evenements(c, 'arrivee_camp', 0);
  assert.equal(arrivees.length, 1, JSON.stringify(arrivees));
  assert.equal(arrivees[0].premiere, true);
  assert.equal(Number(arrivees[0].markerId), Number(c.markers[camp(c)].id));
  assert.equal(
    (await evenements(c, 'marker_effect', 0)).length,
    effetsAvant,
    'la case du camp ne se joue pas',
  );
  assert.equal(res.body.summary?.camp, true, JSON.stringify(res.body));
  assert.equal(res.body.summary?.premiereArrivee, true);
  assert.ok(
    (res.body.events || []).some(
      (e) => e.event_type === 'arrivee_camp' || e.eventType === 'arrivee_camp',
    ),
    'les évènements de l’arrivée sont rendus',
  );
});

test('déplacement manuel au camp sans `compterArrivee` → simple correction de position', async () => {
  const c = await partie();
  await poser(c, 0, camp(c) - 2);
  await poserUnDe(c, 0);

  const res = await deplacer(c, 0, camp(c));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(await indexDe(c, 0), camp(c));
  assert.equal(await unDe(c, 0), true, '« un seul dé » gardé');
  assert.equal(await premiereArrivee(c), null);
  assert.equal((await evenements(c, 'arrivee_camp', 0)).length, 0);
  assert.equal(res.body.summary, undefined, 'réponse inchangée');

  const faux = await deplacer(c, 1, camp(c), { compterArrivee: false });
  assert.equal(faux.status, 201, JSON.stringify(faux.body));
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
  assert.equal(faux.body.summary, undefined);
});

test('déplacement manuel hors du camp avec `compterArrivee` → rien', async () => {
  const c = await partie();
  await poserUnDe(c, 0);
  const res = await deplacer(c, 0, camp(c) - 1, { compterArrivee: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(await unDe(c, 0), true);
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
  assert.equal(res.body.summary?.camp, false);
});

test('une équipe déjà arrivée ne compte pas deux fois (déjà au camp, double envoi, retour puis camp)', async () => {
  const c = await partie();
  await poser(c, 0, camp(c) - 1);

  const premiere = await deplacer(c, 0, camp(c), { compterArrivee: true });
  assert.equal(premiere.status, 201, JSON.stringify(premiere.body));
  assert.equal((await evenements(c, 'arrivee_camp', 0)).length, 1);

  // Déjà au camp : le même geste ne compte rien.
  const seconde = await deplacer(c, 0, camp(c), { compterArrivee: true });
  assert.equal(seconde.status, 201, JSON.stringify(seconde.body));
  assert.equal((await evenements(c, 'arrivee_camp', 0)).length, 1);
  assert.equal(seconde.body.summary?.camp, false);
  assert.equal(seconde.body.summary?.dejaArrivee, true);

  // Ramenée en arrière par le prof, puis reposée au camp : l'arrivée est déjà comptée.
  await deplacer(c, 0, camp(c) - 2);
  await poserUnDe(c, 0);
  const retour = await deplacer(c, 0, camp(c), { compterArrivee: true });
  assert.equal(retour.status, 201, JSON.stringify(retour.body));
  assert.equal((await evenements(c, 'arrivee_camp', 0)).length, 1);
  assert.equal(retour.body.summary?.dejaArrivee, true);
  assert.equal(await premiereArrivee(c), Number(c.teams[0].id));

  // Deux envois simultanés pour une autre équipe : une seule arrivée.
  await poser(c, 1, camp(c) - 1);
  const [a, b] = await Promise.all([
    deplacer(c, 1, camp(c), { compterArrivee: true }),
    deplacer(c, 1, camp(c), { compterArrivee: true }),
  ]);
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(b.status, 201, JSON.stringify(b.body));
  const arriveesB = await evenements(c, 'arrivee_camp', 1);
  assert.equal(arriveesB.length, 1, JSON.stringify(arriveesB));
  assert.equal(arriveesB[0].premiere, false, 'l’Avant-garde reste la première équipe');
});

test('jeu classique : `compterArrivee` est ignoré', async () => {
  const c = await partie();
  await db.execute('UPDATE gl_games SET tenir_profil = NULL WHERE id = ?', [c.game.id]);
  await poser(c, 0, camp(c) - 1);
  await poserUnDe(c, 0);

  const res = await deplacer(c, 0, camp(c), { compterArrivee: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(await indexDe(c, 0), camp(c));
  assert.equal(await unDe(c, 0), true);
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
  assert.equal(res.body.summary, undefined);
});

// ---------------------------------------------------------------------------------------------
// Case « avance de N » qui mène au camp, présentée ou appliquée par le prof
// ---------------------------------------------------------------------------------------------

test('apply-effects : case qui mène au camp, avec et sans `compterArrivee`', async () => {
  const c = await partie();
  await avecCaseQuiMeneAuCamp(c, async ({ index, markerId }) => {
    // Sans le paramètre : l'équipe est posée au camp, rien d'autre.
    await poser(c, 0, index);
    await poserUnDe(c, 0);
    const sans = await request(app)
      .post(api(c, `/markers/${markerId}/apply-effects`))
      .set(auth(c.adminToken))
      .send({ teamId: c.teams[0].id });
    assert.equal(sans.status, 200, JSON.stringify(sans.body));
    assert.equal(await indexDe(c, 0), camp(c));
    assert.equal(await unDe(c, 0), true);
    assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
    assert.equal(sans.body.summary, undefined);

    // Avec : arrivée.
    await poser(c, 1, index);
    await poserUnDe(c, 1);
    const avec = await request(app)
      .post(api(c, `/markers/${markerId}/apply-effects`))
      .set(auth(c.adminToken))
      .send({ teamId: c.teams[1].id, compterArrivee: true });
    assert.equal(avec.status, 200, JSON.stringify(avec.body));
    assert.equal(await indexDe(c, 1), camp(c));
    assert.equal(await unDe(c, 1), false);
    const arrivees = await evenements(c, 'arrivee_camp', 1);
    assert.equal(arrivees.length, 1, JSON.stringify(arrivees));
    assert.equal(arrivees[0].premiere, true);
    assert.equal(avec.body.summary?.camp, true);
    assert.equal(avec.body.summary?.premiereArrivee, true);
    assert.equal(await premiereArrivee(c), Number(c.teams[1].id));
  });
});

test('present-arrival du prof : case qui mène au camp avec `compterArrivee` → arrivée, une fois', async () => {
  const c = await partie();
  await avecCaseQuiMeneAuCamp(c, async ({ index, markerId }) => {
    await poser(c, 2, index);
    await poserUnDe(c, 2);
    const res = await request(app)
      .post(api(c, `/markers/${markerId}/present-arrival`))
      .set(auth(c.adminToken))
      .send({ teamId: c.teams[2].id, compterArrivee: true });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(await indexDe(c, 2), camp(c));
    assert.equal(await unDe(c, 2), false);
    assert.equal((await evenements(c, 'arrivee_camp', 2)).length, 1);
    assert.equal(res.body.summary?.camp, true);
    assert.equal(res.body.summary?.premiereArrivee, true);

    // Présentée une seconde fois : l'équipe est déjà au camp, rien ne compte.
    const encore = await request(app)
      .post(api(c, `/markers/${markerId}/present-arrival`))
      .set(auth(c.adminToken))
      .send({ teamId: c.teams[2].id, compterArrivee: true });
    assert.equal(encore.status, 200, JSON.stringify(encore.body));
    assert.equal((await evenements(c, 'arrivee_camp', 2)).length, 1);
    assert.notEqual(encore.body.summary?.camp, true);

    // Sans le paramètre, une autre équipe : posée au camp, aucune arrivée.
    await poser(c, 3, index);
    const sans = await request(app)
      .post(api(c, `/markers/${markerId}/present-arrival`))
      .set(auth(c.adminToken))
      .send({ teamId: c.teams[3].id });
    assert.equal(sans.status, 200, JSON.stringify(sans.body));
    assert.equal(await indexDe(c, 3), camp(c));
    assert.equal((await evenements(c, 'arrivee_camp', 3)).length, 0);
    assert.equal(sans.body.summary, undefined);
  });
});

test('present-arrival d’un élève : `compterArrivee` est ignoré (geste du prof seul)', async () => {
  const c = await partie();
  await avecCaseQuiMeneAuCamp(c, async ({ index, markerId }) => {
    await poser(c, 0, index);
    await poserUnDe(c, 0);
    const eleve = c.players.find((p) => Number(p.teamId) === Number(c.teams[0].id));
    const res = await request(app)
      .post(api(c, `/markers/${markerId}/present-arrival`))
      .set(auth(eleve.token))
      .send({ compterArrivee: true });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(await indexDe(c, 0), camp(c), 'la case a bien posé l’équipe au camp');
    assert.equal((await evenements(c, 'arrivee_camp', 0)).length, 0);
    assert.equal(await unDe(c, 0), true);
    assert.equal(res.body.summary, undefined);
  });
});
