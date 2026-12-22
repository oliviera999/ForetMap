'use strict';

/**
 * Chantier « pages », lot voies-1, étape 6 (DEC-179) : la veillée marche quand on joue au
 * tableau. Tour ouvert, un élève ne lit ni ne tient depuis son appareil ; tour clos, il ouvre
 * une page et la tient par l'API, comme sur les autres surfaces. Fixtures anonymes.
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
let gnome;
let licorne;
const PAGE = '/chasse/pages/cz-p1-01';
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const phase = (body) =>
  request(app).post(api('/tenir/tour/phase')).set(auth(ctx.adminToken)).send(body);
const droits = async (token) =>
  (await request(app).get(api('')).set(auth(token)).expect(200)).body.tenir.permissions;
const ouvrir = (token) =>
  request(app)
    .post(api(`${PAGE}/ouvrir`))
    .set(auth(token))
    .send({});

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), overrides: { surface: 'tableau' } });
  await db.execute("UPDATE gl_games SET tenir_surface = 'tableau' WHERE id = ?", [ctx.game.id]);
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(auth(ctx.adminToken)).expect(200);
  await db.execute('UPDATE gl_game_tenir_state SET chapardeur_round = 99 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  gnome = ctx.players.find((p) => p.teamType === 'gnome');
  licorne = ctx.players.find((p) => p.teamType === 'unicorn');
  // Une page trouvée par les Gnomes pendant la séance.
  await db.execute(
    `UPDATE gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
        SET p.etat = 'trouvee', p.trouvee_par_team_id = ?, p.trouvee_at = NOW()
      WHERE p.game_id = ? AND z.zone_key = 'cz-p1-01'`,
    [gnome.teamId, ctx.game.id],
  );
});

test('au tableau, tour ouvert : aucun droit, la lecture est refusée', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  const perms = await droits(licorne.token);
  assert.equal(perms.lire, false);
  assert.equal(perms.tenir, false);
  const refus = await ouvrir(licorne.token);
  assert.equal(refus.status, 403, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'TENIR_LIRE_SURFACE');
});

test('au tableau, tour clos : un élève lit la page et la tient', async () => {
  assert.equal((await phase({ phase: 'souffle', dort: true })).status, 200);
  assert.equal((await phase({ phase: 'clos' })).status, 200);
  const perms = await droits(licorne.token);
  assert.equal(perms.lire, true);
  assert.equal(perms.tenir, true);
  assert.equal(perms.lancer || perms.fouiller || perms.repondre || perms.jeter, false);

  const lecture = await ouvrir(licorne.token);
  assert.equal(lecture.status, 200, JSON.stringify(lecture.body));
  assert.equal(lecture.body.via, 'veillee');
  assert.equal(lecture.body.peutTenir, true);
  assert.ok(lecture.body.feuillet.texte);
  const q = lecture.body.question;
  const juste = 'Que la forêt respire'; // question d'exemple de la page (`questions-lecture`)
  const tenue = await request(app)
    .post(api(`${PAGE}/tenir`))
    .set(auth(licorne.token))
    .send({
      presentationToken: q.presentationToken,
      questionCode: q.questionCode,
      choiceId: q.choices.find((c) => c.text === juste).id,
    });
  assert.equal(tenue.status, 200, JSON.stringify(tenue.body));
  assert.equal(tenue.body.correct, true);
  const page = await db.queryOne(
    `SELECT p.etat, p.tenue_par_team_id AS t FROM gl_game_chasse_pages p
       INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
      WHERE p.game_id = ? AND z.zone_key = 'cz-p1-01'`,
    [ctx.game.id],
  );
  assert.equal(page.etat, 'tenue');
  assert.equal(Number(page.t), licorne.teamId);
  // La page tenue le soir entre dans la limite de la semaine de l'élève.
  const carnet = await request(app).get(api('/chasse')).set(auth(licorne.token)).expect(200);
  assert.equal(carnet.body.veillee.pages.utilisees, 1);
});

test('au tableau, tour clos : l’élève des Gnomes relit sa page', async () => {
  const relue = await ouvrir(gnome.token);
  assert.equal(relue.status, 200, JSON.stringify(relue.body));
  assert.equal(relue.body.peutTenir, false);
});
