'use strict';

/**
 * Audit du 02/12/2026, C24 — la lecture verrouillante des sorts « réglés à l'écran »
 * (`loadSpellsModifiesInterface`, `FOR UPDATE`, ajoutée par S22) avalait toute erreur et rendait
 * un ensemble vide. Un interblocage subi par l'import n'était donc pas rejoué par
 * `withTransaction` : l'import continuait hors transaction (InnoDB l'avait déjà annulée), réécrivait
 * le sort réglé à l'écran et effaçait ses rattachements, sans erreur ni « conservé » au rapport.
 *
 * Correction : seule une colonne absente (`ER_BAD_FIELD_ERROR`, base antérieure à la migration 392)
 * rend l'ensemble vide ; toute autre erreur remonte, et `withTransaction` rejoue l'interblocage.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { initSchema, queryOne, execute } = db;
const { importSorts } = require('../lib/glTenirImport');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const SORTS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'sorts.json'), 'utf8'),
);
const CODE = 'SL010'; // Esquive : coût 3 dans le fichier.
const COUT_ECRAN = 2;

function erreurMysql(code, errno, message) {
  const err = new Error(message);
  err.code = code;
  err.errno = errno;
  return err;
}

/**
 * Base dont la transaction lève `erreur` à la première lecture verrouillante (`FOR UPDATE`),
 * une seule fois ; le reste passe par la vraie base. `tentatives` compte les ouvertures.
 */
function baseQuiLeve(erreur) {
  const etat = { tentatives: 0, levee: false };
  const base = {
    queryAll: db.queryAll,
    queryOne: db.queryOne,
    execute: db.execute,
    withTransaction(work, options) {
      return db.withTransaction((tx) => {
        etat.tentatives += 1;
        const enveloppe = {
          ...tx,
          queryAll: async (sql, params) => {
            if (!etat.levee && /FOR UPDATE/i.test(String(sql))) {
              etat.levee = true;
              throw erreur;
            }
            return tx.queryAll(sql, params);
          },
        };
        return work(enveloppe);
      }, options);
    },
  };
  return { base, etat };
}

async function reglerAEcran() {
  await execute(
    'UPDATE gl_spells SET cout = ?, cout_gemmes = ?, modifie_interface_at = NOW() WHERE spell_code = ?',
    [COUT_ECRAN, COUT_ECRAN, CODE],
  );
}

before(async () => {
  await initSchema();
  await ensureTenirCorpus();
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
});

after(async () => {
  await execute('UPDATE gl_spells SET modifie_interface_at = NULL WHERE spell_code = ?', [CODE]);
  await importSorts(db, SORTS);
});

test('C24 — un interblocage sur la lecture verrouillante est rejoué : le sort réglé à l’écran est conservé', async () => {
  await reglerAEcran();
  const { base, etat } = baseQuiLeve(
    erreurMysql('ER_LOCK_DEADLOCK', 1213, 'Deadlock found when trying to get lock'),
  );
  const rep = await importSorts(base, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
  assert.ok(etat.tentatives >= 2, `transaction rejouée (tentatives : ${etat.tentatives})`);
  assert.equal(rep.conserves, 1, 'le sort réglé à l’écran est compté conservé');
  assert.ok(rep.warnings.includes(`sort ${CODE} conservé : modifié depuis l'interface`));
  const row = await queryOne(
    'SELECT cout, modifie_interface_at FROM gl_spells WHERE spell_code = ?',
    [CODE],
  );
  assert.equal(Number(row.cout), COUT_ECRAN, 'coût réglé à l’écran gardé');
  assert.notEqual(row.modifie_interface_at, null);
});

test('C24 — colonne absente (ER_BAD_FIELD_ERROR, base antérieure à 392) : ensemble vide, import poursuivi', async () => {
  await reglerAEcran();
  const { base, etat } = baseQuiLeve(
    erreurMysql('ER_BAD_FIELD_ERROR', 1054, "Unknown column 'modifie_interface_at'"),
  );
  const rep = await importSorts(base, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
  assert.equal(etat.tentatives, 1, 'aucune reprise');
  assert.equal(rep.conserves, 0, 'aucun sort protégé sans la colonne');
  const row = await queryOne('SELECT cout FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(Number(row.cout), 3, 'le fichier fait foi');
});

test('C24 — une autre erreur de lecture remonte au lieu d’être avalée', async () => {
  await reglerAEcran();
  const { base } = baseQuiLeve(
    erreurMysql('ER_LOCK_WAIT_TIMEOUT', 1205, 'Lock wait timeout exceeded'),
  );
  await assert.rejects(() => importSorts(base, SORTS), /Lock wait timeout/);
  const row = await queryOne('SELECT cout FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(Number(row.cout), COUT_ECRAN, 'rien n’est réécrit');
});
