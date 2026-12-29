'use strict';

/**
 * Migration 432 (le premier monde dans l'ordre du voyage, et trois faits) : chaque ancien texte
 * devient le nouveau ; un second passage ne change rien ; une retouche faite à la main reste. Tout
 * se joue dans une transaction annulée : la base partagée ne garde rien.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const SQL = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '432_gl_monde_1_ordre_du_voyage.sql'),
  'utf8',
);
const INSTRUCTIONS = splitSqlStatements(SQL).filter((s) => !/^SET NAMES/i.test(s.trim()));

const FICHE_AVANT = {
  adaptations_cles: "Stocke de l'eau buvable dans sa tige",
  observation_terrain:
    "Forêts tropicales d'Afrique. La couper en sortie de stage de survie : connue de tous les pisteurs.",
  mots_cles:
    "Liane à eau, Tetracera alnifolia, Tetracera, liane, Dilléniacées, Plante, Producteur, Stocke de l'eau buvable dans sa tige, forêts, tropicales, tige, contient, buvable, coupe, pure, fraîche, coule, dépannage, connu, explorateurs, Afrique, couper, sortie, stage, survie, connue, pisteurs",
};
const PAGES_AVANT = {
  'ep-IV-08': "Allez. L'étoile est haute, ce soir, et le Souffle est encore loin.",
  'page-savane':
    'Rien ne se perd. Ce que les chasseurs délaissent, les vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre.\n\nEt le feu.',
};
const RECIT_AVANT = "![La savane d'or, où le voyage commence.](scene:savane-emerveillement)";
const BIOTOPE_AVANT =
  "### Savane\n\nPlus au sud, sous un ciel qui ne connaît pas l'hiver, deux saisons.";

before(async () => {
  await initSchema();
});

async function poser(tx, { fiche, pages, recit, biotope }) {
  await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('jungle_afc', 'Jungle')");
  await tx.execute("DELETE FROM gl_species WHERE species_code = 'SP0043'");
  await tx.execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, adaptations_cles, observation_terrain, mots_cles, created_at, updated_at)
     VALUES ('SP0043', 'jungle_afc', 'flore', 'Liane à eau', 'actif', ?, ?, ?, NOW(), NOW())`,
    [fiche.adaptations_cles, fiche.observation_terrain, fiche.mots_cles],
  );
  for (const [code, texte] of Object.entries(pages)) {
    await tx.execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code = ?', [code]);
    await tx.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, titre, texte, type, mode_apparition)
       VALUES (?, ?, ?, 'scene', 'carnet_route')`,
      [code, code, texte],
    );
  }
  await tx.execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, biotope_markdown, order_index, created_at, updated_at)
     VALUES ('mig-432', 'mig-432', 1, ?, ?, 1, NOW(), NOW())`,
    [recit, biotope],
  );
}

async function lire(tx) {
  const fiche = await tx.queryOne(
    "SELECT adaptations_cles, observation_terrain, mots_cles FROM gl_species WHERE species_code = 'SP0043'",
  );
  const pages = await tx.queryAll(
    "SELECT feuillet_code, texte FROM gl_lore_feuillets WHERE feuillet_code IN ('ep-IV-08', 'page-savane') ORDER BY feuillet_code",
  );
  const chapitre = await tx.queryOne(
    "SELECT story_markdown, biotope_markdown FROM gl_chapters WHERE slug = 'mig-432'",
  );
  return {
    fiche: { ...fiche },
    pages: Object.fromEntries(pages.map((p) => [p.feuillet_code, p.texte])),
    recit: chapitre.story_markdown,
    biotope: chapitre.biotope_markdown,
  };
}

async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await faire(tx, async () => {
        for (const instruction of INSTRUCTIONS) await tx.execute(instruction);
      });
      throw annuler;
    }),
    (e) => e === annuler,
  );
}

test('432 : les anciens textes deviennent les nouveaux, et rien de plus au second passage', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    await poser(tx, {
      fiche: FICHE_AVANT,
      pages: PAGES_AVANT,
      recit: RECIT_AVANT,
      biotope: BIOTOPE_AVANT,
    });
    await rejouer();
    const apres = await lire(tx);
    assert.equal(
      apres.recit,
      "![La savane d'or, au sortir de la jungle.](scene:savane-emerveillement)",
    );
    assert.match(apres.biotope, /^### Savane\n\nPlus au nord, sous un ciel/);
    assert.equal(
      apres.pages['ep-IV-08'],
      "Allez. L'étoile est encore basse, ce soir, et le Souffle est loin.",
    );
    assert.equal(
      apres.pages['page-savane'],
      "Rien ne se perd. Ce que les chasseurs délaissent, les vautours le mangent ; l'herbe morte, les termites l'emportent dans leurs termitières. Les champignons et bactéries du sol (les *décomposeurs*) rendent le reste à la terre.\n\nEt le feu.",
    );
    assert.doesNotMatch(JSON.stringify(apres.fiche), /buvable|survie|pure|fraîche/);
    assert.match(apres.fiche.observation_terrain, /On ne boit pas l'eau/);
    for (const texte of [...Object.values(apres.fiche), ...Object.values(apres.pages)]) {
      assert.equal(findForbiddenString(texte), null, texte);
    }
    await rejouer();
    assert.deepEqual(await lire(tx), apres);
  });
});

test('432 : une retouche faite à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx, rejouer) => {
    const retouche = {
      fiche: {
        adaptations_cles: 'Texte du prof.',
        observation_terrain: 'Texte du prof.',
        mots_cles: 'Texte du prof.',
      },
      pages: { 'ep-IV-08': 'Texte du prof.', 'page-savane': 'Texte du prof.' },
      recit: 'Texte du prof.',
      biotope: 'Texte du prof.',
    };
    await poser(tx, retouche);
    await rejouer();
    assert.deepEqual(await lire(tx), retouche);
  });
});
