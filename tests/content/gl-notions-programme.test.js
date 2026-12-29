'use strict';

/**
 * Notions du programme de G&L (migration 442) : contrôle des rattachements semés, contre
 * l'instantané du corpus de production (`data/gl/sim/contenu-prod-2026-11-07.json`).
 */

require('../helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryAll } = require('../../database');

const RACINE = path.join(__dirname, '../..');
const SQL = fs.readFileSync(path.join(RACINE, 'migrations/442_gl_notions_programme.sql'), 'utf8');

/** Blocs semés par question : `{ mode, notion, categorie, codes }`. */
const BLOCS = [
  ...SQL.matchAll(
    /SELECT q\.question_code, n\.id, '(ajout|exclusion)'[\s\S]*?n\.id = '([^']+)'[\s\S]*?categorie_slug = '([^']+)'[\s\S]*?IN \(([\s\S]*?)\);/g,
  ),
].map(([, mode, notion, categorie, liste]) => ({
  mode,
  notion,
  categorie,
  codes: [...liste.matchAll(/'([^']+)'/g)].map((m) => m[1]),
}));

const CATEGORIES = {
  ecosystemes: ['C3-ENV'],
  perturbations: ['C3-ENV', 'C4-TERRE'],
};

function corpus() {
  const { columns, rows } = JSON.parse(
    fs.readFileSync(path.join(RACINE, 'data/gl/sim/contenu-prod-2026-11-07.json'), 'utf8'),
  ).tables.gl_qcm_questions;
  const lire = (row, col) => (Array.isArray(row) ? row[columns.indexOf(col)] : row[col]);
  return new Map(
    rows.map((row) => [
      lire(row, 'question_code'),
      { categorie: lire(row, 'categorie_slug'), question: lire(row, 'question') },
    ]),
  );
}

before(async () => {
  await initSchema();
});

test('les notions semées existent et sont de cycle 3 ou 4', async () => {
  const rows = await queryAll('SELECT id, niveau FROM curriculum_notions');
  const niveaux = new Map(rows.map((r) => [r.id, r.niveau]));
  assert.ok(BLOCS.length > 20);
  for (const { notion } of BLOCS) {
    assert.ok(['cycle3', 'cycle4'].includes(niveaux.get(notion)), notion);
  }
});

test('seules deux catégories donnent des notions à toutes leurs questions', async () => {
  const rows = await queryAll(
    `SELECT categorie_slug, notion_id FROM gl_qcm_category_notions
      WHERE categorie_slug IN ('biome', 'ecosystemes', 'faune', 'flore', 'geologie', 'perturbations')
      ORDER BY categorie_slug, notion_id`,
  );
  const parCategorie = {};
  for (const r of rows) (parCategorie[r.categorie_slug] ||= []).push(r.notion_id);
  assert.deepEqual(parCategorie, CATEGORIES);
});

test('aucun code en double, et une exclusion ne retire qu’une notion héritée', () => {
  const vus = new Set();
  for (const { mode, notion, categorie, codes } of BLOCS) {
    const heritee = (CATEGORIES[categorie] || []).includes(notion);
    assert.equal(heritee, mode === 'exclusion', `${categorie} ${notion} ${mode}`);
    for (const code of codes) {
      const cle = `${code} ${notion}`;
      assert.ok(!vus.has(cle), `doublon ${cle}`);
      vus.add(cle);
    }
  }
});

test('codes de la bonne catégorie, et aucune question de nomenclature rattachée', () => {
  const questions = corpus();
  let connues = 0;
  for (const { mode, notion, categorie, codes } of BLOCS) {
    for (const code of codes) {
      const q = questions.get(code);
      if (!q) continue; // question ajoutée après l'instantané
      connues += 1;
      assert.equal(q.categorie, categorie, code);
      if (mode === 'ajout') {
        assert.doesNotMatch(
          q.question,
          /nom scientifique|quelle famille|quel genre/i,
          `${code} ${notion}`,
        );
      }
    }
  }
  assert.ok(connues > 250, `${connues} rattachements vérifiés`);
});
