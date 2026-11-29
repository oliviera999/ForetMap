'use strict';

/**
 * Lot contenu-2 du chantier G&L « décisions », étape contenu-2.6 (décision 12 du 19/11/2026) :
 * le pseudo de l'autrice ou de l'auteur d'une Lettre validée ne se voit que dans son équipe.
 *
 * - `GET /api/gl/lore/feuillets` et `GET /api/gl/lore/feuillets/:code` : `discoveredBy` et
 *   `discoveredByPlayerId` d'une page de source Lettre valent `null` pour un élève d'une autre
 *   équipe ;
 * - `GET /api/gl/games/:id/chasse/carnet` : `marge[].auteur` vaut `null` pour la projection et
 *   les autres équipes ; l'auteur, ses coéquipiers et le prof le voient.
 *
 * Cinq lecteurs : l'auteur, un coéquipier, un élève d'une autre équipe, la projection, le prof.
 * Fixtures anonymes (`joueur-<lettre>-<stamp>`).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('./helpers/glTenirFixtures');
const { validerPlumeTx } = require('../lib/glVoyageurPlume');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let ctx;
let auteur;
let coequipier;
let autreEquipe;
let projectionToken;
let lettreCode;
let plumeCode;

const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;

/** Écrit une page du voyageur (Lettre ou ancienne Plume) et la fait valider par le prof. */
async function pageValidee(source, titre) {
  const ins = await db.execute(
    `INSERT INTO gl_voyageur_plumes (player_id, game_id, source, titre, texte, statut, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'proposee', NOW(), NOW())`,
    [auteur.id, ctx.game.id, source, titre, 'Le feu crépite, les traces dorment sous la lune.'],
  );
  const res = await db.withTransaction((tx) =>
    validerPlumeTx(tx, {
      plumeId: Number(ins.insertId),
      gameId: ctx.game.id,
      decision: 'valider',
      actorId: ctx.admin.id,
    }),
  );
  assert.equal(res.statut, 'validee');
  return res.feuilletCode;
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  // Équipes : 0 Gnomes A, 1 Gnomes B… Les joueurs sont répartis i % 4.
  auteur = ctx.players[0];
  coequipier = ctx.players[4];
  autreEquipe = ctx.players[1];
  assert.equal(coequipier.teamId, auteur.teamId);
  assert.notEqual(autreEquipe.teamId, auteur.teamId);
  lettreCode = await pageValidee('lettre', 'Le soir au bivouac');
  plumeCode = await pageValidee('plume', 'Une vieille plume');
  const proj = await request(app)
    .post(api('/projection-token'))
    .set(auth(ctx.adminToken))
    .expect(201);
  projectionToken = proj.body.token;
});

async function lirePage(token, code) {
  const res = await request(app).get(`/api/gl/lore/feuillets/${code}`).set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.feuillet;
}

async function lireListe(token, code) {
  const res = await request(app).get('/api/gl/lore/feuillets').set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const item = res.body.items.find((f) => f.feuilletCode === code || f.code === code);
  assert.ok(item, `${code} dans la liste`);
  return item;
}

async function margeVue(token) {
  const res = await request(app).get(api('/chasse/carnet')).set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return new Map(res.body.marge.map((m) => [m.feuilletCode, m]));
}

test('carnet de la classe : l’auteur et son équipe voient le pseudo ; autre équipe et projection, le titre seul', async () => {
  for (const lecteur of [auteur, coequipier]) {
    const marge = await margeVue(lecteur.token);
    assert.equal(marge.get(lettreCode).titre, 'Le soir au bivouac');
    assert.equal(marge.get(lettreCode).auteur, auteur.pseudo, `vu par ${lecteur.pseudo}`);
  }
  for (const token of [autreEquipe.token, projectionToken]) {
    const marge = await margeVue(token);
    assert.equal(marge.get(lettreCode).titre, 'Le soir au bivouac');
    assert.equal(marge.get(lettreCode).auteur, null);
  }
  // Une ancienne Plume (source `plume`) n'est pas une Lettre : rien ne change pour elle.
  assert.equal((await margeVue(autreEquipe.token)).get(plumeCode).auteur, auteur.pseudo);
});

test('carnet de la classe : le prof voit le pseudo de l’auteur', async () => {
  const marge = await margeVue(ctx.adminToken);
  assert.equal(marge.get(lettreCode).auteur, auteur.pseudo);
});

test('page du carnet (route lore) : « découvert par » servi à l’auteur et à son équipe seulement', async () => {
  for (const lecteur of [auteur, coequipier]) {
    const page = await lirePage(lecteur.token, lettreCode);
    assert.equal(page.discoveredBy, auteur.pseudo, `vu par ${lecteur.pseudo}`);
    assert.equal(String(page.discoveredByPlayerId), String(auteur.id));
    const item = await lireListe(lecteur.token, lettreCode);
    assert.equal(item.discoveredBy, auteur.pseudo);
  }
  const page = await lirePage(autreEquipe.token, lettreCode);
  assert.equal(page.titre, 'Le soir au bivouac');
  assert.equal(page.discoveredBy, null);
  assert.equal(page.discoveredByPlayerId, null);
  const item = await lireListe(autreEquipe.token, lettreCode);
  assert.equal(item.discoveredBy, null);
  assert.equal(item.discoveredByPlayerId, null);
  // L'ancienne Plume garde son « découvert par ».
  assert.equal((await lirePage(autreEquipe.token, plumeCode)).discoveredBy, auteur.pseudo);
});

test('page du carnet (route lore) : ni la projection ni le prof ne reçoivent le pseudo par cette route', async () => {
  const prof = await request(app)
    .get(`/api/gl/lore/feuillets/${lettreCode}`)
    .set(auth(ctx.adminToken));
  assert.equal(prof.status, 200, JSON.stringify(prof.body));
  // Vue du prof : intégrale, sans « découvert par » (comportement historique de la route).
  assert.equal(prof.body.feuillet.discoveredBy ?? null, null);
  const proj = await request(app)
    .get(`/api/gl/lore/feuillets/${lettreCode}`)
    .set(auth(projectionToken));
  assert.ok([200, 401, 403, 404].includes(proj.status), String(proj.status));
  assert.ok(!JSON.stringify(proj.body).includes(auteur.pseudo), 'aucun pseudo servi');
});
