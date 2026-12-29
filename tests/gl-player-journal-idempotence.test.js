'use strict';

// « Mon journal » (G&L) écrit sans réseau, et monde retenu par l'article (migration 428).
//
// Un article écrit sans réseau part au retour du réseau, en un seul `POST /me/articles` portant
// son contenu et sa clé `client_uuid`. Une réponse perdue fait renvoyer la même clé : l'article
// n'apparaît qu'une fois et le « +1 » n'est donné qu'une fois. Le serveur retient seul le monde
// (chapitre) où se trouve la caravane ; l'élève ne choisit rien et ne peut rien inventer.
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const { invalidateModulesCache, invalidateGameplayCache } = require('../lib/glSettings');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const CORPS_40 = 'Une page de mon journal, quarante signes.';
let admin = null;
let glClass = null;

async function setSetting(key, value) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [key, JSON.stringify(value)],
  );
}

before(async () => {
  await initSchema();
  await setSetting('modules.player_journal_enabled', true);
  await setSetting('modules.voyageur_enabled', true);
  await setSetting('gameplay.player_journal_max_chars', 0);
  invalidateModulesCache();
  invalidateGameplayCache();
  admin = await createGlAdmin({ email: `mj.journal.idem.${stamp}@ecole.local` });
  glClass = await createGlClass({ adminId: admin.id, name: `Classe journal idem ${stamp}` });
});

// Base partagée entre suites : ces mondes ne doivent pas passer pour des mondes du voyage.
after(() =>
  execute('UPDATE gl_chapters SET plateau_number = NULL WHERE slug LIKE ?', [`journal-%-${stamp}`]),
);

async function newPlayer(tag) {
  const player = await createGlPlayer({ classId: glClass.id, pseudo: `pj-idem-${tag}-${stamp}` });
  const { playerToken } = await signTokens({ playerId: player.id, playerPseudo: player.pseudo });
  return { id: player.id, token: playerToken };
}

async function newChapter(tag, plateau = null) {
  const { chapter } = await createGlChapterWithMarker({
    slug: `journal-${tag}-${stamp}`,
    title: `Chapitre 9 — Monde ${tag} ${stamp}`,
  });
  if (plateau != null) {
    await execute('UPDATE gl_chapters SET plateau_number = ? WHERE id = ?', [plateau, chapter.id]);
  }
  return chapter;
}

async function newGame(chapterId, playerId, status, tag) {
  const { game, teams } = await createGlGameWithTeams({
    classId: glClass.id,
    chapterId,
    createdBy: admin.id,
    status,
    name: `Partie journal ${tag} ${stamp}`,
    teams: [{ name: 'Équipe journal' }],
  });
  await assignPlayerToGameTeam({ gameId: game.id, teamId: teams[0].id, playerId });
  return game;
}

const create = (token, body) =>
  request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${token}`)
    .send(body);

const update = (token, id, body) =>
  request(app)
    .put(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);

const articlesWithKey = (playerId, uuid) =>
  queryAll('SELECT id FROM gl_player_journal_articles WHERE player_id = ? AND client_uuid = ?', [
    playerId,
    uuid,
  ]);

test('un article renvoyé avec la même clé n’est créé qu’une fois, et le « +1 » donné une fois', async () => {
  const player = await newPlayer('renvoi');
  const uuid = `draft-${stamp}-a1b2c3`;
  const body = { client_uuid: uuid, title: 'La mare', bodyMarkdown: CORPS_40 };
  const first = await create(player.token, body).expect(201);
  assert.strictEqual(first.body.article.title, 'La mare');
  assert.strictEqual(first.body.replayed, undefined);
  assert.deepStrictEqual(first.body.voyageurGain, { proche: 0, loin: 1 });

  const again = await create(player.token, body).expect(200);
  assert.strictEqual(again.body.replayed, true);
  assert.strictEqual(again.body.article.id, first.body.article.id);
  assert.ok(!('voyageurGain' in again.body), 'renvoi : pas de second gain');
  assert.strictEqual((await articlesWithKey(player.id, uuid)).length, 1);
});

test('deux envois simultanés de la même clé ne font qu’un article et qu’un « +1 »', async () => {
  const player = await newPlayer('course');
  const uuid = `race-${stamp}-d4e5f6`;
  const body = { client_uuid: uuid, bodyMarkdown: CORPS_40 };
  const [r1, r2] = await Promise.all([create(player.token, body), create(player.token, body)]);
  assert.deepStrictEqual([r1.status, r2.status].sort(), [200, 201]);
  assert.strictEqual(r1.body.article.id, r2.body.article.id);
  assert.strictEqual([r1, r2].filter((r) => r.body.replayed === true).length, 1);
  assert.strictEqual([r1, r2].filter((r) => 'voyageurGain' in r.body).length, 1);
  assert.strictEqual((await articlesWithKey(player.id, uuid)).length, 1);
});

test('la clé est propre au joueur ; sans clé, le comportement d’avant', async () => {
  const a = await newPlayer('cle-a');
  const b = await newPlayer('cle-b');
  const uuid = `shared-${stamp}-0000`;
  await create(a.token, { client_uuid: uuid, bodyMarkdown: 'A' }).expect(201);
  const other = await create(b.token, { client_uuid: uuid, bodyMarkdown: 'B' }).expect(201);
  assert.strictEqual(other.body.article.bodyMarkdown, 'B');
  const plain1 = await create(a.token, { bodyMarkdown: 'x' }).expect(201);
  const plain2 = await create(a.token, { bodyMarkdown: 'x' }).expect(201);
  assert.notStrictEqual(plain1.body.article.id, plain2.body.article.id);
});

test('clé mal formée : 400, aucun article', async () => {
  const player = await newPlayer('mal-formee');
  for (const client_uuid of ['x', 'pas une clé !', 42]) {
    await create(player.token, { client_uuid, bodyMarkdown: 'Test' }).expect(400);
  }
  const rows = await queryAll('SELECT id FROM gl_player_journal_articles WHERE player_id = ?', [
    player.id,
  ]);
  assert.strictEqual(rows.length, 0);
});

test('brouillon citant un élément disparu : accepté avec sa clé, refusé sans', async () => {
  const player = await newPlayer('disparu');
  const embed = (type, ref) =>
    `<aside class="gl-journal-embed" data-gl-embed-type="${type}" data-gl-ref="${ref}"></aside>`;
  const bodyMarkdown = `Vu hier.\n\n${embed('species', `ABSENT${stamp}`)}`;
  await create(player.token, { bodyMarkdown }).expect(400);
  const ok = await create(player.token, {
    client_uuid: `disparu-${stamp}`,
    bodyMarkdown,
  }).expect(201);
  assert.match(ok.body.article.bodyMarkdown, /gl-journal-embed/);
  // Un type inconnu reste refusé : la clé n'ouvre que sur un élément supprimé.
  await create(player.token, {
    client_uuid: `inconnu-${stamp}`,
    bodyMarkdown: embed('potion', '1'),
  }).expect(400);
});

test('monde : celui de la partie en cours, gardé quand la caravane avance', async () => {
  const player = await newPlayer('monde');
  const horsPartie = await create(player.token, { bodyMarkdown: 'Avant le départ' }).expect(201);
  assert.strictEqual(horsPartie.body.article.chapterId, null);
  assert.strictEqual(horsPartie.body.article.chapterTitle, null);

  const monde1 = await newChapter('un', 1);
  const monde2 = await newChapter('deux', 2);
  await newGame(monde1.id, player.id, 'ended', 'finie');
  const finie = await create(player.token, { bodyMarkdown: 'Entre deux' }).expect(201);
  assert.strictEqual(finie.body.article.chapterId, null, 'partie finie : hors partie');

  const game = await newGame(monde1.id, player.id, 'live', 'en-cours');
  const premier = await create(player.token, { bodyMarkdown: 'Premier soir' }).expect(201);
  assert.strictEqual(premier.body.article.chapterId, monde1.id);
  assert.strictEqual(premier.body.article.chapterTitle, monde1.title);
  assert.strictEqual(premier.body.article.chapterPlateau, 1);

  await execute('UPDATE gl_games SET chapter_id = ?, status = ? WHERE id = ?', [
    monde2.id,
    'paused',
    game.id,
  ]);
  const relu = await update(player.token, premier.body.article.id, {
    bodyMarkdown: 'Premier soir, relu',
    chapterId: monde2.id,
  }).expect(200);
  assert.strictEqual(relu.body.article.chapterId, monde1.id, 'une relecture ne change rien');
  const second = await create(player.token, { bodyMarkdown: 'Plus loin' }).expect(201);
  assert.strictEqual(second.body.article.chapterId, monde2.id);

  const me = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${player.token}`)
    .expect(200);
  const byId = new Map(me.body.articles.map((a) => [a.id, a]));
  assert.strictEqual(byId.get(premier.body.article.id).chapterId, monde1.id);
  assert.strictEqual(byId.get(second.body.article.id).chapterPlateau, 2);
  assert.strictEqual(byId.get(horsPartie.body.article.id).chapterId, null);
});

test('monde d’un brouillon : accepté si le joueur y est passé, sinon le monde en cours', async () => {
  const player = await newPlayer('brouillon');
  const passe = await newChapter('passe', 1);
  const courant = await newChapter('courant', 2);
  const traverse = await newChapter('traverse', 1);
  const jamais = await newChapter('jamais', 3);
  const prepare = await newChapter('prepare', 4);
  await newGame(passe.id, player.id, 'ended', 'passee');
  await newGame(courant.id, player.id, 'live', 'courante');
  await newGame(prepare.id, player.id, 'draft', 'preparee');

  const envoi = async (tag, chapterId) => {
    const res = await create(player.token, {
      client_uuid: `monde-${tag}-${stamp}`,
      bodyMarkdown: 'Écrit sans réseau',
      chapterId,
    }).expect(201);
    return res.body.article.chapterId;
  };
  assert.strictEqual(await envoi('passe', passe.id), passe.id);
  // La partie a changé de monde depuis : un monde déjà atteint reste vérifiable par son numéro.
  assert.strictEqual(await envoi('traverse', traverse.id), traverse.id);
  assert.strictEqual(await envoi('jamais', jamais.id), courant.id);
  assert.strictEqual(await envoi('prepare', prepare.id), courant.id, 'partie en préparation');
  assert.strictEqual(await envoi('texte', 'nimporte'), courant.id);
  // Hors partie au moment d'écrire : le brouillon le dit, le serveur n'invente pas de monde.
  assert.strictEqual(await envoi('hors-partie', null), null);
});

test('chapitre supprimé : l’article reste, sans monde', async () => {
  const player = await newPlayer('supprime');
  const chapter = await newChapter('supprime');
  const { insertId } = await execute(
    `INSERT INTO gl_player_journal_articles (player_id, title, body_markdown, chapter_id, created_at, updated_at)
     VALUES (?, 'Souvenir', 'x', ?, NOW(), NOW())`,
    [player.id, chapter.id],
  );
  await execute('DELETE FROM gl_chapter_markers WHERE chapter_id = ?', [chapter.id]);
  await execute('DELETE FROM gl_chapters WHERE id = ?', [chapter.id]);
  const row = await queryOne('SELECT chapter_id FROM gl_player_journal_articles WHERE id = ?', [
    insertId,
  ]);
  assert.ok(row, 'article gardé');
  assert.strictEqual(row.chapter_id, null);
});

test('« Insérer un élément » : seulement les mondes atteints par l’élève, nommés « monde »', async () => {
  const player = await newPlayer('encart');
  const premier = await newChapter('enc-un', 1);
  const enCours = await newChapter('enc-deux', 2);
  const suivant = await newChapter('enc-trois', 3);
  const horsNumero = await newChapter('enc-hors');
  await newGame(enCours.id, player.id, 'live', 'encart');
  // Une partie en brouillon n'ouvre rien.
  await newGame(suivant.id, player.id, 'draft', 'encart brouillon');
  const tous = [premier, enCours, suivant, horsNumero];

  const chercher = async (token, q) =>
    (
      await request(app)
        .get('/api/gl/player-journal/embeds/search')
        .query({ type: 'chapter', q })
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body.results.filter((r) => tous.some((c) => String(c.id) === r.ref));
  const resoudre = async (token) =>
    (
      await request(app)
        .post('/api/gl/player-journal/embeds/resolve')
        .set('Authorization', `Bearer ${token}`)
        .send({ embeds: tous.map((c) => ({ type: 'chapter', ref: String(c.id) })) })
        .expect(200)
    ).body;

  assert.deepStrictEqual(await chercher(player.token, `${stamp}`), [
    { type: 'chapter', ref: String(premier.id), title: `Premier monde · Monde enc-un ${stamp}` },
    { type: 'chapter', ref: String(enCours.id), title: `Deuxième monde · Monde enc-deux ${stamp}` },
  ]);
  assert.strictEqual((await chercher(player.token, 'deuxieme MONDE')).length, 1);
  // Le nom d'avant et le numéro interne ne mènent à rien.
  assert.deepStrictEqual(await chercher(player.token, 'chapitre'), []);

  const { titles, cards } = await resoudre(player.token);
  assert.deepStrictEqual(Object.keys(cards).sort(), [
    `chapter|${premier.id}`,
    `chapter|${enCours.id}`,
  ]);
  assert.strictEqual(cards[`chapter|${premier.id}`].label, 'Monde');
  assert.strictEqual(titles[`chapter|${premier.id}`], `Premier monde · Monde enc-un ${stamp}`);

  // Écrit à la main, l'encart d'un monde pas encore atteint est refusé comme un monde inconnu.
  const encart = (ref) =>
    `<aside class="gl-journal-embed" data-gl-embed-type="chapter" data-gl-ref="${ref}"></aside>`;
  await create(player.token, { bodyMarkdown: encart(enCours.id) }).expect(201);
  const refus = await create(player.token, { bodyMarkdown: encart(suivant.id) }).expect(400);
  const inconnu = await create(player.token, { bodyMarkdown: encart(999999999) }).expect(400);
  assert.strictEqual(refus.body.error, inconnu.body.error);
  assert.doesNotMatch(refus.body.error, /chapitre|\d/i);

  // Le prof qui lit un journal voit tous les encarts.
  const { adminToken } = await signTokens({ adminId: admin.id });
  assert.strictEqual(Object.keys((await resoudre(adminToken)).cards).length, 4);
});
