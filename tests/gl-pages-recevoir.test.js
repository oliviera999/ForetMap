'use strict';

/**
 * Chantier « pages », lot voies-1, étape 1 : `recevoirPage`. Une page reçue entre dans le carnet
 * des équipes qui ne l'ont pas et dans celui de **chaque** membre, absent compris ; un état
 * existant n'est jamais touché ; recevoir n'est pas trouver (ni compteur, ni ressource).
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const {
  SOURCES_RECUES,
  recevoirPage,
  upsertFeuilletState,
  mergePlayerFeuilletSnapshot,
} = require('../lib/glLoreFeuillets');
const { createMetricContext } = require('../lib/glRewardsMetrics');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
const { loadVoyageurCounts, loadVoyageurCountsForPlayers } = require('../lib/glVoyageur');
const { createTenirGame, ensureFeuillet } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const PAGE = `recu-${stamp}-1`;
const DEJA = `recu-${stamp}-2`;
let ctx;

const etatEquipe = (teamId, code) =>
  db.queryOne(
    'SELECT status, discovered_source, read_at FROM gl_game_feuillet_states WHERE game_id = ? AND team_id = ? AND feuillet_code = ?',
    [ctx.game.id, teamId, code],
  );
const etatEleve = (playerId, code) =>
  db.queryOne(
    'SELECT status, acquired_via, discovered_source FROM gl_player_feuillet_states WHERE player_id = ? AND feuillet_code = ?',
    [playerId, code],
  );
const recevoir = (p) => db.withTransaction((tx) => recevoirPage(tx, { gameId: ctx.game.id, ...p }));

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp });
  for (const code of [PAGE, DEJA]) await ensureFeuillet(code, 1, 'savane');
});

test('la base admet les quatre voies de réception, en fin de liste', async () => {
  const col = await db.queryOne(
    `SELECT COLUMN_TYPE AS t FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'gl_player_feuillet_states' AND COLUMN_NAME = 'acquired_via'`,
  );
  assert.equal(
    String(col.t),
    "enum('decouverte','echange','passeur','caravane','offerte','prologue')",
  );
  assert.deepEqual([...SOURCES_RECUES], ['passeur', 'caravane', 'offerte', 'prologue']);
});

test('une page reçue entre dans les quatre carnets et chez chaque élève, sans rien gagner', async () => {
  const avant = await db.queryAll('SELECT id, power_points FROM gl_players WHERE class_id = ?', [
    ctx.cls.id,
  ]);
  const recues = await recevoir({ feuilletCode: PAGE, source: 'passeur', statut: 'read' });
  assert.deepEqual(
    recues,
    ctx.teams.map((t) => Number(t.id)).sort((a, b) => a - b),
  );
  for (const team of ctx.teams) {
    const etat = await etatEquipe(team.id, PAGE);
    assert.equal(etat.status, 'read');
    assert.equal(etat.discovered_source, 'passeur');
    assert.ok(etat.read_at);
  }
  for (const p of ctx.players) {
    assert.deepEqual(
      { ...(await etatEleve(p.id, PAGE)) },
      {
        status: 'read',
        acquired_via: 'passeur',
        discovered_source: 'passeur',
      },
    );
  }
  const apres = await db.queryAll('SELECT id, power_points FROM gl_players WHERE class_id = ?', [
    ctx.cls.id,
  ]);
  assert.deepEqual(apres, avant);
});

test('idempotente : un second passage n’écrit rien', async () => {
  assert.deepEqual(await recevoir({ feuilletCode: PAGE, source: 'prologue' }), []);
  assert.equal((await etatEleve(ctx.players[0].id, PAGE)).acquired_via, 'passeur');
});

test('une page déjà tenue ne recule pas ; les autres équipes la reçoivent', async () => {
  const [tenante, ...autres] = ctx.teams;
  await upsertFeuilletState(db, {
    gameId: ctx.game.id,
    teamId: tenante.id,
    feuilletCode: DEJA,
    status: 'held',
    discoveredSource: 'lecture',
  });
  // Un élève d'une autre équipe l'a déjà lue (partie passée) : sa copie ne bouge pas non plus.
  const lecteur = ctx.players.find((p) => p.teamId === Number(autres[0].id));
  await db.execute(
    `INSERT INTO gl_player_feuillet_states (player_id, feuillet_code, status, acquired_via, acquired_at, updated_at)
     VALUES (?, ?, 'held', 'decouverte', NOW(), NOW())`,
    [lecteur.id, DEJA],
  );
  const recues = await recevoir({ feuilletCode: DEJA, source: 'passeur', statut: 'read' });
  assert.deepEqual(
    recues,
    autres.map((t) => Number(t.id)).sort((a, b) => a - b),
  );
  const etat = await etatEquipe(tenante.id, DEJA);
  assert.equal(etat.status, 'held');
  assert.equal(etat.discovered_source, 'lecture');
  const membre = ctx.players.find((p) => p.teamId === Number(tenante.id));
  assert.equal((await etatEleve(membre.id, DEJA)).status, 'held');
  assert.equal((await etatEleve(membre.id, DEJA)).acquired_via, 'decouverte');
  assert.equal((await etatEleve(lecteur.id, DEJA)).status, 'held');
  assert.equal((await etatEleve(lecteur.id, DEJA)).acquired_via, 'decouverte');
});

test('page inconnue, source ou statut inconnus : rien ne s’écrit', async () => {
  assert.deepEqual(await recevoir({ feuilletCode: 'nulle-part', source: 'prologue' }), []);
  await assert.rejects(recevoir({ feuilletCode: PAGE, source: 'chasse' }));
  await assert.rejects(recevoir({ feuilletCode: PAGE, source: 'passeur', statut: 'held' }));
});

test('lire une page reçue n’en fait pas une découverte ; la trouver, si', () => {
  const recue = { status: 'discovered', effacement_pct: 0, acquired_via: 'prologue' };
  assert.equal(
    mergePlayerFeuilletSnapshot(recue, { status: 'read', acquiredVia: 'decouverte' }).acquiredVia,
    'prologue',
  );
  assert.equal(
    mergePlayerFeuilletSnapshot(recue, { status: 'discovered', acquiredVia: 'decouverte' })
      .acquiredVia,
    'decouverte',
  );
});

test('recevoir n’est pas trouver : ni regard, ni badge', async () => {
  const p = ctx.players[1]; // n'a que des pages reçues (PAGE et DEJA)
  const eleve = ctx.players.find((j) => j.id !== p.id && j.teamId === Number(ctx.teams[2].id));
  await db.execute(
    `UPDATE gl_player_feuillet_states SET status = 'read' WHERE player_id = ? AND acquired_via = 'passeur'`,
    [eleve.id],
  );
  assert.equal((await loadVoyageurCounts(db, eleve.id)).feuillets_found, 0);
  const parLot = await loadVoyageurCountsForPlayers(db, [eleve.id]);
  assert.equal(parLot.get(eleve.id).feuillets_found || 0, 0);
  assert.equal(await createMetricContext(db, eleve.id).value('pages_lues'), 0);
  assert.equal(await TENIR_BADGE_SOURCES.feuillets_lus(db, eleve.id), 0);
  assert.equal(await TENIR_BADGE_SOURCES.carnet_personnel_pages(db, eleve.id), 0);
});
