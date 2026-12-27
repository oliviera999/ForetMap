'use strict';

/**
 * G&L — ce qu'un appel direct à l'API ne rend pas à un élève (groupe 3 des écarts de règles
 * recopiées, 27/12/2026) : qui est absent, quelles bourses sont pleines, la Lettre d'une autre
 * partie, une page prise par une autre voie, un mot secret, une fiche archivée, un sort retiré.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const sfx = String(stamp).slice(-7);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const texte = (res) => JSON.stringify(res.body);
const LETTRE = `plume-9${sfx}`;
const SECRET = `LGS${sfx}`;
const ESPECE = `SP${sfx}`;
const SORT = `SX${sfx.slice(-4)}`;
let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp, playerCount: 12 });
  const tour = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/tour/ouvrir`)
    .set(auth(ctx.adminToken))
    .send({});
  assert.equal(tour.status, 200, texte(tour));
});

after(async () => {
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code = ?', [LETTRE]);
  await execute('DELETE FROM gl_lore_glossary_terms WHERE lore_code = ?', [SECRET]);
  await execute('DELETE FROM gl_species WHERE species_code = ?', [ESPECE]);
  await execute('DELETE FROM gl_spells WHERE spell_code = ?', [SORT]);
});

async function vuesDuTour() {
  const [eleve] = ctx.players;
  const jeton = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken));
  const lire = (chemin, token) => request(app).get(chemin).set(auth(token));
  const base = `/api/gl/games/${ctx.game.id}`;
  return {
    'écran de tour, élève': (await lire(`${base}/tenir/tour`, eleve.token)).body.round,
    'état de partie, élève': (await lire(base, eleve.token)).body.tenir?.round,
    'état de partie, projection': (await lire(base, jeton.body.token)).body.tenir?.round,
    prof: (await lire(base, ctx.adminToken)).body.tenir?.round,
  };
}

test('absents : le nombre pour tous, les identifiants pour le prof seul', async () => {
  const absent = ctx.players[3];
  const pose = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/tenir/tour/absences`)
    .set(auth(ctx.adminToken))
    .send({ playerIds: [absent.id] });
  assert.equal(pose.status, 200, texte(pose));
  const { prof, ...autres } = await vuesDuTour();
  assert.deepEqual(prof.absences, [Number(absent.id)]);
  for (const [vue, round] of Object.entries(autres)) assert.equal(round.absences, 1, vue);
});

test('bourses pleines : la trace d’une équipe ne sort dans aucune vue du tour', async () => {
  const equipe = ctx.players.filter((p) => p.teamId === ctx.players[1].teamId);
  for (const p of equipe) await setPlayerBourses(p.id, 3, 8);
  await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(equipe[0].token));
  const trace = await queryOne(
    "SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'olu_bourse_pleine' LIMIT 1",
    [ctx.game.id],
  );
  assert.ok(trace, 'Olu a bien vu les bourses pleines de l’équipe');
  for (const [vue, round] of Object.entries(await vuesDuTour())) {
    assert.ok(Array.isArray(round.effets), vue);
    assert.ok(!round.effets.some((e) => e.kind === 'olu_bourse_pleine'), vue);
  }
});

test('la Lettre d’un élève n’est jamais dans le pool d’un chapitre', async () => {
  const {
    isFeuilletInChapterPool,
    resolveChapterFeuilletPool,
  } = require('../lib/glFeuilletChapterPool');
  const chapitre = await queryOne(
    'SELECT id, biome, plateau_number FROM gl_chapters WHERE id = ?',
    [ctx.chapter.id],
  );
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible,
       biome_slug, plateau_number, vierge, statut, created_at, updated_at)
     VALUES (?, 'vierge', 'Lettre', 'x', 'TEXTE-ELEVE', 'TEXTE-ELEVE', ?, ?, 1, 'actif', NOW(), NOW())`,
    [LETTRE, chapitre.biome, chapitre.plateau_number],
  );
  const db = { queryAll: require('../database').queryAll, queryOne };
  const args = { chapterId: chapitre.id };
  assert.equal(await isFeuilletInChapterPool(db, { ...args, feuilletCode: LETTRE }), false);
  const pool = await resolveChapterFeuilletPool(db, args);
  assert.ok(pool.length > 0);
  assert.ok(!pool.some((f) => f.feuillet_code === LETTRE));
});

test('« une page, une voie » : un élève n’ouvre pas une page par l’ancienne route', async () => {
  const p = ctx.players[0];
  const page = await queryOne(
    "SELECT feuillet_code FROM gl_lore_feuillets WHERE statut = 'actif' AND plateau_number = 1 AND type <> 'copiste' AND feuillet_code NOT LIKE 'plume-%' LIMIT 1",
  );
  const chemin = `/api/gl/lore/games/${ctx.game.id}/feuillets/${page.feuillet_code}/present`;
  const refus = await request(app).post(chemin).set(auth(p.token)).send({ teamId: p.teamId });
  assert.equal(refus.status, 409, texte(refus));
  assert.equal(refus.body.code, 'TENIR_UNE_VOIE');
  assert.equal(refus.body.feuillet, undefined);
  const etat = await queryOne(
    'SELECT 1 AS ok FROM gl_game_feuillet_states WHERE game_id = ? AND feuillet_code = ?',
    [ctx.game.id, page.feuillet_code],
  );
  assert.ok(!etat, 'aucune page écrite');
  const prof = await request(app).post(chemin).set(auth(ctx.adminToken)).send({ teamId: p.teamId });
  assert.equal(prof.status, 200, texte(prof));
});

test('un mot secret du lexique ne se marque ni ne s’importe', async () => {
  await execute(
    `INSERT INTO gl_lore_glossary_terms (lore_code, terme, categorie, niveau, definition_courte, chapitre_scope, statut)
     VALUES (?, ?, 'concept', 'secret', 'def', 'tous', 'actif')`,
    [SECRET, `motsecret${sfx}`],
  );
  const p = ctx.players[0];
  const chemin = `/api/gl/learning/mark/lore_glossary/${SECRET}`;
  const marque = await request(app).post(chemin).set(auth(p.token)).send({ confirm: true });
  assert.equal(marque.status, 404, texte(marque));
  // Marqué avant la correction : l'import ne rend toujours pas le nom.
  await execute(
    `INSERT INTO gl_learning_acknowledgements (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'lore_glossary', ?, NOW())`,
    [String(p.id), SECRET],
  );
  const importe = await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set(auth(p.token))
    .send({ resourceType: 'lore_glossary', resourceRef: SECRET });
  assert.equal(importe.status, 404, texte(importe));
  const prof = await request(app).post(chemin).set(auth(ctx.adminToken)).send({ confirm: true });
  assert.equal(prof.status, 200, 'le prof voit tout le lexique');
});

test('journal : ni fiche archivée ni sort retiré ; l’article garde son encart', async () => {
  const p = ctx.players[0];
  await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, description_courte, statut, created_at, updated_at)
     VALUES (?, 'savane', 'faune', ?, 'TEXTE-RETIRE', 'archive', NOW(), NOW())`,
    [ESPECE, `Bete-retiree-${sfx}`],
  );
  const categorie = await queryOne('SELECT slug FROM gl_spell_categories LIMIT 1');
  await execute(
    `INSERT INTO gl_spells (spell_code, category_slug, nom, effet_court, statut)
     VALUES (?, ?, ?, 'TEXTE-RETIRE', 'propose')`,
    [SORT, categorie.slug, `Sort-retire-${sfx}`],
  );
  const lire = (chemin, token = p.token) => request(app).get(chemin).set(auth(token));
  const cartes = await request(app)
    .post('/api/gl/player-journal/embeds/resolve')
    .set(auth(p.token))
    .send({
      embeds: [
        { type: 'species', ref: ESPECE },
        { type: 'spell', ref: SORT },
      ],
    });
  assert.deepEqual(cartes.body, { titles: {}, cards: {} });
  for (const [type, q] of [
    ['species', 'Bete-retiree'],
    ['spell', 'Sort-retire'],
  ]) {
    const trouve = await lire(`/api/gl/player-journal/embeds/search?type=${type}&q=${q}`);
    assert.deepEqual(trouve.body.results, [], type);
  }
  assert.equal((await lire(`/api/gl/spells/${SORT}`)).status, 404);
  assert.deepEqual((await lire(`/api/gl/spells?spellCodes=${SORT}`)).body.items, []);
  assert.equal((await lire(`/api/gl/spells/${SORT}`, ctx.adminToken)).status, 200);

  // Encore présenté par un chapitre (jeu classique) : il reste lisible.
  await execute(
    'INSERT INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, 991)',
    [ctx.chapter.id, SORT],
  );
  assert.equal((await lire(`/api/gl/spells/${SORT}`)).status, 200);
  await execute('DELETE FROM gl_chapter_spells WHERE spell_code = ?', [SORT]);
});
