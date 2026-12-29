'use strict';

/**
 * Chantier « pages », lot voies-1, étape 4 (DEC-172, DEC-176) : la page que le Passeur lit entre
 * dans les quatre carnets, et chez chaque élève, absent compris — reçue, jamais gagnée. Une page
 * déjà tenue ne recule pas. Une page `avertissement` s'affiche sans titre chez l'élève.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { upsertFeuilletState } = require('../lib/glLoreFeuillets');
const { createTenirGame, ensureFeuillet, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const PAGES = [`passeur-${stamp}-1`, `passeur-${stamp}-2`];
let ctx;
let actives = [];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const bourses = () =>
  db.queryAll('SELECT id, power_points, health_points FROM gl_players WHERE class_id = ?', [
    ctx.cls.id,
  ]);
const phase = async (body) => {
  const r = await request(app).post(api('/tenir/tour/phase')).set(auth(ctx.adminToken)).send(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};

before(async () => {
  await db.initSchema();
  // Le plateau 1 n'a, le temps de la suite, que les deux pages de route d'exemple.
  actives = (
    await db.queryAll('SELECT ordre FROM gl_tenir_passeur_pages WHERE plateau = 1 AND actif = 1')
  ).map((r) => Number(r.ordre));
  await db.execute('UPDATE gl_tenir_passeur_pages SET actif = 0 WHERE plateau = 1');
  for (const [i, code] of PAGES.entries()) {
    await ensureFeuillet(code, 1, 'savane', { modeApparition: 'carnet_route' });
    await db.execute(
      `INSERT INTO gl_tenir_passeur_pages (plateau, ordre, feuillet_code, ordre_voyage, titre, biome_slug, avertissement, actif)
       VALUES (1, ?, ?, 990, 'Page de route', 'savane', ?, 1)`,
      [120 + i, code, i === 0 ? 'titre gardé pour le prof' : null],
    );
  }
  await db.execute("UPDATE gl_lore_feuillets SET signature = '— S.' WHERE feuillet_code = ?", [
    PAGES[1],
  ]);
  ctx = await createTenirGame({ stamp });
});

after(async () => {
  await db.execute('DELETE FROM gl_tenir_passeur_pages WHERE plateau = 1 AND ordre IN (120, 121)');
  if (actives.length) {
    await db.execute(
      `UPDATE gl_tenir_passeur_pages SET actif = 1 WHERE plateau = 1 AND ordre IN (${actives.map(() => '?').join(', ')})`,
      actives,
    );
  }
});

test('la page du souffle entre dans tous les carnets, absent compris, sans rien rapporter', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  const absent = ctx.players[0];
  await db.execute(
    'INSERT INTO gl_game_round_absences (game_id, round_number, player_id) VALUES (?, 1, ?)',
    [ctx.game.id, absent.id],
  );
  const avant = await bourses();
  const { passeur } = await phase({ phase: 'souffle', dort: true });
  assert.equal(passeur.feuilletCode, PAGES[0]);
  assert.equal(passeur.titre, null);
  assert.equal(
    passeur.texte,
    'La forêt respire. Le sable chante. La neige écoute. La rivière compte.',
    'le texte de Sélène, pas son résumé',
  );
  assert.equal(passeur.signature, null);
  const etats = await db.queryAll(
    'SELECT team_id, status, discovered_source AS s FROM gl_game_feuillet_states WHERE game_id = ? AND feuillet_code = ?',
    [ctx.game.id, PAGES[0]],
  );
  assert.equal(etats.length, 4);
  for (const e of etats) assert.deepEqual([e.status, e.s], ['read', 'passeur']);
  const eleves = await db.queryAll(
    `SELECT player_id, status, acquired_via AS v FROM gl_player_feuillet_states
      WHERE feuillet_code = ? ORDER BY player_id`,
    [PAGES[0]],
  );
  assert.deepEqual(
    eleves.map((e) => Number(e.player_id)),
    ctx.players.map((p) => p.id).sort((a, b) => a - b),
  );
  for (const e of eleves) assert.deepEqual([e.status, e.v], ['read', 'passeur']);
  assert.deepEqual(await bourses(), avant);

  // Le carnet de l'absent : la page s'y lit, sans titre (elle porte un avertissement).
  const carnet = await request(app).get('/api/gl/lore/feuillets').set(auth(absent.token));
  const page = carnet.body.items.find((f) => f.feuilletCode === PAGES[0]);
  assert.equal(page.progressStatus, 'read');
  assert.equal(page.discoveredSource, 'passeur');
  assert.equal(page.titre, null);
  assert.ok(!JSON.stringify(page).includes('titre gardé pour le prof'));
  const seule = await request(app)
    .get(`/api/gl/lore/feuillets/${PAGES[0]}`)
    .set(auth(absent.token));
  assert.equal(seule.body.feuillet.titre, null);
  // Le prof, lui, la voit titrée.
  const prof = await request(app)
    .get(`/api/gl/lore/feuillets/${PAGES[0]}`)
    .set(auth(ctx.adminToken));
  assert.ok(prof.body.feuillet.titre);
});

test('au tour suivant, une équipe qui tenait déjà la page ne recule pas', async () => {
  await phase({ phase: 'clos' });
  const equipe = Number(ctx.teams[1].id);
  await upsertFeuilletState(db, {
    gameId: ctx.game.id,
    teamId: equipe,
    feuilletCode: PAGES[1],
    status: 'held',
    discoveredSource: 'lecture',
  });
  await ouvrirTourEnJeu(request, app, ctx);
  const { passeur } = await phase({ phase: 'souffle', dort: true });
  assert.equal(passeur.feuilletCode, PAGES[1]);
  assert.equal(passeur.titre, 'Page de route');
  assert.equal(passeur.signature, '— S.', 'servie avec la page (`DEC-202`)');
  const etats = await db.queryAll(
    'SELECT team_id, status, discovered_source AS s FROM gl_game_feuillet_states WHERE game_id = ? AND feuillet_code = ?',
    [ctx.game.id, PAGES[1]],
  );
  assert.equal(etats.length, 4);
  for (const e of etats) {
    assert.deepEqual(
      [e.status, e.s],
      Number(e.team_id) === equipe ? ['held', 'lecture'] : ['read', 'passeur'],
    );
  }
});
