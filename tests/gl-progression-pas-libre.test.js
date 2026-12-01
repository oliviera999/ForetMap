'use strict';

/**
 * Progression : autant de cases que l'équipe en paie (décision du 29/11/2026, `DEC-100`).
 * L'équipe avance ou recule du nombre de cases qu'elle choisit, à 2 gemmes la case ; le coût
 * (`cout_par_case × |delta|`) est calculé par le serveur au moment de débiter, partagé entre
 * les membres comme tout sort. Plafond par lancement dans l'effet (`max_cases`, 6 par défaut,
 * 0 = sans plafond). On ne paie jamais une case non parcourue : au-delà du camp ou avant le
 * départ, 409 `NO_PATH`, rien n'est débité. Limite (1 par tour et par équipe), fenêtre (juste
 * après le jet) et case d'arrivée (non appliquée par défaut) inchangées. Catalogue réel,
 * fixtures anonymes (chemin d'exemple : 12 cases, départ 0, camp 11).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const effets = require('../lib/glSpellEffects');
const { resolveRequired } = require('../lib/glSpellCast');
const { presentJournalEvent } = require('../lib/glJournalPresent');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');
const { createTenirGame, ouvrirTourEnJeu, setPlayerBourses } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();
const PAS_LIBRE = {
  type: 'move_delta',
  pas_libre: true,
  cout_par_case: 2,
  max_cases: 6,
  appliquer_case: false,
};

const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
async function indexDe(c, i) {
  const t = await db.queryOne('SELECT position_marker_id FROM gl_teams WHERE id = ?', [
    c.teams[i].id,
  ]);
  return c.markers.findIndex((m) => Number(m.id) === Number(t.position_marker_id));
}
const poser = (c, i, index) =>
  db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    c.markers[index].id,
    c.teams[i].id,
  ]);
async function gemmes(c, i) {
  const rows = await db.queryAll(
    `SELECT p.id, p.power_points FROM gl_players p
       INNER JOIN gl_team_members tm ON tm.player_id = p.id
      WHERE tm.game_id = ? AND tm.team_id = ? ORDER BY p.id ASC`,
    [c.game.id, c.teams[i].id],
  );
  return rows.map((r) => Number(r.power_points));
}
const somme = (xs) => xs.reduce((a, b) => a + b, 0);

/** Une partie dont l'équipe `i` vient de jeter, posée à `index`, chaque membre avec `bourse`. */
async function apresLeJet(i, { index = 4, bourse = 3 } = {}) {
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 1 });
  await ouvrirTourEnJeu(request, app, c);
  const jet = await request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[i].id, faces: [1, 1] });
  assert.equal(jet.status, 201, JSON.stringify(jet.body));
  assert.notEqual(jet.body.arrival?.enSuspens, true, 'Relance éteint : le jet s’applique');
  await poser(c, i, index);
  for (const m of membres(c, i)) await setPlayerBourses(m.id, 3, bourse);
  return c;
}
const brouillon = (c, i, effectParams, jeton = membres(c, i)[0].token) =>
  request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(jeton))
    .send({ spellCode: 'SL002', teamId: c.teams[i].id, ...(effectParams ? { effectParams } : {}) });
const lancer = (c, i, draftId, jeton = membres(c, i)[0].token) =>
  request(app)
    .post(api(c, `/spell-casts/drafts/${draftId}/launch`))
    .set(auth(jeton));
async function progression(c, i, delta) {
  const d = await brouillon(c, i, { delta });
  if (d.status !== 201) return d;
  return lancer(c, i, d.body.draft.id);
}
const sortServi = async (c, i) =>
  (
    await request(app)
      .get(api(c, `/tenir/sorts?teamId=${c.teams[i].id}`))
      .set(auth(c.adminToken))
  ).body.moments
    .flatMap((m) => m.sorts)
    .find((s) => s.code === 'SL002') || null;
const brouillons = async (c) =>
  Number(
    (
      await db.queryOne(
        "SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ? AND spell_code = 'SL002'",
        [c.game.id],
      )
    ).n,
  );

before(async () => {
  await db.initSchema();
});

test('schéma de l’effet : les deux formes de `move_delta` valident ; `pas_libre` exige son prix', () => {
  const v = effets.validateSpellEffect;
  assert.equal(v({ type: 'move_delta', choix: [-1, 1], appliquer_case: false }), null);
  assert.equal(v(PAS_LIBRE), null);
  assert.equal(
    v({ type: 'move_delta', pas_libre: true, cout_par_case: 1 }),
    null,
    'plafond absent',
  );
  assert.equal(v({ ...PAS_LIBRE, max_cases: 0 }), null, '0 = sans plafond');
  assert.equal(v({ ...PAS_LIBRE, max_cases: 20 }), null);
  assert.match(v({ type: 'move_delta', pas_libre: true }), /cout_par_case/);
  assert.match(v({ ...PAS_LIBRE, cout_par_case: 0 }), /cout_par_case/);
  assert.match(v({ ...PAS_LIBRE, cout_par_case: 1.5 }), /cout_par_case/);
  assert.match(v({ ...PAS_LIBRE, max_cases: 21 }), /max_cases/);
  assert.match(v({ ...PAS_LIBRE, max_cases: -1 }), /max_cases/);
  assert.match(v({ type: 'move_delta' }), /choix/);
  // La table de repli et le catalogue portent la nouvelle forme.
  assert.deepEqual(effets.TENIR_SPELL_EFFECTS.SL002, PAS_LIBRE);
  const sl002 = require('../data/gl/tenir/sorts.json').sorts.find((s) => s.code === 'SL002');
  assert.deepEqual(sl002.effet_auto_json, PAS_LIBRE);
  assert.equal(sl002.cout, 2);
  // Part publique : ce que l'écran reçoit, rien de plus.
  assert.deepEqual(effets.effetPublic(PAS_LIBRE), {
    type: 'move_delta',
    pas_libre: true,
    cout_par_case: 2,
    max_cases: 6,
  });
  assert.deepEqual(effets.effetPublic({ type: 'move_delta', choix: [-1, 1] }), {
    type: 'move_delta',
    choix: [-1, 1],
  });
  assert.equal(effets.pasLibre({ type: 'move_delta', choix: [1] }), null);
  assert.deepEqual(effets.pasLibre({ type: 'move_delta', pas_libre: true, cout_par_case: 3 }), {
    coutParCase: 3,
    maxCases: 6,
  });
});

test('bornes et coût (pur) : le chemin, le plafond et ce que l’équipe peut payer', () => {
  const b = (index, gemmes, effect = PAS_LIBRE) =>
    effets.bornesPasLibre({ effect, index, longueur: 12, gemmes });
  assert.deepEqual(b(4, 99), { coutParCase: 2, maxCases: 6, deltaMin: -4, deltaMax: 6 });
  assert.deepEqual(b(9, 99), { coutParCase: 2, maxCases: 6, deltaMin: -6, deltaMax: 2 });
  assert.deepEqual(b(4, 5), { coutParCase: 2, maxCases: 6, deltaMin: -2, deltaMax: 2 });
  assert.deepEqual(b(4, 1), { coutParCase: 2, maxCases: 6, deltaMin: 0, deltaMax: 0 });
  assert.deepEqual(b(0, 99), { coutParCase: 2, maxCases: 6, deltaMin: 0, deltaMax: 6 });
  assert.deepEqual(b(11, 99), { coutParCase: 2, maxCases: 6, deltaMin: -6, deltaMax: 0 });
  assert.deepEqual(b(1, 99, { ...PAS_LIBRE, max_cases: 0 }), {
    coutParCase: 2,
    maxCases: 0,
    deltaMin: -1,
    deltaMax: 10,
  });
  assert.equal(effets.bornesPasLibre({ effect: { type: 'move_delta', choix: [1] } }), null);
  // Le coût : calculé par le serveur, à partir du nombre de cases demandé.
  const sort = { tenirV2: true, spellCode: 'SL002', cout: 2, ressource: 'gemmes' };
  assert.deepEqual(resolveRequired(sort, { delta: 3 }), { gems: 6, hearts: 0 });
  assert.deepEqual(resolveRequired(sort, { delta: -2 }), { gems: 4, hearts: 0 });
  for (const delta of [0, 1.5, 'x', null, undefined, 7, -7]) {
    assert.throws(() => resolveRequired(sort, { delta }), /SPELL_PARAM_DELTA/, String(delta));
  }
  // Un sort à coût fixe ne regarde pas les paramètres.
  assert.deepEqual(resolveRequired({ tenirV2: true, cout: 3, ressource: 'gemmes' }, { delta: 5 }), {
    gems: 3,
    hearts: 0,
  });
});

test('+3 cases : 6 gemmes, partagées entre les membres ; la case d’arrivée ne joue pas', async () => {
  const c = await apresLeJet(0);
  const avant = await gemmes(c, 0);
  assert.deepEqual(avant, [3, 3, 3]);
  // Ce que l'écran reçoit : le prix à la case et les bornes (chemin, plafond, bourses).
  const servi = await sortServi(c, 0);
  assert.equal(servi.cout, 2);
  assert.equal(servi.coutParCase, 2);
  assert.deepEqual([servi.deltaMin, servi.deltaMax], [-4, 4], 'neuf gemmes : quatre cases au plus');
  assert.deepEqual(servi.effetPublic, {
    type: 'move_delta',
    pas_libre: true,
    cout_par_case: 2,
    max_cases: 6,
  });
  const d = await brouillon(c, 0, { delta: 3 });
  assert.equal(d.status, 201, JSON.stringify(d.body));
  assert.deepEqual(d.body.draft.required, { gems: 6, hearts: 0 });
  assert.equal(d.body.draft.ready, true);
  assert.deepEqual(
    d.body.draft.suggestedContributions.map((s) => s.gems),
    [2, 2, 2],
  );
  const res = await lancer(c, 0, d.body.draft.id);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await indexOfTeam(c, 0), 7, 'de la case 4 à la case 7 (une Trame)');
  // La Trame d'arrivée ne donne rien : seule la dépense a bougé les bourses.
  assert.deepEqual(await gemmes(c, 0), [1, 1, 1]);
  assert.equal(res.body.effectResult.delta, 3);
  assert.equal(res.body.effectResult.arrival, undefined, 'case non appliquée');
  const evt = await db.queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND team_id = ? AND event_type = 'spell_effect' ORDER BY id DESC LIMIT 1",
    [c.game.id, c.teams[0].id],
  );
  assert.equal(JSON.parse(evt.payload_json).delta, 3);
  const debit = await db.queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'spell_cast' ORDER BY id DESC LIMIT 1",
    [c.game.id],
  );
  assert.deepEqual(JSON.parse(debit.payload_json).cost, { gems: 6, hearts: 0 });

  // Limite et fenêtre inchangées (1 par tour et par équipe, juste après le jet) : un second
  // lancement dans le tour est refusé — par la fenêtre, refermée par le premier, puis par la
  // limite si la fenêtre se rouvrait.
  const second = await brouillon(c, 0, { delta: 1 });
  assert.equal(second.status, 409, JSON.stringify(second.body));
  assert.ok(['SPELL_FENETRE', 'SPELL_LIMITE'].includes(second.body.code), second.body.code);
  const sl002 = require('../data/gl/tenir/sorts.json').sorts.find((x) => x.code === 'SL002');
  assert.deepEqual(sl002.limite, { par: 'tour', n: 1, portee: 'equipe' });
  assert.equal(sl002.fenetre, 'apres_jet');
  assert.equal(sl002.execution, 'auto');
  // La fenêtre rouverte (l'équipe « vient de jeter » à nouveau), c'est la limite qui refuse.
  await db.execute(
    'UPDATE gl_game_rounds SET dernier_jet_json = ? WHERE game_id = ? AND round_number = 1',
    [
      JSON.stringify({
        [c.teams[0].id]: {
          teamId: Number(c.teams[0].id),
          beneficiaryTeamId: Number(c.teams[0].id),
        },
      }),
      c.game.id,
    ],
  );
  const troisieme = await brouillon(c, 0, { delta: 1 });
  assert.equal(troisieme.status, 409, JSON.stringify(troisieme.body));
  if (troisieme.body.code !== 'SPELL_FENETRE') assert.equal(troisieme.body.code, 'SPELL_LIMITE');
  assert.deepEqual(await gemmes(c, 0), [1, 1, 1]);
});

async function indexOfTeam(c, i) {
  return indexDe(c, i);
}

test('−2 cases : 4 gemmes ; changer d’avis avant de lancer réaligne le pot', async () => {
  const c = await apresLeJet(2);
  assert.deepEqual(await gemmes(c, 2), [3, 3]);
  const premier = await brouillon(c, 2, { delta: 1 });
  assert.deepEqual(premier.body.draft.required, { gems: 2, hearts: 0 });
  const d = await brouillon(c, 2, { delta: -2 });
  assert.equal(d.status, 201, JSON.stringify(d.body));
  assert.equal(d.body.draft.id, premier.body.draft.id, 'le même pot, repris');
  assert.deepEqual(d.body.draft.required, { gems: 4, hearts: 0 });
  assert.equal(d.body.draft.ready, true);
  const res = await lancer(c, 2, d.body.draft.id);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await indexDe(c, 2), 2);
  assert.deepEqual(await gemmes(c, 2), [1, 1]);
  assert.equal(res.body.effectResult.delta, -2);
});

test('`delta` nul, non entier, absent ou au-dessus du plafond : 400, rien n’est préparé', async () => {
  const c = await apresLeJet(0, { index: 4, bourse: 8 });
  for (const params of [{ delta: 0 }, { delta: 1.5 }, { delta: 'trois' }, {}, null, { delta: 7 }]) {
    const r = await brouillon(c, 0, params);
    assert.equal(r.status, 400, `${JSON.stringify(params)} : ${JSON.stringify(r.body)}`);
    assert.equal(r.body.code, 'SPELL_PARAM_DELTA');
    assert.equal(findForbiddenString(r.body.error), null);
  }
  assert.match((await brouillon(c, 0, { delta: -7 })).body.error, /6/, 'le refus dit le plafond');
  assert.equal(await brouillons(c), 0);
  assert.deepEqual(await gemmes(c, 0), [8, 8, 8]);
  assert.equal(await indexDe(c, 0), 4);
});

test('au-delà du camp ou avant le départ : 409 NO_PATH, bourses intactes', async () => {
  const c = await apresLeJet(0, { index: 9, bourse: 8 });
  const loin = await brouillon(c, 0, { delta: 3 });
  assert.equal(loin.status, 409, JSON.stringify(loin.body));
  assert.equal(loin.body.code, 'NO_PATH');
  assert.equal(loin.body.error, 'Le chemin s’arrête avant.');
  await poser(c, 0, 1);
  const arriere = await brouillon(c, 0, { delta: -2 });
  assert.equal(arriere.status, 409, JSON.stringify(arriere.body));
  assert.equal(arriere.body.code, 'NO_PATH');
  assert.equal(await brouillons(c), 0);
  // Jusqu'au départ, et jusqu'au camp : permis.
  assert.deepEqual([(await sortServi(c, 0)).deltaMin, (await sortServi(c, 0)).deltaMax], [-1, 6]);
  // Le pion a bougé entre le pot et le lancement : le chemin est rejoué, rien n'est débité.
  await poser(c, 0, 4);
  const d = await brouillon(c, 0, { delta: 5 });
  assert.equal(d.status, 201, JSON.stringify(d.body));
  await poser(c, 0, 10);
  const tard = await lancer(c, 0, d.body.draft.id);
  assert.equal(tard.status, 409, JSON.stringify(tard.body));
  assert.equal(tard.body.code, 'NO_PATH');
  assert.deepEqual(await gemmes(c, 0), [8, 8, 8]);
  assert.equal(await indexDe(c, 0), 10);
});

test('bourse trop courte : refus, bourses intactes ; le sort n’est proposé que si une case est payable', async () => {
  const c = await apresLeJet(0, { index: 4, bourse: 1 });
  assert.deepEqual(await gemmes(c, 0), [1, 1, 1]);
  const servi = await sortServi(c, 0);
  assert.deepEqual([servi.deltaMin, servi.deltaMax], [-1, 1], 'trois gemmes : une case');
  const trop = await brouillon(c, 0, { delta: 2 });
  assert.equal(trop.status, 409, JSON.stringify(trop.body));
  assert.equal(trop.body.code, 'SPELL_GEMMES_CASES');
  assert.equal(trop.body.error, 'Pas assez de gemmes pour 2 cases.');
  assert.equal(await brouillons(c), 0);
  assert.deepEqual(await gemmes(c, 0), [1, 1, 1]);
  // Pas même une case : le sort n'est plus proposé (absent, pas grisé).
  for (const m of membres(c, 0)) await setPlayerBourses(m.id, 3, 0);
  await setPlayerBourses(membres(c, 0)[0].id, 3, 1);
  assert.equal(await sortServi(c, 0), null);
  const rien = await brouillon(c, 0, { delta: 1 });
  assert.equal(rien.body.code, 'SPELL_GEMMES_CASES');
  assert.equal(rien.body.error, 'Pas assez de gemmes pour 1 case.');
});

test('plafond à 0 : seules la bourse et le chemin bornent', async () => {
  const sans = JSON.stringify({ ...PAS_LIBRE, max_cases: 0 });
  const avant = await db.queryOne(
    "SELECT effet_auto_json FROM gl_spells WHERE spell_code = 'SL002'",
  );
  await db.execute("UPDATE gl_spells SET effet_auto_json = ? WHERE spell_code = 'SL002'", [sans]);
  try {
    const c = await apresLeJet(0, { index: 1, bourse: 8 });
    const servi = await sortServi(c, 0);
    assert.deepEqual(
      [servi.deltaMin, servi.deltaMax],
      [-1, 10],
      'le chemin : 10 cases jusqu’au camp',
    );
    const res = await progression(c, 0, 8);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(await indexDe(c, 0), 9);
    assert.equal(somme(await gemmes(c, 0)), 24 - 16);
    // La bourse borne toujours : treize cases coûteraient 26 gemmes.
    const d = await apresLeJet(1, { index: 0, bourse: 8 });
    const refus = await brouillon(d, 1, { delta: 11 });
    assert.equal(refus.status, 201, JSON.stringify(refus.body));
    assert.deepEqual(refus.body.draft.required, { gems: 22, hearts: 0 });
    await poser(d, 1, 0);
    for (const m of membres(d, 1)) await setPlayerBourses(m.id, 3, 3);
    const court = await lancer(d, 1, refus.body.draft.id);
    assert.equal(court.status, 409, JSON.stringify(court.body));
    assert.equal(somme(await gemmes(d, 1)), 9, 'rien n’est débité');
  } finally {
    await db.execute("UPDATE gl_spells SET effet_auto_json = ? WHERE spell_code = 'SL002'", [
      avant.effet_auto_json,
    ]);
  }
});

test('S18 : plafond baissé entre le pot et le lancement — 400 avec le libellé de Progression, rien n’est débité', async () => {
  const avant = await db.queryOne(
    "SELECT effet_auto_json FROM gl_spells WHERE spell_code = 'SL002'",
  );
  try {
    const c = await apresLeJet(0, { index: 4, bourse: 3 });
    const pot = await brouillon(c, 0, { delta: 3 });
    assert.equal(pot.status, 201, JSON.stringify(pot.body));
    // Le prof baisse le plafond à 2 cases : le pot de 3 cases ne se lance plus.
    await db.execute("UPDATE gl_spells SET effet_auto_json = ? WHERE spell_code = 'SL002'", [
      JSON.stringify({ ...PAS_LIBRE, max_cases: 2 }),
    ]);
    const bourses = somme(await gemmes(c, 0));
    const refus = await lancer(c, 0, pot.body.draft.id);
    assert.equal(refus.status, 400, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_PARAM_DELTA');
    assert.equal(refus.body.error, 'Progression : un nombre de cases entier, de 1 à 2.');
    assert.equal(somme(await gemmes(c, 0)), bourses, 'rien n’est débité');
    assert.equal(await indexDe(c, 0), 4, 'l’équipe ne bouge pas');
  } finally {
    await db.execute("UPDATE gl_spells SET effet_auto_json = ? WHERE spell_code = 'SL002'", [
      avant.effet_auto_json,
    ]);
  }
});

test('journal : le libellé dit le sens et le nombre', () => {
  const libelle = (delta) =>
    presentJournalEvent(
      {
        eventType: 'spell_effect',
        teamId: 1,
        payload: { type: 'move_delta', spellCode: 'SL002', spellName: 'Progression', delta },
      },
      { tenir: true, forPlayer: true },
    );
  assert.match(libelle(1).body, /le pion avance d’une case/);
  assert.match(libelle(3).body, /le pion avance de 3 cases/);
  assert.match(libelle(-1).body, /le pion recule d’une case/);
  assert.match(libelle(-4).body, /le pion recule de 4 cases/);
  for (const delta of [1, 3, -1, -4]) {
    const l = libelle(delta);
    assert.equal(findForbiddenString(`${l.title} ${l.body}`), null);
  }
});

after(async () => {
  // Le catalogue est rendu tel que le fichier le porte (une autre suite a pu le lire entre-temps).
  const { ensureSortsCatalogue } = require('./helpers/glTenirFixtures');
  if (ensureSortsCatalogue) await ensureSortsCatalogue();
});
