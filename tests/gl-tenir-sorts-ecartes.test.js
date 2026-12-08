'use strict';

/**
 * Audit du 01/12/2026, C20 — un sort écarté à la synchronisation de `sorts.json` (erreur de
 * validation en mode tolérant) garde ses rattachements aux chapitres. Avant la correction, il
 * restait `officiel` (son code est dans le fichier) mais n'était réinséré dans aucun chapitre :
 * il disparaissait du grimoire de toutes les parties (`loadSpellForChapter` → `null`).
 *
 * Un sort `actif: false`, lui, n'est pas écarté : il reste dans les lignes gardées et ses
 * rattachements partent (voulu).
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { initSchema, queryAll, queryOne } = db;
const { importSorts } = require('../lib/glTenirImport');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const SORTS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'sorts.json'), 'utf8'),
);
const CODE = 'SL002'; // Progression : ouverte au chapitre 1, donc rattachée aux quatre plateaux.

async function rattachements(code) {
  const rows = await queryAll(
    'SELECT chapter_id, order_index FROM gl_chapter_spells WHERE spell_code = ? ORDER BY chapter_id',
    [code],
  );
  return rows.map((r) => ({
    chapter_id: Number(r.chapter_id),
    order_index: Number(r.order_index),
  }));
}

before(async () => {
  await initSchema();
  await ensureTenirCorpus();
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
});

after(async () => {
  await importSorts(db, SORTS);
});

test('C20 — un sort écarté (coût 0) garde ses rattachements et son statut, avec un avertissement', async () => {
  const avant = await rattachements(CODE);
  assert.ok(avant.length >= 1, 'SL002 est rattaché à au moins un chapitre');
  const voisin = await rattachements('SL005');

  const json = JSON.parse(JSON.stringify(SORTS));
  json.sorts.find((s) => s.code === CODE).cout = 0;
  const rep = await importSorts(db, json);
  assert.equal(rep.refuse, false);
  assert.ok(
    rep.errors.some((e) => e.startsWith(`sort ${CODE} : coût`)),
    rep.errors.join(' | '),
  );
  assert.ok(
    rep.warnings.includes(`sort ${CODE} écarté : rattachements aux chapitres conservés`),
    rep.warnings.join(' | '),
  );

  assert.deepEqual(await rattachements(CODE), avant, 'rattachements identiques');
  const chapitres = (liste) => liste.map((r) => r.chapter_id);
  assert.deepEqual(
    chapitres(await rattachements('SL005')),
    chapitres(voisin),
    'les sorts gardés restent rattachés aux mêmes chapitres',
  );
  const row = await queryOne('SELECT statut, cout FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(row.statut, 'officiel');
  assert.notEqual(Number(row.cout), 0, 'le sort écarté n’est pas réécrit');
});

test('C20 — un sort `actif: false` n’est pas écarté : ses rattachements partent (voulu)', async () => {
  await importSorts(db, SORTS);
  assert.ok((await rattachements(CODE)).length >= 1);
  const json = JSON.parse(JSON.stringify(SORTS));
  json.sorts.find((s) => s.code === CODE).actif = false;
  const rep = await importSorts(db, json);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
  assert.ok(!rep.warnings.some((w) => w.includes(`${CODE} écarté`)));
  assert.deepEqual(await rattachements(CODE), []);
  const row = await queryOne('SELECT statut FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(row.statut, 'propose');
});
