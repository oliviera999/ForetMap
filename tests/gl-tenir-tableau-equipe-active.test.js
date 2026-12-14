'use strict';

/**
 * « Tenir à deux » — au tableau, une équipe a toujours la main pendant un tour ouvert.
 *
 * Retour d'un prof (12/2026) : « le tirage des dés reste grisé quand tout se fait au tableau ».
 * Cause : l'équipe active (`gl_game_rounds.equipe_active_id`) n'était posée qu'à l'ouverture
 * d'un tour joué au tableau. Un tour ouvert sur les tablettes, puis passé au tableau en pleine
 * séance (« Tout au tableau », ou surface changée par le profil de la partie), restait sans
 * équipe active : la console grisait les dés de toutes les équipes et n'offrait aucune
 * « Équipe suivante » — un état d'attente sans sortie (garde-fou 11).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await db.initSchema();
});

async function nouvellePartie(stamp) {
  const ctx = await createTenirGame({ stamp });
  const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
  const tour = async () =>
    (await request(app).get(api('/tenir/tour')).set(auth(ctx.adminToken)).expect(200)).body;
  return { ctx, api, tour };
}

test('« Tout au tableau » en plein jeu : la première équipe de l’ordre prend la main, et le prof lance pour elle', async () => {
  const { ctx, api, tour } = await nouvellePartie(Date.now());
  await ouvrirTourEnJeu(request, app, ctx, { presences: false });
  const avant = await tour();
  assert.equal(avant.surface, 'tablette');
  assert.equal(avant.round.equipeActiveId, null, 'sur les tablettes, personne n’a « la main »');

  const bascule = await request(app)
    .post(api('/tenir/surface'))
    .set(auth(ctx.adminToken))
    .send({ tableau: true });
  assert.equal(bascule.status, 200, JSON.stringify(bascule.body));
  assert.equal(bascule.body.equipeActiveId, Number(avant.round.ordre[0]));

  const apres = await tour();
  assert.equal(apres.surface, 'tableau');
  assert.equal(apres.round.equipeActiveId, Number(apres.round.ordre[0]));
  const partie = await db.queryOne('SELECT current_team_id FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  assert.equal(Number(partie.current_team_id), Number(apres.round.ordre[0]));
  const evt = await db.queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'surface_changee' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  assert.equal(JSON.parse(evt.payload_json).equipeActiveId, Number(apres.round.ordre[0]));

  // Le prof lance pour l'équipe active (dés saisis : 1 + 2 mène à la case « Étape », sans
  // question qui retiendrait la main), puis passe la main à la suivante.
  const active = Number(apres.round.ordre[0]);
  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(ctx.adminToken))
    .send({ mode: 'physique', faces: [1, 2], teamId: active });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  const suivante = await request(app)
    .post(api('/tenir/tour/equipe-suivante'))
    .set(auth(ctx.adminToken))
    .send({ equipeAttendue: active });
  assert.equal(suivante.status, 200, JSON.stringify(suivante.body));
  assert.equal(suivante.body.equipeActiveId, Number(apres.round.ordre[1]));

  // Rendre la main aux équipes, puis revenir au tableau : l'équipe active n'est pas réécrite.
  await request(app)
    .post(api('/tenir/surface'))
    .set(auth(ctx.adminToken))
    .send({ tableau: false })
    .expect(200);
  const retour = await request(app)
    .post(api('/tenir/surface'))
    .set(auth(ctx.adminToken))
    .send({ tableau: true });
  assert.equal(retour.status, 200, JSON.stringify(retour.body));
  assert.equal(retour.body.equipeActiveId, Number(apres.round.ordre[1]));
});

test('surface passée au tableau par le profil de la partie, tour ouvert : une équipe prend la main', async () => {
  const { ctx, api, tour } = await nouvellePartie(Date.now() + 1);
  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture', presences: false });
  assert.equal((await tour()).round.equipeActiveId, null);
  const profil = await request(app)
    .put(api('/tenir/profil'))
    .set(auth(ctx.adminToken))
    .send({ overrides: { surface: 'tableau' } });
  assert.equal(profil.status, 200, JSON.stringify(profil.body));
  assert.equal(profil.body.surface, 'tableau');
  const vue = await tour();
  assert.equal(vue.surface, 'tableau');
  assert.equal(vue.round.equipeActiveId, Number(vue.round.ordre[0]));
});

test('aucun tour ouvert : passer au tableau ne pose aucune équipe active', async () => {
  const { ctx, api } = await nouvellePartie(Date.now() + 2);
  const bascule = await request(app)
    .post(api('/tenir/surface'))
    .set(auth(ctx.adminToken))
    .send({ tableau: true });
  assert.equal(bascule.status, 200, JSON.stringify(bascule.body));
  assert.equal(bascule.body.equipeActiveId, null);
  const rounds = await db.queryAll('SELECT round_number FROM gl_game_rounds WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.deepEqual(rounds, []);
});

test('tour au tableau resté sans équipe active (réglage global changé) : « Équipe suivante » donne la main à la première', async () => {
  const { ctx, api, tour } = await nouvellePartie(Date.now() + 3);
  await ouvrirTourEnJeu(request, app, ctx, { presences: false });
  // Ce que laisse un changement de surface hors de la partie (réglage global) : la partie est
  // au tableau, le tour n'a personne d'actif.
  await db.execute("UPDATE gl_games SET tenir_surface = 'tableau' WHERE id = ?", [ctx.game.id]);
  const vue = await tour();
  assert.equal(vue.surface, 'tableau');
  assert.equal(vue.round.equipeActiveId, null);
  // La sortie que la console propose : « Donner la main à … ».
  const main = await request(app)
    .post(api('/tenir/tour/equipe-suivante'))
    .set(auth(ctx.adminToken))
    .send({});
  assert.equal(main.status, 200, JSON.stringify(main.body));
  assert.equal(main.body.equipeActiveId, Number(vue.round.ordre[0]));
});
