'use strict';

/**
 * Migration 448 : QCM0653 donnait la griffe de sorcière pour américaine ; elle vient d'Afrique du
 * Sud. Deux questions changent aussi de notion du programme. Les textes d'origine sont remplacés, un second passage ne change rien, une retouche à la
 * main reste. Tout se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const MIGRATION = splitSqlStatements(
  fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '448_gl_qcm_griffe_et_notions.sql'),
    'utf8',
  ),
).filter((s) => !/^SET NAMES/i.test(s.trim()));

const LONGUE =
  "La griffe de sorcière (Carpobrotus), introduite comme plante d'ornement et qui recouvre les sols";
const ORIGINE = {
  question:
    "Quelle plante invasive, originaire d'Amérique, envahit aujourd'hui certaines landes côtières atlantiques ?",
  choix_d: LONGUE,
  reponse_texte: LONGUE,
  feedback_correct:
    "Exact ! La griffe de sorcière (Carpobrotus), une plante grasse venue d'Amérique (et d'Afrique du Sud), introduite comme ornement, envahit les landes côtières atlantiques : elle recouvre le sol et étouffe les plantes locales.",
  mots_cles: 'Carpobrotus, invasive, plante, Amérique, Griffe de sorcière',
};

before(async () => {
  await initSchema();
});

async function dansUneTransactionAnnulee(depart, faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('landes', 'Landes')");
      await tx.execute(
        "INSERT IGNORE INTO gl_qcm_categories (slug, nom) VALUES ('perturbations', 'Perturbations')",
      );
      await tx.execute("DELETE FROM gl_qcm_questions WHERE question_code = 'QCM0653'");
      await tx.execute(
        `INSERT INTO gl_qcm_questions
           (question_code, biome_slug, categorie_slug, numero_dans_categorie, question, choix_a, choix_b, choix_c, choix_d,
            choix_e, reponse_correcte, reponse_texte, feedback_correct, mots_cles, statut,
            created_at, updated_at)
         VALUES ('QCM0653', 'landes', 'perturbations', 3, ?, 'L''olivier', 'Le palétuvier', 'Le baobab', ?,
            'Le cèdre du Liban', 'D', ?, ?, ?, 'actif', NOW(), NOW())`,
        [
          depart.question,
          depart.choix_d,
          depart.reponse_texte,
          depart.feedback_correct,
          depart.mots_cles,
        ],
      );
      await faire({
        corriger: async () => {
          for (const instruction of MIGRATION) await tx.execute(instruction);
        },
        lire: async () => ({
          ...(await tx.queryOne(
            `SELECT question, choix_d, reponse_texte, feedback_correct, mots_cles
               FROM gl_qcm_questions WHERE question_code = 'QCM0653'`,
          )),
        }),
      });
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

test("448 : la griffe de sorcière vient d'Afrique du Sud, et un second passage ne change rien", async () => {
  await dansUneTransactionAnnulee(ORIGINE, async ({ corriger, lire }) => {
    await corriger();
    const premier = await lire();
    assert.match(premier.question, /originaire d'Afrique du Sud/);
    assert.equal(premier.choix_d, 'La griffe de sorcière');
    assert.equal(premier.reponse_texte, premier.choix_d);
    assert.match(premier.feedback_correct, /venue d'Afrique du Sud/);
    for (const texte of Object.values(premier)) {
      assert.doesNotMatch(texte, /Amérique/);
      assert.equal(findForbiddenString(texte), null, texte);
    }
    await corriger();
    assert.deepEqual(await lire(), premier);
  });
});

test('448 : une retouche faite à la main reste', async () => {
  const prof = {
    question: 'Question du prof ?',
    choix_d: 'Réponse du prof',
    reponse_texte: 'Réponse du prof',
    feedback_correct: 'Retour du prof',
    mots_cles: 'mots du prof',
  };
  await dansUneTransactionAnnulee(prof, async ({ corriger, lire }) => {
    await corriger();
    assert.deepEqual(await lire(), prof);
  });
});

/** Joue la migration sur les notions données, dans une transaction annulée ; rend l'état final. */
async function notionsApres(depart, passages = 1) {
  const annuler = new Error('annuler');
  let etat;
  await assert.rejects(
    withTransaction(async (tx) => {
      await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('landes', 'Landes')");
      await tx.execute("INSERT IGNORE INTO gl_qcm_categories (slug, nom) VALUES ('t448', 'Test')");
      let numero = 0;
      for (const code of ['QCM0337', 'GQCM9256']) {
        numero += 1;
        await tx.execute('DELETE FROM gl_qcm_questions WHERE question_code = ?', [code]);
        await tx.execute(
          `INSERT INTO gl_qcm_questions
             (question_code, biome_slug, categorie_slug, numero_dans_categorie, question, choix_a,
              choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, statut,
              created_at, updated_at)
           VALUES (?, 'landes', 't448', ?, 'Q', 'a', 'b', 'c', 'd', 'e', 'A', 'a', 'actif', NOW(), NOW())`,
          [code, numero],
        );
      }
      for (const ligne of depart) {
        await tx.execute(
          'INSERT INTO gl_qcm_question_notions (question_code, notion_id, mode) VALUES (?, ?, ?)',
          ligne,
        );
      }
      for (let i = 0; i < passages; i += 1) {
        for (const instruction of MIGRATION) await tx.execute(instruction);
      }
      etat = (
        await tx.queryAll(
          `SELECT question_code, notion_id, mode FROM gl_qcm_question_notions
            WHERE question_code IN ('QCM0337', 'GQCM9256') ORDER BY question_code, notion_id`,
        )
      ).map((r) => [r.question_code, r.notion_id, r.mode]);
      throw annuler;
    }),
    (e) => e === annuler,
  );
  return etat;
}

test('448 : le carbone bleu et le lombric rejoignent leur notion, une seule fois', async () => {
  const depart = [
    ['QCM0337', 'C3-ENV', 'exclusion'],
    ['QCM0337', 'C3-MATORG', 'ajout'],
    ['GQCM9256', 'C4-VIV', 'ajout'],
  ];
  const attendu = [
    ['GQCM9256', 'C3-MATORG', 'ajout'],
    ['GQCM9256', 'C4-VIV', 'ajout'],
    ['QCM0337', 'C3-ENV', 'exclusion'],
    ['QCM0337', 'C4-TERRE', 'ajout'],
  ];
  assert.deepEqual(await notionsApres(depart), attendu);
  assert.deepEqual(await notionsApres(depart, 2), attendu);
});

test('448 : des notions déjà changées à la main restent', async () => {
  const prof = [
    ['GQCM9256', 'C3-ENV', 'ajout'],
    ['QCM0337', 'C4-RESS', 'ajout'],
  ];
  assert.deepEqual(await notionsApres(prof), prof);
});
