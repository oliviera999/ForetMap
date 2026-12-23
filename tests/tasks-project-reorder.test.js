'use strict';
const { tasksListItems, isolateTasksForList } = require('./helpers/tasksListResponse');

require('./helpers/setup');
require('dotenv').config();
const { describe, it, before, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');

let teacherToken;

async function refreshAdminTeacherToken() {
  const loginEmail = String(process.env.TEACHER_ADMIN_EMAIL || '').trim();
  const teacher = await queryOne(
    "SELECT id FROM users WHERE user_type = 'teacher' AND LOWER(email) = LOWER(?) LIMIT 1",
    [loginEmail],
  );
  const adminRole = await queryOne("SELECT id FROM roles WHERE slug = 'admin' LIMIT 1");
  assert.ok(teacher?.id, 'Compte admin enseignant introuvable');
  assert.ok(adminRole?.id, 'Rôle admin introuvable');
  const login = await request(app)
    .post('/api/auth/login')
    .send({
      identifier: loginEmail,
      password: process.env.TEACHER_ADMIN_PASSWORD,
    })
    .expect(200);
  // Un compte connecté possède directement les droits de son rôle (plus d'élévation par PIN).
  return login.body.authToken;
}

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  teacherToken = await refreshAdminTeacherToken();
});

beforeEach(async () => {
  teacherToken = await refreshAdminTeacherToken();
});

describe('Tâches — réordonnancement global', () => {
  it('POST /api/tasks/reorder densifie sort_order et influence GET /api/tasks', async (t) => {
    const ts = Date.now();
    const t1 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: `global-${ts}-1`, required_students: 1, map_id: 'foret' })
      .expect(201);
    const t2 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: `global-${ts}-2`, required_students: 1, map_id: 'foret' })
      .expect(201);
    const t3 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: `global-${ts}-3`, required_students: 1, map_id: 'foret' })
      .expect(201);

    await request(app)
      .post('/api/tasks/reorder')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ task_ids: [t3.body.id, t1.body.id, t2.body.id], map_id: 'foret' })
      .expect(200);

    // Rangées dans un projet seulement après le réordonnancement global, pour relire la liste.
    const isolated = await isolateTasksForList([t1.body.id, t2.body.id, t3.body.id]);
    t.after(isolated.cleanup);
    const list = await request(app).get(`${isolated.listPath}&map_id=foret`).expect(200);
    assert.deepStrictEqual(
      tasksListItems(list.body).map((row) => row.id),
      [t3.body.id, t1.body.id, t2.body.id],
    );

    const so3 = await queryOne('SELECT sort_order FROM tasks WHERE id = ?', [t3.body.id]);
    const so1 = await queryOne('SELECT sort_order FROM tasks WHERE id = ?', [t1.body.id]);
    assert.equal(Number(so3.sort_order), 1);
    assert.equal(Number(so1.sort_order), 2);
  });

  it('POST /api/tasks/reorder refuse une tâche archivée', async () => {
    const ts = Date.now();
    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: `global-arch-${ts}`, required_students: 1, map_id: 'foret' })
      .expect(201);
    await request(app)
      .post(`/api/tasks/${created.body.id}/archive`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    await request(app)
      .post('/api/tasks/reorder')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ task_ids: [created.body.id] })
      .expect(400);
  });
});

describe('Tâches — réordonnancement projet', () => {
  it('POST /api/tasks/reorder-project persiste sort_order et influence GET /api/tasks', async () => {
    const ts = Date.now();
    const project = await request(app)
      .post('/api/task-projects')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        map_id: 'foret',
        title: `Projet ordre ${ts}`,
      })
      .expect(201);

    const t1 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `ordre-${ts}-1`,
        required_students: 1,
        map_id: 'foret',
        project_id: project.body.id,
      })
      .expect(201);
    const t2 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `ordre-${ts}-2`,
        required_students: 1,
        map_id: 'foret',
        project_id: project.body.id,
      })
      .expect(201);
    const t3 = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `ordre-${ts}-3`,
        required_students: 1,
        map_id: 'foret',
        project_id: project.body.id,
      })
      .expect(201);

    await request(app)
      .post('/api/tasks/reorder-project')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        project_id: project.body.id,
        task_ids: [t3.body.id, t1.body.id, t2.body.id],
      })
      .expect(200);

    const sortedRows = await request(app)
      .get('/api/tasks')
      .query({ map_id: 'foret', project_id: project.body.id })
      .expect(200);
    const ids = tasksListItems(sortedRows.body).map((row) => row.id);
    assert.deepStrictEqual(ids, [t3.body.id, t1.body.id, t2.body.id]);
  });

  it('permet de rattacher une tâche à un projet puis de la placer par ordre', async () => {
    const ts = Date.now();
    const project = await request(app)
      .post('/api/task-projects')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        map_id: 'foret',
        title: `Projet rattachement ${ts}`,
      })
      .expect(201);

    const existing = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `rattache-${ts}-existing`,
        required_students: 1,
        map_id: 'foret',
        project_id: project.body.id,
      })
      .expect(201);
    const toAttach = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: `rattache-${ts}-outside`,
        required_students: 1,
        map_id: 'foret',
      })
      .expect(201);

    await request(app)
      .put(`/api/tasks/${toAttach.body.id}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ project_id: project.body.id })
      .expect(200);

    await request(app)
      .post('/api/tasks/reorder-project')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        project_id: project.body.id,
        task_ids: [existing.body.id, toAttach.body.id],
      })
      .expect(200);

    const list = await request(app)
      .get('/api/tasks')
      .query({ map_id: 'foret', project_id: project.body.id })
      .expect(200);
    assert.deepStrictEqual(
      tasksListItems(list.body).map((row) => row.id),
      [existing.body.id, toAttach.body.id],
    );
  });
});
