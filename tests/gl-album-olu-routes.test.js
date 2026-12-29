'use strict';

// L'album d'Olu (`DEC-198`, `DEC-199`) : les routes.
//   GET  /api/gl/olu/album                — élève (sa classe), staff (toute classe), 403 sinon.
//   POST /api/gl/olu/album/derniere-page  — le prof, double fond du quatrième monde ouvert.
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryAll, queryOne } = db;
const { signAuthToken } = require('../middleware/requireTeacher');
const { issueProjectionToken } = require('../lib/glProjection');
const { pagesDeLAlbum } = require('../lib/glAlbumOlu');
const { createTenirGame, ouvrirTablette } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const PAGES = pagesDeLAlbum();
const OUVERT = {
  enveloppe_ouverte_at: '2027-06-01T08:00:00.000Z',
  double_fond_ouvert_at: '2027-06-01T09:00:00.000Z',
};
let ctx = null; // une classe au premier monde
let voisine = null; // une autre classe, au premier monde aussi
let juin = null; // une classe au quatrième monde

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const lire = (token, query = '') => request(app).get(`/api/gl/olu/album${query}`).set(auth(token));
const coller = (token, corps) =>
  request(app).post('/api/gl/olu/album/derniere-page').set(auth(token)).send(corps);
const finir = (gameId) => execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [gameId]);
const surcharges = async (gameId) =>
  JSON.parse(
    (await queryOne('SELECT tenir_overrides_json FROM gl_games WHERE id = ?', [gameId]))
      .tenir_overrides_json || 'null',
  );
const poser = (gameId, valeur) =>
  execute('UPDATE gl_games SET tenir_overrides_json = ? WHERE id = ?', [
    JSON.stringify(valeur),
    gameId,
  ]);
const evenements = (gameId) =>
  queryAll(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'olu_album'",
    [gameId],
  );

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ plateau: 1, playerCount: 2, stamp });
  voisine = await createTenirGame({ plateau: 1, playerCount: 1, stamp: stamp + 1 });
  juin = await createTenirGame({ plateau: 4, playerCount: 2, stamp: stamp + 2 });
});

after(async () => {
  for (const c of [ctx, voisine, juin]) {
    if (c) await execute('DELETE FROM gl_games WHERE class_id = ?', [c.cls.id]);
  }
});

test('partie en cours : rien ne part, ni chez l’élève, ni chez le prof', async () => {
  const eleve = await lire(ctx.players[0].token).expect(200);
  assert.deepStrictEqual(eleve.body, { pages: [] });
  const prof = await lire(ctx.adminToken, `?gameId=${ctx.game.id}`).expect(200);
  assert.deepStrictEqual(prof.body, {
    pages: [],
    partie: { gameId: Number(ctx.game.id), classId: Number(ctx.cls.id), plateau: 1 },
  });
});

test('partie terminée : la page du monde, rien des suivantes ; une autre partie ne la referme pas', async () => {
  await finir(ctx.game.id);
  const eleve = await lire(ctx.players[0].token).expect(200);
  assert.deepStrictEqual(eleve.body, { pages: [PAGES[0]] });
  const prof = await lire(ctx.adminToken, `?gameId=${ctx.game.id}`).expect(200);
  assert.deepStrictEqual(prof.body.pages, [PAGES[0]]);
  assert.ok(!('dernierePageGameId' in prof.body), 'la dernière page ne s’annonce pas');
  const parClasse = await lire(ctx.adminToken, `?classId=${ctx.cls.id}`).expect(200);
  assert.deepStrictEqual(parClasse.body, { pages: [PAGES[0]] });

  await execute(
    `INSERT INTO gl_games (class_id, chapter_id, name, status, tenir_profil, created_at, updated_at)
     VALUES (?, ?, 'Une seconde partie', 'live', 'complet', NOW(), NOW())`,
    [ctx.cls.id, ctx.chapter.id],
  );
  const encore = await lire(ctx.players[0].token).expect(200);
  assert.deepStrictEqual(encore.body.pages, [PAGES[0]]);
});

test('élève d’une autre classe : rien de la classe voisine, même en la nommant', async () => {
  const res = await lire(
    voisine.players[0].token,
    `?classId=${ctx.cls.id}&gameId=${ctx.game.id}`,
  ).expect(200);
  assert.deepStrictEqual(res.body, { pages: [] });
});

test('staff sans partie ni classe, partie inconnue ; les autres lecteurs sont refusés', async () => {
  await lire(ctx.adminToken).expect(400);
  await lire(ctx.adminToken, '?gameId=999999999').expect(404);

  const tablette = await ouvrirTablette({ gameId: voisine.game.id, teamId: voisine.teams[0].id });
  await lire(tablette.token).expect(403);
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: 1 });
  await lire(projection.token).expect(403);
  const invite = await signAuthToken({
    product: 'gl',
    userType: 'gl_guest',
    userId: `invite-${stamp}`,
    roleSlug: 'gl_observateur',
    permissions: ['gl.read'],
    displayName: 'Visite',
  });
  await lire(invite).expect(403);
  await request(app).get('/api/gl/olu/album').expect(401);

  const corps = { gameId: juin.game.id, texte: 'Coucou', signature: 'La 6e A' };
  await coller(juin.players[0].token, corps).expect(403);
  await coller(tablette.token, corps).expect(403);
  await coller(projection.token, corps).expect(403);
  await coller(invite, corps).expect(403);
  await request(app).post('/api/gl/olu/album/derniere-page').send(corps).expect(401);
});

test('dernière page : ses conditions et ses longueurs ; un refus n’écrit rien', async () => {
  const prof = juin.adminToken;
  const corps = { gameId: juin.game.id, texte: 'Un renard en origami.', signature: 'La 6e A' };
  await coller(prof, { ...corps, gameId: undefined }).expect(400);
  await coller(prof, { ...corps, gameId: 999999999 }).expect(404);
  await coller(prof, { ...corps, texte: undefined }).expect(400);
  await coller(prof, { ...corps, texte: 'a'.repeat(281) }).expect(400);
  await coller(prof, { ...corps, signature: '' }).expect(400);
  await coller(prof, { ...corps, signature: 'a'.repeat(61) }).expect(400);

  await finir(juin.game.id);
  const avant = await surcharges(juin.game.id);
  const tropTot = await coller(prof, corps).expect(409);
  assert.strictEqual(tropTot.body.code, 'ALBUM_DOUBLE_FOND');
  assert.strictEqual(tropTot.body.error, 'Ouvrez d’abord le double fond de la boîte.');
  const ailleurs = await coller(prof, { ...corps, gameId: ctx.game.id }).expect(409);
  assert.strictEqual(ailleurs.body.code, 'ALBUM_MONDE');
  await execute('UPDATE gl_games SET tenir_profil = NULL WHERE id = ?', [voisine.game.id]);
  const classique = await coller(prof, { ...corps, gameId: voisine.game.id }).expect(409);
  assert.strictEqual(classique.body.code, 'TENIR_DISABLED');

  assert.deepStrictEqual(await surcharges(juin.game.id), avant);
  assert.strictEqual((await evenements(juin.game.id)).length, 0);
  assert.deepStrictEqual((await lire(juin.players[0].token).expect(200)).body, {
    pages: [PAGES[3]],
  });
});

test('dernière page : vide, remplie, réécrite, effacée ; le reste des surcharges est intact', async () => {
  const reste = { surface: 'tablette', sablier_secondes: 120, copiste: OUVERT };
  await poser(juin.game.id, reste);
  const eleve = async () =>
    (await lire(juin.players[0].token).expect(200)).body.pages.find((p) => p.page === 5);
  const { suite, ...vide } = PAGES[4];
  assert.deepStrictEqual(await eleve(), vide);
  const prof = await lire(juin.adminToken, `?gameId=${juin.game.id}`).expect(200);
  assert.strictEqual(prof.body.dernierePageGameId, Number(juin.game.id));

  const corps = { gameId: juin.game.id, texte: 'Un renard.\n<b>Roux</b>', signature: 'La 6e A' };
  const res = await coller(juin.adminToken, corps).expect(200);
  assert.strictEqual(res.body.deja, false);
  const { album, ...autres } = await surcharges(juin.game.id);
  assert.deepStrictEqual(autres, reste);
  assert.deepStrictEqual(Object.keys(album).sort(), ['at', 'signature', 'texte']);
  assert.deepStrictEqual(await eleve(), {
    ...vide,
    classe: 'Un renard.\n<b>Roux</b>',
    signature: 'La 6e A',
    at: album.at,
    suite,
  });
  const lignes = await evenements(juin.game.id);
  assert.strictEqual(lignes.length, 1);
  assert.doesNotMatch(String(lignes[0].payload_json), /renard|6e A/i, 'le journal sans le texte');

  // Envoyé deux fois : rien ne change.
  const encore = await coller(juin.adminToken, corps).expect(200);
  assert.strictEqual(encore.body.deja, true);
  assert.deepStrictEqual((await surcharges(juin.game.id)).album, album);
  assert.strictEqual((await evenements(juin.game.id)).length, 1);

  await coller(juin.adminToken, { ...corps, texte: 'Un renard roux.' }).expect(200);
  assert.strictEqual((await eleve()).classe, 'Un renard roux.');

  // L'état de la partie, lu aussi par une tablette ou la projection, ne porte pas ce texte.
  const etat = await request(app)
    .get(`/api/gl/games/${juin.game.id}`)
    .set(auth(juin.players[0].token))
    .expect(200);
  assert.doesNotMatch(JSON.stringify(etat.body), /Un renard roux/);

  const efface = await coller(juin.adminToken, { gameId: juin.game.id, texte: '' }).expect(200);
  assert.strictEqual(efface.body.dernierePage, null);
  assert.deepStrictEqual(await eleve(), vide);
});

test('la clé album survit au profil, à la surface et à l’escalier ; ni reçue, ni copiée', async () => {
  const valeur = { texte: 'Bravo', signature: 'La 6e A', at: '2027-06-02T08:00:00.000Z' };
  const jeu = await createTenirGame({ plateau: 1, playerCount: 1, stamp: stamp + 3 });
  const api = (suffixe) => `/api/gl/games/${jeu.game.id}/tenir${suffixe}`;
  const prof = auth(jeu.adminToken);
  const garde = async (quand) =>
    assert.deepStrictEqual((await surcharges(jeu.game.id)).album, valeur, quand);
  try {
    await poser(jeu.game.id, { escalier: true, escalier_pas: 1, album: valeur });
    await request(app).post(api('/escalier/suite')).set(prof).expect(200);
    await garde('après une marche');
    await request(app).post(api('/surface')).set(prof).send({ tableau: true }).expect(200);
    await garde('après la surface');
    await request(app).put(api('/sablier')).set(prof).send({ secondes: 120 }).expect(200);
    await garde('après le sablier');
    const profil = await request(app)
      .put(api('/profil'))
      .set(prof)
      .send({ profil: 'court', overrides: { vent: false } })
      .expect(200);
    await garde('après le profil et ses surcharges');
    assert.ok(!('album' in profil.body.settings) && !('album' in profil.body.settings.overrides));

    const force = await request(app)
      .put(api('/profil'))
      .set(prof)
      .send({ overrides: { album: { ...valeur, texte: 'Autre' } } })
      .expect(400);
    assert.match(force.body.error, /Surcharge inconnue : album/);
    await garde('après un envoi refusé');

    const copie = await request(app).post('/api/gl/games').set(prof).send({
      classId: jeu.cls.id,
      chapterId: jeu.chapter.id,
      name: 'Copie',
      copyFromGameId: jeu.game.id,
    });
    assert.ok(copie.status === 200 || copie.status === 201, JSON.stringify(copie.body));
    const nouvelle = await queryOne(
      "SELECT tenir_overrides_json FROM gl_games WHERE class_id = ? AND name = 'Copie'",
      [jeu.cls.id],
    );
    const copiees = JSON.parse(nouvelle.tenir_overrides_json);
    assert.strictEqual(copiees.vent, false, 'les réglages se copient');
    assert.ok(!('album' in copiees), 'la dernière page, non');
  } finally {
    await execute('DELETE FROM gl_games WHERE class_id = ?', [jeu.cls.id]);
  }
});
