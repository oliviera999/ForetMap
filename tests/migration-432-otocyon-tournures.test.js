'use strict';

/**
 * Migration 432 : trois tournures de l'otocyon corrigées après relecture scientifique. Les textes
 * de la 431 sont remplacés, un second passage ne change rien, une retouche à la main reste. Tout
 * se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const lire = (fichier) =>
  splitSqlStatements(
    fs.readFileSync(path.join(__dirname, '..', 'migrations', fichier), 'utf8'),
  ).filter((s) => !/^SET NAMES/i.test(s.trim()));
const OTOCYON = lire('431_gl_otocyon.sql');
const TOURNURES = lire('432_gl_otocyon_tournures.sql');

before(async () => {
  await initSchema();
});

/** Décor : l'otocyon tel que la migration 431 l'a posé. */
async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      const jouer = async (instructions) => {
        for (const instruction of instructions) await tx.execute(instruction);
      };
      const textes = async () => ({
        ...(await tx.queryOne(
          `SELECT s.anecdote, i.description AS lien, q.feedback_e AS retour
             FROM gl_species s
             JOIN gl_species_interactions i ON i.from_species_id = s.id
             JOIN gl_qcm_questions q ON q.question_code = 'GQCM9306'
            WHERE s.species_code = 'SP0279'`,
        )),
      });
      await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('savane', 'Savane')");
      await tx.execute(
        "INSERT IGNORE INTO gl_qcm_categories (slug, nom) VALUES ('faune', 'Faune')",
      );
      await tx.execute(
        `INSERT IGNORE INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
         VALUES ('SP0109', 'savane', 'faune', 'Termite', 'actif', NOW(), NOW())`,
      );
      await tx.execute("DELETE FROM gl_qcm_questions WHERE question_code = 'GQCM9306'");
      await tx.execute("DELETE FROM gl_species WHERE species_code = 'SP0279'");
      await jouer(OTOCYON);
      await faire(tx, { textes, corriger: () => jouer(TOURNURES) });
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

test('432 : les trois tournures sont corrigées, et un second passage ne change rien', async () => {
  await dansUneTransactionAnnulee(async (_tx, { textes, corriger }) => {
    await corriger();
    const premier = await textes();
    assert.deepEqual(premier, {
      anecdote:
        "On l'appelle aussi renard à oreilles de chauve-souris. Ce n'est pourtant pas un vrai renard, seulement un cousin. Chez lui, c'est souvent le père qui garde les petits.",
      lien: "L'otocyon écoute les termites bouger, puis les croque. Il préfère d'autres termites, qui sortent couper l'herbe.",
      retour:
        "L'otocyon ne boit presque jamais : son eau vient surtout de ses proies. Que cherche-t-il avec ses oreilles ?",
    });
    for (const texte of Object.values(premier)) {
      assert.equal(findForbiddenString(texte), null, texte);
      assert.doesNotMatch(texte, /·/);
    }
    await corriger();
    assert.deepEqual(await textes(), premier);
  });
});

test('432 : une retouche faite à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, { textes, corriger }) => {
    await tx.execute("UPDATE gl_species SET anecdote = 'Du prof' WHERE species_code = 'SP0279'");
    await tx.execute(
      `UPDATE gl_species_interactions i JOIN gl_species s ON s.id = i.from_species_id
          SET i.description = 'Du prof' WHERE s.species_code = 'SP0279'`,
    );
    await tx.execute(
      "UPDATE gl_qcm_questions SET feedback_e = 'Du prof' WHERE question_code = 'GQCM9306'",
    );
    await corriger();
    assert.deepEqual(await textes(), {
      anecdote: 'Du prof',
      lien: 'Du prof',
      retour: 'Du prof',
    });
  });
});
