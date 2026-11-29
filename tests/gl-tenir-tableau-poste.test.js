'use strict';

/**
 * Chantier G&L « décisions », lot ecrans-4 — au tableau, le poste du prof joue les gestes de
 * l'équipe active (bloc « Équipe active » de la console). Le serveur l'acceptait déjà : ces tests
 * le tiennent. Chaque geste porte `teamId` dans son corps, est accepté du prof et **attribué à
 * l'équipe** ; les droits des élèves au tableau ne changent pas (aucun geste depuis leurs
 * appareils).
 *
 * Zones d'exemple du plateau 1 : `cz-p1-01` autour de (0,35 ; 0,3), `cz-p1-02` autour de
 * (0,55 ; 0,3). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll } = db;
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');

let ctx;
let ordre = [];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const prof = () => auth(ctx.adminToken);
const Z1 = { x: 0.35, y: 0.3 };
const membre = (teamId) => ctx.players.find((p) => Number(p.teamId) === Number(teamId));
const typeDe = (teamId) => ctx.teams.find((t) => Number(t.id) === Number(teamId)).type;

async function equipeActive() {
  const row = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  return Number(row.equipe_active_id);
}

async function page(zoneKey) {
  return queryOne(
    `SELECT p.etat, p.trouvee_par_team_id, p.tenue_par_team_id
       FROM gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
      WHERE p.game_id = ? AND z.zone_key = ?`,
    [ctx.game.id, zoneKey],
  );
}

async function choixJuste(question) {
  const row = await queryOne(
    'SELECT choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte FROM gl_qcm_questions WHERE question_code = ?',
    [question.questionCode],
  );
  const juste = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return question.choices.find((c) => String(c.text).trim() === juste);
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: `poste-${Date.now()}`, plateau: 1 });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(prof()).expect(200);
  // L'oiseau chapardeur ne passe pas pendant ces tests.
  await execute('UPDATE gl_game_tenir_state SET chapardeur_round = 99 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    ctx.game.id,
  ]);
  const ouvert = await ouvrirTourEnJeu(request, app, ctx);
  ordre = ouvert.ordre.map(Number);
});

test('au tableau, un élève de l’équipe active n’a aucun geste depuis son appareil (droits inchangés)', async () => {
  const active = await equipeActive();
  assert.equal(active, ordre[0]);
  const eleve = membre(active);
  const fouille = await request(app).post(api('/chasse/fouiller')).set(auth(eleve.token)).send(Z1);
  assert.equal(fouille.status, 403, JSON.stringify(fouille.body));
  assert.equal(fouille.body.code, 'TENIR_PERMISSION');
  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(eleve.token))
    .send({ mode: 'physique', faces: [1, 2] });
  assert.equal(jet.status, 403, JSON.stringify(jet.body));
  const lecture = await request(app)
    .post(api('/chasse/pages/cz-p1-01/ouvrir'))
    .set(auth(eleve.token));
  assert.equal(lecture.status, 403, JSON.stringify(lecture.body));
  assert.equal(lecture.body.code, 'TENIR_LIRE_SURFACE');
});

test('le prof agit pour une équipe : sans `teamId`, le geste est refusé (400)', async () => {
  const sans = await request(app).post(api('/chasse/fouiller')).set(prof()).send(Z1);
  assert.equal(sans.status, 400, JSON.stringify(sans.body));
  const lecture = await request(app).post(api('/chasse/pages/cz-p1-01/ouvrir')).set(prof());
  assert.equal(lecture.status, 400, JSON.stringify(lecture.body));
});

test('fouille du prof pour l’équipe active : acceptée, empreinte et page trouvée attribuées à l’équipe', async () => {
  const active = await equipeActive();
  const fouille = await request(app)
    .post(api('/chasse/fouiller'))
    .set(prof())
    .send({ ...Z1, teamId: active });
  assert.equal(fouille.status, 201, JSON.stringify(fouille.body));
  assert.equal(fouille.body.verdict, 'zone');
  assert.ok(fouille.body.question?.presentationToken);
  const empreintes = await queryAll(
    'SELECT team_id, sonde FROM gl_game_chasse_empreintes WHERE game_id = ? ORDER BY id DESC LIMIT 1',
    [ctx.game.id],
  );
  assert.equal(Number(empreintes[0].team_id), active);
  assert.equal(Number(empreintes[0].sonde), 0);

  const juste = await choixJuste(fouille.body.question);
  const reponse = await request(app).post(api('/chasse/repondre')).set(prof()).send({
    teamId: active,
    presentationToken: fouille.body.question.presentationToken,
    questionCode: fouille.body.question.questionCode,
    choiceId: juste.id,
  });
  assert.equal(reponse.status, 200, JSON.stringify(reponse.body));
  assert.equal(reponse.body.correct, true);
  const trouvee = await page('cz-p1-01');
  assert.equal(trouvee.etat, 'trouvee');
  assert.equal(Number(trouvee.trouvee_par_team_id), active, 'la page est trouvée par l’équipe');

  // Le tour sert au prof les fouilles de chaque équipe : c'est là que le bloc les lit.
  const tour = await request(app).get(api('/tenir/tour')).set(prof());
  assert.equal(tour.status, 200);
  const vue = tour.body.teams.find((t) => Number(t.id) === active);
  assert.deepEqual([vue.fouilles.quota, vue.fouilles.restantes], [2, 1]);
  const carnet = await request(app).get(api('/chasse')).set(prof());
  assert.equal(
    carnet.body.fouilles,
    null,
    'le carnet du prof ne porte les fouilles d’aucune équipe',
  );
});

test('lecture et tenue par le prof pour une équipe de l’autre peuple : acceptées, page tenue par cette équipe', async () => {
  const decouvreuse = Number((await page('cz-p1-01')).trouvee_par_team_id);
  // L'ordre avance jusqu'à une équipe de l'autre peuple : c'est elle qui peut faire tenir.
  let lectrice = await equipeActive();
  for (let i = 0; i < ordre.length && typeDe(lectrice) === typeDe(decouvreuse); i += 1) {
    const suivante = await request(app).post(api('/tenir/tour/equipe-suivante')).set(prof());
    assert.equal(suivante.status, 200, JSON.stringify(suivante.body));
    lectrice = Number(suivante.body.equipeActiveId);
  }
  assert.notEqual(typeDe(lectrice), typeDe(decouvreuse));

  const ouverte = await request(app)
    .post(api('/chasse/pages/cz-p1-01/ouvrir'))
    .set(prof())
    .send({ teamId: lectrice });
  assert.equal(ouverte.status, 200, JSON.stringify(ouverte.body));
  assert.equal(ouverte.body.peutTenir, true);
  assert.equal(ouverte.body.via, 'tour');
  const juste = ouverte.body.question.choices.find((c) => c.text === 'Que la forêt respire');
  const tenue = await request(app).post(api('/chasse/pages/cz-p1-01/tenir')).set(prof()).send({
    teamId: lectrice,
    presentationToken: ouverte.body.question.presentationToken,
    questionCode: ouverte.body.question.questionCode,
    choiceId: juste.id,
  });
  assert.equal(tenue.status, 200, JSON.stringify(tenue.body));
  assert.equal(tenue.body.correct, true);
  assert.equal(tenue.body.etat, 'tenue');
  const apres = await page('cz-p1-01');
  assert.equal(apres.etat, 'tenue');
  assert.equal(Number(apres.tenue_par_team_id), lectrice, 'la page est tenue par l’équipe');
  assert.equal(Number(apres.trouvee_par_team_id), decouvreuse);
});

test('les sorts de l’équipe active se lisent pour elle (`GET /tenir/sorts?teamId=`)', async () => {
  const active = await equipeActive();
  const sans = await request(app).get(api('/tenir/sorts')).set(prof());
  assert.equal(sans.status, 400, JSON.stringify(sans.body));
  const avec = await request(app)
    .get(api(`/tenir/sorts?teamId=${active}`))
    .set(prof());
  assert.equal(avec.status, 200, JSON.stringify(avec.body));
  assert.ok(Array.isArray(avec.body.moments));
});
