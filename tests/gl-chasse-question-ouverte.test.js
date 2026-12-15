'use strict';

/**
 * Chantier G&L « recette », lot tablette-5 (DEC-128) — une deuxième fouille sur la même zone
 * pose sa question, et la question d'une fouille dont la réponse s'est perdue se reprend dans le
 * carnet (`GET /chasse › questionOuverte`), à l'appareil qui a fouillé seulement. Une seule
 * réponse vaut pour une fouille : la question d'origine et sa reprise partagent leur jeton.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const ZONE = { x: 0.35, y: 0.3 };
const BONNE = 'La forêt respire';
let licorne;
let coequipier;
/** La question servie par la deuxième fouille (sa réponse « se perd »). */
let questionPerdue = null;

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: `ouverte-${Date.now()}` });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(auth(ctx.adminToken)).expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  licorne = ctx.players[2];
  coequipier = ctx.players.find(
    (p) => Number(p.teamId) === Number(licorne.teamId) && Number(p.id) !== Number(licorne.id),
  );
  assert.ok(coequipier, 'un second membre dans l’équipe');
});

const fouiller = (token) => request(app).post(api('/chasse/fouiller')).set(auth(token)).send(ZONE);
/** Texte de la bonne réponse d'une question posée (la question de secours vient du corpus). */
async function bonneReponse(question) {
  const q = await db.queryOne(
    `SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
       FROM gl_qcm_questions WHERE question_code = ?`,
    [question.questionCode],
  );
  return String(q[`choix_${String(q.reponse_correcte).toLowerCase()}`] || '').trim();
}
const repondre = (token, question, choix) =>
  request(app)
    .post(api('/chasse/repondre'))
    .set(auth(token))
    .send({
      presentationToken: question.presentationToken,
      questionCode: question.questionCode,
      choiceId: question.choices.find(choix).id,
    });

test('deuxième fouille sur la même zone après un « pas encore » : elle pose sa question', async () => {
  const premiere = await fouiller(licorne.token);
  assert.equal(premiere.status, 201, JSON.stringify(premiere.body));
  assert.equal(premiere.body.verdict, 'zone');
  assert.ok(premiere.body.question?.presentationToken);
  const pasEncore = await repondre(licorne.token, premiere.body.question, (c) => c.text !== BONNE);
  assert.equal(pasEncore.status, 200, JSON.stringify(pasEncore.body));
  assert.equal(pasEncore.body.correct, false);
  // Réponse donnée : plus rien à reprendre.
  const apres = await request(app).get(api('/chasse')).set(auth(licorne.token));
  assert.equal(apres.body.questionOuverte, undefined);

  const seconde = await fouiller(licorne.token);
  assert.equal(seconde.status, 201, JSON.stringify(seconde.body));
  assert.equal(seconde.body.verdict, 'zone');
  assert.equal(seconde.body.zoneKey, 'cz-p1-01');
  assert.ok(seconde.body.question?.presentationToken, 'la deuxième fouille pose sa question');
  assert.ok(seconde.body.question.choices.length >= 2);
  questionPerdue = seconde.body.question;
  // L'évènement de la fouille porte le code de la question posée (jamais la réponse).
  const evt = await db.queryOne(
    `SELECT id, payload_json FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'fouille' ORDER BY id DESC LIMIT 1`,
    [ctx.game.id, licorne.teamId],
  );
  const payload = JSON.parse(evt.payload_json);
  assert.equal(payload.questionCode, seconde.body.question.questionCode);
  assert.equal('reponse' in payload || 'correct' in payload, false);
});

test('réponse perdue : le carnet ressert la question à l’appareil qui a fouillé, à lui seul', async () => {
  const carnet = await request(app).get(api('/chasse')).set(auth(licorne.token));
  assert.equal(carnet.status, 200, JSON.stringify(carnet.body));
  const ouverte = carnet.body.questionOuverte;
  assert.ok(ouverte, 'la question de la fouille est resservie');
  assert.equal(ouverte.zoneKey, 'cz-p1-01');
  assert.ok(ouverte.question.presentationToken);
  assert.ok(!/correct/i.test(JSON.stringify(ouverte.question)), 'jamais la bonne réponse');
  // Un autre appareil de l'équipe, le prof : rien.
  const autre = await request(app).get(api('/chasse')).set(auth(coequipier.token));
  assert.equal(autre.body.questionOuverte, undefined);
  const prof = await request(app).get(api('/chasse')).set(auth(ctx.adminToken));
  assert.equal(prof.body.questionOuverte, undefined);
  const jeton = await request(app)
    .post(api('/projection-token'))
    .set(auth(ctx.adminToken))
    .expect(201);
  const projection = await request(app).get(api('/chasse')).set(auth(jeton.body.token));
  assert.equal(projection.status, 200);
  assert.equal(projection.body.questionOuverte, undefined);

  // Elle se répond ; l'autre présentation de la même fouille ne vaut plus.
  const bonne = await bonneReponse(ouverte.question);
  const juste = await repondre(licorne.token, ouverte.question, (c) => c.text === bonne);
  assert.equal(juste.status, 200, JSON.stringify(juste.body));
  assert.equal(juste.body.correct, true);
  const encore = await request(app).get(api('/chasse')).set(auth(licorne.token));
  assert.equal(encore.body.questionOuverte, undefined, 'page trouvée : rien à reprendre');
  const page = encore.body.pages.find((p) => p.zoneKey === 'cz-p1-01');
  assert.equal(page.etat, 'trouvee');
});

test('une seule réponse par fouille : la question d’origine et sa reprise partagent leur jeton', async () => {
  const { jtiDeLaFouille } = require('../lib/glChasse');
  assert.equal(jtiDeLaFouille(42), 'chasse-fouille-42');
  const evt = await db.queryOne(
    `SELECT id FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'fouille' ORDER BY id DESC LIMIT 1`,
    [ctx.game.id, licorne.teamId],
  );
  const use = await db.queryOne('SELECT jti FROM gl_qcm_presentation_uses WHERE jti = ?', [
    jtiDeLaFouille(evt.id),
  ]);
  assert.ok(use, 'la reprise a consommé le jeton de la fouille');
  // La question d'origine, arrivée en retard, ne se répond plus : une réponse par fouille.
  const bonne = await bonneReponse(questionPerdue);
  const tardive = await repondre(licorne.token, questionPerdue, (c) => c.text === bonne);
  assert.equal(tardive.status, 409, JSON.stringify(tardive.body));
  assert.equal(tardive.body.code, 'JETON_DEJA_UTILISE');
});
