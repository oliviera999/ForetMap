'use strict';

// D8 (audit shared du 20/12/2026) : les actions du personnel dans G&L — réseau trophique,
// réglages, modération, connexions — sont journalisées comme dans ForêtMap (`lib/auditLog.js`),
// avec leur auteur, sans secret ni saisie, et sans jamais faire échouer l'action.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne, pool } = require('../database');
const { getSettingValue, setSetting } = require('../lib/settings');
const { setGoogleOAuthHooks } = require('../lib/googleOAuthShared');
const { createGlClass, createGlPlayer, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
const teacherId = `d8-prof-${stamp}`;
const teacherEmail = `d8.prof.${stamp}@pedagolyautey.org`;
const password = `Mot-de-passe-${stamp}`;
const wrongPassword = `Faux-secret-${stamp}`;
const CLIENT_ID = 'gl-test-client-id';
const savedEnv = {};
let teacherToken = '';
let playerToken = '';
let player = null;

async function createTeacher(id, email, roleSlug) {
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, ?, 'local', 1, NOW(), NOW())`,
    [id, email, id, `Prof ${id}`, await bcrypt.hash(password, 4)],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
  await execute(
    `INSERT INTO user_roles (user_id, user_type, role_id, is_primary, assigned_at)
     VALUES (?, 'teacher', ?, 1, NOW())`,
    [id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
}

const staffLogin = (identifier, pwd = password) =>
  request(app).post('/api/gl/auth/staff/login').send({ identifier, password: pwd });
const commonLogin = (identifier, pwd = password) =>
  request(app).post('/api/gl/auth/login').send({ identifier, password: pwd });

before(async () => {
  await initSchema();
  for (const key of ['GL_GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET']) {
    savedEnv[key] = process.env[key];
    process.env[key] = CLIENT_ID;
  }
  await createTeacher(teacherId, teacherEmail, 'admin');
  const login = await staffLogin(teacherEmail).expect(200);
  teacherToken = login.body.authToken;
  const admin = await queryOne('SELECT id FROM gl_admins WHERE foretmap_user_id = ?', [teacherId]);
  const cls = await createGlClass({ name: `Classe D8 ${stamp}`, adminId: admin.id });
  player = await createGlPlayer({ classId: cls.id, pseudo: `d8_joueur_${stamp}`, password });
  ({ playerToken } = await signTokens({ playerId: player.id, playerPseudo: player.pseudo }));
});

after(() => {
  setGoogleOAuthHooks({});
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const parse = (raw) => (typeof raw === 'string' ? JSON.parse(raw) : raw);

async function auditRow(action, targetId) {
  const row = await queryOne(
    'SELECT * FROM audit_log WHERE action = ? AND target_id = ? ORDER BY id DESC LIMIT 1',
    [action, String(targetId)],
  );
  return row && { ...row, payload: parse(row.payload_json) };
}

/** L'action est dans les deux journaux, au nom du compte ForêtMap de l'enseignant. */
async function assertAudited(action, targetId, payload) {
  const row = await auditRow(action, targetId);
  assert.ok(row, `${action} absent du journal`);
  assert.equal(row.actor_user_id, teacherId, `${action} : auteur`);
  assert.equal(row.actor_user_type, 'gl_admin');
  assert.equal(row.result, 'success');
  if (payload) assert.deepEqual({ ...row.payload }, payload, action);
  const twin = await queryOne(
    'SELECT actor_user_id FROM security_events WHERE action = ? AND target_id = ? ORDER BY id DESC LIMIT 1',
    [action, String(targetId)],
  );
  assert.equal(twin?.actor_user_id, teacherId, `${action} : journal de sécurité`);
  return row;
}

const as = (token, method, url, body) => {
  const req = request(app)[method](`/api/gl${url}`).set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body);
};
const staff = (method, url, body) => as(teacherToken, method, url, body);

async function loginEvents(since) {
  const rows = await queryAll(
    "SELECT * FROM security_events WHERE id > ? AND action LIKE 'gl.auth.login%' ORDER BY id",
    [since],
  );
  return rows.map((row) => ({ ...row, payload: parse(row.payload_json) }));
}
const lastEventId = async () =>
  Number((await queryOne('SELECT COALESCE(MAX(id), 0) AS m FROM security_events')).m);

async function createSpecies(suffix) {
  const { insertId } = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     SELECT ?, slug, 'flore', ?, 'actif', NOW(), NOW() FROM gl_biomes LIMIT 1`,
    [`D8${suffix}${stamp}`.slice(0, 20), `Espèce D8 ${suffix} ${stamp}`],
  );
  return insertId;
}

test('réseau trophique : création, modification et suppression journalisées', async () => {
  const from = await createSpecies('A');
  const to = await createSpecies('B');
  const body = { from_id: from, to_id: to, interaction_type: 'predation' };
  const created = await staff('post', '/food-web/interactions', body).expect(201);
  const id = created.body.interaction.id;
  await assertAudited('gl_food_web_create', id, { from_id: from, to_id: to });
  await staff('put', `/food-web/interactions/${id}`, {
    ...body,
    interaction_type: 'herbivorie',
  }).expect(200);
  const updated = await assertAudited('gl_food_web_update', id);
  assert.equal(updated.details, 'herbivorie');
  await staff('delete', `/food-web/interactions/${id}`).expect(200);
  await assertAudited('gl_food_web_delete', id);
  // Un refus n'écrit rien.
  await staff('delete', `/food-web/interactions/${id}`).expect(404);
  const n = await queryOne(
    "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'gl_food_web_delete' AND target_id = ?",
    [String(id)],
  );
  assert.equal(Number(n.n), 1);
});

test('réglages : clé journalisée, valeur seulement si elle est simple', async () => {
  await staff('put', '/admin/settings/modules.forum_enabled', { value: true }).expect(200);
  await assertAudited('gl_settings_update', 'modules.forum_enabled', {
    key: 'modules.forum_enabled',
    value: true,
  });
  const text = `Texte libre ${stamp}`;
  await staff('put', '/admin/settings/platform.subtitle', { value: text }).expect(200);
  const row = await assertAudited('gl_settings_update', 'platform.subtitle', {
    key: 'platform.subtitle',
  });
  assert.ok(!JSON.stringify(row).includes(text), 'texte saisi absent du journal');
  await staff('put', '/admin/settings/platform.subtitle', { value: '' }).expect(200);
  await staff('put', '/admin/settings/ui.map.plateau_marker_size_percent', { value: 100 }).expect(
    200,
  );
  await assertAudited('gl_settings_update', 'ui.map.plateau_marker_size_percent', {
    key: 'ui.map.plateau_marker_size_percent',
    value: 100,
  });
  await staff('put', '/admin/settings/modules.inconnu', { value: true }).expect(400);
  assert.ok(!(await auditRow('gl_settings_update', 'modules.inconnu')));
});

test('réglages : textes d’introduction, d’aide et de visites, conditionnement par questions', async () => {
  const intro = await staff('get', '/admin/content/intro').expect(200);
  await staff('put', '/admin/content/intro', intro.body).expect(200);
  await assertAudited('gl_settings_intro_update', 'content.intro');
  await staff('post', '/admin/content/intro/reset', {}).expect(200);
  await assertAudited('gl_settings_intro_reset', 'content.intro');
  const help = await staff('get', '/admin/content/help').expect(200);
  await staff('put', '/admin/content/help', help.body).expect(200);
  await assertAudited('gl_settings_help_update', 'content.help');
  await staff('post', '/admin/content/help/reset', {}).expect(200);
  await assertAudited('gl_settings_help_reset', 'content.help');
  await staff('put', '/content/tours', { registry: {} }).expect(200);
  await assertAudited('gl_settings_tour_update', 'content.tour');

  const { GATING_KEYS } = require('../lib/glSettings');
  const key = Object.values(GATING_KEYS).find((k) => /enabled$/.test(k));
  await staff('put', '/learning-links/settings', { key, value: false }).expect(200);
  await assertAudited('gl_settings_update', key, { key, value: false });
});

test('modération du forum : verrou, épingle, signalement, message retiré', async () => {
  const thread = await as(playerToken, 'post', '/forum/threads', {
    title: `Sujet D8 ${stamp}`,
    body: 'Message confidentiel de l’élève',
  }).expect(201);
  const threadId = thread.body.thread.id;
  const postId = thread.body.first_post_id;
  await staff('patch', `/forum/threads/${threadId}/lock`, { locked: true }).expect(200);
  await assertAudited('gl_forum_thread_lock', threadId, { locked: true });
  await staff('patch', `/forum/threads/${threadId}/lock`, { locked: false }).expect(200);
  await assertAudited('gl_forum_thread_lock', threadId, { locked: false });
  await staff('patch', `/forum/threads/${threadId}/pin`, { pinned: true }).expect(200);
  await assertAudited('gl_forum_thread_pin', threadId, { pinned: true });

  const report = await staff('post', `/forum/posts/${postId}/report`, {
    reason: 'Propos à vérifier',
  }).expect(201);
  const reportId = report.body.report_id;
  await staff('patch', `/forum/reports/${reportId}`, { status: 'dismissed' }).expect(200);
  await assertAudited('gl_forum_report_resolve', reportId, {
    post_id: postId,
    status: 'dismissed',
  });

  await staff('delete', `/forum/posts/${postId}`).expect(200);
  const row = await assertAudited('gl_forum_post_delete', postId, {
    thread_id: threadId,
    moderator_action: true,
  });
  assert.ok(!JSON.stringify(row).includes('confidentiel'), 'texte du message absent du journal');
});

test('un élève qui retire son propre message n’est pas journalisé comme modération', async () => {
  const thread = await as(playerToken, 'post', '/forum/threads', {
    title: `Sujet D8 bis ${stamp}`,
    body: 'Mon message à moi',
  }).expect(201);
  const postId = thread.body.first_post_id;
  await as(playerToken, 'delete', `/forum/posts/${postId}`).expect(200);
  assert.ok(!(await auditRow('gl_forum_post_delete', postId)));
});

test('modération d’un commentaire de contexte', async () => {
  const chapter = await queryOne('SELECT id FROM gl_chapters LIMIT 1');
  const id = `d8-${stamp}`;
  await execute(
    `INSERT INTO context_comments (id, context_type, context_id, author_user_type, author_user_id, body, created_at, updated_at)
     VALUES (?, 'gl_chapter', ?, 'gl_player', ?, 'Texte de l’élève', NOW(), NOW())`,
    [id, String(chapter.id), String(player.id)],
  );
  await staff('delete', `/context-comments/${id}`).expect(200);
  await assertAudited('gl_context_comment_delete', id, {
    context_type: 'gl_chapter',
    context_id: String(chapter.id),
    moderator_action: true,
  });
});

test('connexion du personnel : réussite au nom du compte, sur les deux portes', async () => {
  for (const login of [staffLogin, commonLogin]) {
    const since = await lastEventId();
    await login(teacherEmail).expect(200);
    const [event, ...others] = await loginEvents(since);
    assert.equal(others.length, 0);
    assert.equal(event.action, 'gl.auth.login.staff');
    assert.equal(event.result, 'success');
    assert.equal(event.actor_user_id, teacherId);
    assert.equal(event.actor_user_type, 'gl_admin');
    assert.equal(event.target_id, teacherId);
    assert.deepEqual(event.payload, { via: 'identifier' });
  }
});

test('connexion du personnel : échecs avec leur motif, sans la saisie', async () => {
  const cases = [
    [staffLogin, teacherEmail, wrongPassword, 401, 'password_invalid', teacherId],
    [commonLogin, teacherEmail, wrongPassword, 401, 'password_invalid', teacherId],
    [staffLogin, `inconnu-${stamp}`, wrongPassword, 401, 'account_not_found', null],
  ];
  for (const [login, identifier, pwd, status, reason, actor] of cases) {
    const since = await lastEventId();
    await login(identifier, pwd).expect(status);
    const [event] = await loginEvents(since);
    assert.equal(event?.action, 'gl.auth.login.staff', reason);
    assert.equal(event.result, 'failure');
    assert.equal(event.reason, reason);
    assert.equal(event.actor_user_id, actor);
    const text = JSON.stringify(event);
    assert.ok(!text.includes(pwd) && !text.includes(identifier), 'saisie absente du journal');
  }
});

test('connexion du personnel : compte sans droit MJ, compte désactivé, compte verrouillé', async () => {
  const id = `d8-classe-${stamp}`;
  const email = `d8.classe.${stamp}@pedagolyautey.org`;
  await createTeacher(id, email, 'prof');
  let since = await lastEventId();
  await staffLogin(email).expect(403);
  assert.deepEqual(
    (await loginEvents(since)).map((e) => [e.result, e.reason, e.actor_user_id]),
    [['failure', 'gl_staff_denied', id]],
  );
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [id]);
  since = await lastEventId();
  await staffLogin(email).expect(401);
  assert.equal((await loginEvents(since))[0]?.reason, 'account_inactive');
  for (let i = 0; i < 5; i += 1) await staffLogin(email, wrongPassword);
  since = await lastEventId();
  await staffLogin(email, wrongPassword).expect(429);
  await commonLogin(email, wrongPassword).expect(429);
  assert.deepEqual(
    (await loginEvents(since)).map((e) => e.reason),
    ['throttled', 'throttled'],
  );
});

test('les connexions des joueurs ne sont pas ajoutées au journal du personnel', async () => {
  const since = await lastEventId();
  await commonLogin(player.pseudo).expect(200);
  await commonLogin(player.pseudo, wrongPassword).expect(401);
  await commonLogin(`personne-${stamp}`, wrongPassword).expect(401);
  assert.deepEqual(await loginEvents(since), []);
});

test('connexion Google du personnel : réussite et refus, par les deux routes', async () => {
  const savedSetting = await getSettingValue('integration.google.enabled', true);
  await setSetting('integration.google.enabled', true, {});
  let email = teacherEmail;
  setGoogleOAuthHooks({
    exchangeCode: async () => ({ id_token: 'jeton-factice' }),
    verifyIdToken: async () => ({
      email,
      email_verified: true,
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      sub: `sub-${email}`,
      name: 'Prof',
    }),
  });
  const routes = [
    () =>
      request(app).post('/api/gl/auth/google').send({ idToken: 'jeton-factice', mode: 'staff' }),
    () =>
      request(app)
        .get('/api/gl/auth/google/callback?state=abc&code=xyz')
        .set('Cookie', ['gl_oauth_state=abc', 'gl_oauth_mode=staff']),
  ];
  try {
    for (const route of routes) {
      email = teacherEmail;
      let since = await lastEventId();
      await route();
      let [event] = await loginEvents(since);
      assert.equal(event?.action, 'gl.auth.login.staff.oauth_google');
      assert.equal(event.result, 'success');
      assert.equal(event.actor_user_id, teacherId);

      email = `absent.${stamp}@pedagolyautey.org`;
      since = await lastEventId();
      await route();
      [event] = await loginEvents(since);
      assert.equal(event?.result, 'failure');
      assert.equal(event.reason, 'account_not_found');
      assert.ok(!JSON.stringify(event).includes(email), 'adresse Google absente du journal');
    }
  } finally {
    await setSetting('integration.google.enabled', savedSetting, {});
  }
});

test('journal en panne : l’action et la connexion aboutissent quand même', async (t) => {
  const real = pool.execute.bind(pool);
  let refused = 0;
  t.mock.method(pool, 'execute', (sql, params) => {
    if (/INSERT INTO (audit_log|security_events)/.test(String(sql))) {
      refused += 1;
      return Promise.reject(new Error('journal indisponible'));
    }
    return real(sql, params);
  });
  await staff('put', '/admin/settings/modules.forum_enabled', { value: true }).expect(200);
  await staffLogin(teacherEmail).expect(200);
  assert.ok(refused >= 2, `écritures refusées : ${refused}`);
});

test('prise de contrôle : l’action est au nom du MJ, avec le joueur contrôlé', async () => {
  const { logAudit } = require('../lib/auditLog');
  const admin = await queryOne('SELECT id FROM gl_admins WHERE foretmap_user_id = ?', [teacherId]);
  await logAudit('gl_test_impersonation', 'gl_test', `imp-${stamp}`, null, {
    req: {
      glAuth: {
        userType: 'gl_player',
        userId: String(player.id),
        impersonating: true,
        impersonatedBy: { userType: 'gl_admin', userId: String(admin.id) },
      },
    },
  });
  await assertAudited('gl_test_impersonation', `imp-${stamp}`, {
    on_behalf_of: { userType: 'gl_player', userId: String(player.id) },
  });
});

test('lecture : l’historique ForêtMap montre l’auteur et un libellé clair', async () => {
  const { signAuthToken } = require('../middleware/requireTeacher');
  const { buildSessionPayload } = require('../lib/auth/sessionPayload');
  const session = await buildSessionPayload('teacher', teacherId);
  const token = await signAuthToken(session.tokenPayload);
  const res = await request(app)
    .get(`/api/audit/history?actorUserId=${teacherId}&action=gl_settings_update&actorType=gl_admin`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.ok(res.body.rows.length > 0);
  const [row] = res.body.rows;
  assert.equal(row.actor.name, `Prof ${teacherId}`);
  assert.equal(row.action_label, 'G&L : modification d’un réglage');
  assert.equal(row.category, 'gl');
  // Un jeton du jeu n'ouvre pas le journal : droits de lecture inchangés.
  await request(app)
    .get('/api/audit/history')
    .set('Authorization', `Bearer ${teacherToken}`)
    .expect(403);
});
