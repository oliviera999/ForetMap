'use strict';

/**
 * Migration « cases question : une case, trois sous le voile, la sonde » (chantier G&L
 * « décisions », lot moteur-4, 24/11/2026) : le texte des cases question ne promet plus de
 * relance. Deux colonnes de `gl_chapter_markers`, chacune gardée par son ancien texte exact :
 * - `description` : l'ancien texte de la prod (posé à la main le 23/11) **ou** celui d'une base
 *   bâtie par les seules migrations (migration 330) ;
 * - `effet_mecanique` : l'ancien texte de la migration 337.
 * Une case retouchée, ou qui n'est pas une case question, n'est pas touchée.
 *
 * Le fichier est retrouvé par son suffixe : son numéro se prend à la fusion.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  initSchema,
  execute,
  queryAll,
  queryOne,
  pool,
  splitSqlStatements,
} = require('../database');

const DOSSIER = path.join(__dirname, '..', 'migrations');
const SUFFIXE = '_gl_cases_question_sonde_textes.sql';

const DESCRIPTION_PROD =
  'Une question du biome. Bonne réponse : une case de plus et vous relancez.';
const DESCRIPTION_330 = 'Tire une carte question du biome. Bonne réponse : +1 case et on relance.';
const DESCRIPTION_NOUVELLE =
  "Une question du biome. Bonne réponse : la caravane avance d'une case, de trois sous le voile, et vous sondez le plateau.";
const EFFET_ANCIEN =
  "Question sur le biome. Bonne réponse : l'équipe avance d'une case et relance le dé (une relance par tour). Pas encore : rien ne change, on repart.";
const EFFET_NOUVEAU =
  "Question sur le biome. Bonne réponse : l'équipe avance d'une case (de trois si elle est sous le voile) et peut sonder le plateau une fois dans le tour. Pas encore : rien ne change, on repart.";
const RETOUCHE = 'Une question retouchée par l’équipe pédagogique : elle garde son texte.';

const SLUG = `mig-cases-question-${Date.now()}`;
let fichier = null;
let chapterId = null;

async function jouerLaMigration() {
  const sql = fs.readFileSync(fichier, 'utf8');
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

/** Cases semées : `[label, event_type, description, effet_mecanique]`. */
const CASES = [
  ['prod', 'quiz', DESCRIPTION_PROD, EFFET_ANCIEN],
  ['base neuve', 'quiz', DESCRIPTION_330, EFFET_ANCIEN],
  ['retouchée', 'quiz', RETOUCHE, RETOUCHE],
  ['description seule', 'quiz', DESCRIPTION_PROD, RETOUCHE],
  ['autre case', 'behavior', 'Une case de la Trame.', 'Chaque membre reçoit une gemme.'],
  ['sans texte', 'point', null, null],
];

const lireLesCases = () =>
  queryAll(
    `SELECT label, event_type, description, effet_mecanique, x_pct, y_pct, order_index, event_config_json
       FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC`,
    [chapterId],
  );

before(async () => {
  await initSchema();
  const trouves = fs.readdirSync(DOSSIER).filter((f) => /^\d{3}_/.test(f) && f.endsWith(SUFFIXE));
  assert.equal(trouves.length, 1, `un seul fichier « NNN${SUFFIXE} » attendu`);
  fichier = path.join(DOSSIER, trouves[0]);
  const ins = await execute(
    `INSERT INTO gl_chapters (slug, title, biome, map_image_url, story_markdown, biotope_markdown, biocenose_markdown, plateau_number, order_index, created_at, updated_at)
     VALUES (?, 'Chapitre de migration', 'savane', '', '', '', '', NULL, 990, NOW(), NOW())`,
    [SLUG],
  );
  chapterId = Number(ins.insertId);
  for (let i = 0; i < CASES.length; i += 1) {
    const [label, eventType, description, effet] = CASES[i];
    await execute(
      `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description, effet_mecanique, event_config_json, order_index, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NOW())`,
      [chapterId, 10 + i, 20 + i, eventType, label, description, effet, i],
    );
  }
});

after(async () => {
  if (chapterId) await execute('DELETE FROM gl_chapters WHERE id = ?', [chapterId]);
});

test('la migration tient en deux UPDATE, gardés par les anciens textes exacts', () => {
  const sql = fs.readFileSync(fichier, 'utf8');
  const ecritures = splitSqlStatements(sql).filter((s) => !/^\s*SET NAMES/i.test(s));
  assert.equal(ecritures.length, 2);
  const sqlTexte = (t) => t.replace(/'/g, "''");
  const [description, effet] = ecritures;
  for (const update of ecritures) {
    assert.match(update, /^UPDATE gl_chapter_markers\s+SET /);
    assert.ok(!/\b(INSERT|DELETE|ALTER|DROP|CREATE)\b/i.test(update));
  }
  assert.ok(description.includes(`SET description = '${sqlTexte(DESCRIPTION_NOUVELLE)}'`));
  assert.ok(description.includes(`'${sqlTexte(DESCRIPTION_PROD)}'`), 'garde : texte de la prod');
  assert.ok(description.includes(`'${sqlTexte(DESCRIPTION_330)}'`), 'garde : texte de la 330');
  assert.ok(effet.includes(`SET effet_mecanique = '${sqlTexte(EFFET_NOUVEAU)}'`));
  assert.ok(effet.includes(`WHERE effet_mecanique = '${sqlTexte(EFFET_ANCIEN)}'`));
});

test('jouée deux fois : les deux anciennes descriptions et l’ancien effet prennent le nouveau texte, rien d’autre ne bouge', async () => {
  const avant = await lireLesCases();
  await jouerLaMigration();
  const premiere = await lireLesCases();
  await jouerLaMigration();
  const seconde = await lireLesCases();
  assert.deepEqual(seconde, premiere, 'le second passage n’écrit rien');

  const parLabel = new Map(seconde.map((c) => [c.label, c]));
  assert.equal(parLabel.get('prod').description, DESCRIPTION_NOUVELLE);
  assert.equal(parLabel.get('prod').effet_mecanique, EFFET_NOUVEAU);
  assert.equal(parLabel.get('base neuve').description, DESCRIPTION_NOUVELLE);
  assert.equal(parLabel.get('base neuve').effet_mecanique, EFFET_NOUVEAU);
  // Une colonne retouchée garde son texte ; l'autre colonne de la même case suit sa propre garde.
  assert.equal(parLabel.get('retouchée').description, RETOUCHE);
  assert.equal(parLabel.get('retouchée').effet_mecanique, RETOUCHE);
  assert.equal(parLabel.get('description seule').description, DESCRIPTION_NOUVELLE);
  assert.equal(parLabel.get('description seule').effet_mecanique, RETOUCHE);
  // Aucune autre case, aucune autre colonne.
  const horsTextes = (c) => ({ ...c, description: null, effet_mecanique: null });
  assert.deepEqual(seconde.map(horsTextes), avant.map(horsTextes));
  for (const label of ['autre case', 'sans texte']) {
    assert.deepEqual(
      parLabel.get(label),
      avant.find((c) => c.label === label),
    );
  }
});

test('plus aucune case ne promet une relance après la migration', async () => {
  const restantes = await queryOne(
    `SELECT COUNT(*) AS n FROM gl_chapter_markers
      WHERE description IN (?, ?) OR effet_mecanique = ?`,
    [DESCRIPTION_PROD, DESCRIPTION_330, EFFET_ANCIEN],
  );
  assert.equal(Number(restantes.n), 0);
});

test('les nouveaux textes passent les garde-fous (aucun mot interdit, aucun point médian)', () => {
  const { findForbiddenString } = require('../lib/shared/glGardeFousCore');
  for (const texte of [DESCRIPTION_NOUVELLE, EFFET_NOUVEAU]) {
    assert.equal(findForbiddenString(texte), null);
    assert.ok(!texte.includes('·'));
  }
});
