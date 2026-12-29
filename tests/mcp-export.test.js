'use strict';

/** `foretmap_export` (lot C) : fichier privé, lien signé d'une heure, purge après 24 h. */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const fx = require('./helpers/mcpFixtures');
const { initSchema } = require('../database');

fx.enableMcpEnv();

const { app } = require('../server');
const { purgeOldExports, writeExportFile } = require('../lib/mcp/tools/data');
const { verifySignedUploadRequest } = require('../lib/uploadsSignedUrls');

const EXPORT_DIR = path.join(__dirname, '..', 'uploads', 'mcp-exports');
let adminToken;
const written = [];

test.before(async () => {
  await initSchema();
  const admin = await fx.createAccount('admin');
  adminToken = (await fx.obtainTokens(app, admin)).access_token;
});

test.after(async () => {
  for (const f of written) fs.rmSync(path.join(EXPORT_DIR, f), { force: true });
  await fx.cleanupAccounts();
});

for (const format of ['csv', 'xlsx', 'json']) {
  test(`export ${format} : fichier écrit, lien signé`, async () => {
    const r = await fx.callTool(app, adminToken, 'foretmap_export', {
      sql: 'SELECT id, name FROM plants ORDER BY id',
      format,
      filename: `essai-${format}`,
    });
    assert.equal(r.isError, false, r.text);
    written.push(r.data.file);
    assert.ok(fs.existsSync(path.join(EXPORT_DIR, r.data.file)));
    const url = new URL(r.data.url);
    assert.match(url.pathname, /^\/uploads\/mcp-exports\//);
    const rel = url.pathname.replace(/^\/uploads\//, '');
    const query = Object.fromEntries(url.searchParams);
    assert.equal(verifySignedUploadRequest(rel, query), true);
    // Expiré au-delà d'une heure.
    assert.equal(
      verifySignedUploadRequest(rel, query, { now: Date.now() + 61 * 60 * 1000 }),
      false,
    );
    // Accès direct sans signature refusé ; avec signature servi.
    assert.equal((await request(app).get(`/uploads/${rel}`)).status, 404);
    const ok = await request(app).get(`/uploads/${rel}`).query(query);
    assert.equal(ok.status, 200);
  });
}

test('export : toutes les lignes une fois, dans l’ordre demandé', async () => {
  const { execute, queryOne } = require('../database');
  await execute('CREATE TABLE IF NOT EXISTS mcp_tmp_export (id INT PRIMARY KEY, g INT)');
  try {
    // Plus d'une ancienne page (5 000) : le tri et l'unicité se vérifient au-delà.
    await execute(`INSERT INTO mcp_tmp_export (id, g)
      SELECT a.n * 1000 + b.n * 100 + c.n * 10 + d.n, d.n FROM
        ${['a', 'b', 'c', 'd']
          .map(
            (x) =>
              `(SELECT 0 n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
                UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) ${x}`,
          )
          .join(', ')}`);
    assert.equal(Number((await queryOne('SELECT COUNT(*) AS n FROM mcp_tmp_export')).n), 10000);
    const r = await fx.callTool(app, adminToken, 'foretmap_export', {
      sql: 'SELECT id FROM mcp_tmp_export WHERE id >= ? ORDER BY g, id DESC',
      params: [1000],
      format: 'json',
    });
    assert.equal(r.isError, false, r.text);
    written.push(r.data.file);
    const rows = JSON.parse(fs.readFileSync(path.join(EXPORT_DIR, r.data.file), 'utf8'));
    const ids = (Array.isArray(rows) ? rows : rows.rows).map((x) => x.id);
    assert.equal(ids.length, 9000);
    assert.deepEqual(
      ids,
      [...ids].sort((x, y) => (x % 10) - (y % 10) || y - x),
    );
  } finally {
    await execute('DROP TABLE IF EXISTS mcp_tmp_export');
  }
});

test('table entière : colonnes secrètes retirées', async () => {
  const r = await fx.callTool(app, adminToken, 'foretmap_export', {
    table: 'users',
    format: 'json',
  });
  assert.equal(r.isError, false, r.text);
  written.push(r.data.file);
  assert.ok(!r.data.columns.includes('password_hash'));
  const content = fs.readFileSync(path.join(EXPORT_DIR, r.data.file), 'utf8');
  assert.doesNotMatch(content, /\$2[aby]\$/);
});

test('purge : fichier de plus de 24 h supprimé', () => {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  const old = path.join(EXPORT_DIR, `vieux-${Date.now()}.csv`);
  fs.writeFileSync(old, 'a');
  const past = (Date.now() - 25 * 60 * 60 * 1000) / 1000;
  fs.utimesSync(old, past, past);
  assert.ok(purgeOldExports({ apply: false }) >= 1);
  assert.ok(fs.existsSync(old));
  purgeOldExports({ apply: true });
  assert.equal(fs.existsSync(old), false);
});

test('CSV : formules de tableur neutralisées, nombres et dates inchangés (AP3)', async () => {
  const out = await writeExportFile({
    rows: [
      {
        formule: '=1+1',
        arobase: '@x',
        entier: -3,
        decimal: '-2.5',
        virgule: 'a,b',
        date: new Date(0),
        objet: { k: 1 },
        vide: null,
        texte: 'joueur-a',
      },
    ],
    columns: [
      'formule',
      'arobase',
      'entier',
      'decimal',
      'virgule',
      'date',
      'objet',
      'vide',
      'texte',
    ],
    format: 'csv',
    name: 'essai-formules',
    baseUrl: 'http://localhost',
  });
  written.push(out.file);
  const lines = fs
    .readFileSync(path.join(EXPORT_DIR, out.file), 'utf8')
    .replace(/^\uFEFF/, '')
    .split('\r\n');
  assert.equal(lines[0], 'formule,arobase,entier,decimal,virgule,date,objet,vide,texte');
  // `decimal` : un DECIMAL ou un SUM() revient en chaîne (mysql2) — un nombre littéral n'est pas
  // une formule et garde son format.
  assert.equal(lines[1], `'=1+1,'@x,-3,-2.5,"a,b",1970-01-01T00:00:00.000Z,"{""k"":1}",,joueur-a`);
});
