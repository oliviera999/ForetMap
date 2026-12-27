'use strict';

/**
 * Règles ForêtMap écrites à deux endroits qui ne disaient plus la même chose (relevé du
 * 27/12/2026, `docs/AUDIT_COMMENTAIRES_DOC_CODE_MORT_DUPLICATION_2026-12-26.md`) : copies de
 * tâches, tâches archivées au bilan, écriture sur une lecture périmée, espaces d'un mot de passe,
 * fichiers d'un compte de personnel, droits « .all » d'un profil sans vue globale.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const { app } = require('../server');
const { initSchema, initDatabase, queryOne, queryAll, execute } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { setStudentPrimaryRole } = require('./helpers/studentRoles');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { signAuthToken } = require('../middleware/requireTeacher');
const { recomputeUserRole } = require('../lib/effectiveRole');
const { currentLocalDateOnly, dueDateForCopy } = require('../lib/taskRouteHelpers');
const { updateTask } = require('../lib/tasks/taskService');
const { passwordMatches, readPasswordInput } = require('../lib/auth/passwordInput');
const { comparePasswordConstantTime } = require('../lib/auth/timingEqualizer');
const { deleteTeacherById } = require('../lib/teacherDeletion');
const { getAbsolutePath, writeBufferToDisk } = require('../lib/uploads');
const { fetchAssignmentStatusCountsByStudent } = require('../lib/stats/statsReadModel');
const { studentActivity } = require('../lib/mcp/domains/students');

const stamp = `${Date.now()}`;
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
let adminToken;
let eleve;
let autreEleve;

async function creerCompte(userType, roleId = null) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, first_name, last_name, display_name, password_hash,
                        auth_provider, assigned_role_id, is_active, created_at, updated_at)
     VALUES (?, ?, 'Regle', ?, ?, 'x', 'local', ?, 1, NOW(), NOW())`,
    [id, userType, `R${id.slice(0, 8)}`, `Regle ${id.slice(0, 8)}`, roleId],
  );
  if (userType === 'student') await setStudentPrimaryRole(id, 'eleve_novice');
  else await recomputeUserRole(id);
  return { id, token: await signAuthToken({ userType, userId: id, canonicalUserId: id }) };
}

async function creerTache(champs = {}) {
  const id = crypto.randomUUID();
  const ligne = {
    id,
    title: `Règle ${stamp} ${id.slice(0, 4)}`,
    description: '',
    map_id: 'foret',
    required_students: 1,
    status: 'available',
    created_at: '2026-01-01 08:00:00',
    ...champs,
  };
  const cles = Object.keys(ligne);
  await execute(
    `INSERT INTO tasks (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`,
    Object.values(ligne),
  );
  return id;
}

const inscrire = (taskId, studentId) =>
  execute(
    `INSERT INTO task_assignments (task_id, student_id, student_first_name, student_last_name, assigned_at)
     VALUES (?, ?, 'Regle', 'Test', NOW())`,
    [taskId, studentId],
  );

test.before(async () => {
  await initSchema();
  await initDatabase();
  await ensureRbacBootstrap();
  adminToken = await ensureAdminTeacherAuthToken({ elevated: true });
  eleve = await creerCompte('student');
  autreEleve = await creerCompte('student');
});

test('échéance d’une copie : une date passée est retirée, une date à venir est gardée', () => {
  assert.equal(dueDateForCopy('2020-01-01'), null);
  assert.equal(dueDateForCopy(null), null);
  assert.equal(dueDateForCopy('2999-01-01'), '2999-01-01');
  assert.equal(dueDateForCopy(currentLocalDateOnly()), currentLocalDateOnly());
});

test('projet recopié : ses tâches gardent groupe, séance et référents, sans naître en retard', async () => {
  const groupId = crypto.randomUUID();
  await execute(
    "INSERT INTO `groups` (id, slug, name, kind, is_active) VALUES (?, ?, 'Règle', 'class', 1)",
    [groupId, `regle-${groupId.slice(0, 8)}`],
  );
  const sessionId = crypto.randomUUID();
  await execute(
    "INSERT INTO pedago_sessions (id, slug, title, template_key, config_json, steps_json) VALUES (?, ?, 'Séance règle', 'libre', '{}', '[]')",
    [sessionId, `regle-${sessionId.slice(0, 8)}`],
  );
  const projectId = crypto.randomUUID();
  await execute(
    "INSERT INTO task_projects (id, map_id, title, status, created_at) VALUES (?, 'foret', 'Projet règle', 'active', NOW())",
    [projectId],
  );
  const taskId = await creerTache({
    project_id: projectId,
    group_id: groupId,
    pedago_session_id: sessionId,
    start_date: '2020-01-01',
    due_date: '2020-01-08',
  });
  await execute(
    "INSERT INTO task_referents (task_id, user_id, source, added_at) VALUES (?, ?, 'auto', NOW())",
    [taskId, eleve.id],
  );

  const projet = await request(app)
    .post(`/api/task-projects/${projectId}/duplicate`)
    .set(bearer(adminToken))
    .send({});
  assert.equal(projet.status, 201, JSON.stringify(projet.body));
  const copies = await queryAll(
    'SELECT * FROM tasks WHERE title = (SELECT title FROM tasks WHERE id = ?) AND id <> ?',
    [taskId, taskId],
  );
  assert.equal(copies.length, 1);
  assert.equal(copies[0].group_id, groupId);
  assert.equal(copies[0].pedago_session_id, sessionId);
  assert.equal(copies[0].due_date, null);
  const seule = await request(app)
    .post(`/api/tasks/${taskId}/duplicate`)
    .set(bearer(adminToken))
    .send({});
  assert.equal(seule.status, 201, JSON.stringify(seule.body));
  for (const id of [copies[0].id, seule.body.id]) {
    const referents = await queryAll(
      'SELECT user_id, source FROM task_referents WHERE task_id = ?',
      [id],
    );
    assert.deepEqual(
      referents.map((r) => [r.user_id, r.source]),
      [[eleve.id, 'auto']],
      'un référent posé par l’outil le reste dans la copie',
    );
  }
});

test('bilan d’un élève : validée puis archivée compte, archivée sans validation ne compte plus', async () => {
  const compte = await creerCompte('student');
  await inscrire(
    await creerTache({ status: 'validated', archived_at: '2026-06-01 08:00:00' }),
    compte.id,
  );
  await inscrire(
    await creerTache({ status: 'in_progress', archived_at: '2026-06-01 08:00:00' }),
    compte.id,
  );
  await inscrire(await creerTache({ status: 'in_progress' }), compte.id);

  const stats = await fetchAssignmentStatusCountsByStudent({ all: false, studentIds: [compte.id] });
  assert.deepEqual(stats.get(compte.id), { total: 2, done: 1, pending: 1, submitted: 0 });
  const moi = await request(app).get(`/api/stats/me/${compte.id}`).set(bearer(compte.token));
  assert.equal(moi.status, 200, JSON.stringify(moi.body));
  assert.equal(moi.body.assignments.length, 2);

  const connecteur = await studentActivity(compte.id);
  const parStatut = Object.fromEntries(
    connecteur.tasks.by_status.map((r) => [r.status, Number(r.n)]),
  );
  assert.deepEqual(parStatut, { validated: 1, in_progress: 1 }, 'le connecteur compte pareil');
});

test('PUT d’une tâche dont l’état vient de changer : 409, rien n’est écrit', async () => {
  const taskId = await creerTache({ status: 'done' });
  const auth = {
    userType: 'teacher',
    userId: 'regle',
    permissions: ['tasks.manage', 'tasks.validate'],
  };
  const deuxFois = await Promise.allSettled([
    updateTask({ taskId, body: { status: 'validated' }, auth }),
    updateTask({ taskId, body: { status: 'validated' }, auth }),
  ]);
  const refus = deuxFois.filter((r) => r.status === 'rejected');
  assert.ok(refus.length <= 1, JSON.stringify(deuxFois.map((r) => r.reason?.message || 'ok')));
  for (const r of refus) assert.equal(r.reason.status, 409);
  const row = await queryOne('SELECT status FROM tasks WHERE id = ?', [taskId]);
  assert.equal(row.status, 'validated');
});

test('mot de passe : la saisie est gardée telle quelle, l’ancienne forme rognée reste acceptée', async () => {
  assert.equal(readPasswordInput('  deux espaces '), '  deux espaces ');
  assert.equal(readPasswordInput('   '), null);
  assert.equal(readPasswordInput(undefined), null);
  const intact = await bcrypt.hash(' avec espace ', 4);
  const rogne = await bcrypt.hash('avec espace', 4);
  assert.equal(await passwordMatches(' avec espace ', intact), true);
  assert.equal(await passwordMatches('avec espace', intact), false);
  assert.equal(await passwordMatches('avec espace ', rogne), true);
  assert.equal(await comparePasswordConstantTime('avec espace ', rogne), true);
  assert.equal(await passwordMatches('x', null), false);
});

test('compte de personnel supprimé : ses photos et les fichiers de son carnet partent du disque', async () => {
  const prof = await creerCompte('teacher');
  const image = `user-journal/${prof.id}/image.png`;
  // Le plus petit PNG : 1 × 1 pixel.
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await writeBufferToDisk(image, Buffer.from(png, 'base64'));
  assert.ok(fs.existsSync(getAbsolutePath(image)));
  const res = await deleteTeacherById(prof.id);
  assert.deepEqual(res, { ok: true, teacherId: prof.id });
  assert.equal(fs.existsSync(getAbsolutePath(image)), false);
  assert.equal(fs.existsSync(path.dirname(getAbsolutePath(image))), false);
});

test('« .all » sans vue globale : stats, carnet et fresque d’un élève hors groupe refusés', async () => {
  const slug = `regle-all-${stamp}`;
  await execute(
    'INSERT INTO roles (slug, display_name, `rank`, is_system, display_order) VALUES (?, ?, 350, 0, 900)',
    [slug, slug],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ?', [slug]);
  for (const key of ['teacher.access', 'stats.read.all', 'stats.read.group']) {
    await execute('INSERT IGNORE INTO role_permissions (role_id, permission_key) VALUES (?, ?)', [
      role.id,
      key,
    ]);
  }
  const prof = await creerCompte('teacher', role.id);
  const stats = await request(app).get(`/api/stats/me/${autreEleve.id}`).set(bearer(prof.token));
  assert.equal(stats.status, 403, JSON.stringify(stats.body));
  const carnet = await request(app)
    .get(`/api/user-journal/users/${autreEleve.id}`)
    .set(bearer(prof.token));
  assert.equal(carnet.status, 403, JSON.stringify(carnet.body));
  const { resolveBoardAccess } = require('../lib/fresqueBoards');
  const { hydrateAuthFromTokenClaims } = require('../middleware/requireTeacher');
  const auth = await hydrateAuthFromTokenClaims({
    userType: 'teacher',
    userId: prof.id,
    canonicalUserId: prof.id,
  });
  assert.ok(auth.permissions.includes('stats.read.all'));
  const acces = await resolveBoardAccess(auth, {
    id: 'regle',
    owner_user_id: autreEleve.id,
    owner_group_id: null,
  });
  assert.equal(acces.canRead, false);
  // L'administrateur garde sa vue globale.
  await request(app).get(`/api/stats/me/${autreEleve.id}`).set(bearer(adminToken)).expect(200);
});
