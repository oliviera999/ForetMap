'use strict';

/**
 * Migration « indices peints » (30/12/2026) : la question de `cz-p2-03` (`QCM0664`) existe dans une
 * base construite depuis le dépôt, et le fond du monde 4 passe par la clé `plateau-4_fond`.
 * Une question retouchée ou un fond choisi à la main ne sont jamais écrasés.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, pool, splitSqlStatements } = require('../database');
const { MONDES_DIR } = require('../lib/glMediasScenesSeed');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs.readdirSync(DIR).find((f) => /_gl_indices_peints_plateaux\.sql$/.test(f));
const SERVIE = '/uploads/media-library/image/2026/10/1792575288064-bd2d1fd23b.jpg';
const ATTENDUE = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'gl-questions-zones-p2-p4.json'), 'utf8'),
).find((q) => q.zone_key === 'cz-p2-03');

/** Rejoue la migration dans une transaction toujours annulée : la base du test ne bouge pas. */
async function dansUneTransaction(fn) {
  const conn = await pool.getConnection();
  const un = async (sql, params = []) => (await conn.query(sql, params))[0][0] || null;
  const migrer = async () => {
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
      await conn.query(stmt);
    }
  };
  try {
    await conn.beginTransaction();
    await fn({ conn, un, migrer });
  } finally {
    await conn.rollback();
    conn.release();
  }
}

before(async () => {
  await initSchema();
});

test('QCM0664 : posée si elle manque, telle qu’en production ; jamais réécrite', async () => {
  await dansUneTransaction(async ({ conn, un, migrer }) => {
    const code = 'QCM0664';
    await conn.query(
      "INSERT IGNORE INTO gl_biomes (slug, nom, created_at, updated_at) VALUES ('sahara', 'Sahara', NOW(), NOW())",
    );
    await conn.query(
      "INSERT IGNORE INTO gl_qcm_categories (slug, nom, created_at, updated_at) VALUES ('faune', 'Faune', NOW(), NOW())",
    );
    await conn.query('DELETE FROM gl_qcm_questions WHERE question_code = ?', [code]);
    await migrer();
    const ligne = await un('SELECT * FROM gl_qcm_questions WHERE question_code = ?', [code]);
    assert.ok(ligne, 'question posée');
    for (const [champ, valeur] of Object.entries(ATTENDUE)) {
      if (champ !== 'zone_key') assert.equal(ligne[champ], valeur, champ);
    }
    await conn.query("UPDATE gl_qcm_questions SET question = 'Retouchée' WHERE question_code = ?", [
      code,
    ]);
    await migrer();
    const apres = await un('SELECT question FROM gl_qcm_questions WHERE question_code = ?', [code]);
    assert.equal(apres.question, 'Retouchée');
  });
});

test('monde 4 : seule l’adresse servie le 30/12/2026 est vidée', async () => {
  await dansUneTransaction(async ({ conn, un, migrer }) => {
    const lire = () =>
      un("SELECT map_image_url FROM gl_chapters WHERE slug = 'eurasie-continentale'");
    const poser = (url) =>
      conn.query("UPDATE gl_chapters SET map_image_url = ? WHERE slug = 'eurasie-continentale'", [
        url,
      ]);
    if (!(await lire())) {
      await conn.query(
        "INSERT INTO gl_chapters (slug, title, biome, order_index, created_at, updated_at) VALUES ('eurasie-continentale', 'Grand Nord', 'taiga', 4, NOW(), NOW())",
      );
    }
    await poser(SERVIE);
    await migrer();
    assert.equal((await lire()).map_image_url, null);
    await poser('/uploads/media-library/image/2027/01/autre.webp');
    await migrer();
    assert.equal((await lire()).map_image_url, '/uploads/media-library/image/2027/01/autre.webp');
  });
});

test('monde 4 : la peinture de la clé `plateau-4_fond` est dans le dépôt', () => {
  assert.ok(fs.existsSync(path.join(MONDES_DIR, 'GL_plateau-4_fond.webp')));
});
