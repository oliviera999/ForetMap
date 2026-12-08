'use strict';

/**
 * Audit du 02/12/2026, S27 (décision du prof du 01/12) — une Bourrasque ou une Progression qui
 * pose une équipe au camp vaut arrivée : « un seul dé » effacé, première arrivée notée
 * (Avant-garde), un évènement `arrivee_camp`. La case ne se joue pas (aucun `marker_effect`).
 *
 * § 13.4, point 3 (tranché par le prof le 01/12) : une Bourrasque qui vise une équipe **déjà au
 * camp** est refusée avant tout débit — 409 `SPELL_CIBLE_AU_CAMP` à l'ouverture du pot comme au
 * lancement, et l'équipe n'est pas proposée comme cible (`cibles` de `GET …/tenir/sorts`).
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();

const MESSAGE_CAMP = 'Cette équipe est déjà au camp : choisissez-en une autre. Rien n’est dépensé.';
const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
const camp = (c) => c.markers.length - 1;

async function partie(options = {}) {
  // Plateau 3 : Bourrasque (SL039, licornes) et Progression (SL002) y sont ouvertes.
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 3, ...options });
  for (const p of c.players) await setPlayerBourses(p.id, 3, 4);
  await ouvrirTourEnJeu(request, app, c);
  return c;
}

const poser = (c, i, index) =>
  db.execute(
    'UPDATE gl_teams SET position_marker_id = ?, position_x_pct = NULL, position_y_pct = NULL WHERE id = ?',
    [c.markers[index].id, c.teams[i].id],
  );

const poserUnDe = (c, i) =>
  db.execute('UPDATE gl_teams SET un_de_prochain_tour = 1, un_de_round = 1 WHERE id = ?', [
    c.teams[i].id,
  ]);

async function indexDe(c, i) {
  const t = await db.queryOne('SELECT position_marker_id AS m FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return c.markers.findIndex((m) => Number(m.id) === Number(t.m));
}

async function unDe(c, i) {
  const t = await db.queryOne('SELECT un_de_prochain_tour AS u FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return Number(t.u) === 1;
}

async function premiereArrivee(c) {
  const s = await db.queryOne(
    'SELECT premiere_arrivee_team_id AS t FROM gl_game_tenir_state WHERE game_id = ?',
    [c.game.id],
  );
  return s?.t != null ? Number(s.t) : null;
}

async function evenements(c, type, i = null) {
  const rows = await db.queryAll(
    `SELECT team_id, payload_json FROM gl_game_events
      WHERE game_id = ? AND event_type = ? ${i != null ? 'AND team_id = ?' : ''} ORDER BY id ASC`,
    i != null ? [c.game.id, type, c.teams[i].id] : [c.game.id, type],
  );
  return rows.map((r) => ({ teamId: Number(r.team_id), ...JSON.parse(r.payload_json || '{}') }));
}

async function bourses(c) {
  const rows = await db.queryAll(
    `SELECT p.id, p.power_points FROM gl_players p
       INNER JOIN gl_team_members tm ON tm.player_id = p.id
      WHERE tm.game_id = ? ORDER BY p.id ASC`,
    [c.game.id],
  );
  return rows.map((r) => `${r.id}:${r.power_points}`);
}

const ouvrirPot = (c, i, spellCode, effectParams, jeton = membres(c, i)[0].token) =>
  request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(jeton))
    .send({ spellCode, teamId: c.teams[i].id, ...(effectParams ? { effectParams } : {}) });

const lancer = (c, i, draftId, jeton = membres(c, i)[0].token) =>
  request(app)
    .post(api(c, `/spell-casts/drafts/${draftId}/launch`))
    .set(auth(jeton));

async function sort(c, i, spellCode, effectParams) {
  const d = await ouvrirPot(c, i, spellCode, effectParams);
  if (d.status !== 201) return d;
  return lancer(c, i, d.body.draft.id);
}

const bourrasque = (c, lanceur, cible) =>
  sort(c, lanceur, 'SL039', { targetTeamId: c.teams[cible].id });

async function sortServi(c, i, code, jeton = membres(c, i)[0].token) {
  const res = await request(app)
    .get(api(c, `/tenir/sorts?teamId=${c.teams[i].id}`))
    .set(auth(jeton));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.moments.flatMap((m) => m.sorts).find((s) => s.code === code) || null;
}

/** L'équipe `i` vient de jeter (le jet s'applique : Relance éteinte), puis est posée à `index`. */
async function apresLeJet(c, i, index) {
  const jet = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[i].id, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  await poser(c, i, index);
}

before(async () => {
  await db.initSchema();
});

test('S27 : Bourrasque qui pose une équipe au camp → arrivée (dé effacé, Avant-garde, un seul `arrivee_camp`)', async () => {
  const c = await partie();
  await poser(c, 0, camp(c) - 3);
  await poserUnDe(c, 0);
  const effetsAvant = (await evenements(c, 'marker_effect', 0)).length;

  const b = await bourrasque(c, 3, 0);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(await indexDe(c, 0), camp(c), 'Gnomes A au camp');
  assert.equal(await unDe(c, 0), false, '« un seul dé » effacé');
  assert.equal(await premiereArrivee(c), Number(c.teams[0].id), 'première arrivée notée');
  const arrivees = await evenements(c, 'arrivee_camp', 0);
  assert.equal(arrivees.length, 1, JSON.stringify(arrivees));
  assert.equal(arrivees[0].premiere, true);
  assert.equal(
    (await evenements(c, 'marker_effect', 0)).length,
    effetsAvant,
    'la case ne se joue pas',
  );

  const honneurs = await request(app).get(api(c, '/tenir/honneurs')).set(auth(c.adminToken));
  assert.equal(honneurs.status, 200, JSON.stringify(honneurs.body));
  const avantGarde = honneurs.body.apercu.honneurs.find((h) => h.honneur === 'eclaireurs');
  assert.ok(avantGarde, JSON.stringify(honneurs.body.apercu));
  assert.equal(Number(avantGarde.teamId), Number(c.teams[0].id));

  // Deuxième équipe posée au camp par un sort : arrivée, mais pas la première.
  await poser(c, 1, camp(c) - 3);
  const b2 = await bourrasque(c, 2, 1);
  assert.equal(b2.status, 200, JSON.stringify(b2.body));
  const secondes = await evenements(c, 'arrivee_camp', 1);
  assert.equal(secondes.length, 1, JSON.stringify(secondes));
  assert.equal(secondes[0].premiere, false);
  assert.equal(await premiereArrivee(c), Number(c.teams[0].id), 'l’Avant-garde ne change pas');
});

test('S27 : Bourrasque qui s’arrête avant le camp → aucune arrivée (témoin)', async () => {
  const c = await partie();
  await poser(c, 0, camp(c) - 5);
  await poserUnDe(c, 0);
  const b = await bourrasque(c, 3, 0);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(await indexDe(c, 0), camp(c) - 2);
  assert.equal(await unDe(c, 0), true, '« un seul dé » reste');
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
  assert.equal(await premiereArrivee(c), null);
});

test('§ 13.4, point 3 : Bourrasque sur une équipe déjà au camp → 409 avant tout débit, non proposée', async () => {
  const c = await partie();
  await poser(c, 0, camp(c));
  await poser(c, 1, 2);

  // L'équipe au camp n'est pas dans le choix de cible ; les autres, si.
  const servi = await sortServi(c, 3, 'SL039');
  assert.ok(servi, 'la Bourrasque reste proposée : une équipe hors du camp peut être visée');
  assert.deepEqual(
    [...servi.cibles].sort((a, b) => a - b),
    [c.teams[1].id, c.teams[2].id].map(Number).sort((a, b) => a - b),
  );

  const avant = await bourses(c);
  for (const jeton of [membres(c, 3)[0].token, c.adminToken]) {
    const refus = await ouvrirPot(c, 3, 'SL039', { targetTeamId: c.teams[0].id }, jeton);
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_CIBLE_AU_CAMP');
    assert.equal(refus.body.error, MESSAGE_CAMP);
  }
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const pots = await db.queryOne(
    "SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ? AND spell_code = 'SL039'",
    [c.game.id],
  );
  assert.equal(Number(pots.n), 0, 'aucun pot ouvert');
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0, 'aucune seconde arrivée');
  assert.equal(await indexDe(c, 0), camp(c));
});

test('§ 13.4, point 3 : la cible arrive au camp après le pot → lancement 409, rien n’est débité', async () => {
  const c = await partie();
  await poser(c, 0, 4);
  const pot = await ouvrirPot(c, 3, 'SL039', { targetTeamId: c.teams[0].id });
  assert.equal(pot.status, 201, JSON.stringify(pot.body));

  await poser(c, 0, camp(c));
  const avant = await bourses(c);
  const refus = await lancer(c, 3, pot.body.draft.id);
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_CIBLE_AU_CAMP');
  assert.equal(refus.body.error, MESSAGE_CAMP);
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const statut = await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    pot.body.draft.id,
  ]);
  assert.equal(statut.status, 'collecting');
  assert.equal((await evenements(c, 'arrivee_camp')).length, 0);
});

test('§ 13.4, point 3 : toutes les autres équipes au camp → la Bourrasque n’est pas proposée', async () => {
  const c = await partie();
  for (const i of [0, 1, 2]) await poser(c, i, camp(c));
  await poser(c, 3, 2);
  assert.equal(await sortServi(c, 3, 'SL039'), null);
});

test('S27 : Progression +1 vers le camp, case non jouée → dé effacé, une arrivée', async () => {
  const c = await partie();
  await apresLeJet(c, 0, camp(c) - 1);
  await poserUnDe(c, 0);
  const effetsAvant = (await evenements(c, 'marker_effect', 0)).length;
  const p = await sort(c, 0, 'SL002', { delta: 1 });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(await indexDe(c, 0), camp(c));
  assert.equal(await unDe(c, 0), false, '« un seul dé » effacé');
  const arrivees = await evenements(c, 'arrivee_camp', 0);
  assert.equal(arrivees.length, 1, JSON.stringify(arrivees));
  assert.equal(arrivees[0].premiere, true);
  assert.equal(await premiereArrivee(c), Number(c.teams[0].id));
  assert.equal((await evenements(c, 'marker_effect', 0)).length, effetsAvant);
});

test('S27 : Progression vers le camp, case jouée (réglage vrai) → exactement une arrivée', async () => {
  // Réglage global (il n'est pas surchargeable par partie) : remis à faux en sortant, pour ne
  // pas fuir dans les suites suivantes de la base de test partagée.
  const cle = 'gameplay.tenir_progression_applique_case';
  try {
    const c = await partie({ settings: { [cle]: true } });
    await apresLeJet(c, 0, camp(c) - 1);
    await poserUnDe(c, 0);
    const p = await sort(c, 0, 'SL002', { delta: 1 });
    assert.equal(p.status, 200, JSON.stringify(p.body));
    assert.equal(await indexDe(c, 0), camp(c));
    assert.equal(await unDe(c, 0), false);
    const arrivees = await evenements(c, 'arrivee_camp', 0);
    assert.equal(arrivees.length, 1, JSON.stringify(arrivees));
    assert.equal(arrivees[0].premiere, true);
  } finally {
    await setGlSetting(cle, false);
  }
});

// Audit du 03/12/2026, S32 (lot B) : les cibles d'une Bourrasque sont servies même quand elle
// n'est pas lançable (`ciblesParSort`, à la racine de la réponse) ; un sort qui vise une autre
// équipe ne s'ouvre ni ne se lance sans elle — 400 `SPELL_PARAM_CIBLE`, rien n'est dépensé.
const MESSAGE_CIBLE = 'Choisissez l’équipe visée. Rien n’est dépensé.';

async function sortsDe(c, i, jeton = membres(c, i)[0].token) {
  const res = await request(app)
    .get(api(c, `/tenir/sorts?teamId=${c.teams[i].id}`))
    .set(auth(jeton));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

test('S32 : Bourrasque impayable → non servie dans `moments`, cibles servies dans `ciblesParSort`', async () => {
  const c = await partie();
  await poser(c, 0, camp(c));
  await poser(c, 1, 2);
  for (const p of membres(c, 3)) await setPlayerBourses(p.id, 3, 0);
  await db.execute('UPDATE gl_game_team_reserves SET reserve_power = 0 WHERE game_id = ?', [
    c.game.id,
  ]);

  const data = await sortsDe(c, 3);
  const servi = data.moments.flatMap((m) => m.sorts).find((s) => s.code === 'SL039');
  assert.equal(servi, undefined, 'impayable : la Bourrasque n’est pas proposée');
  assert.ok(data.ciblesParSort && Array.isArray(data.ciblesParSort.SL039), JSON.stringify(data));
  assert.deepEqual(
    [...data.ciblesParSort.SL039].sort((a, b) => a - b),
    [c.teams[1].id, c.teams[2].id].map(Number).sort((a, b) => a - b),
    'les équipes hors du camp, sans la lanceuse',
  );
});

test('S32 : pot de Bourrasque sans cible (ou sur sa propre équipe) → 400 avant tout pot, rien n’est débité', async () => {
  const c = await partie();
  await poser(c, 0, 4);
  const avant = await bourses(c);
  for (const jeton of [membres(c, 3)[0].token, c.adminToken]) {
    for (const params of [null, {}, { targetTeamId: c.teams[3].id }]) {
      const refus = await ouvrirPot(c, 3, 'SL039', params, jeton);
      assert.equal(refus.status, 400, JSON.stringify(refus.body));
      assert.equal(refus.body.code, 'SPELL_PARAM_CIBLE');
      assert.equal(refus.body.error, MESSAGE_CIBLE);
    }
  }
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const pots = await db.queryOne(
    "SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ? AND spell_code = 'SL039'",
    [c.game.id],
  );
  assert.equal(Number(pots.n), 0, 'aucun pot ouvert');
});

test('S32 : pot ancien sans cible → lancement 400 au texte clair, rien n’est débité, pot gardé', async () => {
  const c = await partie();
  await poser(c, 0, 4);
  const pot = await ouvrirPot(c, 3, 'SL039', { targetTeamId: c.teams[0].id });
  assert.equal(pot.status, 201, JSON.stringify(pot.body));
  // Un pot ouvert avant la correction n'a pas de cible.
  await db.execute('UPDATE gl_spell_cast_drafts SET effect_params_json = NULL WHERE id = ?', [
    pot.body.draft.id,
  ]);
  const avant = await bourses(c);
  const refus = await lancer(c, 3, pot.body.draft.id);
  assert.equal(refus.status, 400, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_PARAM_CIBLE');
  assert.equal(refus.body.error, MESSAGE_CIBLE);
  assert.deepEqual(await bourses(c), avant, 'rien n’est débité');
  const statut = await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    pot.body.draft.id,
  ]);
  assert.equal(statut.status, 'collecting');
});
