'use strict';

/**
 * Chantier G&L « décisions », lot ecrans-4, étape 3 — au tableau, « équipe suivante » attend la
 * question de case due de l'équipe active :
 *
 * - une question due à laquelle l'équipe n'a donné **aucune réponse** ce tour-ci, et qui n'a pas
 *   été passée → 409 `QUESTION_DUE`, sans rien écrire (comme `FIN_DE_L_ORDRE`) ; « Passer » est
 *   refusé de même ;
 * - une réponse donnée, juste ou non, lève le refus (un « pas encore » laisse la question due :
 *   l'équipe peut réessayer, mais elle ne retient plus la classe) ;
 * - « Passer la question » (`POST …/qcm/answer`, `passer: true`, prof seulement) la solde sans
 *   effet : ni case, ni sonde ; une bonne réponse donnée ensuite ne rapporte plus ;
 * - « Passer » (`passer: true`, motif facultatif) laisse sa trace dans le journal ; le motif n'est
 *   lu que du prof ;
 * - après la dernière équipe : `FIN_DE_L_ORDRE`, toujours.
 *
 * Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
 * 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { createTenirGame, RELANCE_ALLUMEE, setGlSetting } = require('./helpers/glTenirFixtures');
const { invalidateModulesCache } = require('../lib/glSettings');
const { presentTenirJournalEvent } = require('../lib/glJournalPresentTenir');

let ctx;
let ordre = [];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const prof = () => auth(ctx.adminToken);
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const membre = (teamId) => ctx.players.find((p) => Number(p.teamId) === Number(teamId));
const RANG_QUESTION = 5;

const suivante = (corps = {}) =>
  request(app).post(api('/tenir/tour/equipe-suivante')).set(prof()).send(corps);

async function equipeActive() {
  const row = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [ctx.game.id],
  );
  return Number(row.equipe_active_id);
}

async function compteEvenements() {
  const row = await queryOne('SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ?', [
    ctx.game.id,
  ]);
  return Number(row.n);
}

const rangDe = async (teamId) => {
  const row = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  return ctx.markers.findIndex((m) => Number(m.id) === Number(row.position_marker_id));
};

/** Questions de case dues, telles que le tour les sert (`round.questionsEnAttente`). */
async function questionsDues(teamId) {
  const res = await request(app).get(api('/tenir/tour')).set(prof());
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return (res.body.round.questionsEnAttente || []).filter(
    (q) => Number(q.teamId) === Number(teamId),
  );
}

/** Le prof lance pour l'équipe, posée au rang 3 : 1 + 1 l'amène sur « Question 2 » (rang 5). */
async function amenerSurLaQuestion(teamId) {
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[3].id,
    teamId,
  ]);
  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(prof())
    .send({ mode: 'physique', teamId, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  assert.equal(await rangDe(teamId), RANG_QUESTION);
  const dues = await questionsDues(teamId);
  assert.equal(dues.length, 1, 'la question de la case est due');
  assert.equal(Number(dues[0].markerId), Number(ctx.markers[RANG_QUESTION].id));
}

async function presenter(teamId) {
  const res = await request(app)
    .post(api(`/markers/${ctx.markers[RANG_QUESTION].id}/present-question`))
    .set(prof())
    .send({ teamId });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

async function indexJuste(presentation, questionCode) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const attendu = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return presentation.choices.findIndex((c) => c.text === attendu);
}

async function repondre(teamId, { juste }) {
  const p = await presenter(teamId);
  const bon = await indexJuste(p.presentation, p.questionCode);
  const choix = juste ? bon : p.presentation.choices.findIndex((_, i) => i !== bon);
  const res = await request(app).post(api('/qcm/answer')).set(prof()).send({
    teamId,
    questionCode: p.questionCode,
    presentationToken: p.presentation.presentationToken,
    choiceId: choix,
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.correct, juste);
  return res.body;
}

const dernierEvenement = async (type) => {
  const row = await queryOne(
    'SELECT team_id, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = ? ORDER BY id DESC LIMIT 1',
    [ctx.game.id, type],
  );
  return row ? { teamId: Number(row.team_id), payload: JSON.parse(row.payload_json) } : null;
};

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: `due-${Date.now()}` });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    ctx.game.id,
  ]);
  const ouvert = await request(app).post(api('/tenir/tour/ouvrir')).set(prof());
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  ordre = ouvert.body.ordre.map(Number);
  const jeu = await request(app).post(api('/tenir/tour/phase')).set(prof()).send({ phase: 'jeu' });
  assert.equal(jeu.status, 200, JSON.stringify(jeu.body));
});

test('question due sans aucune réponse : 409 QUESTION_DUE, l’équipe active ne change pas, rien n’est écrit — « Passer » compris', async () => {
  const active = await equipeActive();
  assert.equal(active, ordre[0]);
  await amenerSurLaQuestion(active);
  const avant = await compteEvenements();

  for (const corps of [{}, { passer: true, motif: 'on avance' }]) {
    const refus = await suivante(corps);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'QUESTION_DUE');
    assert.equal(
      refus.body.error,
      'Une question de case attend cette équipe : posez-la, ou passez-la.',
    );
  }
  assert.equal(await equipeActive(), active, 'l’équipe active ne change pas');
  const game = await queryOne('SELECT current_team_id FROM gl_games WHERE id = ?', [ctx.game.id]);
  assert.equal(Number(game.current_team_id), active);
  assert.equal(await compteEvenements(), avant, 'aucun évènement écrit');
  assert.equal((await questionsDues(active)).length, 1, 'la question attend toujours');

  // La présenter ne suffit pas : c'est une réponse donnée qui lève le refus.
  await presenter(active);
  const encore = await suivante();
  assert.equal(encore.status, 409, JSON.stringify(encore.body));
  assert.equal(encore.body.code, 'QUESTION_DUE');
});

test('un « pas encore » lève le refus : la question reste due (l’équipe peut réessayer), la suite reprend', async () => {
  const active = await equipeActive();
  const rang = await rangDe(active);
  const reponse = await repondre(active, { juste: false });
  assert.match(reponse.feedback, /^Pas encore/);
  assert.equal(await rangDe(active), rang, 'une erreur ne coûte rien : la mascotte ne bouge pas');
  assert.equal((await questionsDues(active)).length, 1, 'la question reste due');

  const ok = await suivante();
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.equipeActiveId, ordre[1]);
  const evt = await dernierEvenement('turn_change');
  assert.equal(
    evt.payload.passe,
    undefined,
    'un passage ordinaire ne porte pas la trace de « Passer »',
  );
});

test('« Passer la question » : réservé au prof, soldée sans effet ; puis « Passer » laisse sa trace, motif vu du prof seul', async () => {
  const active = await equipeActive();
  assert.equal(active, ordre[1]);
  await amenerSurLaQuestion(active);
  assert.equal((await suivante()).status, 409);

  // Un élève de l'équipe ne passe pas la question : au tableau, c'est le prof qui a la main.
  const eleve = await request(app)
    .post(api('/qcm/answer'))
    .set(auth(membre(active).token))
    .send({ passer: true });
  assert.equal(eleve.status, 403, JSON.stringify(eleve.body));
  assert.equal(eleve.body.code, 'TENIR_PERMISSION');
  assert.equal((await questionsDues(active)).length, 1);

  const passee = await request(app)
    .post(api('/qcm/answer'))
    .set(prof())
    .send({ teamId: active, passer: true, markerId: ctx.markers[RANG_QUESTION].id });
  assert.equal(passee.status, 200, JSON.stringify(passee.body));
  assert.equal(passee.body.passee, true);
  assert.deepEqual(passee.body.markerIds, [Number(ctx.markers[RANG_QUESTION].id)]);
  // Sans effet : ni case de plus, ni sonde ; la question n'attend plus.
  assert.equal(await rangDe(active), RANG_QUESTION);
  assert.equal((await questionsDues(active)).length, 0);
  const tour = await request(app).get(api('/tenir/tour')).set(prof());
  assert.equal(tour.body.teams.find((t) => Number(t.id) === active).sondesRestantes, 0);
  const effet = await queryOne(
    `SELECT payload_json FROM gl_game_tenir_effets
      WHERE game_id = ? AND round_number = 1 AND kind = 'question_case' AND team_id = ?`,
    [ctx.game.id, active],
  );
  assert.equal(JSON.parse(effet.payload_json).issue, 'passee');
  const evt = await dernierEvenement('question_case_passee');
  assert.equal(evt.teamId, active);
  assert.equal(Number(evt.payload.markerId), Number(ctx.markers[RANG_QUESTION].id));
  const libelle = presentTenirJournalEvent('question_case_passee', evt.payload, {
    teamLabel: 'Les Racines',
  });
  assert.equal(libelle.title, 'Question passée');
  assert.equal(
    libelle.body,
    'L’équipe « Les Racines » passe la question de la case : rien ne se retire.',
  );

  // Rien à passer deux fois ; une bonne réponse donnée ensuite ne rapporte plus.
  const rien = await request(app)
    .post(api('/qcm/answer'))
    .set(prof())
    .send({ teamId: active, passer: true });
  assert.equal(rien.status, 409, JSON.stringify(rien.body));
  assert.equal(rien.body.code, 'PAS_DE_QUESTION');
  const apres = await repondre(active, { juste: true });
  assert.equal(apres.tenir.bonusCase, false, 'la question passée ne rapporte plus');
  assert.equal(await rangDe(active), RANG_QUESTION);

  // « Passer » : la main passe, la trace reste ; le motif n'est pas servi aux élèves.
  const passe = await suivante({ passer: true, motif: 'la cloche sonne bientôt' });
  assert.equal(passe.status, 200, JSON.stringify(passe.body));
  assert.equal(passe.body.equipeActiveId, ordre[2]);
  const trace = await dernierEvenement('turn_change');
  assert.equal(trace.teamId, ordre[2]);
  assert.equal(trace.payload.passe, true);
  assert.equal(Number(trace.payload.passeTeamId), active);
  assert.equal(trace.payload.motif, 'la cloche sonne bientôt');
  assert.equal(
    presentTenirJournalEvent('turn_change', trace.payload, { teamLabel: 'Les Lucioles' }).body,
    'Le prof passe à l’équipe suivante : c’est au tour de l’équipe « les lucioles » — la cloche sonne bientôt.',
  );
  const etatEleve = await request(app)
    .get(`/api/gl/games/${ctx.game.id}`)
    .set(auth(membre(active).token));
  assert.equal(etatEleve.status, 200);
  const vu = etatEleve.body.events.filter((e) => (e.eventType || e.event_type) === 'turn_change');
  const dernier = vu[vu.length - 1];
  assert.equal(dernier.payload.passe, true);
  assert.equal(dernier.payload.motif, undefined, 'le motif n’est pas servi aux élèves');
  assert.ok(!JSON.stringify(etatEleve.body.events).includes('la cloche sonne bientôt'));
});

test('bonne réponse : la question est soldée, la suite reprend ; après la dernière équipe, FIN_DE_L_ORDRE toujours', async () => {
  const active = await equipeActive();
  assert.equal(active, ordre[2]);
  await amenerSurLaQuestion(active);
  assert.equal((await suivante()).status, 409);
  const reponse = await repondre(active, { juste: true });
  assert.equal(reponse.tenir.bonusCase, true);
  assert.equal((await questionsDues(active)).length, 0);
  const ok = await suivante();
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.equipeActiveId, ordre[3]);

  // Dernière équipe, question due sans réponse : c'est la fin de l'ordre qui se dit.
  await amenerSurLaQuestion(ordre[3]);
  const avant = await compteEvenements();
  const fin = await suivante();
  assert.equal(fin.status, 409, JSON.stringify(fin.body));
  assert.equal(fin.body.code, 'FIN_DE_L_ORDRE');
  assert.equal(await compteEvenements(), avant);
  // Le passage au voile, lui, n'attend rien : aucun état d'attente sans sortie.
  const souffle = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(prof())
    .send({ phase: 'souffle', dort: true });
  assert.equal(souffle.status, 200, JSON.stringify(souffle.body));
  const evts = await queryAll(
    "SELECT event_type FROM gl_game_events WHERE game_id = ? AND event_type = 'question_case_passee'",
    [ctx.game.id],
  );
  assert.equal(evts.length, 1, 'une seule question passée dans ce tour');
});

after(async () => {
  // Défaut du produit : Relance éteinte (le test M16 l'allume pour sa propre partie).
  await setGlSetting('gameplay.tenir_relance', false);
  invalidateModulesCache();
});

/**
 * Audit du 30/11/2026, M16 — Relance allumée, au tableau : le jet de l'équipe active sur une case
 * question reste en suspens (la question naît à la confirmation). « Équipe suivante » contrôlait
 * la question due AVANT de confirmer les arrivées en suspens : la main passait et la question
 * restait due sans que plus rien ne la propose. Désormais l'arrivée est confirmée d'abord, puis
 * la question due retient la main (409 `QUESTION_DUE`), l'arrivée restant appliquée.
 */
test('M16 : Relance allumée, arrivée en suspens sur une case question → 409 QUESTION_DUE, arrivée appliquée, la main reste', async () => {
  const jeu = await createTenirGame({ settings: RELANCE_ALLUMEE, stamp: `m16-${Date.now()}` });
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    'tableau',
    JSON.stringify({ surface: 'tableau' }),
    jeu.game.id,
  ]);
  const apiJ = (path) => `/api/gl/games/${jeu.game.id}${path}`;
  const profJ = auth(jeu.adminToken);
  await request(app).get(apiJ('/tenir')).set(profJ).expect(200);
  const ouvert = await request(app).post(apiJ('/tenir/tour/ouvrir')).set(profJ);
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  const ordreJ = ouvert.body.ordre.map(Number);
  await request(app).post(apiJ('/tenir/tour/phase')).set(profJ).send({ phase: 'jeu' }).expect(200);
  const active = ordreJ[0];
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    jeu.markers[3].id,
    active,
  ]);
  const jet = await request(app)
    .post(apiJ('/tenir/lancer'))
    .set(profJ)
    .send({ mode: 'physique', teamId: active, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  assert.equal(jet.body.arrival?.enSuspens, true, JSON.stringify(jet.body.arrival));

  const refus = await request(app).post(apiJ('/tenir/tour/equipe-suivante')).set(profJ).send({});
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'QUESTION_DUE');

  const round = await queryOne(
    'SELECT equipe_active_id FROM gl_game_rounds WHERE game_id = ? AND round_number = 1',
    [jeu.game.id],
  );
  assert.equal(Number(round.equipe_active_id), active, 'l’équipe active ne change pas');
  const suspens = await queryOne(
    "SELECT payload_json FROM gl_game_tenir_effets WHERE game_id = ? AND team_id = ? AND kind = 'arrivee_suspendue' ORDER BY id DESC LIMIT 1",
    [jeu.game.id, active],
  );
  assert.equal(JSON.parse(suspens.payload_json).issue, 'appliquee', 'l’arrivée est appliquée');
  const tour = await request(app).get(apiJ('/tenir/tour')).set(profJ);
  const dues = (tour.body.round.questionsEnAttente || []).filter(
    (q) => Number(q.teamId) === active,
  );
  assert.equal(dues.length, 1, 'la question de la case est due');
  assert.equal(Number(dues[0].markerId), Number(jeu.markers[RANG_QUESTION].id));
  const gardee = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'arrivee_gardee'",
    [jeu.game.id, active],
  );
  assert.equal(Number(gardee.n), 1, 'la confirmation est journalisée (et émise)');
  const changements = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'turn_change'",
    [jeu.game.id],
  );
  assert.equal(Number(changements.n), 0, 'la main n’a pas passé');
});
