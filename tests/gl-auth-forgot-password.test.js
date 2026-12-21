'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');
const { hashResetToken } = require('../lib/passwordReset');

const stamp = Date.now();
const playerEmail = `gl.forgot.player.${stamp}@ecole.local`;
const playerPseudo = `player-forgot-${stamp}`;
const playerPassword = 'PlayerForgot-1';
const teacherEmail = `gl.forgot.teacher.${stamp}@ecole.local`;
const teacherPassword = 'TeacherForgot-1';

before(async () => {
  await initSchema();
  // Le rôle `prof` est posé explicitement plus bas. S'en remettre au bootstrap RBAC
  // (`ensureDefaultAssignments`) ne marche pas : il est mémoïsé par processus et a déjà tourné
  // quand ce `before()` insère son enseignant, qui restait donc sans rôle — donc sans
  // `teacher.access`, et `resolveGlStaffLogin` répondait 403 « pas les droits maître du jeu ».
  const hash = await bcrypt.hash(teacherPassword, 10);
  const teacherId = `teacher-forgot-${stamp}`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, ?, 'local', 1, NOW(), NOW())
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), is_active = 1`,
    [teacherId, teacherEmail, `prof-forgot-${stamp}`, 'Prof forgot GL', hash],
  );
  const profRole = await queryOne("SELECT id FROM roles WHERE slug = 'prof' LIMIT 1");
  assert.ok(profRole?.id, 'le profil prof doit exister');
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary)
     VALUES ('teacher', ?, ?, 1)
     ON DUPLICATE KEY UPDATE is_primary = 1`,
    [teacherId, profRole.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [profRole.id, teacherId]);
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, foretmap_user_id, is_active, created_at, updated_at)
     VALUES (?, 'MJ forgot', 'mj', ?, 1, NOW(), NOW())
     ON DUPLICATE KEY UPDATE foretmap_user_id = VALUES(foretmap_user_id), is_active = 1`,
    [teacherEmail, teacherId],
  );

  const admin = await createGlAdmin({ email: `mj.forgot.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe forgot ${stamp}` });
  await createGlPlayer({
    classId: cls.id,
    pseudo: playerPseudo,
    password: playerPassword,
    email: playerEmail,
  });
});

test('POST /api/gl/auth/forgot-password renvoie un message neutre', async () => {
  const res = await request(app)
    .post('/api/gl/auth/forgot-password')
    .send({ email: 'inconnu@example.com' })
    .expect(200);
  assert.strictEqual(res.body?.ok, true);
  assert.ok(String(res.body?.message || '').includes('Si un compte existe'));
});

test('POST /api/gl/auth/reset-password réinitialise un joueur GL', async () => {
  // L'e-mail du joueur vit sur son compte `users` lié (unification des identités).
  const player = await queryOne(
    `SELECT p.id FROM gl_players p
      INNER JOIN users u ON u.id = p.linked_foretmap_user_id
      WHERE LOWER(u.email) = LOWER(?) LIMIT 1`,
    [playerEmail],
  );
  assert.ok(player?.id);
  const rawToken = `gl-player-reset-${stamp}`;
  await execute(
    `INSERT INTO password_reset_tokens (id, user_type, user_id, token_hash, expires_at, used_at)
     VALUES (?, 'gl_player', ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NULL)`,
    [`tok-gl-player-${stamp}`, String(player.id), hashResetToken(rawToken)],
  );

  const newPassword = 'NewPlayerPwd-9';
  await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: newPassword })
    .expect(200);

  const login = await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: playerPseudo, password: newPassword })
    .expect(200);
  assert.strictEqual(login.body?.auth?.userType, 'gl_player');
});

test('POST /api/gl/auth/reset-password refuse un mot de passe enseignant sous le plancher ForetMap (audit 19/11 A4)', async () => {
  const teacher = await queryOne(
    "SELECT id, password_hash FROM users WHERE user_type = 'teacher' AND LOWER(email)=LOWER(?) LIMIT 1",
    [teacherEmail],
  );
  assert.ok(teacher?.id);
  const rawToken = `gl-teacher-short-${stamp}`;
  await execute(
    `INSERT INTO password_reset_tokens (id, user_type, user_id, token_hash, expires_at, used_at)
     VALUES (?, 'teacher', ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NULL)`,
    [`tok-gl-teacher-short-${stamp}`, teacher.id, hashResetToken(rawToken)],
  );
  // 11 caractères : au-dessus de l'ancien plancher G&L (8), sous celui de ForetMap (12).
  const tooShort = `${'Ab1!'.repeat(2)}xyz`;
  const res = await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: tooShort })
    .expect(400);
  assert.match(String(res.body?.error || ''), /min 12/);
  const after = await queryOne('SELECT password_hash FROM users WHERE id = ?', [teacher.id]);
  assert.strictEqual(after.password_hash, teacher.password_hash);
});

test('POST /api/gl/auth/reset-password réinitialise un enseignant MJ/Admin', async () => {
  const teacher = await queryOne(
    "SELECT id FROM users WHERE user_type = 'teacher' AND LOWER(email)=LOWER(?) LIMIT 1",
    [teacherEmail],
  );
  assert.ok(teacher?.id);
  const rawToken = `gl-teacher-reset-${stamp}`;
  await execute(
    `INSERT INTO password_reset_tokens (id, user_type, user_id, token_hash, expires_at, used_at)
     VALUES (?, 'teacher', ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NULL)`,
    [`tok-gl-teacher-${stamp}`, teacher.id, hashResetToken(rawToken)],
  );

  const newPassword = 'NewTeacherPwd-9';
  await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: newPassword })
    .expect(200);

  const login = await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: teacherEmail, password: newPassword })
    .expect(200);
  assert.strictEqual(login.body?.auth?.userType, 'gl_admin');
});

// ---------------------------------------------------------------------------
// B1 (audit du 20/12/2026) : la voie enseignant de `/api/gl/auth/reset-password` rejoint
// `/api/auth/teacher/reset-password` (A9, A10) — plancher vérifié AVANT de consommer le
// jeton, mot de passe non-chaîne refusé, `password_must_reset` remis à 0, événement de
// sécurité écrit.
// ---------------------------------------------------------------------------

async function findForgotTeacher() {
  const teacher = await queryOne(
    "SELECT id, password_hash FROM users WHERE user_type = 'teacher' AND LOWER(email)=LOWER(?) LIMIT 1",
    [teacherEmail],
  );
  assert.ok(teacher?.id);
  return teacher;
}

async function insertResetToken(userType, userId, rawToken) {
  await execute(
    `INSERT INTO password_reset_tokens (id, user_type, user_id, token_hash, expires_at, used_at)
     VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NULL)`,
    [`tok-${rawToken}`, userType, String(userId), hashResetToken(rawToken)],
  );
}

async function tokenUsedAt(rawToken) {
  const row = await queryOne('SELECT used_at FROM password_reset_tokens WHERE token_hash = ?', [
    hashResetToken(rawToken),
  ]);
  assert.ok(row, 'jeton introuvable');
  return row.used_at;
}

test('B1 — un mot de passe enseignant trop court ne grille pas le lien de réinitialisation', async () => {
  const teacher = await findForgotTeacher();
  const rawToken = `gl-teacher-keep-${stamp}`;
  await insertResetToken('teacher', teacher.id, rawToken);
  // 11 caractères : au-dessus du plancher joueur (8), sous celui des enseignants (12).
  const res = await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: 'Abcdefgh-11' })
    .expect(400);
  assert.match(String(res.body?.error || ''), /min 12/);
  assert.strictEqual(await tokenUsedAt(rawToken), null, 'le jeton ne doit pas être consommé');
  // Le même lien sert encore avec un mot de passe conforme.
  await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: 'TeacherKeep-12' })
    .expect(200);
  assert.notStrictEqual(await tokenUsedAt(rawToken), null);
});

test('B1 — un mot de passe non-chaîne (enseignant) → 400 sans consommer le jeton', async () => {
  const teacher = await findForgotTeacher();
  const rawToken = `gl-teacher-nan-${stamp}`;
  await insertResetToken('teacher', teacher.id, rawToken);
  const res = await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: 123456789012345 })
    .expect(400);
  assert.strictEqual(res.body?.error, 'Token et nouveau mot de passe requis');
  assert.strictEqual(await tokenUsedAt(rawToken), null);
  const after = await queryOne('SELECT password_hash FROM users WHERE id = ?', [teacher.id]);
  assert.strictEqual(after.password_hash, teacher.password_hash);
});

test('B1 — un mot de passe non-chaîne (joueur) → 400 sans consommer le jeton', async () => {
  const player = await queryOne(
    `SELECT p.id FROM gl_players p
      INNER JOIN users u ON u.id = p.linked_foretmap_user_id
      WHERE LOWER(u.email) = LOWER(?) LIMIT 1`,
    [playerEmail],
  );
  assert.ok(player?.id);
  const rawToken = `gl-player-nan-${stamp}`;
  await insertResetToken('gl_player', player.id, rawToken);
  await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: 12345678 })
    .expect(400);
  await request(app)
    .post('/api/gl/auth/reset-password')
    .send({ token: rawToken, password: ['Abcdefgh-1'] })
    .expect(400);
  assert.strictEqual(await tokenUsedAt(rawToken), null);
});

test('B1 — la réinitialisation enseignant lève password_must_reset et journalise l’événement', async () => {
  const teacher = await findForgotTeacher();
  await execute('UPDATE users SET password_must_reset = 1 WHERE id = ?', [teacher.id]);
  try {
    const rawToken = `gl-teacher-mustreset-${stamp}`;
    await insertResetToken('teacher', teacher.id, rawToken);
    await request(app)
      .post('/api/gl/auth/reset-password')
      .send({ token: rawToken, password: 'TeacherMust-12' })
      .expect(200);
    const after = await queryOne('SELECT password_must_reset FROM users WHERE id = ?', [
      teacher.id,
    ]);
    assert.strictEqual(Number(after.password_must_reset), 0);
    const event = await queryOne(
      `SELECT actor_user_type, target_type, target_id, result FROM security_events
        WHERE action = 'gl.auth.password_reset.confirm.teacher' AND target_id = ?
        ORDER BY id DESC LIMIT 1`,
      [String(teacher.id)],
    );
    assert.ok(event, 'événement de sécurité absent');
    assert.strictEqual(event.actor_user_type, 'teacher');
    assert.strictEqual(event.target_type, 'teacher');
  } finally {
    await execute('UPDATE users SET password_must_reset = 0 WHERE id = ?', [teacher.id]);
  }
});
