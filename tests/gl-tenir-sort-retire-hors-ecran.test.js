'use strict';

/**
 * « Tenir à deux » — un sort sorti du grimoire n'est servi à aucun écran (règles § 10, M6 et
 * M17 ; rapport `textes-1` du chantier « interface joueurs »).
 *
 * Le rapport `textes-1` relevait le texte de la Lumière (`SL050`, `propose`) : une note de règle
 * (« réglage lumiere_palier », « la classe choisit »), identifiants internes compris. La
 * migration 333 avait rattaché la Lumière à tous les chapitres des plateaux 1 à 4 ; la
 * synchronisation de `sorts.json` la passe `propose` et ne réécrit les rattachements que d'un
 * chapitre par plateau. Un sort `propose` encore rattaché à un chapitre était servi par l'état
 * de la partie au catalogue de l'élève et au choix d'un sort, alors qu'il n'est pas lançable :
 * il ne se montre plus. En prod, le 09/12, la Lumière n'est plus rattachée à aucun chapitre,
 * mais 24 autres sorts `propose` le sont encore à deux chapitres du jeu classique. Fixtures
 * anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, attachTenirSpells, ouvrirTablette } = require('./helpers/glTenirFixtures');

let ctx;
let statutAvant;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: `sortretire-${Date.now()}` });
  await attachTenirSpells(ctx.chapter.id, 1);
  const avant = await db.queryOne('SELECT statut FROM gl_spells WHERE spell_code = ? LIMIT 1', [
    'SL050',
  ]);
  statutAvant = avant?.statut || null;
  // La Lumière `propose`, encore rattachée au chapitre (comme la migration 333 l'a laissée).
  await db.execute("UPDATE gl_spells SET statut = 'propose' WHERE spell_code = 'SL050'");
  await db.execute(
    'INSERT IGNORE INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, 990)',
    [ctx.chapter.id, 'SL050'],
  );
});

after(async () => {
  await db.execute('DELETE FROM gl_chapter_spells WHERE chapter_id = ? AND spell_code = ?', [
    ctx.chapter.id,
    'SL050',
  ]);
  if (statutAvant) {
    await db.execute('UPDATE gl_spells SET statut = ? WHERE spell_code = ?', [
      statutAvant,
      'SL050',
    ]);
  }
});

const IDENTIFIANT_INTERNE = /lumiere_palier|\breglage\b|réglage|\bSL\d{3}\b/i;

function verifierGrimoire(body, qui) {
  const sorts = body?.game?.chapter_spells;
  assert.ok(Array.isArray(sorts) && sorts.length > 0, `${qui} : le grimoire est servi`);
  const codes = sorts.map((s) => s.spell_code);
  assert.ok(!codes.includes('SL050'), `${qui} : la Lumière n'est plus servie (${codes.join(' ')})`);
  for (const s of sorts) {
    assert.equal(s.statut, 'officiel', `${qui} : ${s.spell_code} n'est pas lançable`);
    assert.ok(s.tenir_v2, `${qui} : ${s.spell_code} est un sort de « Tenir à deux »`);
    assert.ok(
      !IDENTIFIANT_INTERNE.test(String(s.effet_court || '')),
      `${qui} : ${s.nom} montre un identifiant interne`,
    );
  }
}

test('Lumière (SL050, propose) : absente du grimoire servi à l’élève, à la tablette et au prof', async () => {
  const eleve = await request(app)
    .get(`/api/gl/games/${ctx.game.id}`)
    .set(auth(ctx.players[0].token));
  assert.equal(eleve.status, 200, JSON.stringify(eleve.body));
  verifierGrimoire(eleve.body, 'élève');

  const tablette = await ouvrirTablette({
    gameId: ctx.game.id,
    teamId: ctx.teams[0].id,
    classId: ctx.cls.id,
  });
  const vueTablette = await request(app)
    .get(`/api/gl/games/${ctx.game.id}`)
    .set(auth(tablette.token));
  assert.equal(vueTablette.status, 200, JSON.stringify(vueTablette.body));
  verifierGrimoire(vueTablette.body, 'tablette');

  const prof = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(ctx.adminToken));
  assert.equal(prof.status, 200, JSON.stringify(prof.body));
  verifierGrimoire(prof.body, 'prof');
});
