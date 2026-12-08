'use strict';

/**
 * Audit du 19/11/2026, S5 (confirmé le 30/11) — la limite d'un sort se recompte sous verrou.
 *
 * `launchDraft` contrôlait la limite (« 1 par tour pour toute la partie ») hors transaction, et
 * `finalizeCastTx` ne la refaisait pas : deux Relais lancés en même temps par deux équipes
 * passaient tous les deux. Même course pour le Mentorat (un par séance et par classe) : le
 * contrôle de `ouvrirMentoratTx` lisait l'instantané REPEATABLE READ pris avant le verrou de la
 * partie. Désormais, pour un sort v2 limité, la transaction du lancement verrouille la partie
 * (`gl_games … FOR UPDATE`) en premier, puis recompte par une lecture verrouillante : le second
 * lancement reçoit 409 `SPELL_LIMITE`, rien n'est débité.
 *
 * Rejeu déterministe : une transaction du test verrouille les bourses des deux équipes ; les deux
 * lancements passent leurs contrôles hors transaction, puis attendent un verrou ; le test valide.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setPlayerBourses,
  importExempleChasse,
} = require('./helpers/glTenirFixtures');
const { invalidateModulesCache } = require('../lib/glSettings');
const { assertLimite } = require('../lib/glSpellFenetres');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();
let voyageurAvant = null;

const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
async function bourses(c, i) {
  const rows = await db.queryAll(
    `SELECT id, health_points, power_points FROM gl_players
      WHERE id IN (${membres(c, i)
        .map(() => '?')
        .join(', ')}) ORDER BY id ASC`,
    membres(c, i).map((m) => m.id),
  );
  return rows.map((r) => `${r.id}:${r.health_points}:${r.power_points}`);
}
const ouvrirPot = async (c, i, code, joueur = membres(c, i)[0]) => {
  const r = await request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(joueur.token))
    .send({ spellCode: code, teamId: c.teams[i].id });
  assert.equal(r.status, 201, `${code} équipe ${i} : ${JSON.stringify(r.body)}`);
  return { id: r.body.draft.id, joueur };
};
const lancer = (c, pot) =>
  request(app)
    .post(api(c, `/spell-casts/drafts/${pot.id}/launch`))
    .set(auth(pot.joueur.token));

/**
 * Attend que `n` requêtes attendent un verrou de ligne (10 s au plus). `PROCESSLIST` plutôt
 * qu'`INNODB_TRX` : sous MariaDB, lire `INNODB_TRX` pendant une attente de verrou peut bloquer.
 */
async function attendreAttentes(n) {
  const fin = Date.now() + 10000;
  let deSuite = 0;
  while (Date.now() < fin) {
    const row = await db.queryOne(
      `SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST
        WHERE command IN ('Query', 'Execute') AND info LIKE '%FOR UPDATE%'
          AND info NOT LIKE '%PROCESSLIST%'`,
    );
    // Deux relevés de suite : une requête verrouillante qui passe sans attendre ne compte pas.
    deSuite = Number(row?.n) >= n ? deSuite + 1 : 0;
    if (deSuite >= 2) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

/**
 * Lance deux pots pendant qu'une transaction du test tient les bourses des deux équipes : les
 * deux lancements passent leurs contrôles hors transaction et attendent un verrou avant de
 * débiter. Le test valide ensuite.
 */
async function lancerEnMemeTemps(c, pots, equipes) {
  const ids = equipes.flatMap((i) => membres(c, i).map((m) => m.id));
  let lancements;
  await db.withTransaction(async (tx) => {
    await tx.queryAll(
      `SELECT id FROM gl_players WHERE id IN (${ids.map(() => '?').join(', ')}) FOR UPDATE`,
      ids,
    );
    lancements = pots.map((pot) => lancer(c, pot).then());
    assert.ok(await attendreAttentes(2), 'les deux lancements attendent un verrou');
  });
  return Promise.all(lancements);
}

before(async () => {
  await db.initSchema();
  const row = await db.queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'modules.voyageur_enabled' LIMIT 1",
  );
  voyageurAvant = row ? row.value_json : null;
});

after(async () => {
  if (voyageurAvant == null) {
    await db.execute("DELETE FROM gl_settings WHERE `key` = 'modules.voyageur_enabled'");
  } else {
    await db.execute(
      "UPDATE gl_settings SET value_json = ? WHERE `key` = 'modules.voyageur_enabled'",
      [voyageurAvant],
    );
  }
  invalidateModulesCache();
});

test('S5 : deux Relais lancés en même temps — exactement un lancé, l’autre 409 SPELL_LIMITE, bourses intactes', async () => {
  // Relais (SL044) : sort des gnomes, 1 par tour pour toute la partie. Équipes 0 et 1 : gnomes.
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 2 });
  for (const p of c.players) await setPlayerBourses(p.id, 3, 3);
  await ouvrirTourEnJeu(request, app, c);
  // Le Relais ne fait venir qu'une équipe derrière le lanceur (audit du 01/12/2026, S3) : les
  // deux équipes gnomes passent en case 4, les licornes restent au départ.
  for (const i of [0, 1]) {
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      c.markers[4].id,
      c.teams[i].id,
    ]);
  }
  const pots = [await ouvrirPot(c, 0, 'SL044'), await ouvrirPot(c, 1, 'SL044')];
  const avant = [await bourses(c, 0), await bourses(c, 1)];

  const reponses = await lancerEnMemeTemps(c, pots, [0, 1]);
  const statuts = reponses.map((r) => r.status).sort();
  assert.deepEqual(statuts, [200, 409], reponses.map((r) => JSON.stringify(r.body)).join('\n'));
  const perdant = reponses.findIndex((r) => r.status === 409);
  assert.equal(reponses[perdant].body.code, 'SPELL_LIMITE');
  assert.deepEqual(await bourses(c, perdant), avant[perdant], 'le pot refusé ne débite rien');
  const lances = await db.queryOne(
    "SELECT COUNT(*) AS n FROM gl_spell_cast_drafts WHERE game_id = ? AND spell_code = 'SL044' AND status = 'cast'",
    [c.game.id],
  );
  assert.equal(Number(lances.n), 1);
  const statutPerdant = await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [
    pots[perdant].id,
  ]);
  assert.equal(statutPerdant.status, 'collecting');
});

test('S5 : deux Mentorats lancés en même temps — un seul par séance, le second 409 sans débit', async () => {
  await db.execute(
    "INSERT INTO gl_settings (`key`, value_json, updated_at) VALUES ('modules.voyageur_enabled', 'true', NOW()) ON DUPLICATE KEY UPDATE value_json = 'true'",
  );
  invalidateModulesCache();
  // Plateau 3 : Mentorat (SL027) y est ouvert ; un sort du Seuil se lance en ouverture de tour.
  const c = await createTenirGame({ stamp: (stamp += 1), plateau: 3 });
  await importExempleChasse(db, { game: c.game });
  for (const p of c.players) await setPlayerBourses(p.id, 5, 5);
  await request(app).get(api(c, '/tenir')).set(auth(c.adminToken)).expect(200);
  await db.execute('UPDATE gl_game_tenir_state SET chapardeur_round = 99 WHERE game_id = ?', [
    c.game.id,
  ]);
  await ouvrirTourEnJeu(request, app, c, { phase: 'ouverture' });
  const pots = [await ouvrirPot(c, 0, 'SL027'), await ouvrirPot(c, 3, 'SL027')];
  const avant = [await bourses(c, 0), await bourses(c, 3)];

  const reponses = await lancerEnMemeTemps(c, pots, [0, 3]);
  const statuts = reponses.map((r) => r.status).sort();
  assert.deepEqual(statuts, [200, 409], reponses.map((r) => JSON.stringify(r.body)).join('\n'));
  const perdant = reponses.findIndex((r) => r.status === 409);
  assert.equal(reponses[perdant].body.code, 'SPELL_LIMITE');
  assert.deepEqual(await bourses(c, [0, 3][perdant]), avant[perdant], 'aucun débit');
  const mentorats = await db.queryOne(
    'SELECT COUNT(*) AS n FROM gl_game_mentorats WHERE game_id = ?',
    [c.game.id],
  );
  assert.equal(Number(mentorats.n), 1, 'un seul Mentorat dans la file du prof');
});

test('S20 (audit du 01/12/2026) : la lecture verrouillante d’une limite par trimestre et par élève passe par un index', async () => {
  // Esquive (SL010) : 1 par trimestre et par élève, toutes parties confondues — la lecture n'a
  // pas de `game_id`. Sans index commençant par `player_id`, `LOCK IN SHARE MODE` parcourait la
  // clé primaire et verrouillait les pots de toutes les classes (migration 402).
  let lue = null;
  await assertLimite(
    {
      queryOne: async (sql, params) => {
        lue = { sql, params };
        return { c: 0 };
      },
    },
    {
      spell: { spellCode: 'SL010', limiteJson: { par: 'trimestre', n: 1, portee: 'eleve' } },
      gameId: 1,
      teamId: 1,
      playerId: 1,
      resolved: {
        trimestres: { 1: ['09-01', '12-20'], 2: ['01-05', '03-31'], 3: ['04-01', '07-10'] },
      },
      now: new Date('2026-11-10T10:00:00Z'),
      verrou: true,
    },
  );
  assert.match(lue.sql, /LOCK IN SHARE MODE/, 'la lecture reste verrouillante');
  assert.doesNotMatch(lue.sql, /game_id/, 'elle compte toutes les parties de l’élève');
  const plan = await db.queryAll(
    `EXPLAIN ${lue.sql.replace(' LOCK IN SHARE MODE', '')}`,
    lue.params,
  );
  assert.ok(plan[0].key, `index utilisé : ${JSON.stringify(plan)}`);
  assert.notEqual(plan[0].type, 'ALL', JSON.stringify(plan));
});
