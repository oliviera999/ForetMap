'use strict';

/**
 * `lib/shared/questionImportCore.js` : gardes propres au cœur commun. Le comportement des trois
 * imports qui s'en servent est tenu par `question-imports-characterization.test.js`.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  questionFieldKeys,
  buildUpsertSql,
  buildExportWhere,
  narrowExportCatalog,
} = require('../lib/shared/questionImportCore');
const { isBatchableInsertSql } = require('../lib/shared/xlsxImportCore');

test('questionFieldKeys : le code remplace `id`, une seule fois', () => {
  assert.deepEqual(questionFieldKeys(['id', 'question']), ['question_code', 'question']);
  assert.deepEqual(questionFieldKeys(['id', 'question_code', 'tags']), ['question_code', 'tags']);
});

test('buildUpsertSql : la clé n’est pas réécrite, un feedback vide garde l’ancien', () => {
  const sql = buildUpsertSql('une_table', ['slug', 'nom', 'feedback_a']);
  assert.ok(isBatchableInsertSql(sql));
  assert.equal(sql.match(/\?/g).length, 3);
  assert.ok(!sql.includes('slug = VALUES'));
  assert.ok(sql.includes('nom = VALUES(nom)'));
  assert.ok(sql.includes("feedback_a = COALESCE(NULLIF(VALUES(feedback_a), ''), feedback_a)"));
  assert.ok(sql.includes('updated_at = NOW()'));
  assert.ok(!buildUpsertSql('une_table', ['slug'], { updatedAt: false }).includes('updated_at'));
});

test('buildUpsertSql refuse un nom de table ou de colonne qui n’est pas un identifiant', () => {
  assert.throws(() => buildUpsertSql('t; DROP TABLE x', ['slug']), /Identifiant SQL invalide/);
  assert.throws(() => buildUpsertSql('t', ['slug', 'a = 1']), /Identifiant SQL invalide/);
});

test('buildExportWhere : filtres vides ignorés, valeurs toujours en paramètres', () => {
  assert.deepEqual(buildExportWhere([['statut', null]]), { where: '1=1', params: [] });
  assert.deepEqual(
    buildExportWhere([
      ['statut', 'actif'],
      ['theme', ''],
      ['slug', "x' OR 1"],
    ]),
    { where: '1=1 AND statut = ? AND slug = ?', params: ['actif', "x' OR 1"] },
  );
});

test('narrowExportCatalog : aucune requête sans slug cité', async () => {
  const catalog = [{ slug: 'a' }];
  const never = async () => assert.fail('requête inattendue');
  assert.equal(await narrowExportCatalog(never, catalog, 'SELECT slug FROM t', []), catalog);
  await narrowExportCatalog(
    async (sql, params) => {
      assert.match(sql, /WHERE slug IN \(\?,\?\)/);
      assert.deepEqual(params, ['a', 'b']);
      return [];
    },
    catalog,
    'SELECT slug FROM t',
    ['a', 'b', 'a', ''],
  );
});
