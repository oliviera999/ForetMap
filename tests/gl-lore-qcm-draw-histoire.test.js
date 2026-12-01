'use strict';

// C16 (audit 30/11) : `GET /api/gl/lore/qcm/draw` ne tire jamais une question de la catégorie
// « histoire » (contrôle « Marquer comme lu », délai d'une heure) pour un joueur. Le staff du
// contenu (`gl.content.manage`) la tire toujours.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const suffix = String(stamp).slice(-6);
const scope = `c16-${suffix}`;
const autreCategorie = `c16cat-${suffix}`;
const codeHistoire = `LQC16H${suffix}`;
const codeAutre = `LQC16A${suffix}`;
let adminToken = '';
let playerToken = '';

async function insertQuestion(code, categorie) {
  await execute(
    `INSERT INTO gl_qcm_lore_questions
       (question_code, chapitre_slug, categorie_slug, question, choix_a, choix_b, choix_c, choix_d,
        reponse_correcte, statut)
     VALUES (?, ?, ?, 'Question ?', 'A', 'B', 'C', 'D', 'A', 'actif')`,
    [code, scope, categorie],
  );
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `c16.admin.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe C16 ${stamp}`, adminId: admin.id });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `c16-player-${stamp}` });
  ({ adminToken, playerToken } = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
    playerPermissions: ['gl.read'],
  }));
  await execute(
    `INSERT IGNORE INTO gl_qcm_lore_categories (slug, nom, order_index) VALUES ('histoire', 'Histoire', 90)`,
  );
  await execute(`INSERT INTO gl_qcm_lore_categories (slug, nom, order_index) VALUES (?, ?, 99)`, [
    autreCategorie,
    `Catégorie C16 ${stamp}`,
  ]);
  await execute(`INSERT INTO gl_qcm_lore_scopes (slug, nom, order_index) VALUES (?, ?, 99)`, [
    scope,
    `Portée C16 ${stamp}`,
  ]);
  await insertQuestion(codeHistoire, 'histoire');
  await insertQuestion(codeAutre, autreCategorie);
});

// Les tests `gl-histoire-migration` et `content/gl-histoire-chapitres` comptent les questions
// « histoire » de la base partagée : les lignes de ce test sont retirées à la fin.
after(async () => {
  await execute('DELETE FROM gl_qcm_lore_questions WHERE chapitre_slug = ?', [scope]);
  await execute('DELETE FROM gl_qcm_lore_scopes WHERE slug = ?', [scope]);
  await execute('DELETE FROM gl_qcm_lore_categories WHERE slug = ?', [autreCategorie]);
});

function draw(token, query) {
  return request(app)
    .get('/api/gl/lore/qcm/draw')
    .query(query)
    .set('Authorization', `Bearer ${token}`);
}

test('C16 — joueur, categorieSlug=histoire → 404', async () => {
  await draw(playerToken, { chapitreSlug: scope, categorieSlug: 'histoire' }).expect(404);
});

test('C16 — joueur, sans catégorie : jamais une question « histoire »', async () => {
  for (let i = 0; i < 20; i += 1) {
    const res = await draw(playerToken, { chapitreSlug: scope }).expect(200);
    assert.strictEqual(res.body.question_code, codeAutre);
  }
});

test('C16 — staff du contenu, categorieSlug=histoire → 200', async () => {
  const res = await draw(adminToken, { chapitreSlug: scope, categorieSlug: 'histoire' }).expect(
    200,
  );
  assert.strictEqual(res.body.question_code, codeHistoire);
});
