'use strict';

/**
 * Règles de « Tenir à deux » écrites à deux endroits qui ne disaient plus la même chose (relevé
 * du 27/12/2026, `docs/AUDIT_COMMENTAIRES_DOC_CODE_MORT_DUPLICATION_2026-12-26.md`) : sorts
 * payables, bourse au plafond, surface d'une partie copiée ou reprofilée, effets d'un repère,
 * modules coupés.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  readPlayerBourses,
  setPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const { buildSortsParMoment } = require('../lib/glSpellCast');
const { loadReserve } = require('../lib/glBourses');
const db = require('../database');

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const nomsDesSorts = (vue) => vue.moments.flatMap((m) => m.sorts || m.spells || []);

let ctx;
let equipe;
let membres;

test.before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: `${Date.now()}ra` });
  equipe = ctx.teams[0];
  membres = ctx.players.filter((p) => p.teamId === Number(equipe.id));
});

test.after(async () => {
  await setGlSetting('gameplay.tenir_surplus_reserve', true);
  await setGlSetting('modules.lore_carnet_enabled', true);
  await setGlSetting('modules.lore_glossary_enabled', true);
});

const reserveDe = async (teamId) =>
  Number((await loadReserve(db, ctx.game.id, Number(teamId)))?.power) || 0;

test('sorts proposés : la bourse d’un absent ne compte pas', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  for (const m of membres) await setPlayerBourses(m.id, 0, 0);
  await setPlayerBourses(membres[0].id, 0, 8);
  const avec = await buildSortsParMoment({ gameId: ctx.game.id, teamId: equipe.id });
  assert.ok(nomsDesSorts(avec).length > 0, 'présent : des sorts sont payables');

  const { current_round_number: tour } = await queryOne(
    'SELECT current_round_number FROM gl_games WHERE id = ?',
    [ctx.game.id],
  );
  await execute(
    'INSERT INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, ?, ?)',
    [ctx.game.id, tour, membres[0].id],
  );
  const sans = await buildSortsParMoment({ gameId: ctx.game.id, teamId: equipe.id });
  assert.ok(
    nomsDesSorts(sans).length < nomsDesSorts(avec).length,
    'absent : ces sorts ne peuvent plus être payés, ils ne sont plus proposés',
  );
  await execute('DELETE FROM gl_game_round_absences WHERE game_id = ?', [ctx.game.id]);
});

test('geste du prof au plafond : le surplus va à la réserve de l’équipe', async () => {
  const joueur = membres[1];
  await setPlayerBourses(joueur.id, 0, 7);
  const avant = await reserveDe(equipe.id);
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/vitality/player`)
    .set(bearer(ctx.adminToken))
    .send({ playerId: joueur.id, powerDelta: 3, reason: 'geste de test' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await readPlayerBourses(joueur.id)).power, 8);
  assert.equal(await reserveDe(equipe.id), avant + 2, 'une gemme donnée, deux en réserve');

  // À l'équipe entière : chaque surplus va à la même réserve.
  for (const m of membres) await setPlayerBourses(m.id, 0, 8);
  const lot = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/vitality/team`)
    .set(bearer(ctx.adminToken))
    .send({ teamId: Number(equipe.id), powerDelta: 1, reason: 'geste de test' });
  assert.equal(lot.status, 200, JSON.stringify(lot.body));
  assert.equal(await reserveDe(equipe.id), avant + 2 + membres.length);
});

test('geste du prof, réserve éteinte par le réglage : rien n’entre en réserve', async () => {
  await setGlSetting('gameplay.tenir_surplus_reserve', false);
  const avant = await reserveDe(equipe.id);
  await setPlayerBourses(membres[1].id, 0, 8);
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/vitality/player`)
    .set(bearer(ctx.adminToken))
    .send({ playerId: membres[1].id, powerDelta: 1, reason: 'geste de test' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await reserveDe(equipe.id), avant);
  await setGlSetting('gameplay.tenir_surplus_reserve', true);
});

test('geste du prof après le camp : rien n’entre dans une réserve éteinte', async () => {
  const finie = await createTenirGame({ stamp: `${Date.now()}rz`, status: 'ended' });
  const joueur = finie.players[0];
  await setPlayerBourses(joueur.id, 0, 8);
  const res = await request(app)
    .post(`/api/gl/games/${finie.game.id}/vitality/player`)
    .set(bearer(finie.adminToken))
    .send({ playerId: joueur.id, powerDelta: 1, reason: 'geste de test' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const reserve = await loadReserve(db, finie.game.id, joueur.teamId);
  assert.equal(Number(reserve?.power) || 0, 0);
});

test('gestes du prof simultanés sur une équipe pleine : aucune gemme perdue, aucune erreur', async () => {
  for (const m of membres) await setPlayerBourses(m.id, 0, 8);
  const avant = await reserveDe(equipe.id);
  const geste = (cible, corps) =>
    request(app)
      .post(`/api/gl/games/${ctx.game.id}/vitality/${cible}`)
      .set(bearer(ctx.adminToken))
      .send({ ...corps, powerDelta: 1, reason: 'geste de test' });
  const reponses = await Promise.all([
    geste('team', { teamId: Number(equipe.id) }),
    ...membres.map((m) => geste('player', { playerId: m.id })),
    geste('team', { teamId: Number(equipe.id) }),
  ]);
  assert.deepEqual(
    reponses.map((r) => r.status),
    reponses.map(() => 200),
  );
  assert.equal(await reserveDe(equipe.id), avant + 3 * membres.length);
});

test('geste du prof en jeu classique : le plafond de jeu vaut aussi', async () => {
  const classique = await createTenirGame({ stamp: `${Date.now()}rc` });
  await execute('UPDATE gl_games SET tenir_profil = NULL WHERE id = ?', [classique.game.id]);
  const joueur = classique.players[0];
  await setPlayerBourses(joueur.id, 3, 7);
  const res = await request(app)
    .post(`/api/gl/games/${classique.game.id}/vitality/player`)
    .set(bearer(classique.adminToken))
    .send({ playerId: joueur.id, powerDelta: 3 });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await readPlayerBourses(joueur.id)).power, 8);
});

test('copier une partie passée au tableau pour la séance : la copie reprend sa surface', async () => {
  const passage = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/surface`)
    .set(bearer(ctx.adminToken))
    .send({ surface: 'tableau' });
  assert.equal(passage.status, 200, JSON.stringify(passage.body));
  const copie = await request(app).post('/api/gl/games').set(bearer(ctx.adminToken)).send({
    classId: ctx.cls.id,
    chapterId: ctx.chapter.id,
    name: 'Copie',
    copyFromGameId: ctx.game.id,
  });
  assert.equal(copie.status, 201, JSON.stringify(copie.body));
  const id = copie.body.id || copie.body.game?.id;
  const row = await queryOne(
    'SELECT tenir_surface, tenir_overrides_json FROM gl_games WHERE id = ?',
    [id],
  );
  assert.equal(row.tenir_surface, 'tablette');
  const surcharges = JSON.parse(row.tenir_overrides_json || '{}');
  assert.equal(surcharges.surface, 'tablette');
  assert.equal(surcharges.surface_avant_tableau, undefined);
});

test('changer le profil ne change pas la surface', async () => {
  const autre = await createTenirGame({ stamp: `${Date.now()}rp` });
  const changer = (body) =>
    request(app)
      .put(`/api/gl/games/${autre.game.id}/tenir/profil`)
      .set(bearer(autre.adminToken))
      .send(body);
  const court = await changer({ profil: 'court' });
  assert.equal(court.status, 200, JSON.stringify(court.body));
  assert.equal(court.body.surface, 'tablette', 'la partie se joue sur tablette, elle y reste');
  // Le choix explicite de la surface, lui, compte toujours.
  const choisie = await changer({ profil: 'court', overrides: { surface: 'tableau' } });
  assert.equal(choisie.body.surface, 'tableau');
});

test('« Revenir aux réglages du profil » remet aussi la surface au réglage général', async () => {
  const autre = await createTenirGame({ stamp: `${Date.now()}rd` });
  await setGlSetting('gameplay.tenir_surface', 'tableau');
  const res = await request(app)
    .put(`/api/gl/games/${autre.game.id}/tenir/profil`)
    .set(bearer(autre.adminToken))
    .send({ profil: 'complet', overrides: {}, surfaceParDefaut: true });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.surface, 'tableau');
});

test('effets d’un repère : refusés hors d’une partie en cours', async () => {
  const finie = await createTenirGame({ stamp: `${Date.now()}rf`, status: 'ended' });
  const res = await request(app)
    .post(`/api/gl/games/${finie.game.id}/markers/${finie.markers[1].id}/apply-effects`)
    .set(bearer(finie.adminToken))
    .send({ teamId: Number(finie.teams[0].id) });
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.match(res.body.error, /en cours/);
});

test('carnet coupé : lire, garder et chercher une page répondent 404 ; lexique coupé : index vide', async () => {
  const jeton = membres[0].token;
  const base = `/api/gl/lore/games/${ctx.game.id}`;
  await setGlSetting('modules.lore_carnet_enabled', false);
  await setGlSetting('modules.lore_glossary_enabled', false);
  for (const appel of [
    request(app).post(`${base}/feuillets/ep-I-01/read`),
    request(app).post(`${base}/feuillets/ep-I-01/hold`),
    request(app).get(`${base}/zones/1/feuillets`),
  ]) {
    const res = await appel.set(bearer(jeton));
    assert.equal(res.status, 404, JSON.stringify(res.body));
    assert.match(res.body.error, /carnet désactivé/);
  }
  const index = await request(app).get('/api/gl/lore/glossary/link-index').set(bearer(jeton));
  assert.equal(index.status, 200);
  assert.deepEqual(index.body.items, []);
});
