'use strict';

/**
 * Chantier G&L « décisions », lot ecrans-4, étape 6 (décision I2) — la piste d'un « pas encore »
 * s'ouvre en feuille sur la tablette d'équipe et au poste du prof. Aucune route nouvelle : la
 * feuille lit `GET /api/gl/species/:code` (fiche) ou `GET /api/gl/glossary/:code` (mot). Ce test
 * tient que la **session d'une tablette d'équipe** (jeton invité, rôle `gl_observateur`) lit ces
 * deux routes, comme le compte d'un élève et le prof — et qu'elles ne servent rien d'autre que du
 * contenu (aucune bourse, aucun nom d'élève).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const { createTenirGame, ouvrirTablette } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const SP = `SPT${String(stamp).slice(-6)}`;
const GL = `GLT${String(stamp).slice(-6)}`;
let ctx;
let tablette;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: `piste-${stamp}`, plateau: 1 });
  await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'jungle_afc', 'faune', 'Fourmi de test', 'actif', NOW(), NOW())`,
    [SP],
  );
  await execute(
    `INSERT INTO gl_glossary_terms (glossary_code, terme, categorie, niveau, definition_courte, all_biomes, statut, created_at, updated_at)
     VALUES (?, 'canopée de test', 'ecosysteme', 'base', 'Le toit de la forêt.', 0, 'actif', NOW(), NOW())`,
    [GL],
  );
  tablette = await ouvrirTablette({
    gameId: ctx.game.id,
    teamId: ctx.teams[0].id,
    classId: ctx.cls?.id ?? null,
  });
});

after(async () => {
  await execute('DELETE FROM gl_species WHERE species_code = ?', [SP]);
  await execute('DELETE FROM gl_glossary_terms WHERE glossary_code = ?', [GL]);
});

test('la tablette d’équipe, le compte d’un élève et le prof lisent la fiche d’une piste', async () => {
  for (const jeton of [tablette.token, ctx.players[0].token, ctx.adminToken]) {
    const res = await request(app).get(`/api/gl/species/${SP}`).set(auth(jeton));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.species.species_code, SP);
    assert.equal(res.body.species.nom_commun, 'Fourmi de test');
    assert.ok(!/powerPoints|healthPoints|pseudo/.test(JSON.stringify(res.body)));
  }
});

test('la tablette d’équipe, le compte d’un élève et le prof lisent le mot d’une piste', async () => {
  for (const jeton of [tablette.token, ctx.players[0].token, ctx.adminToken]) {
    const res = await request(app).get(`/api/gl/glossary/${GL}`).set(auth(jeton));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.term.glossary_code, GL);
    assert.equal(res.body.term.definition_courte, 'Le toit de la forêt.');
    assert.ok(!/powerPoints|healthPoints|pseudo/.test(JSON.stringify(res.body)));
  }
});

test('sans jeton, ces routes restent fermées ; une fiche inconnue rend 404', async () => {
  const sans = await request(app).get(`/api/gl/species/${SP}`);
  assert.equal(sans.status, 401);
  const inconnue = await request(app).get('/api/gl/species/SP-INCONNUE').set(auth(tablette.token));
  assert.equal(inconnue.status, 404);
});
