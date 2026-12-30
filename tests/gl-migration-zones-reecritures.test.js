'use strict';

/**
 * Migration 404 (audit du 01/12/2026, C21) : report dans le dépôt des questions de zone
 * réécrites en production les 23 et 24/11/2026 par le connecteur. Migration 405 (audit du
 * 02/12/2026, C25) : report des 8 retours et 2 énoncés corrigés en prod le 01/12/2026, et de la
 * nouvelle photo de QCM0037.
 *
 * Le test rejoue **le fichier lui-même** sur l'état d'une base construite depuis le dépôt :
 * les questions de l'instantané du banc (`data/gl/sim/contenu-prod-2026-11-07.json`), puis les
 * instructions des migrations postérieures qui les touchent (344 pour `GQCM0766`, 365 pour
 * `GQCM9301` à `GQCM9305`). Après la migration, chaque question porte le contenu de prod
 * (`tests/fixtures/gl-questions-zones-p2-p4.json` et
 * `tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json`), une fois la 404 **puis** la
 * 405 rejouées : les fixtures portent l'état de prod d'après le 01/12. Un second passage ne change
 * rien ; un énoncé ou un retour retouché entre-temps n'est jamais écrasé. Les lignes d'avant sont
 * rendues à la fin.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryAll, queryOne, pool, splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const MIGRATIONS = path.join(ROOT, 'migrations');
const trouver = (re) => fs.readdirSync(MIGRATIONS).find((f) => re.test(f));
const MIGRATION = trouver(/^404_.*\.sql$/);
const MIGRATION_405 = trouver(/^405_.*\.sql$/);
const SNAPSHOT = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');
const PROD = [
  ...JSON.parse(
    fs.readFileSync(
      path.join(ROOT, 'tests', 'fixtures', 'gl-questions-reecrites-prod-p1-2026-12-01.json'),
      'utf8',
    ),
  ).questions,
  ...JSON.parse(
    fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'gl-questions-zones-p2-p4.json'), 'utf8'),
  ).filter((q) => q.question_code !== 'QCM0664'), // posée par une migration plus récente
];
const CODES = PROD.map((q) => q.question_code);
const CHAMPS = [
  'question',
  'choix_a',
  'choix_b',
  'choix_c',
  'choix_d',
  'choix_e',
  'reponse_correcte',
  'reponse_texte',
  'feedback_correct',
  'feedback_a',
  'feedback_b',
  'feedback_c',
  'feedback_d',
  'feedback_e',
];
const PHOTO = [
  'photo_url',
  'photo_url_hd',
  'photo_description_url',
  'photo_filename',
  'photo_credit',
  'photo_licence',
  'photo_licence_url',
  'photo_legende',
  'photo_sujet',
  'photo_method',
];
/** Photo de QCM0037 (rose de Jéricho) posée en prod le 01/12/2026 (§ 13.4, point 2). */
const PHOTO_QCM0037 = {
  photo_url: 'https://upload.wikimedia.org/wikipedia/commons/f/fc/Anastatica_hierochuntica.jpg',
  photo_url_hd: 'https://upload.wikimedia.org/wikipedia/commons/f/fc/Anastatica_hierochuntica.jpg',
  photo_description_url: 'https://commons.wikimedia.org/wiki/File:Anastatica_hierochuntica.jpg',
  photo_filename: 'Anastatica_hierochuntica.jpg',
  photo_credit: 'Klaus Polak (Nikswieweg, Wikipédia en allemand)',
  photo_licence: 'CC BY-SA 2.0 DE',
  photo_licence_url: 'https://creativecommons.org/licenses/by-sa/2.0/de/deed.fr',
  photo_legende: 'Rose de Jéricho séchée, roulée en boule (Égypte)',
  photo_sujet: 'Rose de Jéricho (Anastatica hierochuntica)',
  photo_method: 'manual_v3',
};
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const marks = CODES.map(() => '?').join(', ');

let sauvegarde = [];

async function run(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

/** Exécute un fichier (ou un sous-ensemble de ses instructions) ; renvoie les lignes modifiées. */
async function executer(fichier, filtre = () => true) {
  return (await executerParInstruction(fichier, filtre)).reduce((a, b) => a + b, 0);
}

/** Comme `executer`, mais renvoie les lignes modifiées par chaque instruction. */
async function executerParInstruction(fichier, filtre = () => true) {
  assert.ok(fichier, 'fichier de migration attendu');
  const sql = fs.readFileSync(path.join(MIGRATIONS, fichier), 'utf8');
  const changees = [];
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql).filter(filtre)) {
      const [res] = await conn.query(stmt);
      changees.push(Number(res?.changedRows || 0) + (res?.insertId ? 1 : 0));
    }
  } finally {
    conn.release();
  }
  return changees;
}

/** État d'une base construite depuis le dépôt (instantané rejoué, migrations comprises). */
async function poserEtatDepot() {
  await run(`DELETE FROM gl_qcm_questions WHERE question_code IN (${marks})`, CODES);
  const { columns, rows } = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).tables.gl_qcm_questions;
  const connues = new Set(
    (await queryAll('SHOW COLUMNS FROM gl_qcm_questions')).map((c) => c.Field),
  );
  const cols = columns.filter((c) => connues.has(c));
  for (const ligne of rows) {
    if (!CODES.includes(ligne[0])) continue;
    const valeurs = cols.map((c) => {
      const v = ligne[columns.indexOf(c)];
      if (typeof v === 'string' && ISO_RE.test(v)) return v.replace('T', ' ').replace('Z', '');
      return v && typeof v === 'object' ? JSON.stringify(v) : v;
    });
    await run(
      `INSERT INTO gl_qcm_questions (${cols.map((c) => `\`${c}\``).join(', ')})
       VALUES (${cols.map(() => '?').join(', ')})`,
      valeurs,
    );
  }
  await executer(trouver(/^344_.*\.sql$/), (s) => /question_code = 'GQCM0766'/.test(s));
  await executer(trouver(/^365_.*\.sql$/), (s) =>
    /^INSERT INTO gl_qcm_questions\b[\s\S]*'GQCM930[1-5]'/.test(s.trim()),
  );
}

async function lire(code) {
  const row = await queryOne(
    `SELECT ${CHAMPS.join(', ')} FROM gl_qcm_questions WHERE question_code = ?`,
    [code],
  );
  return row ? Object.fromEntries(CHAMPS.map((c) => [c, row[c] ?? null])) : null;
}

async function lirePhoto(code) {
  const row = await queryOne(
    `SELECT ${PHOTO.join(', ')} FROM gl_qcm_questions WHERE question_code = ?`,
    [code],
  );
  return Object.fromEntries(PHOTO.map((c) => [c, row[c] ?? null]));
}

function attendu(q) {
  return Object.fromEntries(CHAMPS.map((c) => [c, q[c] ?? null]));
}

before(async () => {
  await initSchema();
  sauvegarde = await queryAll(
    `SELECT * FROM gl_qcm_questions WHERE question_code IN (${marks})`,
    CODES,
  );
});

after(async () => {
  await run(`DELETE FROM gl_qcm_questions WHERE question_code IN (${marks})`, CODES);
  for (const row of sauvegarde) {
    const cols = Object.keys(row);
    await run(
      `INSERT INTO gl_qcm_questions (${cols.map((c) => `\`${c}\``).join(', ')})
       VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => row[c]),
    );
  }
});

test('migration 404 présente, une instruction gardée par question', () => {
  assert.ok(MIGRATION, 'migrations/404_*.sql attendue');
  const sql = fs.readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8');
  const stmts = splitSqlStatements(sql);
  assert.equal(stmts.length, CODES.length);
  for (const code of CODES) {
    const s = stmts.filter((x) => x.includes(`WHERE question_code = '${code}'`));
    assert.equal(s.length, 1, code);
    assert.match(s[0], /\n\s+AND question = '/, `${code} : gardé par l'ancien énoncé`);
  }
  assert.doesNotMatch(sql, /\bDELETE\b|\bINSERT\b/);
});

test('C21 + C25 — base construite depuis le dépôt : les questions prennent le contenu de prod', async () => {
  await poserEtatDepot();
  for (const q of PROD) {
    const avant = await lire(q.question_code);
    assert.ok(avant, `${q.question_code} posée`);
    assert.notEqual(avant.question, q.question, `${q.question_code} : énoncé d'avant`);
  }
  const changees = await executer(MIGRATION);
  assert.equal(changees, CODES.length);
  // 10 textes corrigés le 01/12 + la photo de QCM0037.
  assert.equal(await executer(MIGRATION_405), 11);
  for (const q of PROD) {
    assert.deepEqual(await lire(q.question_code), attendu(q), q.question_code);
  }
  assert.deepEqual(await lirePhoto('QCM0037'), PHOTO_QCM0037);
  // Second passage : sans effet.
  assert.equal(await executer(MIGRATION), 0);
  assert.equal(await executer(MIGRATION_405), 0);
  for (const q of PROD) {
    assert.deepEqual(await lire(q.question_code), attendu(q), q.question_code);
  }
});

test('C21 — un énoncé retouché entre-temps n’est jamais écrasé', async () => {
  await poserEtatDepot();
  const code = 'QCM0436';
  await run(
    "UPDATE gl_qcm_questions SET question = CONCAT(question, ' (retouchée)') WHERE question_code = ?",
    [code],
  );
  const avant = await lire(code);
  await executer(MIGRATION);
  await executer(MIGRATION_405);
  assert.deepEqual(await lire(code), avant);
  const autre = PROD.find((q) => q.question_code === 'QCM0195');
  assert.deepEqual(await lire('QCM0195'), attendu(autre), 'les autres questions passent');
});

test('migration 405 présente : les dix UPDATE de prod et la photo, chacun gardé', () => {
  assert.ok(MIGRATION_405, 'migrations/405_*.sql attendue');
  const sql = fs.readFileSync(path.join(MIGRATIONS, MIGRATION_405), 'utf8');
  const stmts = splitSqlStatements(sql);
  assert.equal(stmts.length, 11);
  const textes = stmts.filter((s) => !/\bphoto_url\b/.test(s));
  assert.equal(textes.length, 10);
  for (const s of textes) {
    const m = s.match(
      /^UPDATE gl_qcm_questions SET (\w+) = '[\s\S]*' WHERE question_code = '\w+' AND BINARY (\w+) = BINARY '/,
    );
    assert.ok(m, `instruction gardée par BINARY : ${s.slice(0, 80)}`);
    assert.equal(m[1], m[2], 'la garde porte sur la colonne réécrite');
  }
  const photo = stmts.find((s) => /\bphoto_url\b/.test(s));
  assert.match(
    photo,
    /WHERE question_code = 'QCM0037' AND photo_filename = 'Lotosblume_\(Nelumbo_nucifera\)\.jpg'$/,
  );
  assert.doesNotMatch(sql, /\bDELETE\b|\bINSERT\b/);
});

test('C25 — après la 404, chaque UPDATE de la 405 prend une ligne, un second passage aucune', async () => {
  await poserEtatDepot();
  await executer(MIGRATION);
  assert.deepEqual(await executerParInstruction(MIGRATION_405), Array(11).fill(1));
  assert.deepEqual(await executerParInstruction(MIGRATION_405), Array(11).fill(0));
});

test('C25 — un retour, un énoncé ou une photo retouchés entre-temps ne sont jamais écrasés', async () => {
  await poserEtatDepot();
  await executer(MIGRATION);
  // Retour retouché : texte voisin, et même texte à la casse près (garde BINARY).
  await run(
    "UPDATE gl_qcm_questions SET feedback_a = CONCAT(feedback_a, ' (retouché)') WHERE question_code = 'GQCM9305'",
  );
  await run(
    "UPDATE gl_qcm_questions SET feedback_e = LOWER(feedback_e) WHERE question_code = 'QCM0182'",
  );
  await run(
    "UPDATE gl_qcm_questions SET question = CONCAT(question, ' (retouchée)') WHERE question_code = 'QCM0009'",
  );
  await run(
    "UPDATE gl_qcm_questions SET photo_filename = 'Autre_photo.jpg' WHERE question_code = 'QCM0037'",
  );
  const avant = {
    GQCM9305: (await lire('GQCM9305')).feedback_a,
    QCM0182: (await lire('QCM0182')).feedback_e,
    QCM0009: (await lire('QCM0009')).question,
    photo: await lirePhoto('QCM0037'),
  };
  await executer(MIGRATION_405);
  assert.equal((await lire('GQCM9305')).feedback_a, avant.GQCM9305);
  assert.equal((await lire('QCM0182')).feedback_e, avant.QCM0182);
  assert.equal((await lire('QCM0009')).question, avant.QCM0009);
  assert.deepEqual(await lirePhoto('QCM0037'), avant.photo);
  // Les autres colonnes passent.
  const fixture = (code) => PROD.find((q) => q.question_code === code);
  assert.equal((await lire('GQCM9305')).feedback_c, fixture('GQCM9305').feedback_c);
  assert.equal((await lire('QCM0009')).feedback_correct, fixture('QCM0009').feedback_correct);
  assert.deepEqual(await lire('QCM0195'), attendu(fixture('QCM0195')));
  assert.deepEqual(await lire('QCM0037'), attendu(fixture('QCM0037')));
});
