'use strict';

/**
 * « Tenir à deux » — un sort « à honorer » lancé en veillée vaut toute la séance suivante (audit
 * du 1er décembre 2026, S4, décision B). À l'ouverture du tour N + 1, seuls les sorts lancés
 * avant la clôture du tour N sont rendus ; un sort lancé après (la veillée) garde sa ligne et sa
 * demande dans la file du prof pendant le tour N + 1, et il est rendu à l'ouverture du tour
 * N + 2 s'il n'a pas été honoré. Garde-fou 11 tenu : rien n'attend plus d'une séance.
 *
 * Sort éprouvé : « Question » (SL004, fenêtre `activite`, honoré par le prof). Les horodatages
 * sont à la seconde : le test recule la clôture d'une minute pour lever toute ambiguïté.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  readPlayerBourses,
} = require('./helpers/glTenirFixtures');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const membres = (i) => ctx.players.filter((p) => Number(p.teamId) === Number(ctx.teams[i].id));
const phase = (body) =>
  request(app).post(api('/tenir/tour/phase')).set(auth(ctx.adminToken)).send(body);

async function lancer(i) {
  const d = await request(app)
    .post(api('/spell-casts/drafts'))
    .set(auth(membres(i)[0].token))
    .send({ spellCode: 'SL004', teamId: ctx.teams[i].id });
  assert.equal(d.status, 201, JSON.stringify(d.body));
  const l = await request(app)
    .post(api(`/spell-casts/drafts/${d.body.draft.id}/launch`))
    .set(auth(membres(i)[0].token));
  assert.equal(l.status, 200, JSON.stringify(l.body));
  return Number(d.body.draft.id);
}

const statut = async (draftId) =>
  (await queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [draftId])).status;
const demande = async (draftId) =>
  (
    await queryOne(
      "SELECT statut FROM gl_game_demandes WHERE game_id = ? AND kind = 'sort_a_appliquer' AND ref_id = ?",
      [ctx.game.id, String(draftId)],
    )
  )?.statut;

/**
 * Clôt le tour courant ; `reculer` recule sa clôture d'une minute, pour qu'un lancement qui suit
 * tombe sans ambiguïté après elle (horodatages à la seconde).
 */
async function clore({ reculer = false } = {}) {
  assert.equal((await phase({ phase: 'souffle', dort: true })).status, 200);
  assert.equal((await phase({ phase: 'clos' })).status, 200);
  if (!reculer) return;
  await execute(
    `UPDATE gl_game_rounds SET ended_at = ended_at - INTERVAL 1 MINUTE
      WHERE game_id = ? AND round_number = (SELECT current_round_number FROM gl_games WHERE id = ?)`,
    [ctx.game.id, ctx.game.id],
  );
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  for (const p of ctx.players) await setPlayerBourses(p.id, 5, 5);
});

test('lancé pendant le tour N → rendu à N + 1 ; lancé en veillée → gardé à N + 1, rendu à N + 2', async () => {
  await ouvrirTourEnJeu(request, app, ctx);
  // Tour 1 : Gnomes A lance « Question » pendant le jeu (avant la clôture).
  const pendant = await lancer(0);
  await execute(
    'UPDATE gl_spell_cast_drafts SET cast_at = NOW() - INTERVAL 2 MINUTE WHERE id = ?',
    [pendant],
  );
  await clore({ reculer: true });
  // Veillée (tour 1 clos) : Licornes B lance « Question ».
  const avant = [];
  for (const p of membres(3)) avant.push(await readPlayerBourses(p.id));
  const veillee = await lancer(3);
  assert.equal(await statut(veillee), 'cast');
  assert.equal(await demande(veillee), 'en_attente');

  // Ouverture du tour 2 : celui du tour 1 est rendu ; celui de la veillée vaut la séance.
  await ouvrirTourEnJeu(request, app, ctx);
  assert.equal(await statut(pendant), 'rembourse', 'lancé pendant le tour 1 : rendu');
  assert.equal(await statut(veillee), 'cast', 'lancé en veillée : gardé pour la séance 2');
  assert.equal(await demande(veillee), 'en_attente', 'sa demande reste dans la file du prof');
  const file = await request(app).get(api('/tenir/demandes')).set(auth(ctx.adminToken));
  assert.equal(file.status, 200);
  assert.ok(
    file.body.demandes.some((d) => d.kind === 'sort_a_appliquer' && d.refId === String(veillee)),
    JSON.stringify(file.body.demandes),
  );

  // Ouverture du tour 3 : non honoré pendant la séance 2, il est rendu.
  await clore();
  await ouvrirTourEnJeu(request, app, ctx);
  assert.equal(await statut(veillee), 'rembourse');
  assert.equal(await demande(veillee), 'annulee');
  const apres = [];
  for (const p of membres(3)) apres.push(await readPlayerBourses(p.id));
  assert.deepEqual(apres, avant, 'remboursement exact');
});
