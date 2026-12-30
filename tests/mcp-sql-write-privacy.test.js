'use strict';

/**
 * SQL d'écriture MCP sans bypass RGPD : les tables nominatives restent fermées, y compris
 * lues par une sous-requête pour recopier une donnée vers une table de contenu.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./helpers/mcpFixtures');
const { initSchema, queryOne, execute } = require('../database');
const { resetToolDefsForTests } = require('../lib/mcp/server');
const { assertWritePrivacy, classifySql } = require('../lib/mcp/sqlWrite/classify');
const { McpToolError } = require('../lib/mcp/registry');

fx.enableMcpEnv({
  MCP_SQL_WRITE_ENABLED: 'true',
  MCP_SQL_DDL_ENABLED: 'false',
  MCP_CONFIRM_REQUIRED: 'false',
  MCP_PRIVACY_BYPASS: 'false',
});

const { app } = require('../server');

let admin;
let token;
let plant;
let victim;

test.before(async () => {
  await initSchema();
  admin = await fx.createAccount('admin');
  token = (await fx.obtainTokens(app, admin)).access_token;
  plant = await queryOne('SELECT id, name, description FROM plants ORDER BY id LIMIT 1');
  victim = await queryOne('SELECT id, email FROM users WHERE email IS NOT NULL LIMIT 1');
  assert.ok(plant?.id, 'plante de test');
  assert.ok(victim?.email, 'compte avec e-mail');
});

test.after(async () => {
  if (plant?.id) {
    await execute('UPDATE plants SET name = ?, description = ? WHERE id = ?', [
      plant.name,
      plant.description,
      plant.id,
    ]);
  }
  await execute("DELETE FROM app_settings WHERE `key` LIKE 'mcp.%'");
  await fx.cleanupAccounts();
});

test.beforeEach(() => {
  fx.enableMcpEnv({
    MCP_SQL_WRITE_ENABLED: 'true',
    MCP_SQL_DDL_ENABLED: 'false',
    MCP_CONFIRM_REQUIRED: 'false',
    MCP_PRIVACY_BYPASS: 'false',
  });
  resetToolDefsForTests();
});

test('assertWritePrivacy : refuse les tables nominatives seulement sans bypass', () => {
  const leak = classifySql(
    'UPDATE plants SET description = (SELECT email FROM users WHERE id = ?) WHERE id = ?',
    [victim.id, plant.id],
  );
  assert.deepEqual(leak.tables, ['plants', 'users']);
  assert.throws(() => assertWritePrivacy(leak, false), McpToolError);
  assert.doesNotThrow(() => assertWritePrivacy(leak, true));

  const content = classifySql('UPDATE plants SET name = ? WHERE id = ?', ['Chêne', plant.id]);
  assert.doesNotThrow(() => assertWritePrivacy(content, false));

  const players = classifySql('DELETE FROM gl_players WHERE id = 1');
  assert.throws(() => assertWritePrivacy(players, false), /gl_players/);
  assert.doesNotThrow(() => assertWritePrivacy(players, true));

  const attempts = classifySql('DELETE FROM user_quiz_attempts WHERE id = 1');
  assert.throws(() => assertWritePrivacy(attempts, false), /user_quiz_attempts/);
});

test('sans bypass : lecture users refusée, recopie vers plants refusée, contenu encore éditable', async () => {
  const selectDenied = await fx.callTool(app, token, 'foretmap_sql_select', {
    sql: 'SELECT id FROM users WHERE id = ?',
    params: [victim.id],
    limit: 1,
  });
  assert.equal(selectDenied.isError, true, selectDenied.text);

  const leak = await fx.callTool(app, token, 'foretmap_sql_execute', {
    sql: 'UPDATE plants SET description = (SELECT email FROM users WHERE id = ?) WHERE id = ?',
    params: [victim.id, plant.id],
    expect_rows: 1,
  });
  assert.equal(leak.isError, true, leak.text);
  assert.match(leak.text, /users/);
  assert.match(leak.text, /bypass RGPD/);
  const afterLeak = await queryOne('SELECT description FROM plants WHERE id = ?', [plant.id]);
  assert.equal(afterLeak.description, plant.description);

  const rowsDenied = await fx.callTool(app, token, 'foretmap_rows', {
    action: 'update',
    table: 'users',
    where: { id: victim.id },
    values: { first_name: 'Pirate' },
  });
  assert.equal(rowsDenied.isError, true, rowsDenied.text);
  assert.match(rowsDenied.text, /users|bypass RGPD|personnelles/);

  const content = await fx.callTool(app, token, 'foretmap_sql_execute', {
    sql: 'UPDATE plants SET name = ? WHERE id = ?',
    params: [plant.name, plant.id],
    expect_rows: 1,
  });
  assert.equal(content.isError, false, content.text);
  assert.equal(content.data.affected_rows, 1);
});

test('avec bypass : la correction nominative reste possible', async () => {
  fx.enableMcpEnv({
    MCP_SQL_WRITE_ENABLED: 'true',
    MCP_SQL_DDL_ENABLED: 'false',
    MCP_CONFIRM_REQUIRED: 'false',
    MCP_PRIVACY_BYPASS: 'true',
  });
  resetToolDefsForTests();
  const dry = await fx.callTool(app, token, 'foretmap_sql_execute', {
    sql: 'UPDATE users SET first_name = first_name WHERE id = ?',
    params: [victim.id],
    dry_run: true,
    expect_rows: 1,
  });
  assert.equal(dry.isError, false, dry.text);
  assert.equal(dry.data.affected_rows, 1);
});
