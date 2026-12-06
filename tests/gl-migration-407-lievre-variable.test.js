'use strict';

/**
 * Migration 407 (suite de l'audit G&L du 03/12/2026, C37) : rôle écologique du lièvre variable
 * (SP0145). Le test pose l'ancienne valeur, rejoue le fichier, vérifie la correction,
 * l'idempotence et le respect d'une retouche, puis rend la fiche telle qu'il l'a trouvée.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryOne, pool, splitSqlStatements } = require('../database');

const MIGRATIONS = path.join(__dirname, '..', 'migrations');
const MIGRATION = fs.readdirSync(MIGRATIONS).find((f) => /^407_.*\.sql$/.test(f));
const ANCIEN_ROLE = 'Herbivore (proie principale du lynx)';
const NOUVEAU_ROLE = 'Herbivore (proie du lynx boréal, du grand-duc et parfois du loup)';
const ANCIENS_MOTS_CLES =
  'Lièvre variable, Lepus timidus, Herbivore, Herbivore (proie principale du lynx, Pelage blanc l’hiver';

const ANCIENNE_NOTE = 'Lynx boréal / lynx du Canada : cycle population célèbre avec le lièvre.';
const NOUVELLE_NOTE =
  "Lynx du Canada et lièvre d'Amérique : cycle de population d'environ dix ans.";

let sauvegarde = null;
let creee = false;
let noteAvant = null;
let questionCreee = false;

async function run(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

async function executer() {
  assert.ok(MIGRATION, 'migrations/407_*.sql attendue');
  const sql = fs.readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8');
  let total = 0;
  for (const stmt of splitSqlStatements(sql)) {
    const [res] = await pool.query(stmt);
    total += Number(res?.changedRows || 0);
  }
  return total;
}

async function fiche() {
  return queryOne(
    "SELECT role_ecologique, mots_cles FROM gl_species WHERE species_code = 'SP0145'",
  );
}

before(async () => {
  await initSchema();
  const q = await queryOne(
    "SELECT notes_pedagogiques FROM gl_qcm_questions WHERE question_code = 'QCM0364'",
  );
  if (q) {
    noteAvant = q.notes_pedagogiques;
  } else {
    // Un test antérieur de la suite peut avoir vidé les questions : on pose une ligne minimale.
    await run(
      `INSERT INTO gl_qcm_questions
         (question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
          choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte)
       VALUES ('QCM0364', 'taiga', 'faune', 9407, 'Question de test', 'A', 'B', 'C', 'D', 'E', 'C')`,
    );
    questionCreee = true;
  }
  sauvegarde = await fiche();
  if (!sauvegarde) {
    // Un test antérieur de la suite peut avoir vidé le catalogue : on pose une fiche minimale.
    await run(
      `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun)
       VALUES ('SP0145', 'taiga', 'faune', 'Lièvre variable')`,
    );
    creee = true;
  }
});

after(async () => {
  if (questionCreee) {
    await run("DELETE FROM gl_qcm_questions WHERE question_code = 'QCM0364'");
  } else {
    await run(
      "UPDATE gl_qcm_questions SET notes_pedagogiques = ? WHERE question_code = 'QCM0364'",
      [noteAvant],
    );
  }
  if (creee) {
    await run("DELETE FROM gl_species WHERE species_code = 'SP0145'");
    return;
  }
  await run(
    "UPDATE gl_species SET role_ecologique = ?, mots_cles = ? WHERE species_code = 'SP0145'",
    [sauvegarde.role_ecologique, sauvegarde.mots_cles],
  );
});

test('407 : rôle, mots-clés et note de QCM0364 corrigés, second passage sans effet', async () => {
  await run(
    "UPDATE gl_species SET role_ecologique = ?, mots_cles = ? WHERE species_code = 'SP0145'",
    [ANCIEN_ROLE, ANCIENS_MOTS_CLES],
  );
  await run("UPDATE gl_qcm_questions SET notes_pedagogiques = ? WHERE question_code = 'QCM0364'", [
    ANCIENNE_NOTE,
  ]);
  assert.equal(await executer(), 3);
  const note = await queryOne(
    "SELECT notes_pedagogiques FROM gl_qcm_questions WHERE question_code = 'QCM0364'",
  );
  assert.equal(note.notes_pedagogiques, NOUVELLE_NOTE);
  const f = await fiche();
  assert.equal(f.role_ecologique, NOUVEAU_ROLE);
  assert.match(
    f.mots_cles,
    /Herbivore \(proie du lynx boréal, du grand-duc et parfois du loup, Pelage/,
  );
  assert.doesNotMatch(f.mots_cles, /proie principale/);
  assert.equal(await executer(), 0);
});

test('407 : une retouche faite entre-temps n’est pas écrasée', async () => {
  await run(
    "UPDATE gl_species SET role_ecologique = 'Herbivore (retouché)' WHERE species_code = 'SP0145'",
  );
  await executer();
  assert.equal((await fiche()).role_ecologique, 'Herbivore (retouché)');
});
