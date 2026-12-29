'use strict';

/**
 * Migration 431 (l'otocyon entre au bestiaire de la savane, DEC-197) : une fiche, un lien, une
 * question, un rattachement ; un second passage ne change rien ; un code déjà pris par une autre
 * espèce reste tel quel. Tout se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const SQL = fs.readFileSync(path.join(__dirname, '..', 'migrations', '431_gl_otocyon.sql'), 'utf8');
const INSTRUCTIONS = splitSqlStatements(SQL).filter((s) => !/^SET NAMES/i.test(s.trim()));

const FICHE = "SELECT * FROM gl_species WHERE species_code = 'SP0279'";
const LIENS = `SELECT i.interaction_type AS type, i.description, i.source_ref AS source, t.species_code AS vers
  FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id AND f.species_code = 'SP0279'
  JOIN gl_species t ON t.id = i.to_species_id`;
const QUESTION = "SELECT * FROM gl_qcm_questions WHERE question_code = 'GQCM9306'";
const RATTACHEMENTS = `SELECT question_dataset AS jeu, resource_type AS type, resource_ref AS ref, status, is_gating AS verrou
  FROM gl_resource_question_links WHERE question_code = 'GQCM9306'`;

before(async () => {
  await initSchema();
});

/** Décor : le biome, la catégorie et le termite, sans rien de l'otocyon. */
async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('savane', 'Savane')");
      await tx.execute(
        "INSERT IGNORE INTO gl_qcm_categories (slug, nom) VALUES ('faune', 'Faune')",
      );
      await tx.execute("DELETE FROM gl_resource_question_links WHERE question_code = 'GQCM9306'");
      await tx.execute("DELETE FROM gl_qcm_questions WHERE question_code = 'GQCM9306'");
      await tx.execute(
        "DELETE FROM gl_species WHERE species_code = 'SP0279' OR nom_scientifique = 'Otocyon megalotis'",
      );
      await tx.execute(
        `INSERT IGNORE INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
         VALUES ('SP0109', 'savane', 'faune', 'Termite', 'actif', NOW(), NOW())`,
      );
      const rejouer = async () => {
        for (const instruction of INSTRUCTIONS) await tx.execute(instruction);
      };
      await faire(tx, rejouer);
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

test('431 : une fiche, un lien, une question, un rattachement — et rien de plus au second passage', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    const relever = async () => ({
      fiches: await tx.queryAll(
        "SELECT * FROM gl_species WHERE nom_scientifique = 'Otocyon megalotis'",
      ),
      liens: await tx.queryAll(LIENS),
      questions: await tx.queryAll(QUESTION),
      rattachements: await tx.queryAll(RATTACHEMENTS),
    });
    await rejouer();
    const premier = await relever();
    assert.equal(premier.fiches.length, 1);
    assert.deepEqual(
      premier.liens.map((l) => `${l.vers} ${l.type}`),
      ['SP0109 predation'],
    );
    assert.match(premier.liens[0].source, /https:/);
    assert.equal(premier.questions.length, 1);
    assert.deepEqual(
      premier.rattachements.map((r) => ({ ...r })),
      [{ jeu: 'qcm', type: 'species', ref: 'SP0279', status: 'approved', verrou: 1 }],
    );
    await rejouer();
    assert.deepEqual(await relever(), premier);
  });
});

test('431 : une retouche faite à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await rejouer();
    await tx.execute("UPDATE gl_species SET anecdote = 'Du prof' WHERE species_code = 'SP0279'");
    await tx.execute(
      "UPDATE gl_qcm_questions SET feedback_a = 'Du prof' WHERE question_code = 'GQCM9306'",
    );
    await rejouer();
    assert.equal((await tx.queryOne(FICHE)).anecdote, 'Du prof');
    assert.equal((await tx.queryOne(QUESTION)).feedback_a, 'Du prof');
  });
});

test('431 : SP0279 déjà prise par une autre espèce — intacte, sans lien ni question', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await tx.execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at)
       VALUES ('SP0279', 'savane', 'faune', 'Autre', 'Alia species', 'actif', NOW(), NOW())`,
    );
    const avant = await tx.queryOne(FICHE);
    await rejouer();
    assert.deepEqual(await tx.queryOne(FICHE), avant);
    assert.deepEqual(await tx.queryAll(LIENS), []);
    assert.deepEqual(await tx.queryAll(QUESTION), []);
    assert.deepEqual(await tx.queryAll(RATTACHEMENTS), []);
  });
});

test('431 : cinq choix, une seule bonne réponse, un retour par mauvais choix, aucun mot interdit', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await rejouer();
    const q = await tx.queryOne(QUESTION);
    const lettres = ['a', 'b', 'c', 'd', 'e'];
    const choix = lettres.map((l) => q[`choix_${l}`]);
    assert.ok(choix.every((c) => String(c || '').trim()));
    assert.equal(new Set(choix).size, 5);
    assert.equal(q.reponse_correcte, 'C');
    assert.deepEqual(
      choix.filter((c) => c === q.reponse_texte),
      [q.choix_c],
    );
    for (const l of lettres) {
      if (l === 'c') assert.equal(q.feedback_c, null);
      else assert.ok(String(q[`feedback_${l}`] || '').trim(), `retour ${l}`);
    }
    assert.ok(q.feedback_correct);
    const [lien] = await tx.queryAll(LIENS);
    const visibles = [
      q.question,
      ...choix,
      q.feedback_correct,
      ...lettres.map((l) => q[`feedback_${l}`]),
      lien.description,
    ];
    for (const texte of visibles) {
      assert.equal(findForbiddenString(texte || ''), null, texte);
      assert.doesNotMatch(texte || '', /·/);
      assert.doesNotMatch(texte || '', /^Non\b/);
    }
  });
});
