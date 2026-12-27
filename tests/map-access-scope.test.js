'use strict';

/**
 * Périmètre cartes de bout en bout : ce qu'un élève borné par le périmètre de son groupe
 * (`group_scopes`) voit et ne voit plus, et ce qui reste délibérément non borné — lecture
 * sans session (visite publique) et comptes profs.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const crypto = require('node:crypto');
const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { clearMapAccessCache } = require('../lib/mapAccess');
const { invalidateMapsListCache } = require('../routes/maps');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');

const stamp = Date.now();
const MAP_IN = `scope-in-${stamp}`;
const MAP_OUT = `scope-out-${stamp}`;
const ZONE_IN = `zone-in-${stamp}`;
const ZONE_OUT = `zone-out-${stamp}`;
const MARKER_OUT = `marker-out-${stamp}`;

/** Élève novice (aucune permission prof), rattaché à `groupId` s'il est fourni. */
async function createStudent({ groupId = null } = {}) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users
      (id, user_type, legacy_user_id, email, pseudo, first_name, last_name, display_name,
       password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'student', NULL, NULL, NULL, 'Scope', ?, ?, NULL, 'local', 1, NOW(), NOW())`,
    [id, `Eleve${stamp}`, `Scope Eleve${stamp}`],
  );
  const role = await queryOne("SELECT id FROM roles WHERE slug = 'eleve_novice' LIMIT 1");
  assert.ok(role?.id);
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary)
     VALUES ('student', ?, ?, 1)
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
  if (groupId) {
    await execute(
      `INSERT INTO group_members (group_id, user_id, user_type) VALUES (?, ?, 'student')`,
      [groupId, id],
    );
  }
  clearMapAccessCache();
  const token = await signAuthToken({
    product: 'foret',
    userType: 'student',
    userId: id,
    roleSlug: 'eleve_novice',
    permissions: [],
  });
  return { id, token };
}

let groupId;
let adminToken;

test.before(async () => {
  await initSchema();
  adminToken = await ensureAdminTeacherAuthToken({ elevated: true });

  await execute(
    'INSERT INTO maps (id, label, map_image_url, sort_order, is_active) VALUES (?, ?, NULL, 900, 1), (?, ?, NULL, 901, 1)',
    [MAP_IN, `Périmètre dedans ${stamp}`, MAP_OUT, `Périmètre dehors ${stamp}`],
  );
  await execute('INSERT INTO zones (id, map_id, name) VALUES (?, ?, ?), (?, ?, ?)', [
    ZONE_IN,
    MAP_IN,
    `Zone dedans ${stamp}`,
    ZONE_OUT,
    MAP_OUT,
    `Zone dehors ${stamp}`,
  ]);
  await execute(
    'INSERT INTO map_markers (id, map_id, x_pct, y_pct, label, created_at) VALUES (?, ?, 10, 10, ?, ?)',
    [MARKER_OUT, MAP_OUT, `Repère dehors ${stamp}`, new Date()],
  );

  groupId = `grp-scope-${stamp}`;
  await execute(
    "INSERT INTO `groups` (id, slug, name, kind, is_active) VALUES (?, ?, ?, 'class', 1)",
    [groupId, `grp-scope-${stamp}`, `Classe périmètre ${stamp}`],
  );
  await execute('INSERT INTO group_scopes (group_id, map_id, project_id) VALUES (?, ?, NULL)', [
    groupId,
    MAP_IN,
  ]);

  invalidateMapsListCache();
  clearMapAccessCache();
});

test.after(async () => {
  await execute('DELETE FROM group_scopes WHERE group_id = ?', [groupId]);
  await execute('DELETE FROM group_members WHERE group_id = ?', [groupId]);
  await execute('DELETE FROM `groups` WHERE id = ?', [groupId]);
  await execute('DELETE FROM map_markers WHERE map_id IN (?, ?)', [MAP_IN, MAP_OUT]);
  await execute('DELETE FROM zones WHERE map_id IN (?, ?)', [MAP_IN, MAP_OUT]);
  await execute('DELETE FROM users WHERE first_name = ? AND last_name = ?', [
    'Scope',
    `Eleve${stamp}`,
  ]);
  await execute('DELETE FROM maps WHERE id IN (?, ?)', [MAP_IN, MAP_OUT]);
  invalidateMapsListCache();
  clearMapAccessCache();
});

test('Périmètre cartes: GET /api/maps ne renvoie que les cartes du groupe', async () => {
  const student = await createStudent({ groupId });
  const res = await request(app)
    .get('/api/maps')
    .set('Authorization', `Bearer ${student.token}`)
    .expect(200);
  const ids = res.body.map((m) => m.id);
  assert.ok(ids.includes(MAP_IN), 'la carte du périmètre doit rester visible');
  assert.ok(!ids.includes(MAP_OUT), 'la carte hors périmètre doit disparaître');
});

test('Périmètre cartes: prof et lecture anonyme ne sont pas bornés', async () => {
  const teacher = await request(app)
    .get('/api/maps')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const teacherIds = teacher.body.map((m) => m.id);
  assert.ok(teacherIds.includes(MAP_IN) && teacherIds.includes(MAP_OUT));

  const anonymous = await request(app).get('/api/maps').expect(200);
  const anonymousIds = anonymous.body.map((m) => m.id);
  assert.ok(anonymousIds.includes(MAP_IN) && anonymousIds.includes(MAP_OUT));
});

test("Périmètre cartes: un élève sans groupe n'est pas borné", async () => {
  const student = await createStudent({});
  const res = await request(app)
    .get('/api/maps')
    .set('Authorization', `Bearer ${student.token}`)
    .expect(200);
  const ids = res.body.map((m) => m.id);
  assert.ok(ids.includes(MAP_IN) && ids.includes(MAP_OUT));
});

test('Périmètre cartes: les zones hors périmètre sont refusées et masquées', async () => {
  const student = await createStudent({ groupId });
  const auth = { Authorization: `Bearer ${student.token}` };

  await request(app).get(`/api/zones?map_id=${MAP_IN}`).set(auth).expect(200);

  const refused = await request(app).get(`/api/zones?map_id=${MAP_OUT}`).set(auth).expect(403);
  assert.strictEqual(refused.body.code, 'MAP_OUT_OF_SCOPE');

  // Sans `map_id`, la liste complète est ramenée au périmètre : la garde ne doit pas
  // tenir à la présence du paramètre.
  const list = await request(app).get('/api/zones').set(auth).expect(200);
  const zoneIds = list.body.map((z) => z.id);
  assert.ok(zoneIds.includes(ZONE_IN));
  assert.ok(!zoneIds.includes(ZONE_OUT));

  // Accès direct par identifiant : la carte est relue en base.
  await request(app).get(`/api/zones/${ZONE_IN}`).set(auth).expect(200);
  const detail = await request(app).get(`/api/zones/${ZONE_OUT}`).set(auth).expect(403);
  assert.strictEqual(detail.body.code, 'MAP_OUT_OF_SCOPE');

  // La visite publique (sans session) garde l'accès complet.
  await request(app).get(`/api/zones/${ZONE_OUT}`).expect(200);
});

test('Périmètre cartes: les repères hors périmètre sont refusés et masqués', async () => {
  const student = await createStudent({ groupId });
  const auth = { Authorization: `Bearer ${student.token}` };

  const refused = await request(app)
    .get(`/api/map/markers?map_id=${MAP_OUT}`)
    .set(auth)
    .expect(403);
  assert.strictEqual(refused.body.code, 'MAP_OUT_OF_SCOPE');

  const list = await request(app).get('/api/map/markers').set(auth).expect(200);
  assert.ok(!list.body.map((m) => m.id).includes(MARKER_OUT));
});

// --- Tâches, projets, réseau trophique, lieux réservés (27/12/2026) --------------------------

const TASK = { in: `t-in-${stamp}`, out: `t-out-${stamp}`, libre: `t-libre-${stamp}` };
const PROJECT_OUT = `p-out-${stamp}`;

async function semerTaches() {
  await execute('DELETE FROM tasks WHERE id IN (?, ?, ?)', Object.values(TASK));
  await execute('DELETE FROM task_projects WHERE id = ?', [PROJECT_OUT]);
  await execute(
    "INSERT INTO task_projects (id, map_id, title, status, created_at) VALUES (?, ?, 'Projet dehors', 'active', NOW())",
    [PROJECT_OUT, MAP_OUT],
  );
  for (const [id, mapId, projet] of [
    [TASK.in, MAP_IN, null],
    [TASK.out, MAP_OUT, PROJECT_OUT],
    [TASK.libre, null, null],
  ]) {
    await execute(
      `INSERT INTO tasks (id, title, map_id, project_id, required_students, status, created_at)
       VALUES (?, ?, ?, ?, 3, 'available', NOW())`,
      [id, `Tâche ${id}`, mapId, projet],
    );
  }
  await execute('INSERT INTO task_zones (task_id, zone_id) VALUES (?, ?)', [TASK.out, ZONE_OUT]);
}

const lire = (chemin, token) => {
  const r = request(app).get(chemin);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

test('tâches et projets : bornés au périmètre du groupe, sauf ceux où l’élève est engagé', async () => {
  await semerTaches();
  const eleve = await createStudent({ groupId });
  const mesTaches = async (token) =>
    (await lire('/api/tasks?limit=500', token).expect(200)).body.items
      .map((t) => t.id)
      .filter((id) => Object.values(TASK).includes(id))
      .sort();
  const mesProjets = async (token) =>
    (await lire('/api/task-projects', token).expect(200)).body.some((p) => p.id === PROJECT_OUT);

  assert.deepEqual(await mesTaches(eleve.token), [TASK.in, TASK.libre].sort());
  assert.deepEqual(await mesTaches(adminToken), Object.values(TASK).sort());
  assert.deepEqual(await mesTaches(null), Object.values(TASK).sort());
  assert.equal(await mesProjets(eleve.token), false);
  assert.equal(await mesProjets(adminToken), true);

  const refus = await lire(`/api/tasks/${TASK.out}`, eleve.token).expect(403);
  assert.equal(refus.body.code, 'MAP_OUT_OF_SCOPE');
  await lire(`/api/task-projects/${PROJECT_OUT}`, eleve.token).expect(403);
  await lire(`/api/tasks/${TASK.in}`, eleve.token).expect(200);
  const inscription = await request(app)
    .post(`/api/tasks/${TASK.out}/assign`)
    .set('Authorization', `Bearer ${eleve.token}`)
    .send({ studentId: eleve.id });
  assert.equal(inscription.status, 403);

  // Inscrit par un prof : la tâche et son projet redeviennent lisibles.
  await execute(
    `INSERT INTO task_assignments (task_id, student_id, student_first_name, student_last_name, assigned_at)
     VALUES (?, ?, 'Scope', ?, NOW())`,
    [TASK.out, eleve.id, `Eleve${stamp}`],
  );
  assert.deepEqual(await mesTaches(eleve.token), Object.values(TASK).sort());
  assert.equal(await mesProjets(eleve.token), true);
  await lire(`/api/tasks/${TASK.out}`, eleve.token).expect(200);
});

test('réseau trophique : carte ou zone hors périmètre refusée, lecture sans compte inchangée', async () => {
  const eleve = await createStudent({ groupId });
  await lire(`/api/food-web?mapId=${MAP_OUT}`, eleve.token).expect(403);
  await lire(`/api/food-web?zoneId=${ZONE_OUT}`, eleve.token).expect(403);
  await lire(`/api/food-web?mapId=${MAP_IN}`, eleve.token).expect(200);
  await lire(`/api/food-web?mapId=${MAP_OUT}`, null).expect(200);
  await request(app)
    .post('/api/clades/activity/subtree')
    .set('Authorization', `Bearer ${eleve.token}`)
    .send({ mapId: MAP_OUT, count: 3 })
    .expect(403);
});

test('lieu réservé : son nom ne sort ni par une tâche, ni par un projet, ni par un tutoriel', async () => {
  await semerTaches();
  const secret = `zone-secrete-${stamp}`;
  const nom = `Zone secrète ${stamp}`;
  await execute(
    'INSERT INTO zones (id, map_id, name, visible_role_slugs) VALUES (?, ?, ?, \'["admin"]\')',
    [secret, MAP_IN, nom],
  );
  await execute('INSERT INTO task_zones (task_id, zone_id) VALUES (?, ?), (?, ?)', [
    TASK.in,
    secret,
    TASK.in,
    ZONE_IN,
  ]);
  await execute('INSERT INTO project_zones (project_id, zone_id) VALUES (?, ?)', [
    PROJECT_OUT,
    secret,
  ]);
  const tuto = await execute(
    "INSERT INTO tutorials (title, slug, type, is_active, created_at, updated_at) VALUES (?, ?, 'html', 1, NOW(), NOW())",
    [`Tuto ${stamp}`, `tuto-${stamp}`],
  );
  await execute('INSERT INTO tutorial_zones (tutorial_id, zone_id) VALUES (?, ?)', [
    tuto.insertId,
    secret,
  ]);
  await execute('INSERT INTO task_tutorials (task_id, tutorial_id) VALUES (?, ?)', [
    TASK.in,
    tuto.insertId,
  ]);
  try {
    const eleve = await createStudent();
    const chemins = [
      '/api/tasks?limit=500',
      `/api/tasks/${TASK.in}`,
      '/api/task-projects',
      `/api/task-projects/${PROJECT_OUT}`,
      '/api/tutorials',
      `/api/tutorials/${tuto.insertId}`,
      `/api/tutorials/${tuto.insertId}/linked-tasks`,
    ];
    for (const chemin of chemins) {
      for (const token of [eleve.token, null]) {
        const res = await lire(chemin, token).expect(200);
        assert.ok(!JSON.stringify(res.body).includes(nom), chemin);
        assert.ok(!JSON.stringify(res.body).includes(secret), chemin);
      }
      const admin = await lire(chemin, adminToken).expect(200);
      if (!chemin.endsWith('linked-tasks')) {
        assert.ok(JSON.stringify(admin.body).includes(nom), `${chemin} (admin)`);
      }
    }
    const detail = await lire(`/api/tasks/${TASK.in}`, eleve.token).expect(200);
    assert.deepEqual(detail.body.zone_ids, [ZONE_IN]);
    assert.equal(detail.body.zone_name, `Zone dedans ${stamp}`);
    await lire(`/api/food-web?zoneId=${secret}`, eleve.token).expect(404);

    // Observer sur un lieu qu'on ne voit pas : refusé comme un lieu inconnu, sans le nommer.
    const plante = await queryOne('SELECT id FROM plants LIMIT 1');
    const observation = await request(app)
      .post('/api/species-observations')
      .set('Authorization', `Bearer ${eleve.token}`)
      .send({ map_id: MAP_IN, zone_id: secret, plant_id: plante.id, text: 'Vue ici' });
    assert.ok([400, 404].includes(observation.status), JSON.stringify(observation.body));
    assert.ok(!JSON.stringify(observation.body).includes(nom));

    const article = await request(app)
      .post('/api/user-journal/me/articles')
      .set('Authorization', `Bearer ${eleve.token}`)
      .send({ title: 'Essai', bodyMarkdown: 'Texte', zoneId: secret });
    assert.equal(article.status, 400);
    assert.equal(article.body.error, 'Zone introuvable');
  } finally {
    await execute('DELETE FROM tasks WHERE id IN (?, ?, ?)', Object.values(TASK));
    await execute('DELETE FROM task_projects WHERE id = ?', [PROJECT_OUT]);
    await execute('DELETE FROM tutorials WHERE id = ?', [tuto.insertId]);
  }
});
