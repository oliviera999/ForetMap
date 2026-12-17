'use strict';

// Chantier G&L « projection », lot `cases-textes` : rejeu des migrations de contenu du lot.
//
// - `*_gl_cases_descriptions_vous.sql` (DEC-144) : sur un chapitre semé avec les quarante
//   anciennes descriptions, un passage les réécrit toutes, un second ne change rien ; une case
//   retouchée entre-temps, ou de même texte sous un autre libellé, n'est pas touchée.
// - `*_gl_contenus_corrections_2026_12_16.sql` (DEC-149 à DEC-151) : deux passages sur la base de
//   test, zéro erreur ; le second ne change aucune ligne.
//
// Les fichiers sont retrouvés par leur suffixe : le numéro est attribué à l'intégration.
// Tests BDD partagée : exécution séquentielle ; ce qui est semé est retiré à la fin.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, queryAll, splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT, 'migrations');
const migration = (suffixe) => {
  const file = fs.readdirSync(MIGRATIONS_DIR).find((f) => f.endsWith(suffixe));
  assert.ok(file, `migration *${suffixe} introuvable`);
  return splitSqlStatements(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
};
const CASES = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'docs', 'prompts', 'gl-projection', 'sources', 'descriptions-cases-p2-p4.json'),
    'utf8',
  ),
).cases;

const SLUG = `projection-cases-rejeu-${Date.now()}`;
let chapterId = null;

async function rejouer(statements) {
  let changees = 0;
  for (const stmt of statements) {
    const res = await execute(stmt);
    changees += Number(res?.affectedRows || 0);
  }
  return changees;
}

before(async () => {
  await initSchema();
  const { insertId } = await execute(
    `INSERT INTO gl_chapters (slug, title, biome, map_image_url, story_markdown, biotope_markdown,
            biocenose_markdown, order_index, created_at, updated_at)
     VALUES (?, 'Rejeu des cases', 'desert', '', '', '', '', 990, NOW(), NOW())`,
    [SLUG],
  );
  chapterId = Number(insertId);
});

after(async () => {
  if (chapterId) {
    await execute('DELETE FROM gl_chapter_markers WHERE chapter_id = ?', [chapterId]);
    await execute('DELETE FROM gl_chapters WHERE id = ?', [chapterId]);
  }
});

async function semer(label, description, ordre) {
  const { insertId } = await execute(
    `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description,
            order_index, created_at)
     VALUES (?, 50, 50, 'behavior', ?, ?, ?, NOW())`,
    [chapterId, label, description, ordre],
  );
  return Number(insertId);
}

test('descriptions des cases : un passage réécrit les quarante, un second ne change rien', async () => {
  const statements = migration('_gl_cases_descriptions_vous.sql');
  const semees = [];
  for (let i = 0; i < CASES.length; i += 1) {
    semees.push({ id: await semer(CASES[i].libelle, CASES[i].avant, i * 10), cas: CASES[i] });
  }
  // Une case retouchée dans l'app, et l'ancien texte sous un autre libellé : jamais touchées.
  const retouchee = await semer('Tempête de sable', 'Texte retouché par le prof.', 900);
  const autreLibelle = await semer(
    'Autre case',
    'Un sentier discret t\u2019ouvre un raccourci.',
    910,
  );
  const autreLibelleApostrophe = await semer(
    'Autre case',
    "Un sentier discret t'ouvre un raccourci.",
    920,
  );

  const premier = await rejouer(statements);
  // (au moins : une base qui porte le corpus réel compte aussi ses propres cases)
  assert.ok(premier >= CASES.length, `${premier} lignes réécrites pour ${CASES.length} semées`);
  for (const { id, cas } of semees) {
    const row = await queryOne('SELECT description FROM gl_chapter_markers WHERE id = ?', [id]);
    assert.equal(row.description, cas.apres, `${cas.libelle} (case ${cas.id_prod})`);
  }
  const intactes = await queryAll(
    'SELECT id, description FROM gl_chapter_markers WHERE id IN (?, ?, ?) ORDER BY id',
    [retouchee, autreLibelle, autreLibelleApostrophe],
  );
  assert.deepEqual(
    intactes.map((r) => r.description),
    [
      'Texte retouché par le prof.',
      'Un sentier discret t\u2019ouvre un raccourci.',
      "Un sentier discret t'ouvre un raccourci.",
    ],
  );

  assert.equal(await rejouer(statements), 0, 'second passage : aucune ligne changée');
});

test('corrections de contenu : deux passages sans erreur, le second ne change rien', async () => {
  const statements = migration('_gl_contenus_corrections_2026_12_16.sql');
  assert.ok(statements.length >= 30, `${statements.length} instructions`);
  await rejouer(statements);
  assert.equal(await rejouer(statements), 0, 'second passage : aucune ligne changée');
});
