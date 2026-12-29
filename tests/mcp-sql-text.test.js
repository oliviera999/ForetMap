'use strict';

/** `lib/mcp/sqlText.js` : paramètres liés et fenêtre `LIMIT` sans perdre le tri (pur). */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  applyWindow,
  assertParams,
  countPlaceholders,
  renderForAnalysis,
  renderLiterals,
  topLevelTail,
} = require('../lib/mcp/sqlText');
const { classifySql } = require('../lib/mcp/sqlWrite/classify');

test('applyWindow : la limite suit le tri, sans envelopper la requête', () => {
  assert.equal(
    applyWindow('SELECT id FROM t ORDER BY id DESC', { limit: 3, offset: 6 }).sql,
    'SELECT id FROM t ORDER BY id DESC LIMIT 3 OFFSET 6',
  );
  // LIMIT d'une sous-requête, d'une chaîne ou d'un identifiant : pas celui de la requête.
  for (const sql of [
    'SELECT id FROM (SELECT id FROM t LIMIT 2) x',
    "SELECT id FROM t WHERE name = 'a LIMIT 2'",
    'SELECT `limit` FROM t',
    'SELECT t.limit FROM t',
  ]) {
    assert.equal(applyWindow(sql, { limit: 5 }).sql, `${sql} LIMIT 5 OFFSET 0`);
  }
});

test('applyWindow : un LIMIT écrit est respecté, la page se prend dedans', () => {
  const base = 'SELECT id FROM t ORDER BY id';
  assert.deepEqual(applyWindow(`${base} LIMIT 10`, { limit: 4, offset: 8 }), {
    sql: `${base} LIMIT 2 OFFSET 8`,
    limit: 2,
    own: 2,
  });
  assert.equal(applyWindow(`${base} LIMIT 5, 20`, { limit: 4 }).sql, `${base} LIMIT 4 OFFSET 5`);
  assert.equal(
    applyWindow(`${base} limit 20 offset 5`, { limit: 4, offset: 4 }).sql,
    `${base} LIMIT 4 OFFSET 9`,
  );
  assert.equal(applyWindow(`${base} LIMIT 3`, { limit: 4, offset: 9 }).limit, 0);
  assert.throws(() => applyWindow(`${base} LIMIT 3 + 1`, { limit: 4 }), /LIMIT/);
});

test('paramètres : comptés hors chaînes, rendus échappés', () => {
  const sql = "UPDATE t SET a = ?, b = '?' WHERE c = ? AND `d?` = 1";
  assert.equal(countPlaceholders(sql), 2);
  assert.throws(() => assertParams(sql, ['x']), /2 paramètre/);
  assert.equal(
    renderLiterals(sql, ["l'été ; --", -3]),
    "UPDATE t SET a = 'l\\'été ; --', b = '?' WHERE c =  -3 AND `d?` = 1",
  );
  assert.equal(renderLiterals('SELECT ? AS x', [null]), 'SELECT NULL AS x');
  assert.throws(() => renderLiterals('SELECT ?', [2 ** 60]), /hors bornes/);
  // Pour l'analyse, une valeur libre ne passe jamais telle quelle.
  assert.match(renderForAnalysis('SELECT ?', ["' OR 1=1 #"]), /^SELECT 'p[0-9a-f]{16}'$/);
  assert.equal(renderForAnalysis('SELECT ?', ['%']), "SELECT '%'");
});

test('classify : un paramètre ne cache ni un filtre vide, ni une colonne secrète', () => {
  for (const [sql, params] of [
    ['DELETE FROM plants WHERE name LIKE ?', ['%']],
    ['DELETE FROM plants WHERE ? = ?', [1, 1]],
    ['DELETE FROM plants WHERE ? = ?', ['é', 'é']],
    ['DELETE FROM plants WHERE id = 5 OR ?', [true]],
  ]) {
    assert.ok(classifySql(sql, params).confirmReasons.includes('unfiltered_where'), sql);
  }
  assert.deepEqual(classifySql('DELETE FROM plants WHERE id = ?', [5]).confirmReasons, []);
  assert.throws(
    () => classifySql('UPDATE users SET password_hash = ? WHERE id = ?', ['x', 'a']),
    /secrète/,
  );
  assert.throws(() => classifySql('DELETE FROM plants WHERE id = ?', []), /paramètre/);
});

test('topLevelTail : fin d’un UPDATE / DELETE, chaînes et sous-requêtes ignorées', () => {
  assert.equal(
    topLevelTail("UPDATE t SET a = ' where ', b = (SELECT 1 FROM x WHERE y = 1) WHERE id = ?"),
    'WHERE id = ?',
  );
  assert.equal(topLevelTail('DELETE FROM t'), '');
});
