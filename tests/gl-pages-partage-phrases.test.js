'use strict';

/**
 * Chantier « pages », lot partage-1, étapes 3 à 5 et 7 : garder une phrase (DEC-168), la phrase
 * la plus gardée (DEC-186), recevoir n'est pas trouver (DEC-178), export et effacement.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { recevoirPage, upsertFeuilletState } = require('../lib/glLoreFeuillets');
const { createMetricContext } = require('../lib/glRewardsMetrics');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
const { loadVoyageurCounts } = require('../lib/glVoyageur');
const { GL_EXPORT_ENTRIES } = require('../lib/accounts/exportRegistry');
const { purgeGlPlayerAccount } = require('../lib/glPlayerPurge');
const { issueProjectionToken } = require('../lib/glProjection');
const { createTenirGame, ensureFeuillet } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const RECUE = `phrase-${stamp}-1`; // toutes les équipes
const A_NOUS = `phrase-${stamp}-2`; // équipe 0 seule
const A_EUX = `phrase-${stamp}-3`; // équipe 1 seule
const PASSEUR = `phrase-${stamp}-4`;
const PHRASES = ['La forêt respire.', 'Le sable chante.', 'La neige écoute.', 'La rivière compte.'];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
let ctx;
let eleve;
let coequipier;

const garder = (code, body, joueur = eleve) =>
  request(app).put(`/api/gl/lore/feuillets/${code}/phrase`).set(auth(joueur.token)).send(body);
const lire = async (code, joueur = eleve) =>
  (await request(app).get(`/api/gl/lore/feuillets/${code}`).set(auth(joueur.token))).body.feuillet;
const lueParBadge = async (id) => [
  await createMetricContext(db, id).value('pages_lues'),
  await TENIR_BADGE_SOURCES.feuillets_lus(db, id),
];
const plusGardee = (token = ctx.adminToken, gameId = ctx.game.id) =>
  request(app).get(`/api/gl/games/${gameId}/tenir/phrase-gardee`).set(auth(token));

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp, settings: { 'modules.lore_carnet_enabled': true } });
  [eleve] = ctx.players;
  coequipier = ctx.players[4]; // même équipe que `eleve`
  for (const code of [RECUE, A_NOUS, A_EUX, PASSEUR]) await ensureFeuillet(code, 4, 'toundra');
  const partie = { gameId: ctx.game.id };
  await recevoirPage(db, { ...partie, feuilletCode: RECUE, source: 'caravane' });
  await recevoirPage(db, { ...partie, feuilletCode: PASSEUR, source: 'passeur', statut: 'read' });
  for (const [i, code] of [A_NOUS, A_EUX].entries()) {
    await upsertFeuilletState(db, {
      ...partie,
      teamId: ctx.teams[i].id,
      feuilletCode: code,
      status: 'discovered',
      discoveredSource: 'espece',
    });
  }
});

test('avant de lire : rien n’est « lu par moi », sauf la page du Passeur', async () => {
  assert.equal((await lire(RECUE)).luParMoi, false);
  assert.equal((await lire(RECUE)).maPhrase, null);
  assert.equal((await lire(PASSEUR)).luParMoi, true);
  assert.deepEqual(await lueParBadge(eleve.id), [0, 0], 'recevoir n’est ni trouver ni lire');
});

test('garder une phrase, puis en changer : le texte est gardé, la lecture compte une fois', async () => {
  const avant = await loadVoyageurCounts(db, eleve.id);
  const premiere = await garder(RECUE, { variante: 'selene', index: 1 });
  assert.equal(premiere.status, 200, JSON.stringify(premiere.body));
  assert.deepEqual(premiere.body.maPhrase, { texte: PHRASES[1], index: 1, variante: 'selene' });
  assert.ok(premiere.body.voyageurGain, 'même effet qu’un « J’ai lu »');

  const seconde = await garder(RECUE, { index: 2 });
  assert.equal(seconde.body.maPhrase.texte, PHRASES[2]);
  assert.equal(seconde.body.voyageurGain, undefined);
  const lignes = await db.queryAll(
    'SELECT game_id, phrase_texte FROM gl_player_feuillet_phrases WHERE player_id = ?',
    [eleve.id],
  );
  assert.deepEqual(
    lignes.map((l) => [Number(l.game_id), l.phrase_texte]),
    [[Number(ctx.game.id), PHRASES[2]]],
  );
  const page = await lire(RECUE);
  assert.equal(page.luParMoi, true);
  assert.equal(page.maPhrase.index, 2);
  const liste = await request(app).get('/api/gl/lore/feuillets').set(auth(eleve.token));
  const item = liste.body.items.find((f) => f.feuilletCode === RECUE);
  assert.equal(item.luParMoi, true);
  assert.equal(item.maPhrase.texte, PHRASES[2]);
  // La phrase est à lui : un coéquipier ne la voit pas.
  assert.equal((await lire(RECUE, coequipier)).maPhrase, null);

  const apres = await loadVoyageurCounts(db, eleve.id);
  assert.equal(apres.feuillet, (avant.feuillet || 0) + 1);
  assert.equal(apres.feuillets_found, avant.feuillets_found, 'reçue, pas trouvée');
  assert.deepEqual(await lueParBadge(eleve.id), [1, 1]);
  assert.equal(await TENIR_BADGE_SOURCES.carnet_personnel_pages(db, eleve.id), 1, 'A_NOUS seule');
});

test('la version simple a ses phrases ; une phrase hors de la page est refusée', async () => {
  const simple = await garder(A_NOUS, { variante: 'simple', index: 0 }, coequipier);
  assert.equal(simple.body.maPhrase.texte, 'La forêt respire.');
  for (const body of [
    { index: 4 },
    { variante: 'simple', index: 1 },
    { index: -1 },
    { variante: 'autre', index: 0 },
    {},
  ]) {
    assert.equal((await garder(A_NOUS, body, coequipier)).status, 400, JSON.stringify(body));
  }
});

test('page d’une autre équipe : la même réponse que si elle n’existait pas', async () => {
  const autre = await garder(A_EUX, { index: 0 });
  const absente = await garder('nulle-part', { index: 0 });
  assert.equal(autre.status, 404);
  assert.deepEqual(autre.body, absente.body);
  const prof = await request(app)
    .put(`/api/gl/lore/feuillets/${RECUE}/phrase`)
    .set(auth(ctx.adminToken))
    .send({ index: 0 });
  assert.equal(prof.status, 403);
});

test('phrase la plus gardée : rien sans tour clos, rien pour un élève, puis la phrase', async () => {
  const [, b, c, d] = ctx.players;
  assert.deepEqual((await plusGardee()).body, { phraseGardee: null }, 'aucun tour clos');
  await db.execute(
    `INSERT INTO gl_game_rounds (game_id, round_number, started_at, ended_at, phase)
     VALUES (?, 1, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 1 DAY, 'clos')`,
    [ctx.game.id],
  );
  assert.deepEqual((await plusGardee()).body, { phraseGardee: null }, 'un seul élève');

  // Deux élèves d'une même équipe sur leur page : elle passe, faute de mieux.
  for (const j of [eleve, coequipier]) await garder(A_NOUS, { index: 3 }, j);
  assert.deepEqual((await plusGardee()).body.phraseGardee, {
    phrase: PHRASES[3],
    titre: `Page d'exemple ${A_NOUS}`,
    feuilletCode: A_NOUS,
  });
  // Une page que toutes les équipes ont l'emporte.
  await garder(RECUE, { index: 0 }, b);
  await garder(RECUE, { index: 0 }, c);
  const res = await plusGardee();
  assert.equal(res.body.phraseGardee.feuilletCode, RECUE);
  assert.equal(res.body.phraseGardee.phrase, PHRASES[0]);
  // Ni nom, ni nombre.
  assert.deepEqual(Object.keys(res.body.phraseGardee).sort(), ['feuilletCode', 'phrase', 'titre']);
  // À égalité, la plus ancienne.
  await garder(PASSEUR, { index: 1 }, b);
  await garder(PASSEUR, { index: 1 }, d);
  await db.execute(
    'UPDATE gl_player_feuillet_phrases SET updated_at = NOW() - INTERVAL 1 HOUR WHERE feuillet_code = ?',
    [PASSEUR],
  );
  assert.equal((await plusGardee()).body.phraseGardee.feuilletCode, PASSEUR);
  // Gardées avant la dernière clôture : elles ne comptent plus.
  await db.execute(
    'UPDATE gl_player_feuillet_phrases SET updated_at = NOW() - INTERVAL 3 DAY WHERE feuillet_code IN (?, ?, ?)',
    [PASSEUR, RECUE, A_NOUS],
  );
  assert.deepEqual((await plusGardee()).body, { phraseGardee: null });
  // Rien au journal.
  const evts = await db.queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND payload_json LIKE '%hrase%'",
    [ctx.game.id],
  );
  assert.equal(evts.length, 0);
});

test('la phrase la plus gardée : le prof et la projection, pas un élève', async () => {
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id });
  assert.equal((await plusGardee(projection.token)).status, 200);
  assert.equal((await plusGardee(eleve.token)).status, 403);
});

test('RGPD : la phrase est dans l’export, et part avec le compte', async () => {
  const section = GL_EXPORT_ENTRIES.find((s) => s.table === 'gl_player_feuillet_phrases');
  assert.deepEqual(section.params({ playerId: eleve.id }), [eleve.id]);
  const compte = () =>
    db.queryOne('SELECT COUNT(*) AS c FROM gl_player_feuillet_phrases WHERE player_id = ?', [
      eleve.id,
    ]);
  assert.equal(Number((await compte()).c), 2);
  await db.withTransaction(async (tx) => {
    await purgeGlPlayerAccount(tx, eleve.id);
    await tx.execute('DELETE FROM gl_players WHERE id = ?', [eleve.id]);
  });
  assert.equal(Number((await compte()).c), 0);
});
