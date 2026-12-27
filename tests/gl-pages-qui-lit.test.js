'use strict';

/**
 * Décisions du 27/12/2026 : une page trouvée pendant un tour entre dans le carnet personnel des
 * membres **présents** ; une page ouverte compte comme lue pour **qui la lit**, badge « Lecteur »
 * compris ; une page tenue, elle, entre dans tous les carnets, absents compris (`DEC-177`), même
 * quand l'équipe l'avait trouvée sans eux. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
const { createMetricContext } = require('../lib/glRewardsMetrics');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTablette,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const ZONE = 'cz-p1-01';
let ctx;
let page;
let gnomes;
let licornes;

const base = () => `/api/gl/games/${ctx.game.id}`;
const membres = (teamId) => ctx.players.filter((p) => Number(p.teamId) === Number(teamId));
const perso = (p) =>
  db.queryOne(
    'SELECT status, acquired_via FROM gl_player_feuillet_states WHERE player_id = ? AND feuillet_code = ?',
    [p.id, page],
  );
async function lues(p) {
  const badge = await TENIR_BADGE_SOURCES.feuillets_lus(db, p.id);
  assert.equal(await createMetricContext(db, p.id).value('pages_lues'), badge, 'mêmes compteurs');
  return badge;
}
async function viderCarnets() {
  await db.execute('DELETE FROM gl_game_feuillet_states WHERE game_id = ?', [ctx.game.id]);
  for (const p of ctx.players) {
    await db.execute('DELETE FROM gl_player_feuillet_states WHERE player_id = ?', [p.id]);
  }
}
async function bonChoix(question, reponse) {
  return question.choices.find((c) => c.text === reponse).id;
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), playerCount: 12 });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(`${base()}/tenir`).set(auth(ctx.adminToken)).expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  gnomes = membres(ctx.teams[0].id);
  licornes = membres(ctx.teams[2].id);
  const zone = await db.queryOne('SELECT feuillet_code FROM gl_chasse_zones WHERE zone_key = ?', [
    ZONE,
  ]);
  page = String(zone.feuillet_code);
  await request(app)
    .post(`${base()}/tenir/tour/absences`)
    .set(auth(ctx.adminToken))
    .send({ playerIds: [gnomes[2].id, licornes[2].id] })
    .expect(200);
  // L'exemple range aussi cette page chez le Passeur : on part de carnets vides.
  await viderCarnets();
});

test('une page trouvée va aux présents ; l’absent la voit avec son équipe, sans l’avoir trouvée', async () => {
  const fouille = await request(app)
    .post(`${base()}/chasse/fouiller`)
    .set(auth(gnomes[0].token))
    .send({ x: 0.35, y: 0.3 });
  assert.equal(fouille.status, 201, JSON.stringify(fouille.body));
  const { question } = fouille.body;
  const reponse = await request(app)
    .post(`${base()}/chasse/repondre`)
    .set(auth(gnomes[0].token))
    .send({
      presentationToken: question.presentationToken,
      questionCode: question.questionCode,
      choiceId: await bonChoix(question, 'La forêt respire'),
    });
  assert.equal(reponse.body.etat, 'trouvee', JSON.stringify(reponse.body));
  for (const p of gnomes.slice(0, 2)) {
    assert.deepEqual({ ...(await perso(p)) }, { status: 'discovered', acquired_via: 'decouverte' });
  }
  assert.ok(!(await perso(gnomes[2])), 'rien au carnet personnel de l’absent');
  const carnet = await request(app)
    .get(`/api/gl/lore/feuillets/${page}?gameId=${ctx.game.id}`)
    .set(auth(gnomes[2].token));
  assert.equal(carnet.status, 200);
  assert.equal(carnet.body.feuillet.progressStatus, 'discovered', 'son équipe, elle, a la page');
});

test('une page ouverte n’est lue que par qui la lit', async () => {
  const chemin = `/api/gl/lore/games/${ctx.game.id}/feuillets/${page}/read`;
  await request(app).post(chemin).set(auth(gnomes[0].token)).send({}).expect(200);
  assert.deepEqual(
    [await lues(gnomes[0]), await lues(gnomes[1]), await lues(gnomes[2])],
    [1, 0, 0],
  );
  const statut = async (p) =>
    (
      await request(app)
        .get(`/api/gl/lore/feuillets/${page}?gameId=${ctx.game.id}`)
        .set(auth(p.token))
    ).body.feuillet.progressStatus;
  assert.equal(await statut(gnomes[0]), 'read');
  assert.equal(await statut(gnomes[1]), 'discovered', 'la lecture d’un camarade ne la marque pas');
  await request(app).post(chemin).set(auth(gnomes[1].token)).send({}).expect(200);
  assert.equal(await lues(gnomes[1]), 1, 'à son tour');
});

test('page tenue : lue par le lecteur seul, reçue par tous les autres, absents compris', async () => {
  const [lecteur, camarade, absent] = licornes;
  // Le camarade l'avait reçue dans une partie d'avant.
  await db.execute(
    `INSERT INTO gl_player_feuillet_states
       (player_id, feuillet_code, status, effacement_pct, acquired_via, acquired_at, updated_at)
     VALUES (?, ?, 'discovered', 0, 'caravane', NOW(), NOW())`,
    [camarade.id, page],
  );
  const ouverte = await request(app)
    .post(`${base()}/chasse/pages/${ZONE}/ouvrir`)
    .set(auth(lecteur.token));
  assert.equal(ouverte.status, 200, JSON.stringify(ouverte.body));
  assert.equal((await perso(lecteur)).status, 'read');
  assert.equal((await perso(camarade)).status, 'discovered', 'ouvrir ne sert que le lecteur');
  const { question } = ouverte.body;
  const tenue = await request(app)
    .post(`${base()}/chasse/pages/${ZONE}/tenir`)
    .set(auth(lecteur.token))
    .send({
      presentationToken: question.presentationToken,
      questionCode: question.questionCode,
      choiceId: await bonChoix(question, 'Que la forêt respire'),
    });
  assert.equal(tenue.body.correct, true, JSON.stringify(tenue.body));
  assert.equal((await perso(lecteur)).status, 'held');
  assert.deepEqual(
    { ...(await perso(camarade)) },
    { status: 'discovered', acquired_via: 'caravane' },
    'tenue avec lui : ni lue par lui, ni trouvée (DEC-178)',
  );
  assert.equal(await lues(camarade), 0);
  for (const p of [absent, gnomes[2]]) {
    assert.deepEqual({ ...(await perso(p)) }, { status: 'discovered', acquired_via: 'caravane' });
    assert.equal(await lues(p), 0);
  }
  assert.equal((await perso(gnomes[1])).acquired_via, 'decouverte', 'trouvée, elle le reste');
  assert.equal(await lues(lecteur), 1);
});

test('sur la tablette d’équipe, les présents lisent ensemble', async () => {
  await viderCarnets();
  const equipe = membres(ctx.teams[3].id);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[3].id });
  await request(app)
    .post(`${base()}/tenir/tour/absences`)
    .set(auth(ctx.adminToken))
    .send({ playerIds: [equipe[2].id] })
    .expect(200);
  const res = await request(app)
    .post(`${base()}/chasse/pages/${ZONE}/ouvrir`)
    .set(auth(tablette.token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await perso(equipe[0])).status, 'read');
  assert.equal((await perso(equipe[1])).status, 'read');
  assert.ok(!(await perso(equipe[2])));
  // L'absent la lit plus tard, depuis son compte : il la reçoit, il ne la trouve pas.
  await request(app)
    .post(`/api/gl/lore/games/${ctx.game.id}/feuillets/${page}/read`)
    .set(auth(equipe[2].token))
    .send({})
    .expect(200);
  assert.deepEqual({ ...(await perso(equipe[2])) }, { status: 'read', acquired_via: 'caravane' });
});
