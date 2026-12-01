'use strict';

/**
 * P9 (audit G&L du 19/11/2026, lot 10 du 30/11) : une chaîne plus longue que sa colonne doit
 * répondre 400, pas 500 `Data too long`. Colonnes : `gl_games.name` 180, `gl_teams.name` 140,
 * `gl_teams.color` 32 (motif #rrggbb), `gl_teams.mascot_id` 120, `gl_game_events.event_type` 64,
 * `gl_team_scores.last_reason` 180, `gl_action_requests.action_type` 64, motif de résolution 180,
 * et `teams[].mascotId` 120 dans la composition automatique.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { invalidateGameplayCache } = require('../lib/glSettings');
const { normalizeTeamsInput } = require('../lib/glTeamComposition');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const SETTINGS = ['gameplay.scoring_enabled', 'gameplay.player_actions_enabled'];
const saved = new Map();
let mjToken = '';
let playerToken = '';
let classId = null;
let chapterId = null;
let gameId = null;
let teamId = null;
let actionId = null;

const long = (n) => 'a'.repeat(n);

before(async () => {
  await initSchema();
  for (const key of SETTINGS) {
    saved.set(
      key,
      await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ? LIMIT 1', [key]),
    );
    await execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, 'true', NOW())
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
      [key],
    );
  }
  invalidateGameplayCache();
  const admin = await createGlAdmin({ email: `p9.${stamp}@ecole.local`, displayName: 'MJ P9' });
  const cls = await createGlClass({ name: `Classe P9 ${stamp}`, adminId: admin.id });
  const { chapter } = await createGlChapterWithMarker({ slug: `ch-p9-${stamp}` });
  classId = Number(cls.id);
  chapterId = Number(chapter.id);
  const seed = await createGlGameWithTeams({
    classId,
    chapterId,
    createdBy: admin.id,
    name: `Partie P9 ${stamp}`,
    status: 'live',
    teams: [{ name: 'Eq P9', type: 'gnome' }],
  });
  gameId = Number(seed.game.id);
  teamId = Number(seed.teams[0].id);
  const player = await createGlPlayer({ classId, pseudo: `p9-joueur-${stamp}` });
  await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });
  const tokens = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    teamId,
  });
  mjToken = tokens.adminToken;
  playerToken = tokens.playerToken;
  const created = await request(app)
    .post(`/api/gl/games/${gameId}/actions`)
    .set({ Authorization: `Bearer ${playerToken}` })
    .send({ actionType: 'aide', payload: {} })
    .expect(201);
  actionId = Number(created.body.actionRequestId);
});

after(async () => {
  for (const key of SETTINGS) {
    const prev = saved.get(key);
    if (prev) {
      await execute('UPDATE gl_settings SET value_json = ? WHERE `key` = ?', [
        prev.value_json,
        key,
      ]);
    } else {
      await execute('DELETE FROM gl_settings WHERE `key` = ?', [key]);
    }
  }
  invalidateGameplayCache();
});

const asMj = () => ({ Authorization: `Bearer ${mjToken}` });
const asPlayer = () => ({ Authorization: `Bearer ${playerToken}` });

const CASES = [
  {
    label: 'POST /games : nom de partie > 180',
    send: () =>
      request(app)
        .post('/api/gl/games')
        .set(asMj())
        .send({ classId, chapterId, name: long(181) }),
  },
  {
    label: 'PUT /games/:id : nom de partie > 180',
    send: () =>
      request(app)
        .put(`/api/gl/games/${gameId}`)
        .set(asMj())
        .send({ name: long(181) }),
  },
  {
    label: 'POST /teams : nom d’équipe > 140',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/teams`)
        .set(asMj())
        .send({ name: long(141), type: 'gnome' }),
  },
  {
    label: 'POST /teams : couleur > 32',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/teams`)
        .set(asMj())
        .send({ name: 'Eq', type: 'gnome', color: `#${long(32)}` }),
  },
  {
    label: 'POST /teams : mascotte > 120',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/teams`)
        .set(asMj())
        .send({ name: 'Eq', type: 'gnome', mascotId: long(121) }),
  },
  {
    label: 'PUT /teams/:teamId : nom d’équipe > 140',
    send: () =>
      request(app)
        .put(`/api/gl/games/${gameId}/teams/${teamId}`)
        .set(asMj())
        .send({ name: long(141) }),
  },
  {
    label: 'PUT /teams/:teamId : couleur > 32',
    send: () =>
      request(app)
        .put(`/api/gl/games/${gameId}/teams/${teamId}`)
        .set(asMj())
        .send({ color: `#${long(32)}` }),
  },
  {
    label: 'PUT /teams/:teamId : mascotte > 120',
    send: () =>
      request(app)
        .put(`/api/gl/games/${gameId}/teams/${teamId}`)
        .set(asMj())
        .send({ mascotId: long(121) }),
  },
  {
    label: 'POST /events : type d’évènement > 64',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/events`)
        .set(asMj())
        .send({ eventType: long(65), payload: {} }),
  },
  {
    label: 'POST /events : motif de score > 180',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/events`)
        .set(asMj())
        .send({ eventType: 'score', teamId, payload: { delta: 1, reason: long(181) } }),
  },
  {
    label: 'POST /actions : type d’action > 64',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/actions`)
        .set(asPlayer())
        .send({ actionType: long(65), payload: {} }),
  },
  {
    label: 'POST /actions/:id/resolve : motif > 180',
    send: () =>
      request(app)
        .post(`/api/gl/games/${gameId}/actions/${actionId}/resolve`)
        .set(asMj())
        .send({ decision: 'accepted', scoreDelta: 1, reason: long(181) }),
  },
];

for (const c of CASES) {
  test(`${c.label} → 400`, async () => {
    const res = await c.send();
    assert.strictEqual(res.status, 400, `${res.status} ${JSON.stringify(res.body)}`);
    assert.ok(res.body.error);
  });
}

test('la demande non résolue reste en attente après le refus de longueur', async () => {
  const row = await queryOne('SELECT status FROM gl_action_requests WHERE id = ?', [actionId]);
  assert.strictEqual(row.status, 'pending');
});

test('les couleurs hors motif #rrggbb sont refusées, les valides acceptées', async () => {
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({ color: 'rouge' })
    .expect(400);
  await request(app)
    .put(`/api/gl/games/${gameId}/teams/${teamId}`)
    .set(asMj())
    .send({ color: '#A1b2C3' })
    .expect(200);
});

test('composition : teams[].mascotId > 120 → erreur 400', () => {
  assert.throws(
    () => normalizeTeamsInput([{ name: 'Eq', type: 'gnome', mascotId: long(121), memberIds: [1] }]),
    (err) => err.status === 400 && err.code === 'INVALID_TEAM',
  );
  const ok = normalizeTeamsInput([
    { name: 'Eq', type: 'gnome', mascotId: long(120), memberIds: [1] },
  ]);
  assert.strictEqual(ok[0].mascotId.length, 120);
});
