'use strict';

/**
 * Audit des bugs G&L du 30/11/2026, C14 : la synchronisation des catalogues au démarrage
 * s'écrit en transaction.
 * - câblage : l'appel du démarrage (`database.js`) passe `withTransaction` à la
 *   synchronisation ; sans lui, `enTransaction` écrit directement et le correctif C12 du 19/11
 *   ne jouait pas sur le chemin de chaque déploiement ;
 * - `importSorts` : le `DELETE gl_chapter_spells` et ses `INSERT` forment un tout ; une panne
 *   au milieu laisse les rattachements tels qu'ils étaient.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { importSorts } = require('../lib/glTenirImport');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const SORTS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'sorts.json'), 'utf8'),
);

const rattachements = () =>
  db.queryAll(
    'SELECT chapter_id, spell_code, order_index FROM gl_chapter_spells ORDER BY chapter_id, spell_code',
  );

before(async () => {
  await db.initSchema();
  await ensureTenirCorpus();
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
});

test('câblage : la synchronisation du démarrage reçoit withTransaction', async () => {
  assert.equal(typeof db.syncTenirCataloguesAtInit, 'function');
  let recu = null;
  const sortie = await db.syncTenirCataloguesAtInit({
    sync: async (base) => {
      recu = base;
      return 'ok';
    },
  });
  assert.equal(sortie, 'ok');
  assert.ok(recu, 'la synchronisation est appelée');
  assert.equal(recu.withTransaction, db.withTransaction);
  for (const f of ['queryAll', 'queryOne', 'execute']) assert.equal(recu[f], db[f]);
});

test('importSorts : panne au deuxième INSERT gl_chapter_spells → rattachements inchangés', async () => {
  const avant = await rattachements();
  assert.ok(avant.length >= 2, 'le corpus rattache des sorts aux chapitres');
  // Un ordre retouché, que la réécriture remettrait d'aplomb : il doit survivre à la panne.
  const chap = avant[0].chapter_id;
  await db.execute(
    'UPDATE gl_chapter_spells SET order_index = 9999 WHERE chapter_id = ? AND spell_code = ?',
    [chap, avant[0].spell_code],
  );
  const repere = await rattachements();

  let inserts = 0;
  const piege = (execute) => async (sql, params) => {
    if (/^\s*INSERT INTO gl_chapter_spells/i.test(sql)) {
      inserts += 1;
      if (inserts === 2) throw new Error('panne simulée');
    }
    return execute(sql, params);
  };
  const base = {
    queryAll: db.queryAll,
    queryOne: db.queryOne,
    execute: piege(db.execute),
    withTransaction: (work) =>
      db.withTransaction((tx) => work({ ...tx, execute: piege(tx.execute.bind(tx)) })),
  };
  await assert.rejects(() => importSorts(base, SORTS), /panne simulée/);
  assert.equal(inserts, 2, 'la panne a bien eu lieu au deuxième INSERT');
  assert.deepEqual(await rattachements(), repere, 'aucun rattachement perdu ni réécrit');

  // Sans panne, la réécriture passe (et remet l'ordre du fichier).
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, []);
  assert.deepEqual(await rattachements(), avant);
});
