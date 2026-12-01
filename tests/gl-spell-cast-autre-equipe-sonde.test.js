'use strict';

/**
 * Audit du 30/11/2026, S14 — un élève ne sonde pas les gemmes d'une autre équipe.
 *
 * À l'ouverture d'un pot, les contrôles « Tenir » (fenêtre, limite, chemin, gemmes pour n cases)
 * passaient avant le contrôle d'équipe (`canSelectTeam`). En faisant varier `delta` d'une
 * Progression demandée pour une autre équipe, un élève lisait 409 `SPELL_GEMMES_CASES` ou 403 :
 * il apprenait si l'autre équipe réunit 2, 4, 6… gemmes, et son état de fenêtre ou de limite.
 * Le contrôle d'équipe passe désormais en tête, juste après la résolution de l'équipe : la
 * réponse est toujours 403 `TEAM_FORBIDDEN`, rien n'est préparé. Portée `own_team` (celle des
 * fixtures) ; la portée `any_team` n'est pas touchée (§ 13.4 de l'audit). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  ouvrirTablette,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();

const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
const poser = (c, i, index) =>
  db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    c.markers[index].id,
    c.teams[i].id,
  ]);
const brouillons = async (c) =>
  Number(
    (
      await db.queryOne('SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ?', [
        c.game.id,
      ])
    ).n,
  );
const sonder = (c, jeton, i, delta) =>
  request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(jeton))
    .send({ spellCode: 'SL002', teamId: c.teams[i].id, effectParams: { delta } });

before(async () => {
  await db.initSchema();
});

test('S14 : Progression pour une autre équipe — toujours 403 TEAM_FORBIDDEN, quel que soit `delta`', async () => {
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 1 });
  await ouvrirTourEnJeu(request, app, c);
  // L'équipe sondée (1) vient de jeter : sa fenêtre « après le jet » est ouverte, et ses
  // membres réunissent 5 gemmes (assez pour 2 cases, pas pour 3).
  const jet = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[1].id, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  await poser(c, 1, 4);
  const cible = membres(c, 1);
  for (const [k, m] of cible.entries()) await setPlayerBourses(m.id, 3, k === 0 ? 3 : 1);

  const curieux = membres(c, 0)[0];
  const avant = await brouillons(c);
  const reponses = [];
  for (const delta of [1, 2, 3, 6]) {
    const r = await sonder(c, curieux.token, 1, delta);
    reponses.push(`${delta} → ${r.status} ${r.body.code || r.body.error}`);
    assert.equal(r.status, 403, `delta ${delta} : ${JSON.stringify(r.body)}`);
    assert.equal(r.body.code, 'TEAM_FORBIDDEN', `delta ${delta} : ${JSON.stringify(r.body)}`);
  }
  assert.equal(await brouillons(c), avant, `rien n’est préparé (${reponses.join(' ; ')})`);
});

test('S14 : fenêtre fermée ou limite atteinte chez l’autre équipe — 403, jamais l’état de l’autre', async () => {
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 1 });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of c.players) await setPlayerBourses(m.id, 3, 3);
  const curieux = membres(c, 0)[0];

  // L'équipe 1 n'a pas jeté : sa fenêtre « après le jet » est fermée (409 SPELL_FENETRE avant).
  const fenetre = await sonder(c, curieux.token, 1, 1);
  assert.equal(fenetre.status, 403, JSON.stringify(fenetre.body));
  assert.equal(fenetre.body.code, 'TEAM_FORBIDDEN');

  // L'équipe 1 jette et lance sa Progression : sa limite (1 par tour) est atteinte.
  const jet = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[1].id, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  await poser(c, 1, 4);
  const lanceur = membres(c, 1)[0];
  const pot = await sonder(c, lanceur.token, 1, 1);
  assert.equal(pot.status, 201, JSON.stringify(pot.body));
  const lance = await request(app)
    .post(api(c, `/spell-casts/drafts/${pot.body.draft.id}/launch`))
    .set(auth(lanceur.token));
  assert.equal(lance.status, 200, JSON.stringify(lance.body));

  const limite = await sonder(c, curieux.token, 1, 1);
  assert.equal(limite.status, 403, JSON.stringify(limite.body));
  assert.equal(limite.body.code, 'TEAM_FORBIDDEN');
});

test('S14 : la tablette d’une équipe ne sonde pas non plus une autre équipe', async () => {
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 1 });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of c.players) await setPlayerBourses(m.id, 3, 3);
  const tablette = await ouvrirTablette({ gameId: c.game.id, teamId: c.teams[0].id });
  for (const delta of [1, 6]) {
    const r = await sonder(c, tablette.token, 1, delta);
    assert.equal(r.status, 403, `delta ${delta} : ${JSON.stringify(r.body)}`);
    assert.equal(r.body.code, 'TEAM_FORBIDDEN');
  }
});
