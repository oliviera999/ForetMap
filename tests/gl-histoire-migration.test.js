'use strict';

// Lot contenu-3 (chantier G&L « décisions »), étiquette mig-histoire : textes de la page
// Histoire des plateaux 1 à 4, catégorie de lore « histoire », 12 questions du contrôle
// « Marquer comme lu » et leurs liens (type chapter_story). On vérifie l'état après
// `initSchema()`, la garde par l'ancien texte des récits, et l'idempotence (deux passages
// donnent le même état). Le fichier est cherché par son suffixe : son numéro peut changer
// à la fusion.

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { initSchema, execute, queryAll, queryOne, splitSqlStatements } = require('../database');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
function migrationFile(suffixe) {
  const found = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_/.test(f) && f.replace(/^\d+_/, '') === suffixe);
  assert.strictEqual(found.length, 1, `une seule migration *_${suffixe}`);
  return path.join(MIGRATIONS_DIR, found[0]);
}
// Le fichier JSON est l’état après les quatre : la deuxième (mig-recit-tiers-secret) retire
// « tiédeur » et « grondement » de ce que la première a posé, la troisième (437) remet la savane
// après la jungle, la quatrième (438) tarit le point d'eau en savane.
const MIGRATION_FILES = [
  'gl_histoire_chapitres.sql',
  'gl_recit_tiers_secret.sql',
  'gl_monde_1_ordre_du_voyage.sql',
  'gl_monde_1_faits_et_especes.sql',
].map(migrationFile);
const DATA = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'data', 'gl', 'histoire', 'histoire-chapitres.json'),
    'utf8',
  ),
);
const CODES = DATA.questions.map((q) => q.question_code);

const stamp = Date.now();
const createdChapterIds = [];

async function runMigration() {
  for (const file of MIGRATION_FILES) {
    for (const stmt of splitSqlStatements(fs.readFileSync(file, 'utf8'))) await execute(stmt);
  }
}

async function snapshot() {
  const questions = await queryAll(
    `SELECT question_code, chapitre_slug, categorie_slug, numero_dans_categorie, question,
            choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte,
            feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e
       FROM gl_qcm_lore_questions WHERE categorie_slug = 'histoire' ORDER BY question_code`,
  );
  const links = await queryAll(
    `SELECT question_dataset, resource_type, resource_ref, question_code, is_gating, weight,
            origin, status
       FROM gl_resource_question_links WHERE resource_type = 'chapter_story'
      ORDER BY resource_ref, question_code`,
  );
  const category = await queryOne(
    "SELECT slug, nom, order_index FROM gl_qcm_lore_categories WHERE slug = 'histoire'",
  );
  const scopes = await queryAll(
    "SELECT slug, plateau FROM gl_qcm_lore_scopes WHERE slug IN ('ch1','ch2','ch3','ch4') ORDER BY slug",
  );
  const chapters = createdChapterIds.length
    ? await queryAll(
        `SELECT id, story_markdown FROM gl_chapters WHERE id IN (${createdChapterIds
          .map(() => '?')
          .join(',')}) ORDER BY id`,
        createdChapterIds,
      )
    : [];
  return JSON.stringify({ questions, links, category, scopes, chapters });
}

before(async () => {
  await initSchema();
});

after(async () => {
  for (const id of createdChapterIds) {
    await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
  }
});

test('mig-histoire : 12 questions de catégorie histoire et 12 liens vers des questions existantes', async () => {
  const cat = await queryOne(
    "SELECT nom, order_index FROM gl_qcm_lore_categories WHERE slug = 'histoire'",
  );
  assert.ok(cat, 'catégorie histoire créée');
  assert.strictEqual(cat.nom, 'Histoire des chapitres');
  assert.strictEqual(Number(cat.order_index), 90);

  const questions = await queryAll(
    "SELECT question_code, chapitre_slug, numero_dans_categorie, reponse_correcte, reponse_texte, choix_a, choix_b, choix_c, choix_d, choix_e FROM gl_qcm_lore_questions WHERE categorie_slug = 'histoire' ORDER BY question_code",
  );
  assert.strictEqual(questions.length, 12);
  assert.deepStrictEqual(
    questions.map((q) => q.question_code),
    CODES,
  );
  for (const q of questions) {
    const letter = String(q.reponse_correcte).toLowerCase();
    assert.strictEqual(q.reponse_texte, q[`choix_${letter}`], `${q.question_code} : reponse_texte`);
    assert.ok([1, 2, 3].includes(Number(q.numero_dans_categorie)));
  }

  const links = await queryAll(
    `SELECT l.resource_ref, l.question_code, l.is_gating, l.weight, l.status, q.question_code AS q_code
       FROM gl_resource_question_links l
       LEFT JOIN gl_qcm_lore_questions q ON q.question_code = l.question_code
      WHERE l.question_dataset = 'qcm_lore' AND l.resource_type = 'chapter_story'
      ORDER BY l.question_code`,
  );
  assert.strictEqual(links.length, 12);
  for (const l of links) {
    assert.ok(l.q_code, `le lien ${l.question_code} mène à une question existante`);
    assert.strictEqual(Number(l.is_gating), 1);
    assert.strictEqual(Number(l.weight), 1);
    assert.strictEqual(l.status, 'approved');
  }
  const perPlateau = {};
  for (const l of links) perPlateau[l.resource_ref] = (perPlateau[l.resource_ref] || 0) + 1;
  assert.deepStrictEqual(perPlateau, { 1: 3, 2: 3, 3: 3, 4: 3 });

  const scopes = await queryAll(
    "SELECT slug, plateau FROM gl_qcm_lore_scopes WHERE slug IN ('ch1','ch2','ch3','ch4') ORDER BY slug",
  );
  assert.strictEqual(scopes.length, 4, 'les scopes ch1 à ch4 existent (créés au besoin)');
});

test('mig-histoire : un récit portant la garde est réécrit, deux passages donnent le même état', async () => {
  for (const c of DATA.chapitres) {
    const res = await execute(
      `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, order_index, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, NOW(), NOW())`,
      [
        `histoire-mig-${c.plateau}-${stamp}`,
        `Essai ${c.plateau}`,
        c.plateau,
        `Ancien texte. ${c.garde_ancien_texte} Fin.`,
      ],
    );
    createdChapterIds.push(Number(res.insertId));
  }
  // Un chapitre sans la garde (texte déjà changé dans l'éditeur) n'est pas touché.
  const untouched = await execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, order_index, created_at, updated_at)
     VALUES (?, 'Essai sans garde', 1, 'Texte réécrit à la main.', 0, NOW(), NOW())`,
    [`histoire-mig-sans-garde-${stamp}`],
  );
  createdChapterIds.push(Number(untouched.insertId));

  await runMigration();
  const first = await snapshot();
  for (const c of DATA.chapitres) {
    const row = await queryOne('SELECT story_markdown FROM gl_chapters WHERE slug = ?', [
      `histoire-mig-${c.plateau}-${stamp}`,
    ]);
    assert.strictEqual(row.story_markdown, c.story_markdown, `récit du plateau ${c.plateau}`);
  }
  const keep = await queryOne('SELECT story_markdown FROM gl_chapters WHERE id = ?', [
    Number(untouched.insertId),
  ]);
  assert.strictEqual(keep.story_markdown, 'Texte réécrit à la main.');

  await runMigration();
  assert.strictEqual(await snapshot(), first, 'deuxième passage sans effet');
});
