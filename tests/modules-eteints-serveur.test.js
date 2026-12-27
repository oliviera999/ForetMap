'use strict';

/**
 * Modules Visite, Tutoriels et Statistiques éteints (décision du 27/12/2026) : l'interrupteur ne
 * masquait que l'onglet, le serveur répondait encore. Fermés aux élèves et aux visiteurs ; la
 * gestion garde la Visite et les tutoriels, les statistiques s'éteignent pour tout le monde.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { setStudentPrimaryRole } = require('./helpers/studentRoles');
const { snapshotSetting, restoreSetting } = require('./helpers/settingsSnapshot');
const { assertLinkedTutorialsRead } = require('../lib/taskTutorialPrerequisites');

const sfx = String(Date.now()).slice(-8);
const tache = `t-mod-${sfx}`;
const projet = `p-mod-${sfx}`;
const REGLAGES = [
  'ui.modules.visit_enabled',
  'ui.modules.tutorials_enabled',
  'ui.modules.stats_enabled',
  'learning.gating.require_linked_tutorials_before_task_done',
];
let instantanes = [];
let eleve;
let eleveId;
let gestion;
let tutoriel;

const lire = (chemin, jeton) => {
  const req = request(app).get(chemin);
  return jeton ? req.set('Authorization', `Bearer ${jeton}`) : req;
};
const statut = async (chemin, jeton) => (await lire(chemin, jeton)).status;

async function regler(cle, value) {
  const res = await request(app)
    .put(`/api/settings/admin/${cle}`)
    .set('Authorization', `Bearer ${gestion}`)
    .send({ value });
  assert.equal(res.status, 200, `${cle} : ${JSON.stringify(res.body)}`);
}

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  gestion = await ensureAdminTeacherAuthToken();
  instantanes = await Promise.all(REGLAGES.map(snapshotSetting));
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ firstName: `Module${sfx}`, lastName: 'Eteint', password: 'pass1234' });
  eleve = reg.body.authToken;
  eleveId = reg.body.id;
  await setStudentPrimaryRole(eleveId, 'eleve_novice');
  const tuto = await execute(
    `INSERT INTO tutorials (title, slug, type, is_active, summary, html_content, created_at, updated_at)
     VALUES ('Tutoriel du module', ?, 'html', 1, 's', '<p>corps</p>', NOW(), NOW())`,
    [`mod-${sfx}`],
  );
  tutoriel = tuto.insertId;
  await execute(
    "INSERT INTO task_projects (id, map_id, title, status, created_at) VALUES (?, 'foret', 'Projet', 'active', NOW())",
    [projet],
  );
  await execute('INSERT INTO project_tutorials (project_id, tutorial_id) VALUES (?, ?)', [
    projet,
    tutoriel,
  ]);
  await execute(
    "INSERT INTO tasks (id, title, map_id, status, created_at) VALUES (?, 'Tâche', 'foret', 'available', NOW())",
    [tache],
  );
  await execute('INSERT INTO task_tutorials (task_id, tutorial_id) VALUES (?, ?)', [
    tache,
    tutoriel,
  ]);
});

after(async () => {
  for (const s of instantanes) await restoreSetting(s);
  await execute('DELETE FROM task_tutorials WHERE task_id = ?', [tache]);
  await execute('DELETE FROM project_tutorials WHERE project_id = ?', [projet]);
  await execute('DELETE FROM tasks WHERE id = ?', [tache]);
  await execute('DELETE FROM task_projects WHERE id = ?', [projet]);
  await execute('DELETE FROM tutorials WHERE id = ?', [tutoriel]);
});

test('Visite éteinte : contenu, progression et parcours fermés, gestion et mascottes ouvertes', async () => {
  const chemins = [
    '/api/visit/content?map_id=foret',
    '/api/visit/progress',
    '/api/map-routes?surface=visit&map_id=foret',
  ];
  for (const c of chemins) assert.equal(await statut(c), 200, `${c}, allumé`);
  await regler('ui.modules.visit_enabled', false);
  for (const c of chemins) {
    assert.equal(await statut(c), 503, `${c}, visiteur`);
    assert.equal(await statut(c, eleve), 503, `${c}, élève`);
    assert.equal(await statut(c, gestion), 200, `${c}, gestion`);
  }
  const vu = await request(app)
    .post('/api/visit/seen')
    .set('Authorization', `Bearer ${eleve}`)
    .send({ target_type: 'zone', target_id: 'x' });
  assert.equal(vu.status, 503);
  assert.equal(await statut('/api/visit/mascots'), 200, 'le profil choisit encore sa mascotte');
  assert.equal(await statut('/api/map-routes?surface=map&map_id=foret', eleve), 200);
  await regler('ui.modules.visit_enabled', true);
});

test('Tutoriels éteints : fiche fermée, liste vide, et la tâche liée ne les attend plus', async () => {
  await regler('learning.gating.require_linked_tutorials_before_task_done', true);
  const db = require('../database');
  const exigence = () => assertLinkedTutorialsRead(db, { taskId: tache, userId: eleveId });
  assert.equal((await exigence()).ok, false, 'allumé : la fiche est à lire');
  const lies = async (chemin, jeton) => (await lire(chemin, jeton)).body.tutorials_linked.length;
  assert.equal(await lies(`/api/tasks/${tache}`, eleve), 1);

  await regler('ui.modules.tutorials_enabled', false);
  for (const suffixe of ['', '/view', '/download/html', '/linked-tasks']) {
    const c = `/api/tutorials/${tutoriel}${suffixe}`;
    assert.equal(await statut(c), 503, `${c}, visiteur`);
    assert.equal(await statut(c, eleve), 503, `${c}, élève`);
    assert.equal(await statut(c, gestion), 200, `${c}, gestion`);
  }
  const lue = await request(app)
    .post(`/api/tutorials/${tutoriel}/acknowledge-read`)
    .set('Authorization', `Bearer ${eleve}`)
    .send({ confirm: true });
  assert.equal(lue.status, 503);
  // Relues à chaque synchronisation : jamais d'erreur serveur, qui lèverait le bandeau.
  assert.deepEqual((await lire('/api/tutorials', eleve)).body, []);
  assert.equal(await statut('/api/tutorials/me/read-ids', eleve), 200);
  assert.ok((await lire('/api/tutorials', gestion)).body.some((t) => t.id === tutoriel));

  assert.equal((await exigence()).ok, true, 'éteint : la tâche se termine sans la fiche');
  for (const [detail, liste] of [
    [`/api/tasks/${tache}`, '/api/tasks?map_id=foret&limit=200'],
    [`/api/task-projects/${projet}`, '/api/task-projects?map_id=foret'],
  ]) {
    assert.equal(await lies(detail, eleve), 0, detail);
    assert.equal(await lies(detail, gestion), 1, `${detail}, gestion`);
    const { body } = await lire(liste, eleve);
    const lignes = Array.isArray(body) ? body : body.items;
    assert.ok(lignes.length > 0);
    assert.ok(
      lignes.every((l) => l.tutorials_linked.length === 0),
      liste,
    );
  }
  await regler('ui.modules.tutorials_enabled', true);
  assert.equal(await statut(`/api/tutorials/${tutoriel}`), 200);
});

test('Statistiques éteintes : fermées à tous, encadrement compris', async () => {
  assert.equal(await statut(`/api/stats/me/${eleveId}`, eleve), 200);
  await regler('ui.modules.stats_enabled', false);
  assert.equal(await statut(`/api/stats/me/${eleveId}`, eleve), 503);
  assert.equal(await statut('/api/stats/all', gestion), 503);
  assert.equal(await statut('/api/stats/export', gestion), 503);
  await regler('ui.modules.stats_enabled', true);
  assert.equal(await statut('/api/stats/all', gestion), 200);
});
