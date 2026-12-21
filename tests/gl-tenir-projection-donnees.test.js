'use strict';

/**
 * Le tour au tableau (plan du 14/12/2026, lot L3) — données servies à la projection.
 *
 * - L'évènement `qcm_answer` d'une partie « Tenir » porte `payload.retour` : **le même texte**
 *   que le `feedback` de la réponse HTTP (celui que l'écran d'équipe montre déjà), pour une
 *   bonne comme pour une mauvaise réponse (« Pas encore… », jamais « Non » ni « faux »). Hors
 *   « Tenir », le payload n'a pas de `retour`.
 * - `GET /api/gl/games/:id/tenir/tour` sert `teams[].fouilles` à la projection (comme au prof),
 *   jamais `sondesRestantes` — seulement `sondeDue`, un oui / non sans le nombre (relecture de la
 *   vague 1) ; une tablette ou un élève d'une équipe ne reçoit ni les fouilles ni `sondeDue`.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne } = db;
const { createTenirGame, ouvrirTourEnJeu, ouvrirTablette } = require('./helpers/glTenirFixtures');
const { issueProjectionToken } = require('../lib/glProjection');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const RETOUR_FAUX = 'Non, c’est faux : la forêt respire quand le soleil se lève.';
const RETOUR_JUSTE = '✅ Oui : la forêt respire.';
let ctx;
let ctxClassique;
/**
 * Retours d'origine des questions touchées, rendus tels quels à la fin. La question présentée est
 * tirée au hasard dans le pool du plateau, qui contient le **catalogue réel** (jungle, savane) :
 * remettre ces champs à `NULL`, comme avant, effaçait les retours d'auteur d'une vraie question
 * (`GQCM9103`, `GQCM9107`…) et faisait tomber, à l'occasion, le test de contenu
 * `pedago-qcm-raisonnement` lancé ensuite sur la même base (CI, job `test`).
 */
const retoursAvant = new Map();
const CHAMPS_RETOUR = ['feedback_correct', 'feedback_a', 'feedback_b', 'feedback_c', 'feedback_d'];

/** Texte de la bonne réponse d'une question, puis l'indice du choix correspondant (ou non). */
async function choixDe(presentation, questionCode, { juste }) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const attendu = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  const idx = presentation.choices.findIndex((c) =>
    juste ? c.text === attendu : c.text !== attendu && String(c.text || '').trim(),
  );
  assert.ok(idx >= 0, 'un choix existe');
  return idx;
}

/** Retours d'auteur posés sur la question présentée (amorce « Non » et émoji à retirer). */
async function poserRetours(questionCode) {
  if (!retoursAvant.has(questionCode)) {
    retoursAvant.set(
      questionCode,
      await queryOne(
        `SELECT ${CHAMPS_RETOUR.join(', ')} FROM gl_qcm_questions WHERE question_code = ?`,
        [questionCode],
      ),
    );
  }
  await execute(
    `UPDATE gl_qcm_questions
        SET feedback_correct = ?, feedback_a = ?, feedback_b = ?, feedback_c = ?, feedback_d = ?
      WHERE question_code = ?`,
    [RETOUR_JUSTE, RETOUR_FAUX, RETOUR_FAUX, RETOUR_FAUX, RETOUR_FAUX, questionCode],
  );
}

/** Le prof présente la question du repère à l'équipe, puis répond (juste ou non) pour elle. */
async function repondre(c, teamId, markerId, { juste }) {
  const p = await request(app)
    .post(`/api/gl/games/${c.game.id}/markers/${markerId}/present-question`)
    .set(auth(c.adminToken))
    .send({ teamId });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  await poserRetours(p.body.questionCode);
  const res = await request(app)
    .post(`/api/gl/games/${c.game.id}/qcm/answer`)
    .set(auth(c.adminToken))
    .send({
      teamId,
      questionCode: p.body.questionCode,
      presentationToken: p.body.presentation.presentationToken,
      choiceId: await choixDe(p.body.presentation, p.body.questionCode, { juste }),
    });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, juste);
  return res.body;
}

async function dernierQcmAnswer(gameId, teamId) {
  const row = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'qcm_answer' ORDER BY id DESC LIMIT 1",
    [gameId, teamId],
  );
  assert.ok(row, 'un évènement qcm_answer est écrit');
  return typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : row.payload_json;
}

/** Pose l'équipe sur le repère voulu ; elle a déjà lancé ce tour. */
const poser = (c, teamId, rang) =>
  execute('UPDATE gl_teams SET position_marker_id = ?, last_dice_round_number = 1 WHERE id = ?', [
    c.markers[rang].id,
    teamId,
  ]);

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await ouvrirTourEnJeu(request, app, ctx);
  // Même corpus, sans profil « Tenir » : une partie classique.
  ctxClassique = await createTenirGame({ stamp: Date.now() + 1 });
  await execute('UPDATE gl_games SET tenir_profil = NULL WHERE id = ?', [ctxClassique.game.id]);
});

after(async () => {
  for (const [code, avant] of retoursAvant) {
    await execute(
      `UPDATE gl_qcm_questions SET ${CHAMPS_RETOUR.map((c) => `${c} = ?`).join(', ')}
        WHERE question_code = ?`,
      [...CHAMPS_RETOUR.map((c) => avant?.[c] ?? null), code],
    );
  }
});

test('« Tenir » : bonne réponse — qcm_answer porte `retour`, égal au feedback HTTP', async () => {
  const team = ctx.teams[0];
  await poser(ctx, team.id, 1); // repère 1 : Question 1
  const body = await repondre(ctx, team.id, ctx.markers[1].id, { juste: true });
  const payload = await dernierQcmAnswer(ctx.game.id, team.id);
  assert.equal(payload.correct, true);
  assert.equal(typeof payload.retour, 'string');
  assert.equal(payload.retour, body.feedback);
  assert.equal(payload.retour, 'Oui : la forêt respire.', 'l’émoji de verdict est retiré');
});

test('« Tenir » : mauvaise réponse — `retour` égal au feedback HTTP, « Pas encore », sans mot interdit', async () => {
  const team = ctx.teams[1];
  await poser(ctx, team.id, 1);
  const body = await repondre(ctx, team.id, ctx.markers[1].id, { juste: false });
  const payload = await dernierQcmAnswer(ctx.game.id, team.id);
  assert.equal(payload.correct, false);
  assert.equal(payload.retour, body.feedback, 'le même texte que l’écran d’équipe');
  assert.match(payload.retour, /^Pas encore/u);
  assert.ok(!/\bnon\b/iu.test(payload.retour.slice(0, 15)), 'l’amorce « Non » est retirée');
  assert.ok(!/faux/iu.test(payload.retour), 'jamais « faux »');
  assert.equal(findForbiddenString(payload.retour), null);
  // Le payload n'est pas privé : rien à réduire pour la salle (sinon `retour` serait public).
  assert.notEqual(payload.private, true);
});

test('hors « Tenir » : qcm_answer ne porte pas de `retour`', async () => {
  const team = ctxClassique.teams[0];
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctxClassique.markers[1].id,
    team.id,
  ]);
  await repondre(ctxClassique, team.id, ctxClassique.markers[1].id, { juste: false });
  const payload = await dernierQcmAnswer(ctxClassique.game.id, team.id);
  assert.equal(payload.correct, false);
  assert.equal('retour' in payload, false);
});

test('GET /tenir/tour : la projection reçoit `fouilles` et `sondeDue`, jamais `sondesRestantes`', async () => {
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: 1 });
  const res = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir/tour`)
    .set(auth(projection.token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.roundNumber > 0);
  assert.equal(res.body.teams.length, ctx.teams.length);
  for (const t of res.body.teams) {
    assert.ok(t.fouilles, `fouilles servies pour l’équipe ${t.id}`);
    assert.equal(typeof t.fouilles.quota, 'number');
    assert.equal(typeof t.fouilles.utilisees, 'number');
    assert.equal(typeof t.fouilles.restantes, 'number');
    assert.equal(typeof t.fouilles.sousVoile, 'boolean');
    assert.equal('sondesRestantes' in t, false, 'le nombre de sondes reste fermé à la projection');
    assert.equal(typeof t.sondeDue, 'boolean', `sondeDue servi pour l’équipe ${t.id}`);
  }
  // Rien de réservé au prof ne s'ouvre pour autant.
  assert.equal('demandesEnAttente' in res.body, false);
  assert.equal(res.body.round.operateurs, null);
  assert.equal('durees' in res.body.round, false);
});

test('GET /tenir/tour : le prof garde `fouilles` ; une tablette ou un élève ne les reçoit pas', async () => {
  const prof = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir/tour`)
    .set(auth(ctx.adminToken))
    .expect(200);
  for (const t of prof.body.teams) {
    assert.ok(t.fouilles);
    assert.equal('sondeDue' in t, false, 'le prof lit `sondesRestantes`, pas `sondeDue`');
  }

  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[0].id });
  const vueTablette = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir/tour`)
    .set(auth(tablette.token));
  assert.equal(vueTablette.status, 200, JSON.stringify(vueTablette.body));
  for (const t of vueTablette.body.teams) {
    assert.equal('fouilles' in t, false, `pas de fouilles pour l’équipe ${t.id} à la tablette`);
    assert.equal('sondeDue' in t, false, `pas de sondeDue pour l’équipe ${t.id} à la tablette`);
  }
  const autre = vueTablette.body.teams.find((t) => t.id === Number(ctx.teams[1].id));
  assert.equal('sondesRestantes' in autre, false, 'ni la sonde d’une autre équipe');

  const eleve = ctx.players.find((p) => p.teamId === Number(ctx.teams[2].id));
  const vueEleve = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir/tour`)
    .set(auth(eleve.token))
    .expect(200);
  for (const t of vueEleve.body.teams) {
    assert.equal('fouilles' in t, false);
    assert.equal('sondeDue' in t, false);
  }
});
