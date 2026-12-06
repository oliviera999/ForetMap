'use strict';

/**
 * Migration 406 (audit G&L du 03/12/2026, C35 à C37, lot G) : contenus faux corrigés par le
 * dépôt, en prod comme sur une base construite depuis le dépôt.
 *
 * Le test pose l'état relevé en prod le 06/12/2026 (QCM0037 réécrite, rattachements « axe3 » de
 * QCM0364, interaction lynx du Canada → lièvre variable), rejoue **le fichier lui-même**, puis
 * vérifie chaque correction, l'idempotence, le respect d'une retouche et l'effet sur une base
 * neuve. Les lignes d'avant sont rendues à la fin.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryAll, queryOne, pool, splitSqlStatements } = require('../database');

const MIGRATIONS = path.join(__dirname, '..', 'migrations');
const MIGRATION = fs.readdirSync(MIGRATIONS).find((f) => /^406_.*\.sql$/.test(f));
const QCM = ['QCM0037', 'QCM0195', 'QCM0364'];
const ESPECES = ['SP0019', 'SP0076', 'SP0093', 'SP0140', 'SP0141', 'SP0145'];
const ANCIENNE_PHOTO_0195 = 'קיבוץ_בית_אורן_(73).JPG';
const NOUVELLE_PHOTO_0195 = 'Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg';
const ANCIEN_C_0037 = "L'eau ne restera pas longtemps.";
const NOUVEAU_C_0037 = "Pour profiter de l'eau, qui ne restera pas longtemps.";
const ANCIENNE_LEGENDE_0364 = 'Lynx boréal : son cycle population suit celui du lièvre variable';
const NOUVELLE_LEGENDE_0364 =
  "Lynx du Canada : son nombre suit celui du lièvre d'Amérique, sa proie";
const ANCIEN_SP0093 = "Bulbe, fleurs blanches précoces, croissance avant l'ombrage des arbres";
const NOUVEAU_SP0093 =
  "Rhizome (tige souterraine), fleurs blanches précoces, croissance avant l'ombrage des arbres";

const mq = (liste) => liste.map(() => '?').join(', ');
let sauvegarde = {};

async function run(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

/** Exécute la migration ; renvoie le nombre de lignes modifiées, insérées ou supprimées. */
async function executer() {
  assert.ok(MIGRATION, 'migrations/406_*.sql attendue');
  const sql = fs.readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8');
  let total = 0;
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) {
      const [res] = await conn.query(stmt);
      total += /^\s*(INSERT|DELETE)\b/i.test(stmt)
        ? Number(res?.affectedRows || 0)
        : Number(res?.changedRows || 0);
    }
  } finally {
    conn.release();
  }
  return total;
}

async function idEspece(code) {
  const row = await queryOne('SELECT id FROM gl_species WHERE species_code = ?', [code]);
  assert.ok(row, `${code} présente dans gl_species`);
  return row.id;
}

async function lierQcm0364(codes) {
  for (const ref of codes) {
    await run(
      `INSERT IGNORE INTO gl_resource_question_links
         (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status)
       VALUES ('qcm', 'species', ?, 'QCM0364', 1, 1, 'axe3', 'approved')`,
      [ref],
    );
  }
}

async function poserPredation(de, vers) {
  await run(
    `INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description)
     VALUES (?, ?, 'predation', ?)`,
    [await idEspece(de), await idEspece(vers), `${de} prédate ${vers}`],
  );
}

async function predation(de, vers) {
  return queryOne(
    `SELECT i.id FROM gl_species_interactions i
     JOIN gl_species f ON f.id = i.from_species_id
     JOIN gl_species t ON t.id = i.to_species_id
     WHERE f.species_code = ? AND t.species_code = ? AND i.interaction_type = 'predation'`,
    [de, vers],
  );
}

async function liens(code) {
  return (
    await queryAll(
      `SELECT resource_ref FROM gl_resource_question_links
       WHERE question_dataset = 'qcm' AND resource_type = 'species' AND question_code = ?
       ORDER BY resource_ref`,
      [code],
    )
  ).map((r) => r.resource_ref);
}

async function qcm(code) {
  return queryOne(
    `SELECT choix_c, reponse_texte, photo_filename, photo_url, photo_url_hd, photo_credit,
            photo_licence, photo_licence_url, photo_legende, photo_sujet, photo_method
     FROM gl_qcm_questions WHERE question_code = ?`,
    [code],
  );
}

async function adaptationsSp0093() {
  return (await queryOne("SELECT adaptations_cles FROM gl_species WHERE species_code = 'SP0093'"))
    .adaptations_cles;
}

/** État relevé en prod le 06/12/2026. */
async function poserEtatProd() {
  await run(
    `UPDATE gl_qcm_questions SET choix_c = ?, reponse_texte = ?, photo_filename = 'Anastatica_hierochuntica.jpg'
     WHERE question_code = 'QCM0037'`,
    [ANCIEN_C_0037, ANCIEN_C_0037],
  );
  await run("UPDATE gl_qcm_questions SET photo_filename = ? WHERE question_code = 'QCM0195'", [
    ANCIENNE_PHOTO_0195,
  ]);
  await run("UPDATE gl_qcm_questions SET photo_legende = ? WHERE question_code = 'QCM0364'", [
    ANCIENNE_LEGENDE_0364,
  ]);
  await run("UPDATE gl_species SET adaptations_cles = ? WHERE species_code = 'SP0093'", [
    ANCIEN_SP0093,
  ]);
  await run(
    "DELETE FROM gl_resource_question_links WHERE question_dataset = 'qcm' AND question_code = 'QCM0037' AND resource_type = 'species'",
  );
  await lierQcm0364(['SP0076', 'SP0140', 'SP0141', 'SP0145']);
  await poserPredation('SP0141', 'SP0145');
  await poserPredation('SP0140', 'SP0145');
}

before(async () => {
  await initSchema();
  const ids = (
    await queryAll(`SELECT id FROM gl_species WHERE species_code IN (${mq(ESPECES)})`, ESPECES)
  ).map((r) => r.id);
  sauvegarde = {
    qcm: await queryAll(`SELECT * FROM gl_qcm_questions WHERE question_code IN (${mq(QCM)})`, QCM),
    liens: await queryAll(
      `SELECT * FROM gl_resource_question_links WHERE question_code IN (${mq(QCM)})`,
      QCM,
    ),
    sp0093: await adaptationsSp0093(),
    interactions: ids.length
      ? await queryAll(
          `SELECT * FROM gl_species_interactions
           WHERE from_species_id IN (${mq(ids)}) OR to_species_id IN (${mq(ids)})`,
          [...ids, ...ids],
        )
      : [],
    ids,
  };
});

after(async () => {
  const reinserer = async (table, rows) => {
    for (const row of rows) {
      const cols = Object.keys(row);
      await run(
        `INSERT INTO ${table} (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${mq(cols)})`,
        cols.map((c) => row[c]),
      );
    }
  };
  await run(`DELETE FROM gl_resource_question_links WHERE question_code IN (${mq(QCM)})`, QCM);
  await reinserer('gl_resource_question_links', sauvegarde.liens);
  await run(`DELETE FROM gl_qcm_questions WHERE question_code IN (${mq(QCM)})`, QCM);
  await reinserer('gl_qcm_questions', sauvegarde.qcm);
  await run("UPDATE gl_species SET adaptations_cles = ? WHERE species_code = 'SP0093'", [
    sauvegarde.sp0093,
  ]);
  const ids = sauvegarde.ids;
  if (ids.length) {
    await run(
      `DELETE FROM gl_species_interactions WHERE from_species_id IN (${mq(ids)}) OR to_species_id IN (${mq(ids)})`,
      [...ids, ...ids],
    );
    await reinserer('gl_species_interactions', sauvegarde.interactions);
  }
});

test('migration 406 présente, chaque UPDATE gardé par son ancienne valeur', () => {
  assert.ok(MIGRATION, 'migrations/406_*.sql attendue');
  const stmts = splitSqlStatements(fs.readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
  const updates = stmts.filter((s) => /^\s*UPDATE\b/i.test(s));
  assert.equal(updates.length, 5);
  for (const s of updates) {
    assert.match(s, /\bAND (BINARY \w+ = BINARY '|photo_filename = ')/, s.slice(0, 80));
  }
});

test('état de prod : C35, C36 et C37 corrigés, puis un second passage ne change rien', async () => {
  await poserEtatProd();
  // 5 UPDATE + 1 lien posé + 3 liens retirés + 1 interaction retirée.
  assert.equal(await executer(), 10);

  const q0195 = await qcm('QCM0195');
  assert.equal(q0195.photo_filename, NOUVELLE_PHOTO_0195);
  assert.equal(
    q0195.photo_url_hd,
    `https://upload.wikimedia.org/wikipedia/commons/f/f0/${NOUVELLE_PHOTO_0195}`,
  );
  assert.equal(q0195.photo_credit, 'Oast House Archive (geograph.org.uk)');
  assert.equal(q0195.photo_licence, 'CC BY-SA 2.0');
  assert.match(q0195.photo_sujet, /Hyacinthoides non-scripta/);
  assert.equal(q0195.photo_method, 'manual_v3');

  const q0037 = await qcm('QCM0037');
  assert.equal(q0037.choix_c, NOUVEAU_C_0037);
  assert.equal(q0037.reponse_texte, NOUVEAU_C_0037);
  assert.deepEqual(await liens('QCM0037'), ['SP0019']);

  assert.equal((await qcm('QCM0364')).photo_legende, NOUVELLE_LEGENDE_0364);
  const l0364 = await liens('QCM0364');
  assert.ok(l0364.includes('SP0141'), 'lynx du Canada gardé');
  for (const ref of ['SP0076', 'SP0140', 'SP0145']) assert.ok(!l0364.includes(ref), ref);

  assert.ok(!(await predation('SP0141', 'SP0145')), 'lynx du Canada → lièvre variable');
  assert.ok(await predation('SP0140', 'SP0145'), 'lynx boréal → lièvre variable gardé');
  assert.equal(await adaptationsSp0093(), NOUVEAU_SP0093);

  assert.equal(await executer(), 0, 'second passage sans effet');
});

test('une retouche faite entre-temps n’est jamais écrasée', async () => {
  await poserEtatProd();
  await run(
    "UPDATE gl_qcm_questions SET choix_c = 'Retouche du prof.', photo_legende = 'Légende du prof' WHERE question_code IN ('QCM0037', 'QCM0364')",
  );
  await run(
    "UPDATE gl_species SET adaptations_cles = 'Rhizome, retouché' WHERE species_code = 'SP0093'",
  );
  await executer();
  assert.equal((await qcm('QCM0037')).choix_c, 'Retouche du prof.');
  assert.equal((await qcm('QCM0364')).photo_legende, 'Légende du prof');
  assert.equal(await adaptationsSp0093(), 'Rhizome, retouché');
});

test('base neuve : rattachement SP0019 posé seulement sur la version de prod de QCM0037', async () => {
  await poserEtatProd();
  await run(
    "UPDATE gl_qcm_questions SET photo_filename = 'Lotosblume_(Nelumbo_nucifera).jpg' WHERE question_code = 'QCM0037'",
  );
  await executer();
  assert.deepEqual(await liens('QCM0037'), []);
  assert.equal((await qcm('QCM0195')).photo_filename, NOUVELLE_PHOTO_0195);
  assert.equal(await adaptationsSp0093(), NOUVEAU_SP0093);
});
