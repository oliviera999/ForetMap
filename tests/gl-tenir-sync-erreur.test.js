'use strict';

/**
 * Audit G&L du 03/12/2026, C32 : `syncTenirCatalogues` n'avait aucun `try` autour d'un fichier.
 * Une erreur sur `sorts` (2ᵉ des 19 fichiers : dépassement d'attente de verrou 1205 sur le
 * `FOR UPDATE` de `gl_spells`, ou JSON illisible) arrêtait tout : les 17 fichiers suivants non
 * synchronisés, aucune empreinte mémorisée (même pas celle de `reglages-defaut`, déjà écrit),
 * rapport inchangé, 500 au bouton. Désormais : statut `erreur` pour ce fichier, les autres
 * continuent, leurs empreintes sont mémorisées, le rapport est écrit.
 */

require('./helpers/setup');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { IMPORT_ORDER } = require('../lib/glTenirImport');
const {
  syncTenirCatalogues,
  syncTenirCataloguesAtStartup,
  readStoredHashes,
  readLastReport,
  hashRepoCatalogues,
  HASH_KEY,
  REPORT_KEY,
} = require('../lib/glTenirSync');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');

let tmpDir;
let sauvegarde;

async function lireReglage(key) {
  const row = await db.queryOne('SELECT value_json FROM gl_settings WHERE `key` = ? LIMIT 1', [
    key,
  ]);
  return row ? row.value_json : null;
}

async function restaurerReglage(key, valeur) {
  if (valeur == null) {
    await db.execute('DELETE FROM gl_settings WHERE `key` = ?', [key]);
    return;
  }
  await db.execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_by, updated_at) VALUES (?, ?, NULL, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [key, valeur],
  );
}

function copierExemple() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tenir-sync-erreur-'));
  for (const name of IMPORT_ORDER) {
    fs.copyFileSync(path.join(EXEMPLE, `${name}.json`), path.join(dir, `${name}.json`));
  }
  return dir;
}

/** Vérifie l'issue commune : `sorts` en erreur, le reste synchronisé, empreintes et rapport. */
async function verifierIssue(result, dossier) {
  const parFichier = Object.fromEntries(result.files.map((f) => [f.fichier, f]));
  const sorts = parFichier.sorts;
  assert.equal(sorts.status, 'erreur', JSON.stringify(sorts));
  assert.equal(sorts.count, 0);
  assert.equal(sorts.upserted, 0);
  assert.equal(sorts.refuse, false);
  assert.equal(sorts.errorsTotal, 1);
  assert.equal(sorts.warningsTotal, 0);
  assert.equal(sorts.errors.length, 1);
  assert.ok(sorts.errors[0].length <= 240, 'message court');
  assert.doesNotMatch(sorts.errors[0], /\n\s+at /, 'aucune pile');
  for (const name of IMPORT_ORDER) {
    if (name === 'sorts') continue;
    assert.notEqual(
      parFichier[name].status,
      'erreur',
      `${name} : ${JSON.stringify(parFichier[name])}`,
    );
  }
  assert.equal(parFichier['reglages-defaut'].status, 'synchronise');
  const repo = hashRepoCatalogues(dossier);
  const stored = await readStoredHashes(db);
  assert.equal(stored['reglages-defaut'], repo['reglages-defaut'], 'empreinte du 1er fichier');
  assert.equal(stored['chasse-zones'], repo['chasse-zones'], 'empreinte d’un fichier suivant');
  assert.notEqual(stored.sorts, repo.sorts, 'pas d’empreinte pour le fichier en erreur');
  const rapport = await readLastReport(db);
  assert.ok(rapport, 'rapport écrit');
  assert.equal(rapport.at, result.at);
  assert.equal(rapport.files.find((f) => f.fichier === 'sorts').status, 'erreur');
}

before(async () => {
  await db.initSchema();
  await ensureTenirCorpus();
  sauvegarde = {
    hash: await lireReglage(HASH_KEY),
    report: await lireReglage(REPORT_KEY),
  };
  tmpDir = copierExemple();
});

after(async () => {
  await restaurerReglage(HASH_KEY, sauvegarde.hash);
  await restaurerReglage(REPORT_KEY, sauvegarde.report);
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('C32 — sorts.json illisible : statut erreur, les autres fichiers synchronisés et mémorisés', async () => {
  const dir = copierExemple();
  try {
    fs.writeFileSync(path.join(dir, 'sorts.json'), '{ "sorts": [ illisible');
    await restaurerReglage(HASH_KEY, '{}');
    const result = await syncTenirCatalogues(db, { force: true, dossier: dir });
    await verifierIssue(result, dir);
    assert.match(result.files.find((f) => f.fichier === 'sorts').errors[0], /JSON|Unexpected/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('C32 — 1205 sur le verrou de gl_spells : statut erreur avec son code, la suite continue', async () => {
  const lockWait = () => {
    const err = new Error('Lock wait timeout exceeded; try restarting transaction');
    err.code = 'ER_LOCK_WAIT_TIMEOUT';
    err.errno = 1205;
    err.sql = 'SELECT spell_code FROM gl_spells WHERE … FOR UPDATE';
    return err;
  };
  // Base sans `withTransaction` : les chargeurs écrivent directement ; seule la lecture
  // verrouillante des sorts échoue.
  const base = {
    queryOne: db.queryOne,
    execute: db.execute,
    queryAll: async (sql, params) => {
      if (/gl_spells/.test(sql) && /FOR UPDATE/.test(sql)) throw lockWait();
      return db.queryAll(sql, params);
    },
  };
  await restaurerReglage(HASH_KEY, '{}');
  const result = await syncTenirCatalogues(base, { force: true, dossier: tmpDir });
  await verifierIssue(result, tmpDir);
  const message = result.files.find((f) => f.fichier === 'sorts').errors[0];
  assert.match(message, /ER_LOCK_WAIT_TIMEOUT/);
  assert.doesNotMatch(message, /FOR UPDATE/, 'aucun SQL dans le message');
});

test('C32 — au démarrage : un fichier en erreur figure parmi les fichiers touchés, sans bloquer', async () => {
  const dir = copierExemple();
  const ancien = process.env.GL_TENIR_SYNC;
  process.env.GL_TENIR_SYNC = '1';
  try {
    fs.writeFileSync(path.join(dir, 'sorts.json'), 'pas du JSON');
    await restaurerReglage(HASH_KEY, '{}');
    const result = await syncTenirCataloguesAtStartup(db, { dossier: dir });
    assert.ok(result, 'la synchronisation rend son résultat');
    assert.equal(result.files.find((f) => f.fichier === 'sorts').status, 'erreur');
    assert.equal(result.files.find((f) => f.fichier === 'reglages-defaut').status, 'synchronise');
  } finally {
    if (ancien === undefined) delete process.env.GL_TENIR_SYNC;
    else process.env.GL_TENIR_SYNC = ancien;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('C32 — titres ou chasse-zones illisibles : null pour les chargeurs, statut erreur pour eux', async () => {
  const dir = copierExemple();
  try {
    fs.writeFileSync(path.join(dir, 'titres.json'), '{ cassé');
    await restaurerReglage(HASH_KEY, '{}');
    const result = await syncTenirCatalogues(db, { force: true, dossier: dir });
    const parFichier = Object.fromEntries(result.files.map((f) => [f.fichier, f]));
    assert.equal(parFichier.titres.status, 'erreur');
    assert.equal(parFichier['reglages-defaut'].status, 'synchronise');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
