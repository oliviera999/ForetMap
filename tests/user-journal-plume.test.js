'use strict';

/**
 * Badge « Plume verte » dès l'écriture : un article du carnet qui atteint 80 caractères écrits
 * déclenche l'évaluation, sans attendre la passe de nuit. Rien aux autres enregistrements
 * (l'auto-enregistrement passe toutes les quelques secondes), et jamais d'échec de l'article.
 */

require('./helpers/setup');
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');

const { initSchema, queryAll, queryOne, execute } = require('../database');
const { app } = require('../server');
const { signAuthToken } = require('../middleware/requireTeacher');
const { setSetting } = require('../lib/settings');
const { snapshotSetting, restoreSetting } = require('./helpers/settingsSnapshot');
const { setStudentPrimaryRole } = require('./helpers/studentRoles');
const metrics = require('../lib/rewards/metrics');

const MODULE_KEY = 'ui.modules.rewards_enabled';
const LONG =
  'J’ai observé la mare ce matin : trois libellules se posaient sur les joncs, puis repartaient.';
const SHORT = 'J’ai observé la mare.';
const EMBED =
  '<aside class="journal-embed" data-embed-type="module_stub" data-ref="visit"></aside>';
let moduleSnapshot;
const userIds = [];

async function createStudent(role = 'eleve_novice') {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider,
                        is_active, created_at, updated_at)
     VALUES (?, 'student', 'Plume', ?, 'Plume Test', 'local', 1, NOW(), NOW())`,
    [id, id],
  );
  await setStudentPrimaryRole(id, role);
  userIds.push(id);
  return {
    id,
    token: await signAuthToken({
      product: 'foret',
      userType: 'student',
      userId: id,
      roleSlug: role,
    }),
  };
}

const send = (student, method, path, body) =>
  request(app)
    [method](`/api/user-journal/me/articles${path}`)
    .set('Authorization', `Bearer ${student.token}`)
    .send(body);
const post = (student, bodyMarkdown, extra) =>
  send(student, 'post', '', { bodyMarkdown, ...extra });
const put = (student, id, bodyMarkdown) => send(student, 'put', `/${id}`, { bodyMarkdown });

const plumes = async (student) =>
  (
    await queryAll(
      "SELECT reward_key FROM user_rewards WHERE user_id = ? AND reward_key LIKE 'reportage.plume%'",
      [student.id],
    )
  ).map((r) => r.reward_key);

/** L'évaluation est lancée sans attendre : on patiente un court instant. */
async function waitForPlumes(student, count) {
  for (let i = 0; i < 60; i += 1) {
    if ((await plumes(student)).length >= count) break;
    await new Promise((r) => setTimeout(r, 25));
  }
  return plumes(student);
}

async function seedArticles(student, count) {
  for (let i = 0; i < count; i += 1) {
    await execute(
      `INSERT INTO user_journal_articles (user_id, title, body_markdown, created_at, updated_at)
       VALUES (?, NULL, ?, NOW(), NOW())`,
      [student.id, LONG],
    );
  }
}

before(async () => {
  await initSchema();
  moduleSnapshot = await snapshotSetting(MODULE_KEY);
});
beforeEach(() => setSetting(MODULE_KEY, true));
after(async () => {
  await restoreSetting(moduleSnapshot);
  for (const id of userIds) await execute('DELETE FROM users WHERE id = ?', [id]);
});

test('premier article assez long (PUT) : badge aussitôt, notifié, annoncé dans la réponse', async () => {
  const student = await createStudent();
  const { body } = await post(student, '').expect(201);
  assert.equal(body.badgeProgress, undefined);
  const id = body.article.id;
  assert.equal((await put(student, id, SHORT).expect(200)).body.badgeProgress, undefined);
  assert.equal(
    (await put(student, id, `${SHORT}\n\n${EMBED}\n\n${EMBED}`).expect(200)).body.badgeProgress,
    undefined,
    'un encart n’est pas du texte écrit',
  );
  assert.deepEqual(await plumes(student), []);

  const crossed = await put(student, id, LONG).expect(200);
  assert.deepEqual(crossed.body.badgeProgress, {
    key: 'reportage.plume',
    title: 'Plume verte',
    value: 1,
    nextThreshold: 5,
    tierReached: true,
  });
  assert.equal((await waitForPlumes(student, 1)).length, 1);
  for (let i = 0; i < 40; i += 1) {
    const n = await queryOne(
      "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND kind = 'reward'",
      [student.id],
    );
    if (Number(n.n) === 1) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail('aucune notification de badge');
});

test('entre deux paliers : « 2 sur 5 » au franchissement, rien aux enregistrements suivants', async (t) => {
  const student = await createStudent();
  await seedArticles(student, 1);
  const created = await post(student, LONG).expect(201);
  assert.deepEqual(created.body.badgeProgress, {
    key: 'reportage.plume',
    title: 'Plume verte',
    value: 2,
    nextThreshold: 5,
    tierReached: false,
  });
  const spy = t.mock.method(metrics, 'createMetricContext');
  const again = await put(student, created.body.article.id, `${LONG} Et ensuite.`).expect(200);
  assert.equal(again.body.badgeProgress, undefined);
  const titled = await send(student, 'put', `/${created.body.article.id}`, { title: 'Mare' });
  assert.equal(titled.body.badgeProgress, undefined);
  assert.equal(spy.mock.callCount(), 0, 'aucune mesure hors franchissement');
});

test('article écrit hors ligne : compté à l’envoi, pas au renvoi', async () => {
  const student = await createStudent();
  const key = { client_uuid: crypto.randomUUID() };
  assert.equal((await post(student, LONG, key).expect(201)).body.badgeProgress.value, 1);
  const replayed = await post(student, LONG, key).expect(200);
  assert.equal(replayed.body.replayed, true);
  assert.equal(replayed.body.badgeProgress, undefined);
});

test('module des badges éteint : aucun message, badge enregistré en silence', async () => {
  const student = await createStudent();
  await setSetting(MODULE_KEY, false);
  assert.equal((await post(student, LONG).expect(201)).body.badgeProgress, undefined);
  assert.equal((await waitForPlumes(student, 1)).length, 1);
});

test('compte sans badges (visiteur) et dernier palier passé : aucun message', async () => {
  const visitor = await createStudent('visiteur');
  assert.equal((await post(visitor, LONG).expect(201)).body.badgeProgress, undefined);
  assert.deepEqual(await plumes(visitor), []);
  const veteran = await createStudent();
  await seedArticles(veteran, 15);
  assert.equal((await post(veteran, LONG).expect(201)).body.badgeProgress, undefined);
});

test('panne de la mesure : l’article est enregistré quand même', async (t) => {
  const student = await createStudent();
  t.mock.method(metrics, 'createMetricContext', () => {
    throw new Error('panne simulée');
  });
  const created = await post(student, LONG).expect(201);
  assert.equal(created.body.badgeProgress, undefined);
  assert.equal(created.body.article.bodyMarkdown, LONG);
});
