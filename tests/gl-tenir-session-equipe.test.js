'use strict';

/**
 * « Tenir à deux », lot 2, étape 2.2 — lien de classe permanent (QR) et session d'équipe.
 * Une tablette ouvre le lien, touche la mascotte de son équipe et joue avec les droits d'un
 * membre : sa partie, son équipe, pendant un tour ouvert. Aucun nom d'élève ne sort du lien.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  setPlayerBourses,
  readPlayerBourses,
  ouvrirTourEnJeu,
  importExempleChasse,
} = require('./helpers/glTenirFixtures');
const { CODE_ALPHABET, normalizeCode } = require('../lib/glClassLink');
const { checkTenirInvariantsFromDb } = require('../lib/glTenirInvariants');
const { getGameplaySettings } = require('../lib/glSettings');

let ctx;
let lien;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p, c = ctx) => `/api/gl/games/${c.game.id}${p}`;
const equipe = (i) => ctx.teams[i];
const membres = (teamId) => ctx.players.filter((p) => Number(p.teamId) === Number(teamId));

/** Demande de session d'équipe, acceptée par le prof (M13 : une session neuve attend). */
async function ouvrirSession(teamId, by = { code: lien.code }) {
  const res = await request(app)
    .post('/api/gl/class-link/session')
    .send({ ...by, teamId });
  assert.equal(res.status, 202, JSON.stringify(res.body));
  assert.equal(res.body.enAttente, true);
  const accepte = await request(app)
    .post(api(`/tenir/sessions/${res.body.sessionId}/accepter`))
    .set(auth(ctx.adminToken));
  assert.equal(accepte.status, 200, JSON.stringify(accepte.body));
  return res.body;
}

async function phase(nom, extra = {}) {
  const res = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: nom, ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await importExempleChasse(db, { game: ctx.game });
  for (const p of ctx.players) await setPlayerBourses(p.id, 5, 5);
});

test('lien de classe : créé une fois, permanent, réservé au prof ; code sans caractère ambigu', async () => {
  const url = `/api/gl/classes/${ctx.cls.id}/lien`;
  const cree = await request(app).get(url).set(auth(ctx.adminToken));
  assert.equal(cree.status, 200, JSON.stringify(cree.body));
  lien = cree.body;
  assert.match(lien.url, /^gl\.html\?classe=[\w-]{20,}$/);
  assert.equal(lien.code.length, 8);
  for (const c of lien.code) assert.ok(CODE_ALPHABET.includes(c), `caractère ambigu : ${c}`);
  assert.ok(!/[01OIL]/.test(CODE_ALPHABET));
  assert.equal(lien.className, ctx.cls.name);

  const encore = await request(app).get(url).set(auth(ctx.adminToken));
  assert.equal(encore.body.code, lien.code, 'le lien est permanent');
  assert.equal(encore.body.url, lien.url);

  const eleve = await request(app).get(url).set(auth(ctx.players[0].token));
  assert.equal(eleve.status, 403);
  const inconnue = await request(app)
    .get('/api/gl/classes/99999999/lien')
    .set(auth(ctx.adminToken));
  assert.equal(inconnue.status, 404);
  // Seul le hachage du jeton est stocké.
  const row = await db.queryOne('SELECT token_hash FROM gl_class_links WHERE class_id = ?', [
    ctx.cls.id,
  ]);
  const jeton = new URL(lien.url, 'http://x').searchParams.get('classe');
  assert.notEqual(row.token_hash, jeton);
  assert.equal(
    normalizeCode(` ${lien.code.slice(0, 4).toLowerCase()}-${lien.code.slice(4)} `),
    lien.code,
  );
});

test('ouverture du lien : classe, partie, équipes, phase — aucun nom d’élève', async () => {
  const jeton = new URL(lien.url, 'http://x').searchParams.get('classe');
  for (const by of [{ code: lien.code }, { token: jeton }, { code: lien.code.toLowerCase() }]) {
    const res = await request(app).post('/api/gl/class-link/open').send(by);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.className, ctx.cls.name);
    assert.equal(res.body.game.id, Number(ctx.game.id));
    assert.equal(res.body.teams.length, 4);
    assert.deepEqual(Object.keys(res.body.teams[0]).sort(), [
      'color',
      'mascotCadre',
      'mascotId',
      'mascotImage',
      'name',
      'teamId',
      'type',
    ]);
    const brut = JSON.stringify(res.body);
    assert.ok(!brut.includes('joueur-'), 'aucun pseudo');
    assert.ok(!/healthPoints|powerPoints/.test(brut), 'aucune bourse');
  }
  const inconnu = await request(app).post('/api/gl/class-link/open').send({ code: 'ZZZZZZZZ' });
  assert.equal(inconnu.status, 404);
  assert.equal(inconnu.body.code, 'CLASS_LINK_INCONNU');
  const vide = await request(app).post('/api/gl/class-link/open').send({});
  assert.equal(vide.status, 404);
  const sansEquipe = await request(app)
    .post('/api/gl/class-link/session')
    .send({ code: lien.code, teamId: 99999999 });
  assert.equal(sansEquipe.status, 404);
});

test('hors tour : la tablette lit sa partie avec les bourses de son équipe seule, et ne fait aucun geste', async () => {
  const team = equipe(0);
  const s = await ouvrirSession(team.id);
  assert.equal(s.gameId, Number(ctx.game.id));
  assert.equal(s.teamId, Number(team.id));
  const etat = await request(app).get(api('')).set(auth(s.token));
  assert.equal(etat.status, 200, JSON.stringify(etat.body));
  assert.equal(etat.body.tenir.tablette.horsTour, true);
  assert.ok(etat.body.roster.length > 0);
  assert.ok(
    etat.body.roster.every((r) => Number(r.teamId) === Number(team.id)),
    'la tablette ne reçoit que l’effectif de son équipe, jamais les noms du reste de la classe',
  );
  // DEC-128 : la tablette garde les bourses de ses membres dans toutes les phases (gemmes
  // seulement : les cœurs ne sont servis à personne).
  for (const r of etat.body.roster) {
    assert.equal('healthPoints' in r, false, 'aucun cœur');
    assert.equal(r.powerPoints, 5, 'la bourse de chaque membre de l’équipe reste servie');
  }
  for (const pid of Object.keys(etat.body.vitality?.byPlayerId || {})) {
    assert.ok(
      membres(team.id).some((p) => Number(p.id) === Number(pid)),
      'aucune bourse d’une autre équipe',
    );
  }
  assert.deepEqual(etat.body.tenir.reserves, []);
  assert.ok(Object.values(etat.body.tenir.permissions).every((v) => v === false));

  const jet = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(s.token))
    .send({ mode: 'serveur' });
  assert.equal(jet.status, 409, JSON.stringify(jet.body));
  assert.equal(jet.body.code, 'TEAM_SESSION_HORS_TOUR');
  const fouille = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(s.token))
    .send({ x: 0.5, y: 0.5 });
  assert.equal(fouille.status, 409);
  assert.equal(fouille.body.code, 'TEAM_SESSION_HORS_TOUR');
  // Le Marché ne s'ouvre jamais depuis une tablette d'équipe : chacun y va depuis son compte.
  const marche = await request(app)
    .get('/api/gl/market/annonces')
    .set(auth(s.token))
    .set('X-GL-On-Behalf-Of', String(membres(team.id)[0].id));
  assert.equal(marche.status, 403, JSON.stringify(marche.body));
  assert.equal(marche.body.code, 'BOURSE_AU_PROPRIETAIRE');
  assert.equal('presents' in etat.body.tenir.tablette, false, '« Qui agit ? » a disparu');
});

test('quatre sessions d’équipe jouent un tour complet en parallèle', async () => {
  const sessions = await Promise.all(ctx.teams.map((t) => ouvrirSession(t.id)));
  await ouvrirTourEnJeu(request, app, ctx);

  // Pendant le tour : les bourses de SON équipe seulement — en gemmes (une seule monnaie : les
  // cœurs ne sont plus servis à personne).
  const etat = await request(app).get(api('')).set(auth(sessions[0].token));
  assert.equal(etat.body.tenir.tablette.horsTour, false);
  assert.equal(etat.body.tenir.permissions.lancer, true);
  assert.ok(
    etat.body.roster.some((r) => Number(r.teamId) === Number(equipe(0).id)),
    'l’effectif de son équipe est servi',
  );
  for (const r of etat.body.roster) {
    const mienne = Number(r.teamId) === Number(equipe(0).id);
    assert.equal('powerPoints' in r, mienne, 'bourses de son équipe seulement');
    if (mienne) assert.equal(r.powerPoints, 5);
    assert.equal('healthPoints' in r, false, 'les cœurs ne sont plus servis');
  }
  for (const v of Object.values(etat.body.vitality?.byPlayerId || {})) {
    assert.equal('health' in v, false, 'aucun cœur dans la vitalité servie');
  }
  assert.equal(etat.body.tenir.reserves.length, 1);
  assert.deepEqual(
    etat.body.tenir.reserves[0],
    { teamId: Number(equipe(0).id), power: 0 },
    'réserve de son équipe, en gemmes seulement',
  );

  const jets = await Promise.all(
    sessions.map((s) =>
      request(app).post(api('/tenir/lancer')).set(auth(s.token)).send({ mode: 'serveur' }),
    ),
  );
  for (const j of jets) assert.equal(j.status, 201, JSON.stringify(j.body));

  const fouilles = await Promise.all(
    sessions.map((s, i) =>
      request(app)
        .post(api('/chasse/fouiller'))
        .set(auth(s.token))
        .send({ x: 0.1 + i * 0.2, y: 0.9 }),
    ),
  );
  for (const f of fouilles) assert.equal(f.status, 201, JSON.stringify(f.body));

  // Chaque équipe garde son jet (case en suspens appliquée) puis lit le carnet de la classe.
  for (const s of sessions) {
    const garde = await request(app).post(api('/tenir/arrivee/garder')).set(auth(s.token));
    assert.ok([200, 409].includes(garde.status), JSON.stringify(garde.body));
    const carnet = await request(app).get(api('/chasse')).set(auth(s.token));
    assert.equal(carnet.status, 200, JSON.stringify(carnet.body));
    assert.equal(carnet.body.viewerTeamId, s.teamId);
    assert.ok(carnet.body.fouilles, 'quota de fouilles de son équipe');
  }

  // Question de case : une équipe arrivée par un jet sur une case « question » la reçoit et y
  // répond. Audit du 01/12, M12 : la tablette ne présente qu'une question due par un jet — la
  // trace qu'écrit l'arrivée d'un jet est posée ici, l'équipe étant déplacée à la main.
  const quiz = ctx.markers.find((m) => m.event_type === 'quiz');
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    quiz.id,
    equipe(1).id,
  ]);
  await db.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, payload_json, created_at)
     SELECT id, current_round_number, 'question_case', ?, ?, NOW() FROM gl_games WHERE id = ?`,
    [equipe(1).id, JSON.stringify({ markerId: Number(quiz.id) }), ctx.game.id],
  );
  const question = await request(app)
    .post(api(`/markers/${quiz.id}/present-question`))
    .set(auth(sessions[1].token))
    .send({});
  assert.equal(question.status, 200, JSON.stringify(question.body));
  const reponse = await request(app).post(api('/qcm/answer')).set(auth(sessions[1].token)).send({
    questionCode: question.body.questionCode,
    presentationToken: question.body.presentation.presentationToken,
    choiceId: question.body.presentation.choices[0].id,
  });
  assert.equal(reponse.status, 200, JSON.stringify(reponse.body));
  assert.ok(!/\b(faux|rat[ée]e?|perdu)\b/i.test(String(reponse.body.feedback || '')));

  await phase('souffle', { dort: true });
  await phase('clos');

  // DEC-128 : tour clos (« Tour terminé »), chaque tablette garde les bourses de SON équipe ;
  // aucune d'une autre équipe, et la projection n'en reçoit aucune.
  for (const [i, s] of sessions.entries()) {
    const clos = await request(app).get(api('')).set(auth(s.token));
    assert.equal(clos.status, 200, JSON.stringify(clos.body));
    assert.equal(clos.body.tenir.tablette.horsTour, true);
    assert.ok(clos.body.roster.length > 0);
    for (const r of clos.body.roster) {
      assert.equal(Number(r.teamId), Number(equipe(i).id), 'son effectif seulement');
      assert.equal(typeof r.powerPoints, 'number', 'bourse servie tour clos');
    }
    for (const pid of Object.keys(clos.body.vitality?.byPlayerId || {})) {
      assert.ok(
        membres(equipe(i).id).some((p) => Number(p.id) === Number(pid)),
        'aucune bourse d’une autre équipe dans la vitalité',
      );
    }
  }
  const jeton = await request(app).post(api('/projection-token')).set(auth(ctx.adminToken));
  assert.equal(jeton.status, 201, JSON.stringify(jeton.body));
  const projete = await request(app).get(api('')).set(auth(jeton.body.token));
  assert.equal(projete.status, 200, JSON.stringify(projete.body));
  assert.ok(!/powerPoints|healthPoints/.test(JSON.stringify(projete.body.roster || [])));
  assert.deepEqual(projete.body.vitality?.byPlayerId || {}, {});

  // Journal : un geste de tablette est signé de l'équipe, jamais d'un élève.
  const gestes = await db.queryAll(
    `SELECT DISTINCT actor_type, actor_id FROM gl_game_events
      WHERE game_id = ? AND actor_id LIKE 'equipe-%'`,
    [ctx.game.id],
  );
  assert.equal(gestes.length, 4);
  for (const g of gestes) assert.equal(g.actor_type, 'team');
  assert.deepEqual(
    gestes.map((g) => g.actor_id).sort(),
    ctx.teams.map((t) => `equipe-${t.id}`).sort(),
  );
  // Quatre jets, un par équipe (une bonne réponse de case rend ensuite son jet à l'équipe :
  // on compte donc les jets au journal, pas le marqueur « a déjà jeté »).
  const jetsDuTour = await db.queryOne(
    "SELECT COUNT(DISTINCT team_id) AS c FROM gl_game_events WHERE game_id = ? AND event_type = 'dice_roll'",
    [ctx.game.id],
  );
  assert.equal(Number(jetsDuTour.c), 4);
  const inv = await checkTenirInvariantsFromDb(db, ctx.game.id, {
    settings: await getGameplaySettings(),
  });
  assert.deepEqual(inv.violations || [], []);
});

test('bourses au propriétaire : la tablette d’équipe ne touche la bourse de personne', async () => {
  const team = equipe(2);
  const [eleve, autre] = membres(team.id);
  assert.ok(autre, 'un second membre dans l’équipe');
  const s = await ouvrirSession(team.id);
  const retrait = await request(app)
    .post(api('/tenir/retrait'))
    .set(auth(ctx.adminToken))
    .send({ playerId: eleve.id, entree: true, motif: 'test' });
  assert.ok([200, 201].includes(retrait.status), JSON.stringify(retrait.body));
  await ouvrirTourEnJeu(request, app, ctx);

  const etatEleve = await request(app).get(api('')).set(auth(eleve.token));
  assert.equal(etatEleve.body.tenir.enRetrait, true);
  assert.equal(etatEleve.body.tenir.permissions.marche, false);
  const etat = await request(app).get(api('')).set(auth(s.token));
  assert.equal(etat.body.tenir.enRetrait, false, 'le retrait reste individuel');
  assert.deepEqual(etat.body.tenir.retraits, [], 'la tablette ne voit pas qui est en retrait');
  assert.equal('presents' in etat.body.tenir.tablette, false, '« Qui agit ? » a disparu');

  // Au Marché, plus de « Qui agit ? » : avec ou sans élève désigné, la tablette est refusée,
  // et aucune bourse ne bouge.
  const marche = (method, path, qui, body) => {
    let req = request(app)[method](`/api/gl/market${path}`).set(auth(s.token));
    if (qui != null) req = req.set('X-GL-On-Behalf-Of', String(qui));
    return body ? req.send(body) : req;
  };
  for (const qui of [null, autre.id, eleve.id, membres(equipe(0).id)[0].id]) {
    const res = await marche('get', '/annonces', qui);
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, 'BOURSE_AU_PROPRIETAIRE');
  }
  const receveur = membres(equipe(0).id)[0];
  const avant = await readPlayerBourses(autre.id);
  const don = await marche('post', '/dons', autre.id, { receveurId: receveur.id, gemmes: 1 });
  assert.equal(don.status, 403, JSON.stringify(don.body));
  assert.equal(don.body.code, 'BOURSE_AU_PROPRIETAIRE');
  const donParCorps = await request(app)
    .post('/api/gl/market/dons')
    .set(auth(s.token))
    .send({ receveurId: receveur.id, gemmes: 1, onBehalfOfPlayerId: autre.id });
  assert.equal(donParCorps.status, 403, JSON.stringify(donParCorps.body));
  assert.deepEqual(await readPlayerBourses(autre.id), avant, 'la bourse n’a pas bougé');
  const evt = await db.queryOne(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'marche_au_nom_de' LIMIT 1",
    [ctx.game.id],
  );
  assert.equal(evt, undefined, 'plus aucun geste « au nom de »');

  // Depuis son propre compte, le même don passe : la bourse suit son propriétaire.
  const donDuCompte = await request(app)
    .post('/api/gl/market/dons')
    .set(auth(autre.token))
    .send({ receveurId: receveur.id, gemmes: 1 });
  assert.equal(donDuCompte.status, 201, JSON.stringify(donDuCompte.body));
  assert.equal((await readPlayerBourses(autre.id)).power, avant.power - 1);
  const inv = await checkTenirInvariantsFromDb(db, ctx.game.id, {
    settings: await getGameplaySettings(),
  });
  assert.deepEqual(inv.violations || [], []);

  await request(app)
    .post(api('/tenir/retrait'))
    .set(auth(ctx.adminToken))
    .send({ playerId: eleve.id, entree: false });
});

test('session d’une équipe refusée sur une autre ; déconnectée par le prof → refus au geste suivant', async () => {
  // Tour ouvert par le test précédent.
  const s = await ouvrirSession(equipe(3).id);
  const ailleurs = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(s.token))
    .send({ mode: 'serveur', teamId: equipe(0).id });
  assert.equal(ailleurs.status, 403, JSON.stringify(ailleurs.body));
  assert.equal(ailleurs.body.code, 'TEAM_SESSION_AUTRE_EQUIPE');

  const liste = await request(app).get(api('/tenir/sessions')).set(auth(ctx.adminToken));
  assert.equal(liste.status, 200, JSON.stringify(liste.body));
  const mienne = liste.body.sessions.filter((x) => Number(x.teamId) === Number(equipe(3).id));
  assert.ok(mienne.length >= 1);
  assert.ok(!JSON.stringify(liste.body).includes(s.token), 'aucun jeton dans la liste');
  const eleve = await request(app).get(api('/tenir/sessions')).set(auth(ctx.players[0].token));
  assert.equal(eleve.status, 403);

  for (const x of mienne) {
    const coupe = await request(app)
      .delete(api(`/tenir/sessions/${x.id}`))
      .set(auth(ctx.adminToken));
    assert.equal(coupe.status, 200, JSON.stringify(coupe.body));
  }
  const apres = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(s.token))
    .send({ mode: 'serveur' });
  assert.equal(apres.status, 401, JSON.stringify(apres.body));
  assert.equal(apres.body.code, 'TEAM_SESSION_TERMINEE');
});

test('lien régénéré : l’ancien QR et l’ancien code sont refusés, les sessions de la classe tombent', async () => {
  const s = await ouvrirSession(equipe(0).id);
  const ancien = { ...lien };
  const ancienJeton = new URL(ancien.url, 'http://x').searchParams.get('classe');
  const regen = await request(app)
    .post(`/api/gl/classes/${ctx.cls.id}/lien/regenerer`)
    .set(auth(ctx.adminToken));
  assert.equal(regen.status, 200, JSON.stringify(regen.body));
  assert.notEqual(regen.body.code, ancien.code);
  assert.ok(regen.body.sessionsRevoquees >= 1);
  lien = regen.body;

  for (const by of [{ code: ancien.code }, { token: ancienJeton }]) {
    const res = await request(app).post('/api/gl/class-link/open').send(by);
    assert.equal(res.status, 404, JSON.stringify(res.body));
  }
  const lu = await request(app).get(api('/tenir/tour')).set(auth(s.token));
  assert.equal(lu.status, 401);
  const nouveau = await request(app).post('/api/gl/class-link/open').send({ code: lien.code });
  assert.equal(nouveau.status, 200);
});

test('partie close : plus de session d’équipe ; classe sans partie en cours → message d’attente', async () => {
  const s = await ouvrirSession(equipe(1).id);
  await db.execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [ctx.game.id]);
  const lu = await request(app).get(api('/tenir/tour')).set(auth(s.token));
  assert.equal(lu.status, 401, JSON.stringify(lu.body));
  const ouvre = await request(app).post('/api/gl/class-link/open').send({ code: lien.code });
  assert.equal(ouvre.status, 200);
  assert.equal(ouvre.body.game, null);
  const session = await request(app)
    .post('/api/gl/class-link/session')
    .send({ code: lien.code, teamId: equipe(1).id });
  assert.equal(session.status, 409);
  assert.equal(session.body.code, 'CLASS_LINK_SANS_PARTIE');
});
