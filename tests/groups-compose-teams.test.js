'use strict';

/**
 * « Composer des équipes » d'un groupe (`lib/groupTeams.js`, `POST /api/groups/:id/teams/compose`) :
 * tirage équilibré, demandes « ensemble » / « séparés », périmètre et droits, aucun chiffre de
 * participation renvoyé.
 */
require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');

const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { buildShortLabels, composeGroupTeams, GroupTeamsError } = require('../lib/groupTeams');

/* ---------- Logique pure ---------- */

const pad = (i) => String(i).padStart(3, '0');
const roster = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${pad(i)}`,
    first_name: `Prénom${pad(i)}`,
    last_name: 'Test',
  }));
const sizes = (out) => out.teams.map((t) => t.members.length).sort();
const teamIndexOf = (out, id) =>
  out.teams.findIndex((t) => t.members.some((m) => m.user_id === id));

test('libellés : prénom et initiale, avec le moins de lettres possible en cas d’homonymes', () => {
  const labels = buildShortLabels([
    { id: 'a', first_name: 'Lina', last_name: 'berger' },
    { id: 'b', first_name: 'Lina', last_name: 'BOIS' },
    { id: 'c', first_name: ' Noé ', last_name: 'El Amrani' },
    { id: 'd', first_name: 'Tom', last_name: 'Pin' },
    { id: 'e', first_name: 'Tom', last_name: 'Pin' },
    { id: 'f', first_name: '', last_name: 'Caché', pseudo: 'mousse' },
    { id: 'g', first_name: 'Zoé', last_name: '' },
  ]);
  assert.equal(labels.get('a'), 'Lina Be.');
  assert.equal(labels.get('b'), 'Lina Bo.');
  assert.equal(labels.get('c'), 'Noé E.');
  assert.equal(labels.get('d'), 'Tom Pin (1)');
  assert.equal(labels.get('e'), 'Tom Pin (2)');
  assert.equal(labels.get('f'), 'mousse');
  assert.equal(labels.get('g'), 'Zoé');
});

test('nombre d’équipes ou taille maximale : effectifs à une personne près', () => {
  assert.deepEqual(
    sizes(composeGroupTeams({ students: roster(26), teamCount: 6 })),
    [4, 4, 4, 4, 5, 5],
  );
  assert.deepEqual(
    sizes(composeGroupTeams({ students: roster(26), teamSize: 4 })),
    [3, 3, 4, 4, 4, 4, 4],
  );
});

test('les absents ne sont dans aucune équipe, et ne contraignent personne', () => {
  const out = composeGroupTeams({
    students: roster(9),
    teamCount: 2,
    absentIds: ['s000', 'inconnu'],
    together: [['s000', 's001']],
  });
  assert.equal(out.student_count, 8);
  assert.equal(teamIndexOf(out, 's000'), -1);
  assert.deepEqual(out.warnings, []);
});

test('même graine, même demande : mêmes équipes, quel que soit l’ordre reçu', () => {
  const args = { teamCount: 5, seed: 'mousse-1234' };
  const a = composeGroupTeams({ students: roster(24), ...args });
  const b = composeGroupTeams({ students: roster(24).reverse(), ...args });
  assert.deepEqual(a, b);
  const c = composeGroupTeams({ students: roster(24), teamCount: 5, seed: 'mousse-1235' });
  assert.notDeepEqual(a.teams, c.teams);
  // Sans graine : un tirage neuf à chaque fois.
  const draws = new Set(
    Array.from({ length: 5 }, () =>
      JSON.stringify(composeGroupTeams({ students: roster(24), teamCount: 5 }).teams),
    ),
  );
  assert.ok(draws.size > 1);
});

test('« ensemble » et « séparés » sont tenus quand c’est possible', () => {
  for (let i = 0; i < 40; i += 1) {
    const out = composeGroupTeams({
      students: roster(28),
      teamCount: 7,
      seed: `tirage-${i}`,
      together: [
        ['s000', 's001'],
        ['s001', 's002'],
        ['s010', 's011'],
      ],
      apart: [
        ['s000', 's010'],
        ['s003', 's004'],
        ['s004', 's005'],
        ['s003', 's005'],
      ],
    });
    assert.deepEqual(out.warnings, [], `graine ${out.seed}`);
    assert.equal(teamIndexOf(out, 's000'), teamIndexOf(out, 's002'));
    assert.equal(new Set(['s003', 's004', 's005'].map((id) => teamIndexOf(out, id))).size, 3);
    assert.deepEqual(sizes(out), [4, 4, 4, 4, 4, 4, 4]);
  }
});

test('une demande impossible est signalée par les prénoms, sans échec', () => {
  const out = composeGroupTeams({
    students: roster(6),
    teamCount: 2,
    apart: [
      ['s000', 's001'],
      ['s001', 's002'],
      ['s000', 's002'],
    ],
  });
  assert.equal(out.warnings.length, 1);
  assert.equal(out.warnings[0].code, 'apart');
  assert.equal(out.warnings[0].labels.length, 2);
});

test('l’équilibre sur la participation rapproche les équipes, sans rien en montrer', () => {
  const students = roster(24);
  const participation = new Map(students.map((s, i) => [s.id, i * 7]));
  const spread = (out) => {
    const means = out.teams.map(
      (t) => t.members.reduce((sum, m) => sum + participation.get(m.user_id), 0) / t.members.length,
    );
    return Math.max(...means) - Math.min(...means);
  };
  let plain = 0;
  let balanced = 0;
  for (let i = 0; i < 10; i += 1) {
    const args = { students, teamCount: 6, seed: `t-${i}` };
    plain += spread(composeGroupTeams(args));
    const out = composeGroupTeams({ ...args, participation });
    balanced += spread(out);
    assert.deepEqual(Object.keys(out).sort(), ['seed', 'student_count', 'teams', 'warnings']);
    assert.deepEqual(Object.keys(out.teams[0]).sort(), ['members', 'name']);
    assert.deepEqual(Object.keys(out.teams[0].members[0]).sort(), ['label', 'user_id']);
  }
  assert.ok(balanced < plain / 4, `${balanced} contre ${plain}`);
});

test('refus lisibles : trop peu d’élèves, une seule équipe, élève étranger au groupe', () => {
  const refuse = (args, pattern) =>
    assert.throws(
      () => composeGroupTeams(args),
      (err) => err instanceof GroupTeamsError && pattern.test(err.message),
    );
  refuse({ students: roster(1), teamCount: 2 }, /au moins deux/);
  refuse({ students: roster(5), teamCount: 6 }, /Pas assez/);
  refuse({ students: roster(5), teamSize: 5 }, /une seule équipe/);
  refuse({ students: roster(5), teamCount: 2, apart: [['s000', 'zz']] }, /pas dans ce groupe/);
  refuse({ students: roster(201), teamCount: 2 }, /Trop d’élèves/);
});

/* ---------- Route ---------- */

const stamp = crypto.randomUUID().slice(0, 8);
const ids = {};
let adminToken;

async function createUser({ type, role, first, last, active = 1 }) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'local', ?, NOW(), NOW())`,
    [id, type, first, last, `${first} ${last}`, active],
  );
  const { id: roleId } = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [role]);
  await execute(
    'INSERT INTO user_roles (user_type, user_id, role_id, is_primary) VALUES (?, ?, ?, 1)',
    [type, id, roleId],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [roleId, id]);
  return id;
}

const tokenFor = (userId, userType, roleSlug) =>
  signAuthToken({ userType, userId, canonicalUserId: userId, roleSlug }, false);

async function createGroup(name, parentId = null) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO \`groups\` (id, slug, name, kind, parent_group_id, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'class', ?, 1, NOW(), NOW())`,
    [id, `${name}-${stamp}`.toLowerCase(), `${name} ${stamp}`, parentId],
  );
  return id;
}

const join = (groupId, userId, type = 'student') =>
  execute('INSERT INTO group_members (group_id, user_id, user_type) VALUES (?, ?, ?)', [
    groupId,
    userId,
    type,
  ]);

/** `token` : jeton ou promesse de jeton (`signAuthToken` est asynchrone). */
const compose = async (token, groupId, body) =>
  request(app)
    .post(`/api/groups/${groupId}/teams/compose`)
    .set('Authorization', `Bearer ${await token}`)
    .send(body);

before(async () => {
  await initSchema();
  adminToken = await ensureAdminTeacherAuthToken({ elevated: true });
  const eleve = (first, active) =>
    createUser({ type: 'student', role: 'eleve_novice', first, last: 'Fictif', active });
  const prof = (last) => createUser({ type: 'teacher', role: 'prof_classe', first: 'Prof', last });
  ids.classe = await createGroup('EquipesA');
  ids.demiGroupe = await createGroup('EquipesA1', ids.classe);
  ids.autre = await createGroup('EquipesB');
  ids.eleves = [];
  for (let i = 0; i < 7; i += 1) {
    const id = await eleve(`Eleve${i}`);
    ids.eleves.push(id);
    await join(ids.classe, id);
  }
  // Un élève du seul demi-groupe compte ; un compte inactif et le prof, non.
  ids.duDemiGroupe = await eleve('Eleve7');
  await join(ids.demiGroupe, ids.duDemiGroupe);
  await join(ids.classe, await eleve('Parti', 0));
  ids.profDeLaClasse = await prof('Dedans');
  await join(ids.classe, ids.profDeLaClasse, 'teacher');
  ids.profAilleurs = await prof('Dehors');
  await join(ids.autre, ids.profAilleurs, 'teacher');
});

test('le prof de la classe compose les équipes de ses élèves actifs, sous-groupes compris', async () => {
  const token = tokenFor(ids.profDeLaClasse, 'teacher', 'prof_classe');
  const body = {
    team_count: 3,
    absent_user_ids: [ids.eleves[0]],
    together: [[ids.eleves[1], ids.eleves[2]]],
    seed: 'sente-2000',
  };
  const res = await compose(token, ids.classe, body);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.group.id, ids.classe);
  assert.equal(res.body.seed, 'sente-2000');
  const members = res.body.teams.flatMap((t) => t.members.map((m) => m.user_id));
  assert.deepEqual([...members].sort(), [...ids.eleves.slice(1), ids.duDemiGroupe].sort());
  assert.match(res.body.teams[0].members[0].label, /^Eleve\d F\.$/);
  assert.equal(JSON.stringify(res.body).includes('Fictif'), false);

  const again = await compose(token, ids.classe, body);
  assert.deepEqual(again.body, res.body);
});

test('refusés : élève, prof d’une autre classe, personne non connectée', async () => {
  const body = { team_count: 2 };
  const student = await compose(
    tokenFor(ids.eleves[0], 'student', 'eleve_novice'),
    ids.classe,
    body,
  );
  assert.equal(student.status, 403);
  assert.equal(student.body.teams, undefined);
  const outsider = await compose(
    tokenFor(ids.profAilleurs, 'teacher', 'prof_classe'),
    ids.classe,
    body,
  );
  assert.equal(outsider.status, 403);
  assert.equal(outsider.body.error, 'Groupe hors périmètre');
  const anonymous = await request(app).post(`/api/groups/${ids.classe}/teams/compose`).send(body);
  assert.equal(anonymous.status, 401);
});

test('participation : tâches validées prises en compte, jamais renvoyées', async () => {
  const taskId = crypto.randomUUID();
  await execute(
    "INSERT INTO tasks (id, title, status, required_students) VALUES (?, 'Tâche équipes', 'validated', 4)",
    [taskId],
  );
  // Quatre élèves ont validé une tâche, quatre aucune : deux de chaque par équipe de quatre.
  const actifs = ids.eleves.slice(0, 4);
  for (const id of actifs) {
    await execute(
      `INSERT INTO task_assignments (task_id, student_id, student_first_name, student_last_name, assigned_at)
       VALUES (?, ?, 'Eleve', 'Fictif', NOW())`,
      [taskId, id],
    );
  }
  for (const seed of ['aube-1001', 'aube-1002', 'aube-1003']) {
    const res = await compose(adminToken, ids.classe, {
      team_size: 4,
      balance: 'participation',
      seed,
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    for (const team of res.body.teams) {
      const n = team.members.filter((m) => actifs.includes(m.user_id)).length;
      assert.equal(n, 2);
    }
    assert.deepEqual(Object.keys(res.body).sort(), [
      'group',
      'seed',
      'student_count',
      'teams',
      'warnings',
    ]);
  }
  await execute('DELETE FROM task_assignments WHERE task_id = ?', [taskId]);
  await execute('DELETE FROM tasks WHERE id = ?', [taskId]);
});

test('demandes invalides : 400 ; groupe inconnu : 404', async () => {
  for (const body of [
    {},
    { team_count: 2, team_size: 2 },
    { team_count: 1 },
    { team_count: 2.5 },
    { team_count: 50 },
    { team_count: 2, balance: 'moyenne' },
    { team_count: 2, together: [[ids.eleves[0], ids.eleves[0]]] },
    { team_count: 2, together: [[ids.eleves[0], ids.profAilleurs]] },
  ]) {
    const res = await compose(adminToken, ids.classe, body);
    assert.equal(res.status, 400, JSON.stringify([body, res.body]));
    assert.ok(res.body.error);
  }
  assert.equal((await compose(adminToken, crypto.randomUUID(), { team_count: 2 })).status, 404);
});
