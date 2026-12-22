'use strict';

/**
 * Chantier « pages », lot voies-1, étape 2 (DEC-165, DEC-175) : en partie « Tenir », une fiche
 * d'espèce ne donne que la série de son pays — jamais une page de zone, du Passeur (tous mondes),
 * du prologue ni de la boîte —, une série épuisée ne donne plus de page, et la page d'une fiche
 * entre dans la limite de la semaine. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { isoWeekOf, bornesSemaineIso } = require('../lib/glTenir');
const { countPagesSemaine } = require('../lib/glChasse');
const { pagesHorsFiche } = require('../lib/glLoreFeuilletSpeciesReveal');
const { biomeToPays } = require('../lib/glBiomePays');
const { BIOMES, createTenirGame, importExempleChasse } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const court = String(stamp).slice(-6);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const serie = (p, i) => `une-voie-${court}-${p}-${i}`;
const PASSEUR_PLATEAU = 98;
let numero = 0;

async function espece(biome) {
  numero += 1;
  const code = `SPUV${court}${numero}`;
  await db.execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, ?, 'faune', ?, 'actif', NOW(), NOW())`,
    [code, biome, `Espèce ${numero}`],
  );
  return code;
}

async function etudier(ctx, player, code) {
  const res = await request(app)
    .post(`/api/gl/learning/species/${code}`)
    .set(auth(player.token))
    .send({ confirm: true, gameId: ctx.game.id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  // DEC-188 : les pages de cette série ont le mode « corbeau » ; l'élève n'en reçoit rien.
  const page = res.body.feuilletRevealed;
  // Une vraie page de Sélène, elle, dit « corbeau » dans son texte (série du pays, migration 416).
  if (!page || page.feuilletCode.startsWith(`une-voie-${court}-`)) {
    assert.ok(!JSON.stringify(res.body).includes('corbeau'), 'aucun mot interdit dans la réponse');
  }
  if (page) assert.ok(!('modeApparition' in page));
  return page?.feuilletCode || null;
}

async function pageDeSerie(code, plateau, { liasse = 'V', ouverture = 0, ordre = 0 } = {}) {
  const biome = BIOMES[plateau][0];
  await db.execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, texte, biome_slug, plateau_number, liasse,
        mode_apparition, ordre_voyage, lien_canal, lien_pays, lien_ordre_recit, offert_ouverture,
        statut, created_at, updated_at)
     VALUES (?, 'feuillet', ?, 'La forêt respire.', ?, ?, ?, 'corbeau', 990, 'espece_pays', ?, ?, ?, 'actif', NOW(), NOW())`,
    [code, `Page ${code}`, biome, plateau, liasse, biomeToPays(biome), ordre, ouverture],
  );
}

before(async () => {
  await db.initSchema();
  const amorce = await createTenirGame({ stamp: `${stamp}-0` });
  await importExempleChasse(db, { game: amorce.game });
  for (let p = 1; p <= 4; p += 1) {
    await pageDeSerie(serie(p, 'passeur'), p, { ordre: -5 });
    await pageDeSerie(serie(p, 'prologue'), p, { liasse: 'IV', ordre: -4 });
    await pageDeSerie(serie(p, 'boite'), p, { ouverture: 1, ordre: -3 });
    await pageDeSerie(serie(p, 1), p, { ordre: -2 });
    await db.execute(
      `INSERT INTO gl_tenir_passeur_pages (plateau, ordre, feuillet_code, ordre_voyage, titre, biome_slug, actif)
       VALUES (?, ?, ?, 990, 'Page de route', ?, 1)`,
      [PASSEUR_PLATEAU, p, serie(p, 'passeur'), BIOMES[p][0]],
    );
  }
});

after(async () => {
  await db.execute('DELETE FROM gl_tenir_passeur_pages WHERE plateau = ?', [PASSEUR_PLATEAU]);
  await db.execute(
    "UPDATE gl_lore_feuillets SET statut = 'inactif', offert_ouverture = 0 WHERE feuillet_code LIKE ?",
    [`une-voie-${court}-%`],
  );
});

test('bornes de la semaine ISO : du lundi au lundi, d’accord avec isoWeekOf', () => {
  for (const jour of ['2026-12-28T10:00:00', '2027-01-03T23:59:59', '2027-01-04T00:00:00']) {
    const d = new Date(jour);
    const { debut, fin } = bornesSemaineIso(isoWeekOf(d));
    assert.ok(d >= debut && d < fin, jour);
    assert.equal(debut.getDay(), 1);
    assert.equal(isoWeekOf(debut), isoWeekOf(d));
    assert.notEqual(isoWeekOf(fin), isoWeekOf(d));
  }
  assert.equal(bornesSemaineIso('n’importe quoi'), null);
});

for (const plateau of [1, 2, 3, 4]) {
  test(`monde ${plateau} : la fiche donne la série du pays, puis plus rien`, async () => {
    const ctx = await createTenirGame({
      stamp: `${stamp}-${plateau}`,
      plateau,
      overrides: { pages_par_semaine: 14 },
    });
    // Une espèce liée à une page de zone : la zone se cherche, la page ne se donne pas.
    const liee = await espece(BIOMES[plateau][0]);
    await db.execute(
      "UPDATE gl_lore_feuillets SET lien_canal = 'espece', lien_ref = ? WHERE feuillet_code = ?",
      [liee, `tenir-ex-p${plateau}-1`],
    );
    const interdites = new Set(await pagesHorsFiche(db));
    for (const quoi of ['passeur', 'prologue', 'boite']) {
      assert.ok(interdites.has(serie(plateau, quoi)), quoi);
    }
    assert.ok(interdites.has(`tenir-ex-p${plateau}-1`), 'page de zone');

    const player = ctx.players[0];
    const donnees = [];
    let vides = 0;
    let code = liee;
    for (let i = 0; i < 40 && vides < 2; i += 1) {
      const page = await etudier(ctx, player, code);
      if (page) donnees.push(page);
      else vides += 1;
      code = await espece(BIOMES[plateau][0]);
    }
    assert.equal(donnees[0], serie(plateau, 1), 'la série dans l’ordre du récit');
    assert.equal(vides, 2, 'série épuisée : la fiche compte, sans page');
    assert.deepEqual(
      donnees.filter((c) => interdites.has(c)),
      [],
    );
    const canaux = await db.queryAll(
      `SELECT DISTINCT lien_canal FROM gl_lore_feuillets WHERE feuillet_code IN (${donnees.map(() => '?').join(', ')})`,
      donnees,
    );
    assert.deepEqual(
      canaux.map((r) => r.lien_canal),
      ['espece_pays'],
    );
  });
}

test('au-delà de la limite de la semaine, la fiche compte sans page ; la semaine suivante, la page', async () => {
  for (const i of [2, 3]) await pageDeSerie(serie(1, i), 1, { ordre: -2 });
  const ctx = await createTenirGame({
    stamp: `${stamp}-5`,
    overrides: { pages_par_semaine: 1 },
  });
  const [player, camarade] = [ctx.players[0], ctx.players[1]];
  assert.equal(await etudier(ctx, player, await espece('jungle_afc')), serie(1, 1));
  assert.equal(await countPagesSemaine(db, player.id, isoWeekOf()), 1);
  const refusee = await espece('jungle_afc');
  assert.equal(await etudier(ctx, player, refusee), null);
  const ack = await db.queryOne(
    'SELECT COUNT(*) AS c FROM gl_learning_acknowledgements WHERE reader_user_id = ? AND target_type = ? AND target_code = ?',
    [String(player.id), 'species', refusee],
  );
  assert.equal(Number(ack.c), 1, 'la fiche est comptée');
  // La limite est celle de l'élève : une page donnée à une autre équipe ne la touche pas.
  assert.equal(await countPagesSemaine(db, camarade.id, isoWeekOf()), 0);
  assert.equal(await etudier(ctx, camarade, await espece('jungle_afc')), serie(1, 1));
  // Huit jours plus tard : la semaine est neuve.
  await db.execute(
    `UPDATE gl_game_feuillet_states SET discovered_at = discovered_at - INTERVAL 8 DAY
      WHERE game_id = ? AND team_id = ?`,
    [ctx.game.id, player.teamId],
  );
  assert.equal(await countPagesSemaine(db, player.id, isoWeekOf()), 0);
  assert.equal(await etudier(ctx, player, await espece('jungle_afc')), serie(1, 2));
});
