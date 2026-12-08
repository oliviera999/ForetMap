'use strict';
const { tasksListItems } = require('./helpers/tasksListResponse');

require('./helpers/setup');
require('dotenv').config();
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureRbacBootstrap } = require('../lib/rbac');

let teacherToken;
// Tout ce que le fichier crée est supprimé en fin de passage, même si une assertion échoue :
// la base de test est réutilisée d'un `npm test` à l'autre et ne doit pas grossir ici.
const createdTaskIds = [];
const createdProjectIds = [];

async function createTask(body) {
  const res = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ required_students: 1, map_id: 'foret', ...body })
    .expect(201);
  createdTaskIds.push(res.body.id);
  return res.body;
}

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  const loginEmail = String(process.env.TEACHER_ADMIN_EMAIL || '').trim();
  const teacher = await queryOne(
    "SELECT id FROM users WHERE user_type = 'teacher' AND LOWER(email) = LOWER(?) LIMIT 1",
    [loginEmail],
  );
  const adminRole = await queryOne("SELECT id FROM roles WHERE slug = 'admin' LIMIT 1");
  assert.ok(teacher?.id, 'Compte admin enseignant introuvable');
  assert.ok(adminRole?.id, 'Rôle admin introuvable');
  teacherToken = await signAuthToken(
    {
      userType: 'teacher',
      userId: teacher.id,
      canonicalUserId: teacher.id,
      roleId: adminRole.id,
      roleSlug: 'admin',
      roleDisplayName: 'Administrateur',
      elevated: false,
    },
    false,
  );
});

after(async () => {
  if (createdTaskIds.length) {
    await execute(
      `DELETE FROM tasks WHERE id IN (${createdTaskIds.map(() => '?').join(',')})`,
      createdTaskIds,
    );
  }
  for (const projectId of createdProjectIds) {
    await execute('DELETE FROM task_projects WHERE id = ?', [projectId]);
  }
});

describe('Tâches — importance_level', () => {
  it('POST /api/tasks refuse une importance invalide', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `Tâche importance invalide ${Date.now()}`,
        required_students: 1,
        map_id: 'foret',
        importance_level: 'urgentissime',
      })
      .expect(400);
    assert.ok(
      String(res.body?.error || '').includes('importance') ||
        String(res.body?.error || '').includes('Importance'),
    );
  });

  it('POST puis PUT gèrent importance_level (null explicite)', async () => {
    const task = await createTask({
      title: `Tâche importance OK ${Date.now()}`,
      importance_level: 'high',
    });
    assert.strictEqual(task.importance_level, 'high');

    const cleared = await request(app)
      .put(`/api/tasks/${task.id}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ importance_level: null })
      .expect(200);
    assert.strictEqual(cleared.body.importance_level, null);
  });

  it('GET /api/tasks trie par importance puis date limite (même carte)', async () => {
    const ts = Date.now();
    const due = '2035-06-15';
    // Projet dédié : filtrée par `project_id`, la liste ne ramène que les trois tâches du test.
    // Sans ce filtre, la tâche sans importance (triée en dernier, échéance lointaine) sortait
    // de la page dès que la carte comptait plus de tâches que le plafond de liste (500).
    const project = await request(app)
      .post('/api/task-projects')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ map_id: 'foret', title: `Projet importance ${ts}` })
      .expect(201);
    createdProjectIds.push(project.body.id);
    const inProject = { project_id: project.body.id, due_date: due };

    // Création dans l'ordre inverse du tri attendu.
    const none = await createTask({ ...inProject, title: `imp-${ts}-none` });
    const low = await createTask({
      ...inProject,
      title: `imp-${ts}-low`,
      importance_level: 'low',
    });
    const abs = await createTask({
      ...inProject,
      title: `imp-${ts}-abs`,
      importance_level: 'absolute',
    });

    const list = await request(app)
      .get('/api/tasks')
      .query({ map_id: 'foret', project_id: project.body.id })
      .expect(200);
    assert.deepStrictEqual(
      tasksListItems(list.body).map((t) => t.id),
      [abs.id, low.id, none.id],
    );
  });
});
