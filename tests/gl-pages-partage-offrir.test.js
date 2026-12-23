'use strict';

/**
 * Chantier « pages », lot partage-1, étape 2 (DEC-165) : offrir une page à la caravane. Tour
 * clos, une fois par partie, jamais une page de zone ; rien ne se paie ni ne se gagne ; seul le
 * nom de l'équipe voyage. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { upsertFeuilletState } = require('../lib/glLoreFeuillets');
const { loadVoyageurCounts } = require('../lib/glVoyageur');
const { presentJournalEvent, buildTeamsById } = require('../lib/glJournalPresent');
const {
  createTenirGame,
  ensureFeuillet,
  ouvrirTourEnJeu,
  readPlayerBourses,
} = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const FICHE = `offre-${stamp}-1`;
const ZONE = `offre-${stamp}-2`;
const DEFI = `offre-${stamp}-3`;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
let ctx;
let donneur; // équipe 0
let voisine; // équipe 1

const offrir = (code, token, body = {}, gameId = ctx.game.id) =>
  request(app)
    .post(`/api/gl/lore/games/${gameId}/feuillets/${code}/offrir`)
    .set(auth(token))
    .send(body);
const lire = (code, token) => request(app).get(`/api/gl/lore/feuillets/${code}`).set(auth(token));
const gagner = (teamIndex, code, source) =>
  upsertFeuilletState(db, {
    gameId: ctx.game.id,
    teamId: ctx.teams[teamIndex].id,
    feuilletCode: code,
    status: 'discovered',
    discoveredSource: source,
    discoveredByPlayerId: String(ctx.players[teamIndex].id),
    discoveredByName: ctx.players[teamIndex].pseudo,
  });
const offres = () =>
  db.queryAll(
    "SELECT team_id, actor_id, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'page_offerte'",
    [ctx.game.id],
  );

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp, settings: { 'modules.lore_carnet_enabled': true } });
  [donneur, voisine] = ctx.players;
  // Biome d'un autre plateau : une page qu'on n'a pas répond 404, comme une page absente.
  for (const code of [FICHE, ZONE, DEFI]) await ensureFeuillet(code, 4, 'toundra');
  await gagner(0, FICHE, 'espece');
  await gagner(0, ZONE, 'chasse');
  await gagner(0, DEFI, 'defi');
});

test('tour ouvert : 409 TOUR_OUVERT, et le carnet ne la dit plus offrable', async () => {
  assert.equal((await lire(FICHE, donneur.token)).body.feuillet.offrable, true, 'aucun tour');
  await ouvrirTourEnJeu(request, app, ctx);
  const res = await offrir(FICHE, donneur.token);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'TOUR_OUVERT');
  assert.equal((await lire(FICHE, donneur.token)).body.feuillet.offrable, false);
  assert.equal((await offres()).length, 0);
  await db.execute("UPDATE gl_game_rounds SET phase = 'clos', ended_at = NOW() WHERE game_id = ?", [
    ctx.game.id,
  ]);
});

test('la page d’une autre équipe et une page qui n’existe pas : la même réponse', async () => {
  const autre = await offrir(FICHE, voisine.token);
  const absente = await offrir('nulle-part', voisine.token);
  assert.equal(autre.status, 404);
  assert.deepEqual(autre.body, absente.body);
  assert.equal((await lire(FICHE, voisine.token)).status, 404);
});

test('une page de zone ne s’offre pas', async () => {
  const res = await offrir(ZONE, donneur.token);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'PAGE_NON_OFFRABLE');
  assert.equal((await lire(ZONE, donneur.token)).body.feuillet.offrable, false);
});

test('offrir : toutes les équipes la reçoivent, sans gain, sans le prénom', async () => {
  const bourses = await Promise.all(ctx.players.map((p) => readPlayerBourses(p.id)));
  const liste = await request(app).get('/api/gl/lore/feuillets').set(auth(donneur.token));
  const item = liste.body.items.find((f) => f.feuilletCode === FICHE);
  assert.equal(item.offrable, true);
  assert.equal(liste.body.offreGameId, Number(ctx.game.id));

  const res = await offrir(FICHE, donneur.token);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const equipe = { teamId: Number(ctx.teams[0].id), nom: ctx.teams[0].name };
  assert.deepEqual(res.body, {
    ok: true,
    offrable: false,
    feuilletCode: FICHE,
    titre: `Page d'exemple ${FICHE}`,
    dejaOfferte: false,
    apporteePar: equipe,
  });
  for (const p of ctx.players.filter((j) => j.teamId !== donneur.teamId)) {
    const lue = await lire(FICHE, p.token);
    assert.equal(lue.status, 200);
    assert.equal(lue.body.feuillet.discoveredSource, 'offerte');
    assert.deepEqual(lue.body.feuillet.apporteePar, equipe);
    assert.deepEqual(lue.body.feuillet.equipeOrigine, { id: equipe.teamId, nom: equipe.nom });
    assert.equal(lue.body.feuillet.discoveredBy, null);
    assert.equal(lue.body.feuillet.offrable, false);
    assert.ok(!JSON.stringify(lue.body).includes(donneur.pseudo));
    assert.equal((await loadVoyageurCounts(db, p.id)).feuillets_found, 0);
  }
  // Pour sa propre équipe, rien ne change : la page reste celle qu'elle a gagnée.
  const chezNous = (await lire(FICHE, donneur.token)).body.feuillet;
  assert.equal(chezNous.discoveredSource, 'espece');
  assert.equal(chezNous.discoveredBy, donneur.pseudo);
  assert.equal(chezNous.apporteePar, null);
  assert.equal(chezNous.offrable, false);
  assert.deepEqual(await Promise.all(ctx.players.map((p) => readPlayerBourses(p.id))), bourses);
});

test('deux fois : `dejaOfferte`, sans erreur ni second évènement', async () => {
  const [a, b] = [await offrir(FICHE, donneur.token), await offrir(FICHE, voisine.token)];
  for (const res of [a, b]) {
    assert.equal(res.status, 200);
    assert.equal(res.body.dejaOfferte, true);
    assert.equal(res.body.apporteePar.teamId, Number(ctx.teams[0].id));
  }
  const evts = await offres();
  assert.equal(evts.length, 1);
  assert.deepEqual(JSON.parse(evts[0].payload_json), {
    feuilletCode: FICHE,
    titre: `Page d'exemple ${FICHE}`,
  });
});

test('le prof offre pour une équipe ; deux gestes simultanés ne font qu’une offre', async () => {
  assert.equal((await offrir(DEFI, ctx.adminToken)).status, 400, 'équipe à nommer');
  const body = { teamId: ctx.teams[0].id };
  const [a, b] = await Promise.all([
    offrir(DEFI, ctx.adminToken, body),
    offrir(DEFI, donneur.token),
  ]);
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.deepEqual([a.body.dejaOfferte, b.body.dejaOfferte].sort(), [false, true]);
  assert.equal((await offres()).length, 2);
});

test('au camp : le tour dit les pages offertes au prof, jamais à un élève', async () => {
  const lireTour = (token) =>
    request(app).get(`/api/gl/games/${ctx.game.id}/tenir/tour`).set(auth(token));
  assert.equal('pagesOffertes' in (await lireTour(ctx.adminToken)).body, false, 'pas avant');
  await db.execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [ctx.game.id]);
  try {
    const { body } = await lireTour(ctx.adminToken);
    const noms = ctx.teams.map((t) => t.name);
    assert.ok(body.pagesOffertes.length >= 1);
    assert.equal(new Set(body.pagesOffertes.map((o) => o.titre)).size, body.pagesOffertes.length);
    for (const o of body.pagesOffertes) {
      assert.deepEqual(Object.keys(o), ['titre', 'equipe']);
      assert.ok(o.titre && noms.includes(o.equipe));
    }
    assert.equal('pagesOffertes' in (await lireTour(donneur.token)).body, false);
  } finally {
    await db.execute("UPDATE gl_games SET status = 'live' WHERE id = ?", [ctx.game.id]);
  }
});

test('hors de la partie : refusé', async () => {
  const autre = await createTenirGame({ stamp: `${stamp}x`, playerCount: 1 });
  assert.equal((await offrir(FICHE, autre.players[0].token)).status, 403);
});

test('le journal dit l’équipe et le titre', () => {
  const evt = {
    eventType: 'page_offerte',
    teamId: 1,
    actorType: 'team',
    actorId: '1',
    payload: { feuilletCode: 'x', titre: 'Le nid' },
  };
  const teamsById = buildTeamsById([{ id: 1, name: 'Les Racines' }]);
  const dit = (e) => presentJournalEvent(e, { teamsById, forPlayer: false, tenir: true }).body;
  assert.equal(dit(evt), 'L’équipe « Les Racines » offre une page à la caravane : « Le nid ».');
  assert.equal(
    dit({ ...evt, payload: { feuilletCode: 'x', titre: null } }),
    'L’équipe « Les Racines » offre une page à la caravane.',
  );
});
