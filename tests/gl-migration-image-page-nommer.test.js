'use strict';

/**
 * Migration 456 (31/12/2026) : la page `ep-I-08`, de la forêt caducifoliée, quitte l'image de la
 * forêt méditerranéenne. Une image choisie à la main n'est jamais écrasée.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, pool, splitSqlStatements } = require('../database');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs.readdirSync(DIR).find((f) => /_gl_image_page_nommer\.sql$/.test(f));
const FAUSSE = '/uploads/media-library/image/gl-biome-foret-mediterraneenne-01.png';
const JUSTE = '/uploads/media-library/image/gl-biome-foret-caducifoliee-scene-cerf.png';

before(async () => {
  await initSchema();
});

test('ep-I-08 : seule l’ancienne image est remplacée', async () => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      "INSERT IGNORE INTO gl_biomes (slug, nom, created_at, updated_at) VALUES ('foret_caducifoliee', 'Forêt caducifoliée', NOW(), NOW())",
    );
    await conn.query("DELETE FROM gl_lore_feuillets WHERE feuillet_code = 'ep-I-08'");
    await conn.query(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, biome_slug, texte, image_url, statut, created_at, updated_at)
       VALUES ('ep-I-08', 'feuillet', 'Nommer fait tenir la page', 'foret_caducifoliee', 'x', ?, 'actif', NOW(), NOW())`,
      [FAUSSE],
    );
    const passer = async (depart) => {
      await conn.query(
        "UPDATE gl_lore_feuillets SET image_url = ? WHERE feuillet_code = 'ep-I-08'",
        [depart],
      );
      for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
        await conn.query(stmt);
      }
      const [[ligne]] = await conn.query(
        "SELECT image_url FROM gl_lore_feuillets WHERE feuillet_code = 'ep-I-08'",
      );
      return ligne.image_url;
    };
    assert.equal(await passer(FAUSSE), JUSTE);
    assert.equal(await passer(JUSTE), JUSTE);
    assert.equal(await passer('/uploads/choisie.webp'), '/uploads/choisie.webp');
  } finally {
    await conn.rollback();
    conn.release();
  }
});
