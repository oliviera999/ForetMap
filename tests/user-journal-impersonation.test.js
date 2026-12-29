'use strict';

/**
 * Prise de contrôle et carnet ForetMap : la règle de lecture suit le compte qui tient la
 * session, pas l'élève emprunté. Sans cela, un profil borné à ses groupes lisait le texte
 * et les images d'un carnet hors périmètre dès qu'il « voyait comme » l'élève.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { recomputeUserRole } = require('../lib/effectiveRole');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');

const stamp = Date.now();
const SECRET = `SECRET-CARNET-${stamp}`;
const PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function insertRole(slug, rank, permissions) {
  const res = await execute(
    'INSERT INTO roles (slug, display_name, `rank`, is_system) VALUES (?, ?, ?, 0)',
    [slug, slug, rank],
  );
  for (const key of permissions) {
    await execute('INSERT INTO role_permissions (role_id, permission_key) VALUES (?, ?)', [
      res.insertId,
      key,
    ]);
  }
  return res.insertId;
}

async function insertUser(userType, roleId) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider,
                        is_active, created_at, updated_at)
     VALUES (?, ?, 'Carnet', ?, ?, 'local', 1, NOW(), NOW())`,
    [id, userType, `Imp${stamp}`, `Carnet Imp${stamp}`],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [roleId, id]);
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary) VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [userType, id, roleId],
  );
  await recomputeUserRole(id);
  return id;
}

async function insertGroup(label) {
  const id = `grp-jimp-${label}-${stamp}`;
  await execute(
    "INSERT INTO `groups` (id, slug, name, kind, is_active, created_at, updated_at) VALUES (?, ?, ?, 'class', 1, NOW(), NOW())",
    [id, id, label],
  );
  return id;
}

async function addMember(groupId, userId, userType) {
  await execute('INSERT INTO group_members (group_id, user_id, user_type) VALUES (?, ?, ?)', [
    groupId,
    userId,
    userType,
  ]);
}

let teacherToken;
let inScopeStudent;
let outStudent;
let articleId;
let assetId;
let adminToken;

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  adminToken = await ensureAdminTeacherAuthToken();

  const roleId = await insertRole(`imp_carnet_${stamp}`, 350, [
    'teacher.access',
    'admin.impersonate',
    'observations.read.group',
    'groups.read',
  ]);
  const teacherId = await insertUser('teacher', roleId);
  teacherToken = await signAuthToken({ product: 'foret', userType: 'teacher', userId: teacherId });

  const studentRole = await queryOne("SELECT id FROM roles WHERE slug = 'eleve_novice' LIMIT 1");
  const teacherGroup = await insertGroup('prof');
  const otherGroup = await insertGroup('autre');
  await addMember(teacherGroup, teacherId, 'teacher');

  const inId = await insertUser('student', studentRole.id);
  const outId = await insertUser('student', studentRole.id);
  await addMember(teacherGroup, inId, 'student');
  await addMember(otherGroup, outId, 'student');

  inScopeStudent = {
    id: inId,
    token: await signAuthToken({
      product: 'foret',
      userType: 'student',
      userId: inId,
      roleSlug: 'eleve_novice',
    }),
  };
  outStudent = {
    id: outId,
    token: await signAuthToken({
      product: 'foret',
      userType: 'student',
      userId: outId,
      roleSlug: 'eleve_novice',
    }),
  };

  const created = await request(app)
    .post('/api/user-journal/me/articles')
    .set(bearer(outStudent.token))
    .send({ title: 'Privé', bodyMarkdown: SECRET })
    .expect(201);
  articleId = created.body.article.id;
  const asset = await request(app)
    .post(`/api/user-journal/me/articles/${articleId}/assets`)
    .set(bearer(outStudent.token))
    .send({ imageData: PNG_BASE64 })
    .expect(201);
  assetId = asset.body.asset.id;

  await request(app)
    .post('/api/user-journal/me/articles')
    .set(bearer(inScopeStudent.token))
    .send({ title: 'Classe', bodyMarkdown: 'Texte du groupe du prof.' })
    .expect(201);
});

async function impersonate(actorToken, studentId) {
  const res = await request(app)
    .post('/api/auth/admin/impersonate')
    .set(bearer(actorToken))
    .send({ userType: 'student', userId: studentId })
    .expect(200);
  assert.equal(res.body.auth?.impersonating, true);
  return res.body.authToken;
}

test('lecture directe hors périmètre : le carnet reste fermé', async () => {
  const res = await request(app)
    .get(`/api/user-journal/users/${outStudent.id}`)
    .set(bearer(teacherToken))
    .expect(403);
  assert.equal(JSON.stringify(res.body).includes(SECRET), false);
});

test('prise de contrôle hors périmètre : texte et image du carnet fermés', async () => {
  const token = await impersonate(teacherToken, outStudent.id);

  const me = await request(app).get('/api/user-journal/me').set(bearer(token)).expect(403);
  assert.equal(me.body.code, 'JOURNAL_OUT_OF_SCOPE');
  assert.equal(JSON.stringify(me.body).includes(SECRET), false);

  const viaUsers = await request(app)
    .get(`/api/user-journal/users/${outStudent.id}`)
    .set(bearer(token))
    .expect(403);
  assert.equal(JSON.stringify(viaUsers.body).includes(SECRET), false);

  const put = await request(app)
    .put(`/api/user-journal/me/articles/${articleId}`)
    .set(bearer(token))
    .send({ title: 'x' })
    .expect(403);
  assert.equal(JSON.stringify(put.body).includes(SECRET), false);

  await request(app).get(`/api/user-journal/assets/${assetId}/file`).set(bearer(token)).expect(403);

  const still = await queryOne(
    'SELECT body_markdown FROM user_journal_articles WHERE id = ? LIMIT 1',
    [articleId],
  );
  assert.equal(still.body_markdown, SECRET);
});

test('prise de contrôle dans le périmètre : le carnet s’ouvre', async () => {
  const token = await impersonate(teacherToken, inScopeStudent.id);
  const me = await request(app).get('/api/user-journal/me').set(bearer(token)).expect(200);
  assert.ok(me.body.articles.some((a) => a.bodyMarkdown === 'Texte du groupe du prof.'));
});

test('l’administrateur en prise de contrôle lit encore le carnet', async () => {
  const token = await impersonate(adminToken, outStudent.id);
  const me = await request(app).get('/api/user-journal/me').set(bearer(token)).expect(200);
  assert.ok(JSON.stringify(me.body).includes(SECRET));
  await request(app).get(`/api/user-journal/assets/${assetId}/file`).set(bearer(token)).expect(200);
});

test('l’élève lit toujours son propre carnet', async () => {
  const me = await request(app)
    .get('/api/user-journal/me')
    .set(bearer(outStudent.token))
    .expect(200);
  assert.ok(JSON.stringify(me.body).includes(SECRET));
});
