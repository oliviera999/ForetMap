'use strict';

/**
 * Migration 433 (deux espèces remplacées et les faits du premier monde) : chaque ancien texte de la
 * prod devient le nouveau ; un second passage ne change rien ; une retouche faite à la main reste.
 * Tout se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '433_gl_monde_1_faits_et_especes.sql'),
  'utf8',
);
const INSTRUCTIONS = splitSqlStatements(SQL).filter((s) => !/^SET NAMES/i.test(s.trim()));
const { cas: CAS, biocenose: BIOCENOSE } = require('./fixtures/gl-monde-1-migration-433.json');

/** Clé et colonnes obligatoires de chaque table touchée (les valeurs posées avant la migration). */
const TABLES = {
  gl_species: {
    cle: 'species_code',
    socle: { biome_slug: 'jungle_afc', type: 'faune', nom_commun: 'x', statut: 'actif' },
    dates: true,
  },
  gl_qcm_questions: {
    cle: 'question_code',
    socle: { question: 'x', choix_a: 'x', choix_b: 'x', reponse_correcte: 'A' },
  },
  gl_qcm_lore_questions: {
    cle: 'question_code',
    socle: { question: 'x', choix_a: 'x', choix_b: 'x', reponse_correcte: 'A' },
  },
  gl_lore_feuillets: {
    cle: 'feuillet_code',
    socle: { titre: 'x', texte: 'x', type: 'scene', mode_apparition: 'carnet_route' },
  },
  gl_glossary_terms: { cle: 'glossary_code', socle: { terme: 'x' } },
};

const RECIT_AVANT =
  "![Le point d'eau tari, au cœur de la jungle.](scene:point-d-eau-tari)\n\n## Chapitre 1\n\n**Le rebondissement.** Au cœur de la jungle, un point d'eau s'est tari sans raison. La matriarche vous conduit.";
const RECIT_APRES =
  "## Chapitre 1\n\n![Le point d'eau tari, dans la savane.](scene:point-d-eau-tari)\n\n**Le rebondissement.** Dans la savane, un point d'eau s'est tari sans raison, bien avant la saison sèche. La matriarche vous conduit.";
const RETOUCHE = 'Texte du prof.';

before(async () => {
  await initSchema();
});

/** Rang factice : certaines tables veulent un numéro unique par catégorie. */
let numero = 60000;

/** Remplace la ligne si elle existe déjà (base semée) : la table reprend sa ligne à l'annulation. */
async function poserLigne(tx, { table, code }, valeurs) {
  const { cle, socle } = TABLES[table];
  const connue = await tx.queryOne(`SELECT ${cle} FROM ${table} WHERE ${cle} = ?`, [code]);
  if (connue) {
    const cols = Object.keys(valeurs);
    await tx.execute(
      `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${cle} = ?`,
      [...cols.map((c) => valeurs[c]), code],
    );
    return;
  }
  const ligne = { ...socle, [cle]: code, ...valeurs };
  if (table.startsWith('gl_qcm')) ligne.numero_dans_categorie = numero += 1;
  const obligatoires = await tx.queryAll(
    `SELECT COLUMN_NAME AS nom, DATA_TYPE AS type FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND IS_NULLABLE = 'NO'
        AND COLUMN_DEFAULT IS NULL AND EXTRA NOT LIKE '%auto_increment%'`,
    [table],
  );
  for (const { nom, type } of obligatoires) {
    if (nom in ligne) continue;
    if (/date|time/.test(type)) ligne[nom] = new Date();
    else ligne[nom] = /int|decimal/.test(type) ? (numero += 1) : 'x';
  }
  const cols = Object.keys(ligne);
  await tx.execute('SET FOREIGN_KEY_CHECKS = 0');
  try {
    await tx.execute(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => ligne[c]),
    );
  } finally {
    await tx.execute('SET FOREIGN_KEY_CHECKS = 1');
  }
}

const lireLigne = async (tx, { table, code }, cols) => ({
  ...(await tx.queryOne(`SELECT ${cols.join(', ')} FROM ${table} WHERE ${TABLES[table].cle} = ?`, [
    code,
  ])),
});

async function poserChapitre(tx, { recit, biocenose, cases }) {
  const res = await tx.execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, biocenose_markdown, order_index, created_at, updated_at)
     VALUES ('mig-433', 'mig-433', 1, ?, ?, 1, NOW(), NOW())`,
    [recit, biocenose],
  );
  for (const [i, [label, description]] of cases.entries()) {
    await tx.execute(
      `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description, order_index, created_at)
       VALUES (?, 1, 1, 'quiz', ?, ?, ?, NOW())`,
      [res.insertId, label, description, i],
    );
  }
}

async function lireChapitre(tx) {
  const c = await tx.queryOne(
    "SELECT id, story_markdown, biocenose_markdown FROM gl_chapters WHERE slug = 'mig-433'",
  );
  const cases = await tx.queryAll(
    'SELECT label, description FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index',
    [c.id],
  );
  return {
    recit: c.story_markdown,
    biocenose: c.biocenose_markdown,
    cases: cases.map((m) => [m.label, m.description]),
  };
}

async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('jungle_afc', 'Jungle')");
      await faire(tx, async () => {
        for (const instruction of INSTRUCTIONS) await tx.execute(instruction);
      });
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

test('433 : des UPDATE gardés, rien d’autre', () => {
  assert.ok(INSTRUCTIONS.length > 50);
  for (const instruction of INSTRUCTIONS) {
    assert.match(instruction.trim(), /^UPDATE gl_[a-z_]+\s+SET [\s\S]+WHERE /);
  }
});

test('433 : les textes de la prod deviennent les nouveaux, et rien de plus au second passage', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    for (const c of CAS) await poserLigne(tx, c, c.avant);
    await poserChapitre(tx, {
      recit: RECIT_AVANT,
      biocenose: BIOCENOSE.avant,
      cases: [
        [
          'Question',
          "Une question du biome. Bonne réponse : la caravane avance d'une case, de trois sous le voile, et vous sondez le plateau.",
        ],
        ["Lion à l'affût", "Un lion somnole à l'ombre. Vous passez sans bruit."],
      ],
    });
    await poserLigne(tx, { table: 'gl_qcm_questions', code: 'QCM0078' }, { usage_tenir: 1 });
    const verifier = async () => {
      for (const c of CAS) {
        const lu = await lireLigne(tx, c, Object.keys(c.apres));
        assert.deepEqual(lu, c.apres, c.code);
      }
      assert.deepEqual(await lireChapitre(tx), {
        recit: RECIT_APRES,
        biocenose: BIOCENOSE.apres,
        cases: [
          [
            'Question',
            "Une question du biome. Bonne réponse : l'équipe avance d'une case, de trois sous le voile, et vous sondez le plateau.",
          ],
          ["Lion à l'ombre", "Un lion somnole à l'ombre. Vous passez sans bruit."],
        ],
      });
      const sortie = await lireLigne(tx, { table: 'gl_qcm_questions', code: 'QCM0078' }, [
        'usage_tenir',
      ]);
      assert.equal(Number(sortie.usage_tenir), 0);
    };
    await rejouer();
    await verifier();
    await rejouer();
    await verifier();
  });
});

test('433 : une retouche faite à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    const attendus = [];
    for (const c of CAS) {
      // Une colonne courte garde une retouche courte ; toutes prennent la même.
      const retouche = Object.fromEntries(Object.keys(c.apres).map((k) => [k, RETOUCHE]));
      await poserLigne(tx, c, retouche);
      attendus.push([c, retouche]);
    }
    await poserChapitre(tx, { recit: RETOUCHE, biocenose: RETOUCHE, cases: [['a', RETOUCHE]] });
    await rejouer();
    for (const [c, retouche] of attendus) {
      assert.deepEqual(await lireLigne(tx, c, Object.keys(retouche)), retouche, c.code);
    }
    assert.deepEqual(await lireChapitre(tx), {
      recit: RETOUCHE,
      biocenose: RETOUCHE,
      cases: [['a', RETOUCHE]],
    });
  });
});

test('433 : aucun mot interdit ajouté par ce que la migration écrit', () => {
  for (const c of CAS) {
    for (const [champ, texte] of Object.entries(c.apres)) {
      if (typeof texte !== 'string' || /^(photo|wikipedia)_/.test(champ)) continue;
      // Le mot déjà là (« c'était faux, ou presque » dans une page de Sélène) n'est pas de la 433.
      if (findForbiddenString(c.avant[champ] || '') === null) {
        assert.equal(findForbiddenString(texte), null, `${c.code}.${champ} : ${texte}`);
      }
    }
  }
});
