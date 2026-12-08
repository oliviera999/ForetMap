'use strict';

// O10 — vérifie SANS DB les helpers runtime extraits de routes/gl/games.js vers
// lib/gl/gamesRuntime.js (déplacement pur byte-identique) qui ne dépendent pas du
// pool de connexions :
// - resolveRosterError : mapping pur des erreurs roster (404/409 → message FR) ;
// - recordVitalityChangeEvent : forme du payload, de l'INSERT gl_game_events et de la relecture
//   par identifiant (insertGameEvent) via un faux `tx` (`tx.execute` puis `tx.queryOne`,
//   jamais le pool module) ;
// - moveConsumesDiceRoll : quels `move` consomment le jet en attente (P10).
// Les helpers à DB (getPlayerGameMembership, ensurePlayerInGameClass, readGameState)
// sont couverts par les tests DB en CI.
const test = require('node:test');
const assert = require('node:assert');
const { resolveRosterError, recordVitalityChangeEvent } = require('../lib/gl/gamesRuntime');

test('resolveRosterError mappe les 404 connus vers leur message FR', () => {
  assert.deepStrictEqual(resolveRosterError({ status: 404, message: 'TEAM_NOT_FOUND' }), {
    status: 404,
    error: 'Équipe introuvable',
  });
  assert.deepStrictEqual(resolveRosterError({ status: 404, message: 'PLAYER_NOT_FOUND' }), {
    status: 404,
    error: 'Joueur introuvable',
  });
  assert.deepStrictEqual(resolveRosterError({ status: 404, message: 'GAME_NOT_FOUND' }), {
    status: 404,
    error: 'Partie introuvable',
  });
});

test('resolveRosterError : 404 inconnu → message générique', () => {
  assert.deepStrictEqual(resolveRosterError({ status: 404, message: 'WHATEVER' }), {
    status: 404,
    error: 'Ressource introuvable',
  });
});

test('resolveRosterError : 409 ou PLAYER_CLASS_MISMATCH → 409 classe', () => {
  const expected = { status: 409, error: 'Le joueur n’appartient pas à la classe de cette partie' };
  assert.deepStrictEqual(resolveRosterError({ status: 409 }), expected);
  assert.deepStrictEqual(resolveRosterError({ message: 'PLAYER_CLASS_MISMATCH' }), expected);
});

test('resolveRosterError : erreur non mappée → null (relancée par le handler)', () => {
  assert.strictEqual(resolveRosterError({ status: 500 }), null);
  assert.strictEqual(resolveRosterError(new Error('boom')), null);
  assert.strictEqual(resolveRosterError(undefined), null);
});

/**
 * Faux `tx` pour `recordVitalityChangeEvent`, qui passe par `insertGameEvent` (lot 5, S11) :
 * INSERT via `tx.execute` (renvoie `insertId`), puis relecture de la ligne par cet identifiant
 * via `tx.queryOne`. `vitality_change` n'est pas un type « première fois » d'Olu : aucune autre
 * requête n'est faite.
 */
function fakeTx() {
  const calls = [];
  const tx = {
    calls,
    async execute(sql, params) {
      calls.push({ sql, params });
      return { insertId: 501 };
    },
    async queryOne(sql, params) {
      calls.push({ sql, params });
      const insert = calls.find((c) => /INSERT INTO gl_game_events/.test(c.sql));
      const [gameId, teamId, actorType, actorId, eventType, payloadJson] = insert.params;
      return {
        id: params[0],
        game_id: gameId,
        team_id: teamId,
        actor_type: actorType,
        actor_id: actorId,
        event_type: eventType,
        payload_json: payloadJson,
        created_at: '2026-12-01 10:00:00',
      };
    },
  };
  return tx;
}

test('recordVitalityChangeEvent insère un event vitality_change avec le payload normalisé et renvoie la ligne', async () => {
  const tx = fakeTx();
  const evt = await recordVitalityChangeEvent(tx, {
    gameId: 7,
    teamId: 3,
    actorId: '42',
    healthDelta: '2.9',
    powerDelta: -1,
    reason: '  soin  ',
    results: [{ playerId: 1 }],
  });
  const inserts = tx.calls.filter((c) => /INSERT INTO gl_game_events/.test(c.sql));
  assert.strictEqual(inserts.length, 1);
  const [gameId, teamId, actorType, actorId, eventType, payloadJson] = inserts[0].params;
  assert.strictEqual(gameId, 7);
  assert.strictEqual(teamId, 3);
  assert.strictEqual(actorType, 'mj');
  assert.strictEqual(actorId, '42');
  assert.strictEqual(eventType, 'vitality_change');
  // healthDelta '2.9' → trunc 2 ; powerDelta -1 → -1 ; reason trimmé ; results passés tels quels
  // Hors « Tenir » (défaut) : ni `private` ni `publicKeys`.
  const expected = {
    healthDelta: 2,
    powerDelta: -1,
    reason: 'soin',
    results: [{ playerId: 1 }],
  };
  assert.deepStrictEqual(JSON.parse(payloadJson), expected);
  // S11 : la ligne insérée est relue par son identifiant et renvoyée normalisée.
  const select = tx.calls.find((c) => /SELECT/.test(c.sql));
  assert.match(select.sql, /WHERE id = \?/);
  assert.deepStrictEqual(select.params, [501]);
  assert.strictEqual(evt.id, 501);
  assert.strictEqual(evt.eventType, 'vitality_change');
  assert.deepStrictEqual(evt.payload, expected);
});

test('recordVitalityChangeEvent : deltas nuls/absents → 0, reason vide → null', async () => {
  const tx = fakeTx();
  await recordVitalityChangeEvent(tx, {
    gameId: 1,
    teamId: null,
    actorId: '9',
    healthDelta: null,
    powerDelta: 'abc',
    reason: '   ',
    results: [],
  });
  const insert = tx.calls.find((c) => /INSERT INTO gl_game_events/.test(c.sql));
  const payload = JSON.parse(insert.params[5]);
  assert.deepStrictEqual(payload, {
    healthDelta: 0,
    powerDelta: 0,
    reason: null,
    results: [],
  });
});

test('recordVitalityChangeEvent en « Tenir » (S13) : payload privé, seuls les deltas sont publics', async () => {
  const tx = fakeTx();
  const evt = await recordVitalityChangeEvent(tx, {
    gameId: 7,
    teamId: null,
    actorId: '42',
    healthDelta: 0,
    powerDelta: 2,
    reason: 'aide au rangement',
    results: [{ playerId: 1, power: 5 }],
    tenir: true,
  });
  const insert = tx.calls.find((c) => /INSERT INTO gl_game_events/.test(c.sql));
  assert.deepStrictEqual(JSON.parse(insert.params[5]), {
    healthDelta: 0,
    powerDelta: 2,
    reason: 'aide au rangement',
    results: [{ playerId: 1, power: 5 }],
    private: true,
    publicKeys: ['healthDelta', 'powerDelta'],
  });
  assert.strictEqual(evt.payload.private, true);
});

test('moveConsumesDiceRoll (P10) : effet de case et sort ne consomment pas le jet ; joueur, MJ et illisible le consomment', () => {
  const { moveConsumesDiceRoll } = require('../lib/gl/gamesRuntime');
  assert.strictEqual(
    moveConsumesDiceRoll(JSON.stringify({ markerId: 3, source: 'marker_effect' })),
    false,
  );
  assert.strictEqual(moveConsumesDiceRoll(JSON.stringify({ markerId: 3, spell: 'S1' })), false);
  assert.strictEqual(moveConsumesDiceRoll({ markerId: 3, spell: 'S1' }), false);
  assert.strictEqual(moveConsumesDiceRoll(JSON.stringify({ markerId: 3 })), true);
  assert.strictEqual(moveConsumesDiceRoll(JSON.stringify({ markerId: 3, spell: '' })), true);
  assert.strictEqual(moveConsumesDiceRoll('{pas du json'), true);
  assert.strictEqual(moveConsumesDiceRoll(null), true);
});
