'use strict';

/** Migration 426 : la fiche SP0266 (Viola odorata) s'appelle « Violette odorante ». */

require('../helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, queryOne, queryAll } = require('../../database');

test.before(async () => {
  await initSchema();
});

test('426 : la violette odorante porte son nom, et garde ses liens du réseau', async () => {
  const fiche = await queryOne(
    "SELECT id, nom_commun, nom_scientifique FROM gl_species WHERE species_code = 'SP0266'",
  );
  assert.ok(fiche, 'la fiche SP0266 existe');
  assert.strictEqual(fiche.nom_scientifique, 'Viola odorata');
  assert.strictEqual(fiche.nom_commun, 'Violette odorante');
  const { n } = await queryOne(
    `SELECT COUNT(*) AS n FROM gl_species_interactions
      WHERE from_species_id = ? OR to_species_id = ?`,
    [fiche.id, fiche.id],
  );
  assert.ok(Number(n) >= 2, `liens attendus : puceron et mycorhizes, trouvés : ${n}`);
});

test('426 : plus aucune fiche ni question ne dit « violette des bois »', async () => {
  const fiches = await queryAll(
    "SELECT species_code FROM gl_species WHERE nom_commun LIKE '%violette des bois%'",
  );
  const questions = await queryAll(
    "SELECT question_code FROM gl_qcm_questions WHERE question LIKE '%violette des bois%'",
  );
  assert.deepStrictEqual([...fiches, ...questions], []);
  const { question } = await queryOne(
    "SELECT question FROM gl_qcm_questions WHERE question_code = 'GQCM9257'",
  );
  assert.match(question, /violette odorante/);
});
