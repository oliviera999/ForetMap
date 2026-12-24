'use strict';

/**
 * « Tenir à deux » — le coup de main (`DEC-192`, `lib/glCoupDeMain.js`) : au tableau, après un
 * « pas encore » à une question de case, une équipe de l'autre peuple répond une fois ; juste,
 * l'équipe qui joue avance d'une case.
 *
 * Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
 * 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 */

require('./helpers/setup');
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryAll, queryOne } = db;
const {
  createTenirGame,
  ensureTenirCorpus,
  ouvrirTourEnJeu,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const { presentTenirJournalEvent } = require('../lib/glJournalPresentTenir');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (ctx, p) => `/api/gl/games/${ctx.game.id}${p}`;
const RETOUR_FAUX = 'La lettre dit que la forêt respire.';
const RETOUR_JUSTE = 'Oui, la forêt respire par ses feuilles.';

let serie = 0;

/** Partie au tableau, phase « jeu » : l'équipe active est posée sur « Question 2 », par un jet. */
async function preparer({ surface = 'tableau', rang = 5, absents = [], playerCount = 8 } = {}) {
  serie += 1;
  const ctx = await createTenirGame({ stamp: `coup-${Date.now()}-${serie}`, playerCount });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    surface,
    JSON.stringify({ surface }),
    ctx.game.id,
  ]);
  await ouvrirTourEnJeu(request, app, ctx);
  const round = await tourDe(ctx);
  ctx.active = ctx.teams.find(
    (t) => Number(t.id) === Number(round.equipeActiveId ?? ctx.teams[0].id),
  );
  ctx.autres = ctx.teams.filter((t) => t.type !== ctx.active.type);
  ctx.memePeuple = ctx.teams.find((t) => t.type === ctx.active.type && t.id !== ctx.active.id);
  for (const teamId of absents === 'autres' ? ctx.autres.map((t) => t.id) : absents) {
    for (const p of ctx.players.filter((j) => j.teamId === Number(teamId))) {
      await execute(
        'INSERT INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, 1, ?)',
        [ctx.game.id, p.id],
      );
    }
  }
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[rang - 2].id,
    ctx.active.id,
  ]);
  const jet = await prof(ctx, '/tenir/lancer', {
    mode: 'physique',
    teamId: ctx.active.id,
    faces: [1, 1],
  });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  ctx.marker = ctx.markers[rang];
  return ctx;
}

function prof(ctx, chemin, corps = {}) {
  return request(app).post(api(ctx, chemin)).set(auth(ctx.adminToken)).send(corps);
}

async function tourDe(ctx) {
  const res = await request(app).get(api(ctx, '/tenir/tour')).set(auth(ctx.adminToken));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.round;
}

const JUSTE = 'La forêt respire';
const choixDe = (presentation, juste) =>
  presentation.choices.find((c) => (c.text === JUSTE) === juste).id;

async function presenter(ctx) {
  const p = await prof(ctx, `/markers/${ctx.marker.id}/present-question`, {
    teamId: ctx.active.id,
  });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  await execute(
    `UPDATE gl_qcm_questions SET feedback_correct = ?, feedback_a = NULL, feedback_b = ?, feedback_c = ?, feedback_d = ?
      WHERE question_code = ?`,
    [RETOUR_JUSTE, RETOUR_FAUX, RETOUR_FAUX, RETOUR_FAUX, p.body.questionCode],
  );
  return p.body;
}

async function repondre(ctx, juste, question = null) {
  const q = question || (await presenter(ctx));
  const choiceId = choixDe(q.presentation, juste);
  const res = await prof(ctx, '/qcm/answer', {
    teamId: ctx.active.id,
    questionCode: q.questionCode,
    presentationToken: q.presentation.presentationToken,
    choiceId,
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { ...res.body, essai: q.presentation.choices.find((c) => c.id === choiceId).text };
}

const coup = (ctx, corps) => prof(ctx, '/tenir/coup-de-main', corps);

async function poser(ctx, equipe = ctx.autres[0]) {
  const res = await coup(ctx, { teamId: equipe.id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

async function aider(ctx, juste, equipe = ctx.autres[0]) {
  const q = await poser(ctx, equipe);
  return coup(ctx, {
    teamId: equipe.id,
    choiceId: choixDe(q.presentation, juste),
    presentationToken: q.presentation.presentationToken,
  });
}

async function evenements(ctx, type = null) {
  const rows = await queryAll(
    `SELECT event_type, team_id, payload_json FROM gl_game_events WHERE game_id = ? ${type ? 'AND event_type = ?' : ''} ORDER BY id`,
    type ? [ctx.game.id, type] : [ctx.game.id],
  );
  return rows.map((r) => ({
    type: r.event_type,
    teamId: Number(r.team_id),
    payload: JSON.parse(r.payload_json || '{}'),
  }));
}

async function rangDe(ctx, teamId = ctx.active.id) {
  const row = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  return ctx.markers.findIndex((m) => Number(m.id) === Number(row.position_marker_id));
}

async function rienNeBouge(ctx, rang) {
  assert.equal(await rangDe(ctx), rang);
  const n = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'sonde'",
    [ctx.game.id],
  );
  assert.equal(Number(n.n), 0, 'aucune sonde');
}

const bourses = (ctx) =>
  queryAll(
    `SELECT p.id, p.power_points FROM gl_players p
       INNER JOIN gl_team_members m ON m.player_id = p.id WHERE m.game_id = ? ORDER BY p.id`,
    [ctx.game.id],
  );

// La base est partagée : le vrai corpus peut y être, et un tirage au hasard donnerait une question
// dont ce fichier ne connaît pas la réponse (et dont il réécrirait les retours). Chaque case pose
// donc une question d'exemple fixe ; cases et retours sont remis en état à la fin.
const RETOURS = ['feedback_correct', 'feedback_a', 'feedback_b', 'feedback_c', 'feedback_d'];
let cases = [];
let questions = [];

before(async () => {
  await initSchema();
  const { chapters } = await ensureTenirCorpus();
  cases = await queryAll(
    "SELECT id, event_config_json FROM gl_chapter_markers WHERE chapter_id = ? AND event_type = 'quiz' ORDER BY order_index",
    [chapters[1].chapter.id],
  );
  for (const [i, c] of cases.entries()) {
    const fixe = { mode: 'fixed', fixedQuestionCode: `TEX-P1-0${i + 1}` };
    await execute('UPDATE gl_chapter_markers SET event_config_json = ? WHERE id = ?', [
      JSON.stringify({ version: 2, question: fixe }),
      c.id,
    ]);
  }
  questions = await queryAll(
    `SELECT question_code, ${RETOURS.join(', ')} FROM gl_qcm_questions WHERE question_code LIKE 'TEX-P1-0%'`,
  );
});
after(async () => {
  for (const c of cases) {
    await execute('UPDATE gl_chapter_markers SET event_config_json = ? WHERE id = ?', [
      c.event_config_json,
      c.id,
    ]);
  }
  for (const q of questions) {
    await execute(
      `UPDATE gl_qcm_questions SET ${RETOURS.map((f) => `${f} = ?`).join(', ')} WHERE question_code = ?`,
      [...RETOURS.map((f) => q[f]), q.question_code],
    );
  }
});
beforeEach(() => setGlSetting('gameplay.tenir_coup_de_main', true));

test('« pas encore » au tableau : le coup de main est proposé, le retour attend partout', async () => {
  const ctx = await preparer();
  const res = await repondre(ctx, false);
  assert.equal(res.correct, false);
  assert.equal(res.feedback, 'Pas encore.');
  assert.deepEqual(
    res.coupDeMain.equipes.map((e) => e.id).sort((a, b) => a - b),
    ctx.autres.map((t) => Number(t.id)).sort((a, b) => a - b),
    'les deux équipes de l’autre peuple',
  );
  const [reponse] = await evenements(ctx, 'qcm_answer');
  assert.ok(!('retour' in reponse.payload), 'pas de retour dans l’évènement');

  // Ni le tour servi, ni les évènements ne portent le retour ou la réponse déjà essayée.
  const round = await tourDe(ctx);
  assert.equal(round.coupDeMain.teamId, Number(ctx.active.id));
  assert.equal(round.coupDeMain.question, null);
  assert.ok(!JSON.stringify(round).includes('lettre'));
  assert.ok(!round.effets.some((e) => e.kind === 'coup_de_main'));
  const partie = await request(app).get(api(ctx, '')).set(auth(ctx.adminToken));
  assert.ok(!JSON.stringify(partie.body).includes(RETOUR_FAUX), 'retour jamais servi avant la fin');

  // Ni le compte d'un élève, ni la projection en lecture seule ne reçoivent davantage.
  const projection = await prof(ctx, '/projection-token');
  assert.equal(projection.status, 201, JSON.stringify(projection.body));
  for (const token of [ctx.players[0].token, projection.body.token]) {
    for (const chemin of ['', '/tenir/tour']) {
      const vu = await request(app).get(api(ctx, chemin)).set(auth(token));
      assert.equal(vu.status, 200, JSON.stringify(vu.body));
      const brut = JSON.stringify(vu.body);
      assert.ok(!brut.includes(RETOUR_FAUX), `retour servi trop tôt (${chemin || 'partie'})`);
      assert.ok(!brut.includes('"lettre"'), `réponse essayée servie (${chemin || 'partie'})`);
    }
  }
});

test('quitter le tableau par le profil vaut « Non merci »', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const res = await request(app)
    .put(api(ctx, '/tenir/profil'))
    .set(auth(ctx.adminToken))
    .send({ overrides: { surface: 'tablette' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.surface, 'tablette');
  const [refus] = await evenements(ctx, 'coup_de_main_refuse');
  assert.match(refus.payload.retour, /forêt respire/);
});

test('la question reposée à l’équipe qui aide n’a plus la réponse essayée', async () => {
  const ctx = await preparer();
  const res = await repondre(ctx, false);
  const q = await poser(ctx);
  const textes = q.presentation.choices.map((c) => c.text);
  assert.equal(textes.length, 3);
  assert.ok(!textes.includes(res.essai));
  assert.ok(textes.includes(JUSTE));
  assert.ok(!('correctChoiceId' in q.presentation));
  const round = await tourDe(ctx);
  assert.equal(round.coupDeMain.aideId, Number(ctx.autres[0].id));
  assert.deepEqual(round.coupDeMain.question.choix, textes, 'le même ordre pour tous les écrans');
  // Son jeton ne se joue pas comme la réponse de l'équipe active.
  const detourne = await prof(ctx, '/qcm/answer', {
    teamId: ctx.autres[0].id,
    questionCode: q.questionCode,
    presentationToken: q.presentation.presentationToken,
    choiceId: 0,
  });
  assert.equal(detourne.status, 403);
});

test('juste : une case, la case se joue, ni sonde, ni gemme, ni score', async () => {
  // « Question 2 » (5) → « Péripétie » (6) : la case d'arrivée se joue.
  const ctx = await preparer();
  await execute(
    `INSERT INTO gl_tenir_peripeties (id, plateau, biome_slug, texte, passable, actif)
     VALUES ('per-test-coup', 1, 'foret-test', 'Un pont de lianes.', 1, 1)
     ON DUPLICATE KEY UPDATE actif = 1`,
  );
  await repondre(ctx, false);
  const avant = await bourses(ctx);
  const res = await aider(ctx, true);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, true);
  assert.equal(res.body.feedback, RETOUR_JUSTE);
  assert.equal(res.body.bonus.cases, 1);
  await rienNeBouge(ctx, 6);
  assert.deepEqual(await bourses(ctx), avant);
  const [evt] = await evenements(ctx, 'coup_de_main');
  assert.equal(evt.teamId, Number(ctx.active.id));
  assert.equal(evt.payload.aideId, Number(ctx.autres[0].id));
  assert.equal(evt.payload.retour, RETOUR_JUSTE);
  assert.equal((await evenements(ctx, 'relance_bonus')).length, 0);
  assert.equal((await evenements(ctx, 'peripetie')).length, 1, 'la case d’arrivée se joue');
  const round = await tourDe(ctx);
  assert.equal(round.coupDeMain, null);
  assert.deepEqual(round.questionsEnAttente, [], 'la question est soldée');
  const ligne = presentTenirJournalEvent({
    eventType: 'coup_de_main',
    teamLabel: ctx.active.name,
    payload: evt.payload,
  });
  if (ligne) assert.match(ligne.body, /donne un coup de main : .* avance d’une case\./);
});

test('juste sous le voile : une case, pas trois', async () => {
  const ctx = await preparer();
  await execute(
    `INSERT INTO gl_game_tenir_state (game_id, voile_position) VALUES (?, 9)
     ON DUPLICATE KEY UPDATE voile_position = 9`,
    [ctx.game.id],
  );
  await repondre(ctx, false);
  const res = await aider(ctx, true);
  assert.equal(res.body.bonus.sousVoile, true, 'l’équipe est bien sous le voile');
  assert.equal(res.body.bonus.cases, 1);
  await rienNeBouge(ctx, 6);
});

test('« pas encore » de l’équipe qui aide : rien ne bouge, le retour arrive', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const res = await aider(ctx, false);
  assert.equal(res.body.correct, false);
  assert.ok(res.body.feedback.includes(RETOUR_FAUX));
  await rienNeBouge(ctx, 5);
  const [evt] = await evenements(ctx, 'coup_de_main');
  assert.ok(evt.payload.retour.includes(RETOUR_FAUX));
  assert.equal(evt.payload.cases, 0);
  // Une seule fois par question : la question retentée ne propose plus rien.
  const encore = await repondre(ctx, false);
  assert.equal(encore.coupDeMain, undefined);
  assert.ok(encore.feedback.includes(RETOUR_FAUX));
});

test('« Non merci » : rien ne bouge, le retour arrive, un second appui est refusé', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const res = await coup(ctx, { refuser: true });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.feedback.includes(RETOUR_FAUX));
  await rienNeBouge(ctx, 5);
  assert.equal((await evenements(ctx, 'coup_de_main_refuse')).length, 1);
  assert.equal((await coup(ctx, { refuser: true })).status, 409);
  assert.equal((await coup(ctx, { teamId: ctx.autres[0].id })).status, 409);
});

test('double envoi, deux équipes à la fois : une seule avance', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const q = await poser(ctx);
  const corps = {
    teamId: ctx.autres[0].id,
    choiceId: choixDe(q.presentation, true),
    presentationToken: q.presentation.presentationToken,
  };
  const envois = await Promise.all([coup(ctx, corps), coup(ctx, corps), coup(ctx, corps)]);
  assert.deepEqual(envois.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal(await rangDe(ctx), 6);
});

test('l’équipe choisie change avant de répondre : seul le dernier choix répond', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const q1 = await poser(ctx, ctx.autres[0]);
  await poser(ctx, ctx.autres[1]);
  const vieux = await coup(ctx, {
    teamId: ctx.autres[0].id,
    choiceId: choixDe(q1.presentation, true),
    presentationToken: q1.presentation.presentationToken,
  });
  assert.equal(vieux.status, 409);
  assert.equal(vieux.body.code, 'COUP_DE_MAIN_JETON');
  assert.equal(await rangDe(ctx), 5);
  assert.equal((await aider(ctx, true, ctx.autres[1])).body.correct, true);
});

test('une équipe du même peuple, ou l’équipe qui joue, est refusée ; un élève aussi', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  for (const equipe of [ctx.memePeuple, ctx.active]) {
    const res = await coup(ctx, { teamId: equipe.id });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'COUP_DE_MAIN_EQUIPE');
  }
  const eleve = await request(app)
    .post(api(ctx, '/tenir/coup-de-main'))
    .set(auth(ctx.players[0].token))
    .send({ refuser: true });
  assert.equal(eleve.status, 403);
});

test('changer d’équipe ou de phase vaut « Non merci »', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  const suite = await prof(ctx, '/tenir/tour/equipe-suivante');
  assert.equal(suite.status, 200, JSON.stringify(suite.body));
  assert.equal((await evenements(ctx, 'coup_de_main_refuse')).length, 1);
  assert.equal((await tourDe(ctx)).coupDeMain, null);

  const autre = await preparer();
  await repondre(autre, false);
  const phase = await prof(autre, '/tenir/tour/phase', { phase: 'souffle', faces: [1] });
  assert.equal(phase.status, 200, JSON.stringify(phase.body));
  const refus = await evenements(autre, 'coup_de_main_refuse');
  assert.equal(refus.length, 1);
  assert.ok(refus[0].payload.retour.includes(RETOUR_FAUX), 'le retour part à la fin');
  assert.equal((await coup(autre, { teamId: autre.autres[0].id })).status, 409);
});

test('reposer la question à l’équipe qui joue, ou la passer, vaut « Non merci »', async () => {
  const ctx = await preparer();
  await repondre(ctx, false);
  await presenter(ctx);
  assert.equal((await evenements(ctx, 'coup_de_main_refuse')).length, 1);

  const autre = await preparer();
  await repondre(autre, false);
  const passe = await prof(autre, '/qcm/answer', { teamId: autre.active.id, passer: true });
  assert.equal(passe.status, 200, JSON.stringify(passe.body));
  assert.equal((await evenements(autre, 'coup_de_main_refuse')).length, 1);
  assert.equal((await tourDe(autre)).coupDeMain, null);
});

test('rien n’est proposé : réglage coupé, autre peuple absent, tablette ; le retour part aussitôt', async () => {
  await setGlSetting('gameplay.tenir_coup_de_main', false);
  const coupe = await preparer();
  const r1 = await repondre(coupe, false);
  assert.equal(r1.coupDeMain, undefined);
  assert.ok(r1.feedback.includes(RETOUR_FAUX));
  const [evt] = await evenements(coupe, 'qcm_answer');
  assert.ok(evt.payload.retour.includes(RETOUR_FAUX));

  await setGlSetting('gameplay.tenir_coup_de_main', true);
  const absents = await preparer({ absents: 'autres' });
  assert.equal((await repondre(absents, false)).coupDeMain, undefined);

  const tablette = await preparer({ surface: 'tablette' });
  assert.equal((await repondre(tablette, false)).coupDeMain, undefined);
});

test('une bonne réponse du premier coup : rien ne change (une case, une sonde)', async () => {
  const ctx = await preparer();
  const res = await repondre(ctx, true);
  assert.equal(res.coupDeMain, undefined);
  assert.equal(res.tenir.bonusCase, true);
  assert.equal(res.tenir.sondesRestantes, 1);
});
