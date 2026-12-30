'use strict';

/**
 * Écritures directes du connecteur : paramètres liés, lot tout ou rien (`foretmap_sql_batch`),
 * lignes par table et clé (`foretmap_rows`), retour en arrière (`undo`). Tables d'essai créées
 * et supprimées par le test.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./helpers/mcpFixtures');
const { initSchema, queryOne, queryAll, execute } = require('../database');
const { resetToolDefsForTests } = require('../lib/mcp/server');

const ENV = {
  MCP_SQL_WRITE_ENABLED: 'true',
  MCP_SQL_DDL_ENABLED: 'false',
  MCP_CONFIRM_REQUIRED: 'false',
  MCP_SQL_MAX_AFFECTED_ROWS: '100',
};
fx.enableMcpEnv(ENV);

const { app } = require('../server');

const T = 'mcp_tmp_mere';
const CHILD = 'mcp_tmp_fille';
const TEXTE = "L’été « doux » ; l'eau -- 20 °C / ½ #1\nligne 2 \\ fin";

let admin;
let token;
let profToken;
const call = (name, args, t = token) => fx.callTool(app, t, name, args);
/** Lignes en texte : comparaison exacte, millisecondes comprises. */
const dump = (table = T) =>
  queryAll(
    table === T
      ? `SELECT id, titre, n, CAST(prix AS CHAR) AS prix, CAST(vu_le AS CHAR) AS vu_le, donnees, CAST(maj AS CHAR) AS maj FROM ${T} ORDER BY id`
      : `SELECT * FROM ${table} ORDER BY id`,
  );

test.before(async () => {
  await initSchema();
  await execute(`DROP TABLE IF EXISTS ${CHILD}`);
  await execute(`DROP TABLE IF EXISTS ${T}`);
  await execute(`CREATE TABLE ${T} (
    id INT AUTO_INCREMENT PRIMARY KEY, titre VARCHAR(200) NOT NULL UNIQUE, n INT NULL,
    prix DECIMAL(10,2) NULL, vu_le DATETIME(3) NULL, donnees LONGTEXT NULL,
    maj DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await execute(`CREATE TABLE ${CHILD} (
    id INT AUTO_INCREMENT PRIMARY KEY, mere_id INT NOT NULL,
    CONSTRAINT fk_mcp_tmp FOREIGN KEY (mere_id) REFERENCES ${T}(id) ON DELETE CASCADE) ENGINE=InnoDB`);
  admin = await fx.createAccount('admin');
  token = (await fx.obtainTokens(app, admin)).access_token;
  profToken = (await fx.obtainTokens(app, await fx.createAccount('prof'))).access_token;
});

test.after(async () => {
  await execute(`DROP TABLE IF EXISTS ${CHILD}`);
  await execute(`DROP TABLE IF EXISTS ${T}`);
  await fx.cleanupAccounts();
});

test.beforeEach(async () => {
  fx.enableMcpEnv(ENV);
  resetToolDefsForTests();
  await execute(`DELETE FROM ${T}`);
  await execute(
    `INSERT INTO ${T} (id, titre, n, prix, vu_le, donnees, maj) VALUES
      (1, 'un', 1, 1.50, '2026-01-02 03:04:05.678', '{"a":1}', '2026-01-01 00:00:00'),
      (2, 'deux', 2, NULL, NULL, NULL, '2026-01-01 00:00:00'),
      (3, 'trois', 2, 9.99, '2026-06-01 10:00:00.000', NULL, '2026-01-01 00:00:00')`,
  );
});

test('outils réservés à l’administrateur', async () => {
  const names = await fx.listTools(app, token);
  assert.ok(names.includes('foretmap_sql_batch') && names.includes('foretmap_rows'));
  const prof = await fx.listTools(app, profToken);
  assert.ok(!prof.includes('foretmap_sql_batch') && !prof.includes('foretmap_rows'));
});

test('sql_execute : texte libre par paramètre, annulation fidèle', async () => {
  const before = await dump();
  const run = await call('foretmap_sql_execute', {
    sql: `UPDATE ${T} SET titre = ?, vu_le = NULL WHERE id = ?`,
    params: [TEXTE, 1],
    expect_rows: 1,
  });
  assert.equal(run.isError, false, run.text);
  assert.equal(run.data.affected_rows, 1);
  assert.equal((await queryOne(`SELECT titre FROM ${T} WHERE id = 1`)).titre, TEXTE);
  assert.equal(run.data.undo_available, true, run.data.undo_reason);
  const back = await call('foretmap_sql_batch', { statements: run.data.undo });
  assert.equal(back.isError, false, back.text);
  assert.deepEqual(await dump(), before, 'mêmes valeurs, millisecondes et `maj` comprises');
  // Le journal garde la valeur écrite, pas seulement « ? ».
  const audit = await queryOne(
    `SELECT payload_json FROM audit_log WHERE action = 'mcp.sql.execute' AND actor_user_id = ? ORDER BY id LIMIT 1`,
    [admin.id],
  );
  assert.match(JSON.stringify(audit.payload_json), /été/);
});

test('sql_execute : compte attendu, erreurs lisibles', async () => {
  const before = await dump();
  const wrong = await call('foretmap_sql_execute', {
    sql: `UPDATE ${T} SET n = 9 WHERE n = 2`,
    expect_rows: 1,
  });
  assert.equal(wrong.isError, true);
  assert.match(wrong.text, /2 ligne\(s\) touchée\(s\), 1 attendue/);
  const dup = await call('foretmap_sql_execute', {
    sql: `UPDATE ${T} SET titre = 'un' WHERE id = 2`,
  });
  assert.equal(dup.isError, true);
  assert.match(dup.text, /Duplicate entry/);
  const unknown = await call('foretmap_sql_execute', {
    sql: `UPDATE ${T} SET zzz = 1 WHERE id = 2`,
  });
  assert.match(unknown.text, /zzz/);
  assert.deepEqual(await dump(), before);
});

test('lot : tout ou rien, et ligne fille reliée', async () => {
  const before = await dump();
  const ko = await call('foretmap_sql_batch', {
    statements: [
      { sql: `UPDATE ${T} SET n = 50 WHERE id = 1` },
      { sql: `INSERT INTO ${T} (titre) VALUES (?)`, params: ['deux'] },
    ],
  });
  assert.equal(ko.isError, true);
  assert.match(ko.text, /Instruction 2 sur 2/);
  assert.deepEqual(await dump(), before, 'la première écriture est annulée');

  const ok = await call('foretmap_sql_batch', {
    statements: [
      { sql: `INSERT INTO ${T} (titre) VALUES (?)`, params: ['mère'] },
      { sql: `INSERT INTO ${CHILD} (mere_id) VALUES (LAST_INSERT_ID())` },
      { sql: `DELETE FROM ${T} WHERE id = 3` },
    ],
  });
  assert.equal(ok.isError, false, ok.text);
  assert.equal(ok.data.affected_rows, 3);
  const [fille] = await dump(CHILD);
  assert.equal(fille.mere_id, ok.data.results[0].insert_id);
  assert.equal(ok.data.undo_available, true, ok.data.undo_reason);
  assert.match(ok.data.undo_warnings[0], new RegExp(CHILD));
  const back = await call('foretmap_sql_batch', { statements: ok.data.undo });
  assert.equal(back.isError, false, back.text);
  assert.deepEqual(await dump(), before);
  assert.equal((await dump(CHILD)).length, 0);
});

test('lot : essai sans effet, structure refusée, plafond sur le total', async () => {
  const before = await dump();
  const dry = await call('foretmap_sql_batch', {
    dry_run: true,
    statements: [
      { sql: `UPDATE ${T} SET n = n + 1 WHERE id IN (?, ?)`, params: [1, 2] },
      { sql: `DELETE FROM ${T} WHERE n = ?`, params: [3] },
    ],
  });
  assert.equal(dry.isError, false, dry.text);
  assert.equal(dry.data.rolled_back, true);
  assert.deepEqual(
    dry.data.results.map((r) => r.affected_rows),
    [2, 1],
  );
  assert.deepEqual(
    dry.data.results[0].sample_after.map((r) => r.n),
    [2, 3],
  );
  assert.equal(dry.data.undo, undefined, 'rien à annuler après un essai');
  assert.deepEqual(await dump(), before);

  process.env.MCP_SQL_DDL_ENABLED = 'true';
  const ddl = await call('foretmap_sql_batch', { statements: [{ sql: `TRUNCATE TABLE ${T}` }] });
  assert.equal(ddl.isError, true);
  assert.match(ddl.text, /un lot n’accepte que/);

  process.env.MCP_CONFIRM_REQUIRED = 'true';
  const { requestConfirmation } = require('../lib/mcp/confirm');
  requestConfirmation._sendEmail = async () => true;
  try {
    const cap = await call('foretmap_sql_batch', {
      max_affected_rows: 1,
      statements: [
        { sql: `UPDATE ${T} SET n = 7 WHERE id = 1` },
        { sql: `UPDATE ${T} SET n = 7 WHERE id = 2` },
      ],
    });
    assert.equal(cap.data.confirmation_required, true, cap.text);
    assert.equal(cap.data.affected_rows_detected, 2);
  } finally {
    delete requestConfirmation._sendEmail;
  }
  assert.deepEqual(await dump(), before);
});

test('annulation refusée avec sa raison plutôt que fausse', async () => {
  for (const [sql, why] of [
    [`UPDATE ${T} SET id = 40 WHERE id = 1`, /clé primaire/],
    [`REPLACE INTO ${T} (id, titre) VALUES (2, 'x')`, /REPLACE/],
    [`INSERT INTO ${T} (titre) VALUES ('un') ON DUPLICATE KEY UPDATE n = 8`, /DUPLICATE/],
  ]) {
    const r = await call('foretmap_sql_execute', { sql });
    assert.equal(r.isError, false, r.text);
    assert.equal(r.data.undo_available, false);
    assert.match(r.data.undo_reason, why);
    assert.equal(r.data.undo, undefined);
  }
});

test('rows : créer, modifier, poser, supprimer', async () => {
  const ins = await call('foretmap_rows', {
    action: 'insert',
    table: T,
    rows: [
      { titre: TEXTE, donnees: { feuilles: [1, 2] }, vu_le: '2026-12-29T14:00:00.250Z' },
      { titre: 'autre', n: null },
    ],
  });
  assert.equal(ins.isError, false, ins.text);
  assert.equal(ins.data.insert_ids.length, 2);
  const row = (await dump()).find((r) => r.id === ins.data.insert_ids[0]);
  assert.equal(row.titre, TEXTE);
  assert.equal(row.donnees, '{"feuilles":[1,2]}');
  assert.equal(row.vu_le, '2026-12-29 14:00:00.250');

  const upd = await call('foretmap_rows', {
    action: 'update',
    table: T,
    where: { id: 2 },
    expect: { n: 2 },
    values: { n: 5 },
  });
  assert.equal(upd.isError, false, upd.text);
  // La ligne a changé depuis : l'écriture attendue sur l'ancienne valeur ne passe plus.
  const stale = await call('foretmap_rows', {
    action: 'update',
    table: T,
    where: { id: 2 },
    expect: { n: 2 },
    values: { n: 6 },
  });
  assert.equal(stale.isError, true);
  assert.match(stale.text, /0 ligne/);
  assert.equal((await queryOne(`SELECT n FROM ${T} WHERE id = 2`)).n, 5);

  const up1 = await call('foretmap_rows', {
    action: 'upsert',
    table: T,
    where: { titre: 'neuf' },
    values: { n: 1 },
  });
  assert.equal(up1.data.action, 'insert', up1.text);
  const up2 = await call('foretmap_rows', {
    action: 'upsert',
    table: T,
    where: { titre: 'neuf' },
    values: { n: 2 },
  });
  assert.equal(up2.data.action, 'update', up2.text);
  assert.equal((await queryOne(`SELECT n FROM ${T} WHERE titre = 'neuf'`)).n, 2);

  const del = await call('foretmap_rows', {
    action: 'delete',
    table: T,
    where: { titre: ['neuf', 'autre'] },
  });
  assert.equal(del.data.affected_rows, 2, del.text);
});

test('rows : refus lisibles, rien d’écrit', async () => {
  const before = await dump();
  const cases = [
    [{ action: 'update', table: T, where: { id: 1 }, values: { titer: 'x' } }, /titer.*Colonnes/],
    [{ action: 'update', table: T, where: {}, values: { n: 1 } }, /au moins une colonne/],
    [{ action: 'update', table: T, values: { n: 1 } }, /where est requis/],
    [{ action: 'delete', table: 'gl_settings', where: { key: 'x' } }, /protégée/],
    [{ action: 'delete', table: 'audit_log', where: { id: 1 } }, /protégée/],
    [
      { action: 'update', table: 'users', where: { id: 'a' }, values: { password_hash: 'x' } },
      /secrète/,
    ],
    [{ action: 'insert', table: 'mcp_tmp_absente', rows: [{ a: 1 }] }, /introuvable/],
  ];
  for (const [args, why] of cases) {
    const r = await call('foretmap_rows', args);
    assert.equal(r.isError, true, JSON.stringify(args));
    assert.match(r.text, why);
  }
  assert.deepEqual(await dump(), before);
});

test('hors bypass RGPD, une écriture nominative est refusée avant toute lecture', async () => {
  fx.enableMcpEnv({ ...ENV, MCP_PRIVACY_BYPASS: 'false' });
  resetToolDefsForTests();
  const before = await queryOne('SELECT display_name FROM users WHERE id = ?', [admin.id]);
  const r = await call('foretmap_rows', {
    action: 'update',
    table: 'users',
    where: { id: admin.id },
    values: { display_name: 'Compte d’essai' },
    dry_run: true,
  });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /users/);
  assert.match(r.text, /bypass RGPD/);
  const after = await queryOne('SELECT display_name FROM users WHERE id = ?', [admin.id]);
  assert.equal(after.display_name, before.display_name);
});

test('bourse écrite en direct : l’avertissement dit ce qui manque', async () => {
  const r = await call('foretmap_sql_execute', {
    sql: 'UPDATE gl_players SET power_points = 1 WHERE id = ?',
    params: [999999999],
    dry_run: true,
  });
  assert.equal(r.isError, false, r.text);
  assert.match(r.data.avertissements[0], /grand livre/);
});
