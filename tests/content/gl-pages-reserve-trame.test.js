'use strict';

/**
 * Chantier « pages », lot voies-1, étape 3 (DEC-165) : la réserve de la Trame, plateau par
 * plateau. Une page n'a qu'une voie : ni zone, ni Passeur, ni prologue, ni série des fiches.
 * Au monde 1, il en reste **six**. Le compte est sans objet sur une base sans le corpus réel
 * (CI minimale) ; il se joue sur la base du banc (`npm run gl:sim:db`).
 */

require('../helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');

const RESERVE_MONDE_1 = [
  'ep-I-03',
  'ep-I-04',
  'ep-quot-1',
  'page-jungle',
  'page-savane',
  'rep-II-02',
];

test('réserve de la Trame : aucune page d’une autre voie ; six pages au monde 1', async (t) => {
  await db.initSchema();
  const { pagesTirables } = require('../../lib/glTrameDefis');
  const chapitres = await db.queryAll(
    `SELECT MIN(id) AS id, plateau_number FROM gl_chapters
      WHERE plateau_number BETWEEN 1 AND 4 AND slug NOT LIKE 'tenir-ex-%'
      GROUP BY plateau_number ORDER BY plateau_number`,
  );
  const passeur = new Set(
    (await db.queryAll('SELECT feuillet_code FROM gl_tenir_passeur_pages WHERE actif = 1')).map(
      (r) => String(r.feuillet_code),
    ),
  );
  const reserves = {};
  for (const ch of chapitres) {
    const pages = await pagesTirables(db, { chapter_id: ch.id });
    reserves[ch.plateau_number] = pages.map((f) => String(f.feuillet_code)).sort();
    for (const f of pages) {
      const ou = `plateau ${ch.plateau_number}, ${f.feuillet_code}`;
      assert.notEqual(f.liasse, 'IV', `${ou} : prologue`);
      assert.ok(!f.lien_canal, `${ou} : série des fiches`);
      assert.ok(!passeur.has(String(f.feuillet_code)), `${ou} : page du Passeur`);
    }
  }
  // Les migrations sèment ces pages sans leurs voies : le compte n'a de sens qu'avec la liste du
  // Passeur et les séries des fiches (corpus réel, base du banc).
  const series = await db.queryOne(
    "SELECT COUNT(*) AS c FROM gl_lore_feuillets WHERE statut = 'actif' AND lien_canal = 'espece_pays' AND feuillet_code LIKE 'ep-%'",
  );
  if (!passeur.has('ep-seuil-1') || Number(series.c) < 4) {
    t.diagnostic('corpus réel absent de cette base : compte non contrôlé');
    return;
  }
  assert.deepEqual(reserves[1], RESERVE_MONDE_1);
});
