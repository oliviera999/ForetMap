'use strict';

/**
 * « Tenir à deux » — droits du tour rejoués par le serveur (audit du 19 novembre 2026, lot 2).
 *
 * - M1 : à l'escalier, un jet ne reste pas en suspens pour une Relance pas encore ouverte ;
 * - M2 : « répondre » est rejoué (phase, surface) et une question due ne rapporte qu'une fois ;
 * - M3 : `present-arrival` n'applique pas la case où un sort ou le vent a posé l'équipe ;
 * - M4 : une Relance payée et jamais rejouée est rendue au passage en souffle, et le jet
 *   qu'elle avait annulé est réappliqué ;
 * - M5 : en hybride, la fenêtre de fouille ouvre bien le droit « fouiller » servi à l'élève ;
 * - P3 : `present-arrival` et `present-question` exigent une partie en cours.
 *
 * Une partie par constat (fixtures anonymes), suites séquentielles.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const {
  RELANCE_ALLUMEE,
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, path) => `/api/gl/games/${c.game.id}${path}`;
const membres = (c, i) => c.players.filter((p) => p.teamId === Number(c.teams[i].id));
const indexOf = async (c, teamId) => {
  const row = await queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [teamId]);
  return c.markers.findIndex((m) => Number(m.id) === Number(row.position_marker_id));
};
const poser = (c, i, index, extra = '') =>
  execute(`UPDATE gl_teams SET position_marker_id = ?${extra} WHERE id = ?`, [
    c.markers[index].id,
    c.teams[i].id,
  ]);
const gemmes = async (c, i) => {
  const row = await queryOne(
    `SELECT COALESCE(SUM(p.power_points), 0) AS g
       FROM gl_team_members tm INNER JOIN gl_players p ON p.id = tm.player_id
      WHERE tm.game_id = ? AND tm.team_id = ?`,
    [c.game.id, c.teams[i].id],
  );
  return Number(row.g);
};

async function surface(c, value, overrides = {}) {
  const row = await queryOne('SELECT tenir_overrides_json FROM gl_games WHERE id = ?', [c.game.id]);
  const next = {
    ...(JSON.parse(row.tenir_overrides_json || '{}') || {}),
    ...overrides,
    surface: value,
  };
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    value,
    JSON.stringify(next),
    c.game.id,
  ]);
}

const phase = (c, body) =>
  request(app).post(api(c, '/tenir/tour/phase')).set(auth(c.adminToken)).send(body);

const jet = (c, i, faces) =>
  request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[i].id, faces });

async function cast(c, token, body) {
  const d = await request(app).post(api(c, '/spell-casts/drafts')).set(auth(token)).send(body);
  if (d.status !== 201) return d;
  return request(app)
    .post(api(c, `/spell-casts/drafts/${d.body.draft.id}/launch`))
    .set(auth(token));
}

async function correctChoiceId(presentation, questionCode) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const expected = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return presentation.choices.findIndex((ch) => ch.text === expected);
}

/**
 * Question due par un jet de ce tour (la trace qu'écrit l'arrivée d'un jet : une question sans
 * issue). Audit du 01/12, M12 : un élève ou une tablette ne présente qu'une question due ; une
 * équipe posée à la main n'en a pas.
 */
const noterQuestionDue = (c, i, index) =>
  execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'question_case', ?, ?, NOW())`,
    [c.game.id, c.teams[i].id, JSON.stringify({ markerId: Number(c.markers[index].id) })],
  );

const presenter = (c, token, markerId, body = {}) =>
  request(app)
    .post(api(c, `/markers/${markerId}/present-question`))
    .set(auth(token))
    .send(body);

async function repondreJuste(c, token, p, body = {}) {
  return request(app)
    .post(api(c, '/qcm/answer'))
    .set(auth(token))
    .send({
      ...body,
      questionCode: p.questionCode,
      presentationToken: p.presentation.presentationToken,
      choiceId: await correctChoiceId(p.presentation, p.questionCode),
    });
}

let stamp = Date.now();
const partie = (opts = {}) => createTenirGame({ stamp: (stamp += 1), ...opts });

before(async () => {
  await initSchema();
});

// ---------------------------------------------------------------------
// M1 — escalier : pas de jet en suspens pour une Relance fermée
// ---------------------------------------------------------------------

test('M1 — escalier, séance 1 : le jet s’applique aussitôt, Relance n’étant pas ouverte', async () => {
  const c = await partie({ plateau: 1, overrides: { escalier: true, escalier_pas: 1 } });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  // Le lancement de Relance est bien refusé à cette marche…
  const brouillon = await request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(c.adminToken))
    .send({ spellCode: 'SL005', teamId: c.teams[0].id });
  assert.equal(brouillon.status, 409, JSON.stringify(brouillon.body));
  assert.equal(brouillon.body.code, 'SPELL_ESCALIER');
  // … donc le jet n'attend pas un sort qui serait refusé.
  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.notEqual(r.body.arrival?.enSuspens, true, JSON.stringify(r.body.arrival));
  const suspendues = await queryAll(
    "SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'arrivee_suspendue'",
    [c.game.id],
  );
  assert.equal(suspendues.length, 0);
});

test('M1 — escalier, séance 5, Relance allumé : le sort est ouvert, le jet reste en suspens', async () => {
  // Relance allumé, mais pas encore ouvert par l'escalier (marche 4) : le jet s'applique.
  const avant = await partie({
    plateau: 1,
    overrides: { escalier: true, escalier_pas: 4 },
    settings: RELANCE_ALLUMEE,
  });
  await ouvrirTourEnJeu(request, app, avant);
  for (const m of membres(avant, 0)) await setPlayerBourses(m.id, 3, 3);
  const tot = await jet(avant, 0, [1, 1]);
  assert.equal(tot.status, 201, JSON.stringify(tot.body));
  assert.notEqual(tot.body.arrival?.enSuspens, true, JSON.stringify(tot.body.arrival));

  const c = await partie({
    plateau: 1,
    overrides: { escalier: true, escalier_pas: 5 },
    settings: RELANCE_ALLUMEE,
  });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.arrival?.enSuspens, true, JSON.stringify(r.body.arrival));
});

test('M1 — escalier monté, Relance éteint (défaut) : le jet s’applique aussitôt', async () => {
  const c = await partie({ plateau: 1, overrides: { escalier: true, escalier_pas: 5 } });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.notEqual(r.body.arrival?.enSuspens, true, JSON.stringify(r.body.arrival));
});

// ---------------------------------------------------------------------
// M2 — « répondre » rejoué, une question due ne rapporte qu'une fois
// ---------------------------------------------------------------------

test('M2 (a) — deux présentations de la même question : une seule bonne réponse fait avancer', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  await poser(c, 0, 1, ', last_dice_round_number = 1'); // Question 1
  await noterQuestionDue(c, 0, 1);
  const quiz = c.markers[1];
  const pEleve = await presenter(c, eleve.token, quiz.id);
  assert.equal(pEleve.status, 200, JSON.stringify(pEleve.body));
  const pProf = await presenter(c, c.adminToken, quiz.id, { teamId: c.teams[0].id });
  assert.equal(pProf.status, 200, JSON.stringify(pProf.body));

  const r1 = await repondreJuste(c, eleve.token, pEleve.body);
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  assert.equal(r1.body.correct, true);
  assert.equal(r1.body.tenir.bonusCase, true);
  assert.equal(r1.body.tenir.sondesRestantes, 1, 'la bonne réponse donne une sonde');
  assert.equal(await indexOf(c, c.teams[0].id), 2);

  const r2 = await repondreJuste(c, c.adminToken, pProf.body, { teamId: c.teams[0].id });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r2.body.correct, true);
  assert.equal(r2.body.tenir?.bonusCase, false, 'la question a déjà rapporté sa case');
  assert.equal(r2.body.tenir?.sondesRestantes, undefined);
  assert.equal(await indexOf(c, c.teams[0].id), 2, 'une seule case gagnée');
  const bonus = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'relance_bonus'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(bonus.length, 1);
  // Une seule sonde aussi : le second jeton n'en donne pas une de plus.
  const sondes = await queryAll(
    "SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND team_id = ? AND kind = 'sonde'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(sondes.length, 1);
});

test('M2 (a) — question due à l’arrivée d’un jet : deux jetons, une seule case', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  // Bourses vides : pas de Relance possible, la case s'applique et la question est notée due.
  for (const m of membres(c, 1)) await setPlayerBourses(m.id, 0, 0);
  await poser(c, 1, 3); // Étape → deux cases plus loin, Question 2
  const r = await jet(c, 1, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(await indexOf(c, c.teams[1].id), 5, JSON.stringify(r.body));
  const quiz = c.markers[5];
  const eleve = membres(c, 1)[0];
  const pEleve = await presenter(c, eleve.token, quiz.id);
  assert.equal(pEleve.status, 200, JSON.stringify(pEleve.body));
  const pProf = await presenter(c, c.adminToken, quiz.id, { teamId: c.teams[1].id });
  assert.equal(pProf.status, 200, JSON.stringify(pProf.body));
  const r1 = await repondreJuste(c, c.adminToken, pProf.body, { teamId: c.teams[1].id });
  assert.equal(r1.body.tenir?.bonusCase, true, JSON.stringify(r1.body));
  const r2 = await repondreJuste(c, eleve.token, pEleve.body);
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r2.body.tenir?.bonusCase, false);
  assert.equal(await indexOf(c, c.teams[1].id), 6, 'une seule case gagnée');
});

test('M2 — hybride : l’équipe présente et joue la question depuis sa tablette', async () => {
  const c = await partie();
  await surface(c, 'hybride');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  await poser(c, 0, 1, ', last_dice_round_number = 1');
  await noterQuestionDue(c, 0, 1);
  const p = await presenter(c, eleve.token, c.markers[1].id);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await repondreJuste(c, eleve.token, p.body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tenir.bonusCase, true);
  assert.equal(await indexOf(c, c.teams[0].id), 2);
});

test('hybride : un membre de l’équipe lance les dés depuis sa tablette ; au tableau, non', async () => {
  // Dés tirés par l'app (réglage de la partie) : le jet s'applique aussitôt.
  const c = await partie();
  await surface(c, 'hybride', { des_mode: 'serveur' });
  await ouvrirTourEnJeu(request, app, c);
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 0, 0);
  const r = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(membres(c, 0)[0].token))
    .send({});
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.ok((await indexOf(c, c.teams[0].id)) > 0, 'la mascotte a avancé');

  // Dés physiques (défaut de l'hybride) : les faces saisies attendent la validation du prof,
  // comme sur tablette — un élève ne choisit pas son jet.
  const p = await partie();
  await surface(p, 'hybride');
  await ouvrirTourEnJeu(request, app, p);
  const saisie = await request(app)
    .post(api(p, '/tenir/lancer'))
    .set(auth(membres(p, 0)[0].token))
    .send({ mode: 'physique', faces: [6, 6] });
  assert.equal(saisie.status, 202, JSON.stringify(saisie.body));
  assert.equal(saisie.body.enAttente, true);
  assert.equal(await indexOf(p, p.teams[0].id), 0, 'rien ne bouge avant la validation');

  const t = await partie();
  await surface(t, 'tableau');
  await ouvrirTourEnJeu(request, app, t);
  const refus = await request(app)
    .post(api(t, '/tenir/lancer'))
    .set(auth(membres(t, 0)[0].token))
    .send({ mode: 'physique', faces: [1, 1] });
  assert.equal(refus.status, 403, JSON.stringify(refus.body));
});

test('M2 — tableau : un élève ne présente ni ne joue la question, le prof si', async () => {
  const c = await partie();
  await surface(c, 'tableau');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  await poser(c, 0, 1, ', last_dice_round_number = 1');
  const quiz = c.markers[1];
  const refus = await presenter(c, eleve.token, quiz.id);
  assert.equal(refus.status, 403, JSON.stringify(refus.body));
  assert.ok(['TENIR_PERMISSION', 'TENIR_EQUIPE_INACTIVE'].includes(refus.body.code));
  const pProf = await presenter(c, c.adminToken, quiz.id, { teamId: c.teams[0].id });
  assert.equal(pProf.status, 200, JSON.stringify(pProf.body));
  // Le jeton du prof, rejoué par un élève : refusé, rien ne bouge.
  const vol = await repondreJuste(c, eleve.token, pProf.body);
  assert.equal(vol.status, 403, JSON.stringify(vol.body));
  assert.equal(await indexOf(c, c.teams[0].id), 1);
  const r = await repondreJuste(c, c.adminToken, pProf.body, { teamId: c.teams[0].id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tenir.bonusCase, true);
});

test('M2 (b) — question présentée en « jeu », réponse après le passage en souffle : refusée', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 2)[0];
  await poser(c, 2, 5, ', last_dice_round_number = 1'); // Question 2
  await noterQuestionDue(c, 2, 5);
  const quiz = c.markers[5];
  const p = await presenter(c, eleve.token, quiz.id);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const souffle = await phase(c, { phase: 'souffle', dort: true });
  assert.equal(souffle.status, 200, JSON.stringify(souffle.body));
  const r = await repondreJuste(c, eleve.token, p.body);
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.code, 'TENIR_PHASE');
  assert.equal(await indexOf(c, c.teams[2].id), 5, 'aucune case gagnée');
  const row = await queryOne('SELECT last_dice_round_number FROM gl_teams WHERE id = ?', [
    c.teams[2].id,
  ]);
  assert.equal(Number(row.last_dice_round_number), 1, 'dé non réarmé');
  // Présenter hors phase « jeu » : refusé aussi à l'élève, le prof garde la main.
  const tard = await presenter(c, eleve.token, quiz.id);
  assert.equal(tard.status, 409, JSON.stringify(tard.body));
  assert.equal(tard.body.code, 'TENIR_PHASE');
});

// ---------------------------------------------------------------------
// M5 — hybride : la fenêtre de fouille ouvre le droit servi à l'élève
// ---------------------------------------------------------------------

test('M5 — hybride : fenêtre de fouille ouverte → `permissions.fouiller` servi à l’élève', async () => {
  const c = await partie();
  await surface(c, 'hybride');
  await ouvrirTourEnJeu(request, app, c);
  const vue = async (token) =>
    (await request(app).get(api(c, '')).set(auth(token)).expect(200)).body.tenir.permissions;
  const a = membres(c, 0)[0];
  const b = membres(c, 1)[0];
  assert.equal((await vue(a.token)).fouiller, false, 'fenêtre fermée');
  // Fenêtre d'une seule équipe : l'autre n'y a pas droit.
  await request(app)
    .post(api(c, '/tenir/tour/fouille-fenetre'))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[0].id, ouverte: true })
    .expect(200);
  assert.equal((await vue(a.token)).fouiller, true);
  assert.equal((await vue(b.token)).fouiller, false);
  // Fenêtre pour tous.
  await request(app)
    .post(api(c, '/tenir/tour/fouille-fenetre'))
    .set(auth(c.adminToken))
    .send({ ouverte: true })
    .expect(200);
  assert.equal((await vue(b.token)).fouiller, true);
  await request(app)
    .post(api(c, '/tenir/tour/fouille-fenetre'))
    .set(auth(c.adminToken))
    .send({ ouverte: false })
    .expect(200);
  assert.equal((await vue(a.token)).fouiller, false);
});

test('hybride : la sonde suit le droit de fouiller — elle attend la fenêtre du prof', async () => {
  const c = await partie();
  await surface(c, 'hybride');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  // En hybride, l'équipe répond depuis sa tablette : la bonne réponse lui donne une sonde.
  await poser(c, 0, 1, ', last_dice_round_number = 1'); // Question 1
  await noterQuestionDue(c, 0, 1);
  const p = await presenter(c, eleve.token, c.markers[1].id);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await repondreJuste(c, eleve.token, p.body);
  assert.equal(r.body.tenir?.sondesRestantes, 1, JSON.stringify(r.body));
  const sonder = () =>
    request(app)
      .post(api(c, '/chasse/fouiller'))
      .set(auth(eleve.token))
      .send({ x: 0.5, y: 0.5, sonde: true });
  const ferme = await sonder();
  assert.equal(ferme.status, 403, JSON.stringify(ferme.body));
  assert.equal(ferme.body.code, 'TENIR_PERMISSION');
  await request(app)
    .post(api(c, '/tenir/tour/fouille-fenetre'))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[0].id, ouverte: true })
    .expect(200);
  const ouvert = await sonder();
  assert.equal(ouvert.status, 201, JSON.stringify(ouvert.body));
  assert.equal(ouvert.body.sonde, true);
  assert.ok(['chaud', 'tiede', 'froid'].includes(ouvert.body.verdict));
  // Le refus n'a rien consommé : la sonde jouée était bien celle de la bonne réponse.
  const encore = await sonder();
  assert.equal(encore.status, 409);
  assert.equal(encore.body.code, 'PAS_DE_SONDE');
});

// ---------------------------------------------------------------------
// M3 — `present-arrival` ne défait pas « sans appliquer la case »
// ---------------------------------------------------------------------

test('M3 — Progression pose l’équipe sur une Trame sans la jouer : la présenter ne donne rien', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  await poser(c, 0, 6); // Péripétie → deux cases plus loin, Étape 2
  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const progression = await cast(c, eleve.token, {
    spellCode: 'SL002',
    teamId: c.teams[0].id,
    effectParams: { delta: -1 },
  });
  assert.equal(progression.status, 200, JSON.stringify(progression.body));
  assert.equal(await indexOf(c, c.teams[0].id), 7, 'posée sur Trame 2');
  const avant = await gemmes(c, 0);
  const trame = c.markers[7];
  const presenterArrivee = (token, body) =>
    request(app)
      .post(api(c, `/markers/${trame.id}/present-arrival`))
      .set(auth(token))
      .send(body);
  const vueEleve = await presenterArrivee(eleve.token, {});
  const vueProf = await presenterArrivee(c.adminToken, { teamId: c.teams[0].id });
  for (const res of [vueEleve, vueProf]) {
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.notEqual(res.body.vitality?.applied, true, JSON.stringify(res.body.vitality));
    assert.equal(res.body.sansEffet, true);
    assert.equal(res.body.effectSummary, null, 'aucun gain annoncé');
    assert.equal(res.body.hasEffects, false);
  }
  // Le prof seul lit ce que la case ferait : il choisit de l'appliquer ou non.
  assert.equal('effetPossible' in vueEleve.body, false);
  assert.match(vueProf.body.effetPossible, /gemme/);
  assert.equal(await gemmes(c, 0), avant, 'aucune gemme : la case n’a pas été jouée');
  const effets = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'marker_effect'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(effets.length, 0);
  // « Appliquer les effets (MJ) » : le prof fait jouer la case s'il le décide.
  const applique = await request(app)
    .post(api(c, `/markers/${trame.id}/apply-effects`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[0].id });
  assert.equal(applique.status, 200, JSON.stringify(applique.body));
  assert.equal(await gemmes(c, 0), avant + membres(c, 0).length);
});

test('M3 — case Souffle non jouée : « Appliquer les effets (MJ) » pose bien « un seul dé »', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  await poser(c, 0, 1); // Question 1 → deux cases plus loin, Étape
  await jet(c, 0, [1, 1]).expect(201);
  const progression = await cast(c, eleve.token, {
    spellCode: 'SL002',
    teamId: c.teams[0].id,
    effectParams: { delta: 1 },
  });
  assert.equal(progression.status, 200, JSON.stringify(progression.body));
  assert.equal(await indexOf(c, c.teams[0].id), 4, 'posée sur Souffle 1');
  const souffle = c.markers[4];
  const unDe = async () =>
    Number(
      (
        await queryOne('SELECT un_de_prochain_tour AS u FROM gl_teams WHERE id = ?', [
          c.teams[0].id,
        ])
      ).u,
    );
  const vue = await request(app)
    .post(api(c, `/markers/${souffle.id}/present-arrival`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[0].id });
  assert.equal(vue.status, 200, JSON.stringify(vue.body));
  assert.equal(vue.body.sansEffet, true);
  assert.ok(vue.body.effetPossible, JSON.stringify(vue.body));
  assert.equal(await unDe(), 0, 'rien de posé tant que le prof n’a pas choisi');
  const applique = await request(app)
    .post(api(c, `/markers/${souffle.id}/apply-effects`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[0].id });
  assert.equal(applique.status, 200, JSON.stringify(applique.body));
  assert.equal(await unDe(), 1, 'un seul dé au prochain tour');
});

test('M3 — le vent pose la dernière équipe sur une Trame : la présenter ne donne rien', async () => {
  const c = await partie();
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  await phase(c, { phase: 'souffle', dort: true }).expect(200);
  await phase(c, { phase: 'clos' }).expect(200);
  // Une seule dernière : Gnomes B, à trois cases de Trame 2.
  for (const i of [0, 2, 3]) await poser(c, i, 8);
  await poser(c, 1, 4);
  for (const m of membres(c, 1)) await setPlayerBourses(m.id, 3, 3);
  await ouvrirTourEnJeu(request, app, c);
  const vent = await queryOne(
    "SELECT team_id FROM gl_game_events WHERE game_id = ? AND event_type = 'vent_caravane' ORDER BY id DESC LIMIT 1",
    [c.game.id],
  );
  assert.equal(Number(vent?.team_id), Number(c.teams[1].id), 'le vent a soufflé pour Gnomes B');
  assert.equal(await indexOf(c, c.teams[1].id), 7, 'posée sur Trame 2');
  const avant = await gemmes(c, 1);
  const res = await request(app)
    .post(api(c, `/markers/${c.markers[7].id}/present-arrival`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[1].id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.notEqual(res.body.vitality?.applied, true, JSON.stringify(res.body.vitality));
  assert.equal(await gemmes(c, 1), avant);
});

test('M3 — une équipe posée à la main par le prof : la case se présente et s’applique comme avant', async () => {
  const c = await partie();
  await ouvrirTourEnJeu(request, app, c);
  for (const m of membres(c, 2)) await setPlayerBourses(m.id, 3, 3);
  await poser(c, 2, 2); // Trame 1
  const avant = await gemmes(c, 2);
  const res = await request(app)
    .post(api(c, `/markers/${c.markers[2].id}/present-arrival`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[2].id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.vitality.applied, true);
  assert.equal(await gemmes(c, 2), avant + membres(c, 2).length);
});

// ---------------------------------------------------------------------
// M4 — Relance payée, jamais rejouée : rendue au passage en souffle
// ---------------------------------------------------------------------

test('M4 — Relance lancée, dé jamais rejoué : au souffle, le sort est rendu et le jet annulé réappliqué', async () => {
  const c = await partie({ settings: RELANCE_ALLUMEE });
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  const avant = await gemmes(c, 0);
  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.arrival?.enSuspens, true);
  const relance = await cast(c, eleve.token, { spellCode: 'SL005', teamId: c.teams[0].id });
  assert.equal(relance.status, 200, JSON.stringify(relance.body));
  assert.equal(await gemmes(c, 0), avant - 2, 'Relance payée');
  assert.equal(await indexOf(c, c.teams[0].id), 0, 'jet annulé');

  const souffle = await phase(c, { phase: 'souffle', dort: true });
  assert.equal(souffle.status, 200, JSON.stringify(souffle.body));
  const draft = await queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    relance.body.draft.id,
  ]);
  assert.equal(draft.status, 'rembourse');
  const evt = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'spell_rembourse' ORDER BY id DESC LIMIT 1",
    [c.game.id, c.teams[0].id],
  );
  assert.ok(evt, 'évènement spell_rembourse');
  assert.equal(JSON.parse(evt.payload_json).spellCode, 'SL005');
  // Le jet annulé (deux cases : Trame 1) est réappliqué, et sa case se joue : + 1 gemme par
  // membre. Aucun nouveau jet n'est tiré.
  assert.equal(await indexOf(c, c.teams[0].id), 2, 'la mascotte retrouve la case de son jet');
  assert.equal(await gemmes(c, 0), avant + membres(c, 0).length, 'Relance rendue, Trame jouée');
  const gardee = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'arrivee_gardee' ORDER BY id DESC LIMIT 1",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(JSON.parse(gardee.payload_json).motif, 'relance_rendue');
  const jets = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'dice_roll'",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(jets.length, 1, 'aucun jet d’office');
  // Une seule fois : la clôture ne rend ni ne rejoue rien de plus.
  await phase(c, { phase: 'clos' }).expect(200);
  assert.equal(await gemmes(c, 0), avant + membres(c, 0).length);
  assert.equal(await indexOf(c, c.teams[0].id), 2);
});

test('M4 — équipe déplacée depuis l’annulation : le sort est rendu, le jet n’est pas rejoué', async () => {
  const c = await partie({ settings: RELANCE_ALLUMEE });
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  const avant = await gemmes(c, 0);
  await jet(c, 0, [1, 1]).expect(201);
  const relance = await cast(c, eleve.token, { spellCode: 'SL005', teamId: c.teams[0].id });
  assert.equal(relance.status, 200, JSON.stringify(relance.body));
  await poser(c, 0, 3); // déplacée entre-temps (Étape)
  await phase(c, { phase: 'souffle', dort: true }).expect(200);
  assert.equal(await gemmes(c, 0), avant, 'Relance rendue');
  assert.equal(await indexOf(c, c.teams[0].id), 3, 'pas de retour en arrière');
});

test('M4 — Relance rejouée : rien n’est rendu au souffle', async () => {
  const c = await partie({ settings: RELANCE_ALLUMEE });
  await surface(c, 'tablette');
  await ouvrirTourEnJeu(request, app, c);
  const eleve = membres(c, 0)[0];
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 3);
  const avant = await gemmes(c, 0);
  await jet(c, 0, [1, 1]).expect(201);
  const relance = await cast(c, eleve.token, { spellCode: 'SL005', teamId: c.teams[0].id });
  assert.equal(relance.status, 200, JSON.stringify(relance.body));
  // Deux cases : Trame 1 (+ 1 gemme par membre), jouée par le second jet.
  const second = await jet(c, 0, [1, 1]);
  assert.equal(second.status, 201, JSON.stringify(second.body));
  await phase(c, { phase: 'souffle', dort: true }).expect(200);
  const draft = await queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    relance.body.draft.id,
  ]);
  assert.notEqual(draft.status, 'rembourse');
  assert.equal(await gemmes(c, 0), avant - 2 + membres(c, 0).length);
});

// ---------------------------------------------------------------------
// P3 — présenter exige une partie en cours
// ---------------------------------------------------------------------

test('P3 — partie en pause : `present-question` et `present-arrival` répondent 409', async () => {
  const c = await partie();
  await poser(c, 0, 1);
  await poser(c, 1, 2);
  await execute("UPDATE gl_games SET status = 'paused' WHERE id = ?", [c.game.id]);
  const q = await presenter(c, c.adminToken, c.markers[1].id, { teamId: c.teams[0].id });
  assert.equal(q.status, 409, JSON.stringify(q.body));
  assert.equal(q.body.error, 'La partie doit être en cours');
  const a = await request(app)
    .post(api(c, `/markers/${c.markers[2].id}/present-arrival`))
    .set(auth(c.adminToken))
    .send({ teamId: c.teams[1].id });
  assert.equal(a.status, 409, JSON.stringify(a.body));
  assert.equal(a.body.error, 'La partie doit être en cours');
  const evts = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type IN ('marker_question_presented', 'marker_arrival', 'marker_effect')",
    [c.game.id],
  );
  assert.equal(evts.length, 0);
});
