'use strict';

/** Le logo du jeu et ses icônes (`DEC-194`) : fichiers servis, adresses versionnées, migration 421. */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { PRODUCTS } = require('../lib/products');
const { listProductIcons, renderWebManifest } = require('../src/shared/pwa/swTemplate');
const { GL_ICON_FILES, copyGlIcons } = require('../scripts/generate-gl-icons');
const { initSchema, execute, queryOne } = require('../database');

const PUBLIC = path.join(__dirname, '..', 'public');
const ANCIEN = '/uploads/gl_brand/2261faf60375beae.png';
const lire = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

before(() => initSchema());

test('chaque fichier du logo est servi ; les icônes ont leur taille', async () => {
  for (const rel of Object.values(GL_ICON_FILES)) {
    assert.ok(fs.existsSync(path.join(PUBLIC, 'gl', rel)), `public/gl/${rel}`);
  }
  for (const [nom, taille] of [
    ['favicon-16.png', 16],
    ['favicon-32.png', 32],
    ['apple-touch-icon.png', 180],
    ['pwa-icon-192.png', 192],
    ['pwa-icon-512.png', 512],
    ['pwa-maskable-192.png', 192],
    ['pwa-maskable-512.png', 512],
  ]) {
    const meta = await sharp(path.join(PUBLIC, 'gl', nom)).metadata();
    assert.deepEqual([meta.width, meta.height], [taille, taille], nom);
  }
  // Un vrai .ico : `/favicon.ico` le sert sous ce type.
  const ico = fs.readFileSync(path.join(PUBLIC, 'gl', 'favicon.ico'));
  assert.deepEqual([...ico.subarray(0, 4)], [0, 0, 1, 0]);
});

test('manifeste : 192, 512, maskable 192 et 512, 180 ; couleurs de la charte', () => {
  const icons = listProductIcons(PRODUCTS.gl, {
    exists: (rel) => fs.existsSync(path.join(PUBLIC, rel)),
  });
  const manifeste = renderWebManifest(PRODUCTS.gl, { icons });
  const vus = manifeste.icons.map((i) => `${i.sizes} ${i.purpose}`);
  for (const attendu of [
    '192x192 any',
    '512x512 any',
    '192x192 maskable',
    '512x512 maskable',
    '180x180 any',
  ]) {
    assert.ok(vus.includes(attendu), attendu);
  }
  assert.equal(manifeste.theme_color, '#013a40');
  assert.equal(manifeste.background_color, '#013a40');
});

test('une seule version pour toutes les adresses : page, manifeste, logo', () => {
  const version = PRODUCTS.gl.iconVersion;
  const page = lire('gl.html');
  assert.match(page, /name="theme-color" content="#013a40"/);
  const icones = [...page.matchAll(/href="\/gl\/[^"?]+(?:\?v=(\d+))?"/g)].map((m) => m[1]);
  assert.equal(icones.length, 4);
  assert.ok(icones.every((v) => v === version));
  assert.ok(lire('src/gl/components/GLLogo.jsx').includes(`GL_LOGO_VERSION = '${version}'`));
  // Les autres produits gardent leurs adresses.
  const foret = listProductIcons(PRODUCTS.foret, { exists: () => true });
  assert.ok(foret.every((i) => !i.src.includes('?')));
});

test('icons:gl recopie les fichiers livrés sans les redessiner, ou ne touche à rien', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-logo-'));
  const source = path.join(base, 'logo_gl');
  const sortie = path.join(base, 'public');
  for (const from of Object.keys(GL_ICON_FILES)) {
    fs.mkdirSync(path.dirname(path.join(source, from)), { recursive: true });
    fs.writeFileSync(path.join(source, from), `dessin ${from}`);
  }
  copyGlIcons(source, sortie);
  for (const [from, to] of Object.entries(GL_ICON_FILES)) {
    assert.equal(fs.readFileSync(path.join(sortie, to), 'utf8'), `dessin ${from}`);
  }
  fs.rmSync(path.join(source, 'svg', 'gl-favicon.svg'));
  const autre = path.join(base, 'autre');
  assert.throws(() => copyGlIcons(source, autre), /gl-favicon\.svg/);
  assert.ok(!fs.existsSync(autre));
  fs.rmSync(base, { recursive: true, force: true });
});

test('migration 421 : vide l’ancien logo, garde tout autre logo et le reste de la charte', async () => {
  const sql = lire('migrations/421_gl_logo_charte.sql')
    .replace(/^--.*$/gm, '')
    .trim();
  const avant = await queryOne("SELECT value_json FROM gl_settings WHERE `key` = 'platform.brand'");
  const passer = async (charte) => {
    await execute(
      `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES ('platform.brand', ?, NOW())
       ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)`,
      [JSON.stringify(charte)],
    );
    await execute(sql.replace(/;$/, ''));
    const row = await queryOne("SELECT value_json FROM gl_settings WHERE `key` = 'platform.brand'");
    return JSON.parse(row.value_json);
  };
  const charte = { colors: { primary: '#013a40' }, slots: { hero: { title: 'G & L — é' } } };
  try {
    assert.deepEqual(await passer({ ...charte, logoUrl: ANCIEN }), { ...charte, logoUrl: '' });
    const envoye = { ...charte, logoUrl: '/uploads/gl_brand/autre.png' };
    assert.deepEqual(await passer(envoye), envoye);
    assert.deepEqual(await passer(charte), charte);
  } finally {
    if (avant)
      await execute("UPDATE gl_settings SET value_json = ? WHERE `key` = 'platform.brand'", [
        avant.value_json,
      ]);
    else await execute("DELETE FROM gl_settings WHERE `key` = 'platform.brand'");
  }
});
