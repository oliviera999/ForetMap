'use strict';

/**
 * Lecture directe par l'API de ce que les écrans ne montrent plus (groupe 3 des écarts de règles
 * recopiées, 27/12/2026) : légende d'une question, tâche archivée, tutoriel ou terme retiré dans
 * un encart de carnet, lieu coupé dans l'éditeur de la Visite. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { setStudentPrimaryRole } = require('./helpers/studentRoles');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');

const sfx = String(Date.now()).slice(-8);
const bearer = (t) => ({ Authorization: `Bearer ${t}` });
const texte = (res) => JSON.stringify(res.body);
const ids = {
  archivee: `t-arch-${sfx}`,
  active: `t-act-${sfx}`,
  zone: `z-coupee-${sfx}`,
  repere: `m-coupe-${sfx}`,
  route: crypto.randomUUID(),
};
let eleve;
let gestion;
let tutoriel;

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ firstName: `Lecture${sfx}`, lastName: 'Directe', password: 'pass1234' });
  eleve = reg.body.authToken;
  await setStudentPrimaryRole(reg.body.id, 'eleve_novice');
  gestion = await ensureAdminTeacherAuthToken();
  const tuto = await execute(
    `INSERT INTO tutorials (title, slug, type, is_active, summary, created_at, updated_at)
     VALUES ('Tutoriel lié', ?, 'html', 1, 's', NOW(), NOW())`,
    [`lie-${sfx}`],
  );
  tutoriel = tuto.insertId;
  for (const [id, titre, archive] of [
    [ids.archivee, 'TACHE-ARCHIVEE', new Date()],
    [ids.active, 'TACHE-ACTIVE', null],
  ]) {
    await execute(
      `INSERT INTO tasks (id, title, map_id, status, archived_at, created_at)
       VALUES (?, ?, 'foret', 'available', ?, NOW())`,
      [id, titre, archive],
    );
    await execute('INSERT INTO task_tutorials (task_id, tutorial_id) VALUES (?, ?)', [
      id,
      tutoriel,
    ]);
  }
});

after(async () => {
  await execute('DELETE FROM map_routes WHERE id = ?', [ids.route]);
  await execute('DELETE FROM visit_zones WHERE id = ?', [ids.zone]);
  await execute('DELETE FROM visit_markers WHERE id = ?', [ids.repere]);
  await execute('DELETE FROM zones WHERE id = ?', [ids.zone]);
  await execute('DELETE FROM map_markers WHERE id = ?', [ids.repere]);
  await execute('DELETE FROM task_tutorials WHERE tutorial_id = ?', [tutoriel]);
  await execute('DELETE FROM tasks WHERE id IN (?, ?)', [ids.archivee, ids.active]);
  await execute('DELETE FROM tutorials WHERE slug IN (?, ?)', [`lie-${sfx}`, `retire-${sfx}`]);
});

test('une tâche archivée ne se lit que par la gestion', async () => {
  assert.equal((await request(app).get(`/api/tasks/${ids.archivee}`)).status, 404);
  assert.equal(
    (await request(app).get(`/api/tasks/${ids.archivee}`).set(bearer(eleve))).status,
    404,
  );
  const prof = await request(app).get(`/api/tasks/${ids.archivee}`).set(bearer(gestion));
  assert.equal(prof.status, 200, texte(prof));
  assert.equal((await request(app).get(`/api/tasks/${ids.active}`)).status, 200);
});

test('un tutoriel ne liste ni ne compte ses tâches archivées', async () => {
  const liees = await request(app).get(`/api/tutorials/${tutoriel}/linked-tasks`);
  assert.equal(liees.status, 200);
  assert.ok(texte(liees).includes('TACHE-ACTIVE'));
  assert.ok(!texte(liees).includes('TACHE-ARCHIVEE'));
  const detail = await request(app).get(`/api/tutorials/${tutoriel}`);
  assert.equal(detail.body.linked_tasks_count, 1);
  const liste = await request(app).get('/api/tutorials');
  assert.equal(liste.body.find((t) => t.id === tutoriel).linked_tasks_count, 1);
});

test('un encart de carnet ne rend ni un tutoriel retiré ni un terme archivé', async () => {
  const retire = await execute(
    `INSERT INTO tutorials (title, slug, type, is_active, summary, html_content, created_at, updated_at)
     VALUES ('TUTO-RETIRE', ?, 'html', 0, '', '<p>CORPS-RETIRE</p>', NOW(), NOW())`,
    [`retire-${sfx}`],
  );
  const code = `GLR${sfx}`;
  await execute(
    `INSERT INTO glossary_terms (glossary_code, terme, categorie, definition_courte, statut)
     VALUES (?, ?, 'ecologie', 'DEF-ARCHIVEE', 'archive')`,
    [code, `terme-retire-${sfx}`],
  );
  try {
    const res = await request(app)
      .post('/api/user-journal/embeds/resolve')
      .set(bearer(eleve))
      .send({
        embeds: [
          { type: 'tutorial', ref: String(retire.insertId) },
          { type: 'tutorial', ref: String(tutoriel) },
          { type: 'glossary', ref: code },
        ],
      });
    assert.equal(res.status, 200, texte(res));
    assert.ok(!/RETIRE|ARCHIVEE|terme-retire/.test(texte(res)), texte(res));
    assert.ok(res.body.titles[`tutorial|${tutoriel}`], 'un tutoriel publié reste résolu');
  } finally {
    await execute('DELETE FROM glossary_terms WHERE glossary_code = ?', [code]);
  }
});

test('un lieu coupé dans la Visite : ni ses textes sur la carte, ni son étape de parcours', async () => {
  await execute(
    `INSERT INTO zones (id, map_id, name, points)
     VALUES (?, 'foret', 'Zone coupée', '[{"xp":1,"yp":1},{"xp":9,"yp":1},{"xp":9,"yp":9}]')`,
    [ids.zone],
  );
  await execute(
    `INSERT INTO map_markers (id, map_id, x_pct, y_pct, label, created_at)
     VALUES (?, 'foret', 5, 5, 'Repère coupé', NOW())`,
    [ids.repere],
  );
  await execute(
    `INSERT INTO visit_zones (id, map_id, name, points, subtitle, details_text, is_active)
     VALUES (?, 'foret', 'Zone coupée', '[]', 'TEXTE-COUPE', 'TEXTE-COUPE', 0)
     ON DUPLICATE KEY UPDATE subtitle = 'TEXTE-COUPE', details_text = 'TEXTE-COUPE', is_active = 0`,
    [ids.zone],
  );
  await execute(
    `INSERT INTO visit_markers (id, map_id, label, x_pct, y_pct, details_text, is_active)
     VALUES (?, 'foret', 'Repère coupé', 5, 5, 'TEXTE-COUPE', 0)
     ON DUPLICATE KEY UPDATE details_text = 'TEXTE-COUPE', is_active = 0`,
    [ids.repere],
  );
  await execute(
    `INSERT INTO map_routes (id, map_id, slug, title, surfaces, is_published)
     VALUES (?, 'foret', ?, 'Parcours', 'visit', 1)`,
    [ids.route, `parcours-${sfx}`],
  );
  await execute(
    `INSERT INTO map_route_steps (route_id, position, target_type, target_id, step_title, step_text)
     VALUES (?, 0, 'zone', ?, 'ETAPE-COUPEE', 'ETAPE-COUPEE')`,
    [ids.route, ids.zone],
  );

  for (const chemin of ['/api/zones', `/api/zones/${ids.zone}`, '/api/map/markers']) {
    const vu = await request(app).get(chemin).set(bearer(eleve));
    assert.equal(vu.status, 200, chemin);
    assert.ok(!texte(vu).includes('TEXTE-COUPE'), `${chemin} : texte de visite servi`);
    assert.ok(!texte(vu).includes('visit_is_active'), `${chemin} : colonne interne servie`);
    const gere = await request(app).get(chemin).set(bearer(gestion));
    assert.ok(texte(gere).includes('TEXTE-COUPE'), `${chemin} : la gestion garde le texte`);
  }
  const lieu = await request(app).get(`/api/zones/${ids.zone}`).set(bearer(eleve));
  assert.equal(lieu.body.name, 'Zone coupée', 'le lieu, lui, reste sur la carte');

  const chemin = '/api/map-routes?surface=visit&map_id=foret';
  assert.ok(!texte(await request(app).get(chemin)).includes('ETAPE-COUPEE'));
  await execute('UPDATE visit_zones SET is_active = 1 WHERE id = ?', [ids.zone]);
  assert.ok(texte(await request(app).get(chemin)).includes('ETAPE-COUPEE'), 'rallumé, il revient');
});

test('la fiche d’une espèce ne donne pas la légende de la photo d’une question', async () => {
  const plante = await queryOne('SELECT id FROM plants LIMIT 1');
  const categorie = await queryOne('SELECT slug FROM quiz_categories LIMIT 1');
  const code = `Q${sfx}`;
  await execute(
    `INSERT INTO quiz_questions (question_code, categorie_slug, numero_dans_categorie, question,
       choix_a, choix_b, choix_c, reponse_correcte, photo_url, photo_legende, statut)
     VALUES (?, ?, ?, 'Quel est cet animal ?', 'a', 'b', 'c', 'A', '/x.jpg', 'LEGENDE-REPONSE', 'actif')`,
    [code, categorie.slug, 900000 + Number(sfx.slice(-5))],
  );
  await execute(
    `INSERT INTO resource_question_links (resource_type, resource_ref, question_code, status)
     VALUES ('plant', ?, ?, 'approved')`,
    [String(plante.id), code],
  );
  try {
    const res = await request(app).get(`/api/plants/${plante.id}/quiz-questions`);
    assert.equal(res.status, 200);
    assert.ok(texte(res).includes(code));
    assert.ok(!texte(res).includes('LEGENDE-REPONSE'));
  } finally {
    await execute('DELETE FROM resource_question_links WHERE question_code = ?', [code]);
    await execute('DELETE FROM quiz_questions WHERE question_code = ?', [code]);
  }
});
