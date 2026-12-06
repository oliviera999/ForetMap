'use strict';

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const {
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  createGlMascotPackPool,
} = require('./helpers/glFixtures');
const { createTenirGame, ensureTenirCorpus } = require('./helpers/glTenirFixtures');
const {
  buildPeopleConstraintForPlateau,
  splitPoolByPeople,
  composeWithPeopleConstraint,
  createSeededRng,
} = require('../lib/gl/teamComposition');

let ctx;
let previousTypes;

// Catalogue de mascottes G&L = packs publiés du studio ForêtMap : la suite sème son vivier.
let mascotPool = null;

before(async () => {
  await initSchema();
  mascotPool = await createGlMascotPackPool({ gnomes: 4, unicorns: 4 });
  // Partie courante : plateau 2, brouillon. Partie précédente de la classe : plateau 1, terminée.
  ctx = await createTenirGame({ plateau: 2, status: 'draft', stamp: Date.now() });
  const { chapters } = await ensureTenirCorpus();
  const previous = await createGlGameWithTeams({
    classId: ctx.cls.id,
    chapterId: chapters[1].chapter.id,
    createdBy: ctx.admin.id,
    status: 'ended',
    name: `Partie précédente ${Date.now()}`,
    teams: [
      { name: 'G1', type: 'gnome' },
      { name: 'G2', type: 'gnome' },
      { name: 'L1', type: 'unicorn' },
      { name: 'L2', type: 'unicorn' },
    ],
  });
  previousTypes = new Map();
  ctx.players.forEach((p, idx) => {
    const team = previous.teams[idx % 4];
    previousTypes.set(p.id, team.type);
  });
  for (const p of ctx.players) {
    const team = previous.teams.find((t) => t.type === previousTypes.get(p.id));
    await assignPlayerToGameTeam({ gameId: previous.game.id, teamId: team.id, playerId: p.id });
  }
  // La partie courante n'a pas encore d'équipes (la composition les crée).
  await execute('DELETE FROM gl_team_members WHERE game_id = ?', [ctx.game.id]);
  await execute('DELETE FROM gl_teams WHERE game_id = ?', [ctx.game.id]);
  // Un joueur hors historique (arrivé en cours d'année) : libre.
  const { createGlPlayer } = require('./helpers/glFixtures');
  const newcomer = await createGlPlayer({
    classId: ctx.cls.id,
    pseudo: `joueur-nouveau-${Date.now()}`,
  });
  ctx.newcomerId = Number(newcomer.id);
});

test('noyau pur : plateau pair ⇒ peuple opposé ; plateau impair ⇒ libre ; viviers équilibrés', () => {
  const history = [
    {
      plateauNumber: 1,
      teams: [
        { type: 'gnome', memberIds: [1, 2] },
        { type: 'unicorn', memberIds: [3, 4] },
      ],
    },
  ];
  const c2 = buildPeopleConstraintForPlateau(history, 2);
  assert.deepEqual(
    [...c2],
    [
      [1, 'unicorn'],
      [2, 'unicorn'],
      [3, 'gnome'],
      [4, 'gnome'],
    ],
  );
  assert.equal(buildPeopleConstraintForPlateau(history, 3).size, 0);
  assert.equal(buildPeopleConstraintForPlateau([], 2).size, 0);
  const pools = splitPoolByPeople({
    players: [1, 2, 3, 4, 5, 6],
    constraint: c2,
    rng: createSeededRng(3),
  });
  assert.equal(pools.gnome.length, 3);
  assert.equal(pools.unicorn.length, 3);
  const composed = composeWithPeopleConstraint({
    players: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    constraint: c2,
    rng: createSeededRng(1),
  });
  assert.deepEqual(composed.types, ['gnome', 'gnome', 'unicorn', 'unicorn']);
  const sizes = composed.slots.map((s) => s.length).sort();
  assert.deepEqual(sizes, [2, 2, 2, 3]);
});

test('aperçu de composition : 4 équipes 2/2, peuple inversé depuis le chapitre précédent (dur)', async () => {
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/teams/compose/preview`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ recipe: 'carry_over' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.teamCount, 4);
  assert.deepEqual(
    res.body.teams.map((t) => t.type),
    ['gnome', 'gnome', 'unicorn', 'unicorn'],
  );
  assert.notEqual(res.body.recipe, 'carry_over', 'rebrassage à chaque chapitre');
  for (const team of res.body.teams) {
    for (const member of team.members) {
      const previous = previousTypes.get(Number(member.playerId));
      if (!previous) continue;
      assert.notEqual(team.type, previous, `joueur ${member.playerId} change de peuple`);
    }
  }
  const sizes = res.body.teams.map((t) => t.members.length);
  assert.equal(Math.max(...sizes) - Math.min(...sizes) <= 1, true);
  assert.ok(res.body.warnings.some((w) => w.code === 'TENIR_PEOPLE_INVERTED'));
  assert.ok(res.body.warnings.some((w) => w.code === 'TENIR_FOUR_TEAMS'));
  assert.ok(
    res.body.teams.every((t) => t.mascotId),
    'mascottes typées proposées',
  );
});

// ── Lot I (audit 03/12, C30) : épingles en « Tenir à deux » ─────────────────

/** Index d'équipe (dans `slots`) qui contient `playerId`, ou -1. */
function slotOfPlayer(slots, playerId) {
  return slots.findIndex((team) => team.includes(Number(playerId)));
}

const DOUZE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

test('C30 noyau : les épingles imposent vivier et équipe, sur plusieurs graines', () => {
  const pins = [
    { playerId: 1, slot: 3 },
    { playerId: 2, slot: 3 },
    { playerId: 3, slot: 3 },
    { playerId: 4, slot: 0 },
  ];
  for (let seed = 1; seed <= 12; seed += 1) {
    const out = composeWithPeopleConstraint({
      players: DOUZE,
      constraint: new Map(),
      rng: createSeededRng(seed),
      pins,
    });
    for (const pin of pins) {
      assert.equal(
        slotOfPlayer(out.slots, pin.playerId),
        pin.slot,
        `graine ${seed} : joueur ${pin.playerId} dans l'équipe ${pin.slot}`,
      );
    }
    assert.deepEqual([...out.pinsHeld].sort(), [1, 2, 3, 4]);
    assert.deepEqual(out.pinConflicts, []);
  }
});

test('C30 noyau : une épingle contraire au peuple imposé est écartée et signalée', () => {
  // Joueur 1 doit jouer licorne (plateau pair) ; le prof l'épingle chez les gnomes (équipe 0).
  const constraint = new Map([[1, 'unicorn']]);
  const out = composeWithPeopleConstraint({
    players: DOUZE,
    constraint,
    rng: createSeededRng(5),
    pins: [
      { playerId: 1, slot: 0 },
      { playerId: 2, slot: 2 },
    ],
  });
  assert.deepEqual(out.pinConflicts, [1]);
  assert.equal(out.types[slotOfPlayer(out.slots, 1)], 'unicorn', 'contrainte dure tenue');
  assert.equal(out.pinsHeld.includes(1), false);
  assert.equal(slotOfPlayer(out.slots, 2), 2);
  assert.deepEqual(out.pinsHeld, [2]);
});

// ── Lot I (audit 03/12, C31) : verrous « ensemble » et viviers ─────────────

test('C31 noyau : un verrou « ensemble » entre joueurs libres est tenu sur 40 graines', () => {
  const players = Array.from({ length: 16 }, (_, i) => i + 1);
  for (let seed = 1; seed <= 40; seed += 1) {
    const out = composeWithPeopleConstraint({
      players,
      constraint: new Map(),
      rng: createSeededRng(seed),
      locks: { together: [[1, 2]], apart: [] },
    });
    const together = slotOfPlayer(out.slots, 1) === slotOfPlayer(out.slots, 2);
    assert.ok(together || out.raw.lockViolations > 0, `graine ${seed} : verrou tenu ou signalé`);
    assert.ok(together, `graine ${seed} : verrou tenu`);
    const sizes = out.slots.map((t) => t.length);
    assert.equal(Math.max(...sizes) - Math.min(...sizes) <= 1, true);
  }
});

test('C31 noyau : un verrou « ensemble » suit le joueur contraint, et un gnome/licorne contraints compte une violation', () => {
  const constraint = new Map([
    [1, 'unicorn'],
    [3, 'gnome'],
    [4, 'unicorn'],
  ]);
  for (let seed = 1; seed <= 10; seed += 1) {
    const out = composeWithPeopleConstraint({
      players: DOUZE,
      constraint,
      rng: createSeededRng(seed),
      locks: {
        together: [
          [1, 2],
          [3, 4],
        ],
        apart: [],
      },
    });
    assert.equal(slotOfPlayer(out.slots, 1), slotOfPlayer(out.slots, 2), `graine ${seed}`);
    assert.equal(out.types[slotOfPlayer(out.slots, 3)], 'gnome');
    assert.equal(out.types[slotOfPlayer(out.slots, 4)], 'unicorn');
    assert.equal(out.raw.lockViolations, 1, 'verrou 3-4 coupé par la contrainte de peuple');
  }
});

test('C31 noyau : 12 licornes et 6 gnomes imposés ⇒ 3/3/6/6 (contrainte dure gardée)', () => {
  const players = Array.from({ length: 18 }, (_, i) => i + 1);
  const constraint = new Map(players.map((id) => [id, id <= 12 ? 'unicorn' : 'gnome']));
  const out = composeWithPeopleConstraint({
    players,
    constraint,
    rng: createSeededRng(2),
  });
  assert.deepEqual(
    out.slots.map((t) => t.length),
    [3, 3, 6, 6],
  );
});

// ── Lot I : route d'aperçu ─────────────────────────────────────────────────

test('C30 route : plateau impair, 3 épingles vers l’équipe 3 tenues et « épinglé » exact (4 graines)', async () => {
  const game = await createTenirGame({
    plateau: 1,
    status: 'draft',
    playerCount: 12,
    stamp: `${Date.now()}c30`,
  });
  const pinned = game.players.slice(0, 3).map((p) => p.id);
  for (const seed of ['brume-1001', 'mousse-2002', 'sente-3003', 'lande-4004']) {
    const res = await request(app)
      .post(`/api/gl/games/${game.game.id}/teams/compose/preview`)
      .set('Authorization', `Bearer ${game.adminToken}`)
      .send({ seed, pins: pinned.map((playerId) => ({ playerId, slot: 3 })) });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    for (const [idx, team] of res.body.teams.entries()) {
      for (const member of team.members) {
        const isPinned = pinned.includes(Number(member.playerId));
        if (isPinned) assert.equal(idx, 3, `${seed} : joueur ${member.playerId} dans l'équipe 3`);
        assert.equal(member.pinned, isPinned && idx === 3, `${seed} : badge exact`);
      }
    }
    assert.ok(res.body.explain.some((l) => l.includes('3 épingles')));
  }
});

test('C30 route : épingle contraire au peuple inversé ⇒ PINS_PEOPLE_CONFLICT, badge retiré', async () => {
  // Plateau 2 : un ancien gnome doit jouer licorne ; on l'épingle dans « Gnomes A » (équipe 0).
  const target = ctx.players.find((p) => previousTypes.get(p.id) === 'gnome');
  const res = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/teams/compose/preview`)
    .set('Authorization', `Bearer ${ctx.adminToken}`)
    .send({ seed: 'givre-5005', pins: [{ playerId: target.id, slot: 0 }] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const conflict = res.body.warnings.find((w) => w.code === 'PINS_PEOPLE_CONFLICT');
  assert.ok(conflict, 'avertissement présent');
  assert.deepEqual(conflict.playerIds, [target.id]);
  const team = res.body.teams.find((t) => t.members.some((m) => Number(m.playerId) === target.id));
  assert.equal(team.type, 'unicorn');
  const member = team.members.find((m) => Number(m.playerId) === target.id);
  assert.equal(member.pinned, false);
});

test('C31 route : verrou entre un gnome et une licorne imposés ⇒ LOCKS_UNSATISFIED', async () => {
  const gnome = ctx.players.find((p) => previousTypes.get(p.id) === 'unicorn'); // joue gnome
  const licorne = ctx.players.find((p) => previousTypes.get(p.id) === 'gnome'); // joue licorne
  const [low, high] = [gnome.id, licorne.id].sort((a, b) => a - b);
  await execute(
    `INSERT INTO gl_class_pairing_locks (class_id, player_low_id, player_high_id, kind, created_by, created_at)
     VALUES (?, ?, ?, 'together', ?, NOW())`,
    [ctx.cls.id, low, high, ctx.admin.id],
  );
  try {
    const res = await request(app)
      .post(`/api/gl/games/${ctx.game.id}/teams/compose/preview`)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ seed: 'aube-6006' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const w = res.body.warnings.find((x) => x.code === 'LOCKS_UNSATISFIED');
    assert.ok(w, JSON.stringify(res.body.warnings));
    assert.equal(w.violations, 1);
  } finally {
    await execute('DELETE FROM gl_class_pairing_locks WHERE class_id = ?', [ctx.cls.id]);
  }
});

test('C31 route : peuples imposés déséquilibrés ⇒ TENIR_PEOPLE_UNBALANCED { sizes }', async () => {
  const stamp = `${Date.now()}c31`;
  const game = await createTenirGame({ plateau: 2, status: 'draft', playerCount: 9, stamp });
  const { chapters } = await ensureTenirCorpus();
  const previous = await createGlGameWithTeams({
    classId: game.cls.id,
    chapterId: chapters[1].chapter.id,
    createdBy: game.admin.id,
    status: 'ended',
    name: `Précédente ${stamp}`,
    teams: [
      { name: 'G1', type: 'gnome' },
      { name: 'L1', type: 'unicorn' },
    ],
  });
  // 7 anciens gnomes (⇒ licornes), 2 anciennes licornes (⇒ gnomes).
  for (const [idx, p] of game.players.entries()) {
    const team = idx < 7 ? previous.teams[0] : previous.teams[1];
    await assignPlayerToGameTeam({ gameId: previous.game.id, teamId: team.id, playerId: p.id });
  }
  const res = await request(app)
    .post(`/api/gl/games/${game.game.id}/teams/compose/preview`)
    .set('Authorization', `Bearer ${game.adminToken}`)
    .send({ seed: 'racine-7007' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const sizes = res.body.teams.map((t) => t.members.length);
  assert.deepEqual([...sizes].sort(), [1, 1, 3, 4]);
  const w = res.body.warnings.find((x) => x.code === 'TENIR_PEOPLE_UNBALANCED');
  assert.ok(w, JSON.stringify(res.body.warnings));
  assert.deepEqual(w.sizes, sizes);
});

after(async () => {
  await mascotPool?.cleanup();
});
