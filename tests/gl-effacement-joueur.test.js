'use strict';

/**
 * Effacement d'un joueur G&L (`lib/glPlayerPurge.js`) : ni son pseudo, ni son identifiant ne
 * restent dans les traces de partie. Le second test compare la base à la liste des colonnes
 * traitées : une table nouvelle qui désigne un joueur sans clé étrangère le fait échouer.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne, withTransaction } = require('../database');
const { upsertFeuilletState } = require('../lib/glLoreFeuillets');
const { purgeGlPlayerAccount } = require('../lib/glPlayerPurge');
const { removePlayer } = require('../lib/moodle/gameAdapter');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const PAGE = 'tenir-ex-p1-1';
let ctx;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

async function traces(player) {
  const gameId = ctx.game.id;
  await withTransaction((tx) =>
    upsertFeuilletState(tx, {
      gameId,
      teamId: player.teamId,
      feuilletCode: PAGE,
      status: 'discovered',
      discoveredByPlayerId: player.id,
      discoveredByName: player.pseudo,
      discoveredSource: 'test',
    }),
  );
  for (const statut of ['proposee', 'validee']) {
    await execute(
      `INSERT INTO gl_game_chimeres (game_id, nom, histoire, proposee_par_player_id, proposee_par_actor, statut, created_at, updated_at)
       VALUES (?, ?, 'Une histoire d’essai.', ?, ?, ?, NOW(), NOW())`,
      [gameId, statut, player.id, String(player.id), statut],
    );
  }
  await execute(
    `INSERT INTO gl_trame_defis (game_id, player_id, team_id, porteur, type, unite, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'fils', 'essai', NOW(), NOW())`,
    [gameId, player.id, player.teamId, `p${player.id}`],
  );
  await execute(
    `INSERT INTO gl_trame_reussites (game_id, player_id, team_id, type, unite, semaine_iso, created_at)
     VALUES (?, ?, ?, 'fils', 'essai', '2026-W52', NOW())`,
    [gameId, player.id, player.teamId],
  );
  await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'team', ?, 'defi_trame_reussi', '{}', NOW())`,
    [gameId, player.teamId, `p${player.id}`],
  );
}

test('le pseudo et l’identifiant quittent les pages, la Trame, les chimères et le journal', async () => {
  const player = ctx.players[0];
  const coequipier = ctx.players.find((p) => p.teamId === player.teamId && p.id !== player.id);
  await traces(player);
  await withTransaction((tx) => purgeGlPlayerAccount(tx, player.id));

  for (const table of ['gl_game_feuillet_states', 'gl_player_feuillet_states']) {
    const reste = await queryOne(
      `SELECT COUNT(*) AS n FROM ${table} WHERE discovered_by_name = ? OR discovered_by_player_id = ?`,
      [player.pseudo, String(player.id)],
    );
    assert.equal(Number(reste.n), 0, table);
  }
  const vue = await request(app)
    .get(`/api/gl/lore/feuillets/${PAGE}`)
    .set('Authorization', `Bearer ${coequipier.token}`)
    .expect(200);
  assert.ok(!JSON.stringify(vue.body).includes(player.pseudo));

  const chimeres = await queryAll(
    'SELECT statut, proposee_par_player_id, proposee_par_actor FROM gl_game_chimeres WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.deepEqual(
    chimeres.map((c) => ({ ...c })),
    [{ statut: 'validee', proposee_par_player_id: null, proposee_par_actor: null }],
  );
  const reste = await queryOne(
    `SELECT (SELECT COUNT(*) FROM gl_trame_defis WHERE player_id = ?)
          + (SELECT COUNT(*) FROM gl_trame_reussites WHERE player_id = ?)
          + (SELECT COUNT(*) FROM gl_game_events WHERE actor_id = ?) AS n`,
    [player.id, player.id, `p${player.id}`],
  );
  assert.equal(Number(reste.n), 0);
});

test('annulation Moodle : le joueur retiré ne laisse ni message, ni trace', async () => {
  const player = ctx.players[1];
  await traces(player);
  await execute(
    "INSERT INTO gl_forum_threads (title, author_user_type, author_user_id) VALUES ('Essai', 'gl_player', ?)",
    [String(player.id)],
  );
  const files = await withTransaction((tx) => removePlayer(tx, player.id));
  assert.ok(files.directories.includes(`gl_players/${player.id}`));
  assert.equal(
    await queryOne('SELECT 1 AS x FROM gl_players WHERE id = ?', [player.id]),
    undefined,
  );
  const fil = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_forum_threads WHERE author_user_type = 'gl_player' AND author_user_id = ?",
    [String(player.id)],
  );
  assert.equal(Number(fil.n), 0);
});

/** Colonnes qui désignent un joueur sans clé étrangère, toutes traitées par la purge. */
const TRAITEES = [
  'gl_action_requests.player_id',
  'gl_game_chasse_empreintes.player_id',
  'gl_game_chasse_ouvertures.player_id',
  'gl_game_chimeres.proposee_par_player_id',
  'gl_game_feuillet_states.discovered_by_player_id',
  'gl_player_feuillet_states.discovered_by_player_id',
  'gl_spell_cast_contributions.updated_by_player_id',
  'gl_spell_cast_drafts.launched_by_player_id',
  'gl_spell_cast_drafts.player_id',
  'gl_tenir_conversion_monnaie.player_id',
  'gl_trame_defis.player_id',
  'gl_trame_reussites.player_id',
];

test('toute colonne « player_id » sans clé étrangère est traitée par la purge', async () => {
  const rows = await queryAll(
    `SELECT CONCAT(c.TABLE_NAME, '.', c.COLUMN_NAME) AS nom
       FROM information_schema.COLUMNS c
       INNER JOIN information_schema.TABLES t
               ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
              AND t.TABLE_TYPE = 'BASE TABLE'
       LEFT JOIN information_schema.KEY_COLUMN_USAGE k
              ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
             AND k.COLUMN_NAME = c.COLUMN_NAME AND k.REFERENCED_TABLE_NAME = 'gl_players'
      WHERE c.TABLE_SCHEMA = DATABASE() AND c.TABLE_NAME LIKE 'gl\\_%'
        AND c.COLUMN_NAME LIKE '%player\\_id' AND k.COLUMN_NAME IS NULL
      ORDER BY nom`,
  );
  assert.deepEqual(
    rows.map((r) => r.nom),
    TRAITEES,
    'colonne à traiter dans lib/glPlayerPurge.js (ou à lier à gl_players), puis à ajouter ici',
  );
});
