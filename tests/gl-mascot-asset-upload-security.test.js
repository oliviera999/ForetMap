'use strict';

// Les deux envois directs de fichiers de mascottes G&L (`POST /packs/:id/assets` et
// `POST /sprite-library`) appliquent le contrôle de l'import d'archive (B15) : extension et
// signature d'image (PNG, JPEG, WebP, GIF) ou animation Rive, taille bornée, type déduit du
// contenu. Les fichiers sont servis publiquement sous `/uploads`.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const sharp = require('sharp');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { UPLOADS_DIR, getAbsolutePath, maxUploadBytes } = require('../lib/uploads');
const { createGlAdmin, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
const HOSTILE_HTML = Buffer.from('<html><script>fetch("/x")</script></html>');
const HOSTILE_SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
const RIVE = Buffer.concat([Buffer.from('RIVE'), Buffer.from([7, 0, 0, 0, 0, 0, 0, 0, 0, 0])]);
const images = {};
let adminToken = '';
let packId = 0;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `envoi.mascotte.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
  const pack = await execute(
    `INSERT INTO gl_mascot_packs (name, version, payload_json, created_at, updated_at)
     VALUES (?, '1.0', '{}', NOW(), NOW())`,
    [`Pack envoi ${stamp}`],
  );
  packId = pack.insertId;
  const base = () => sharp({ create: { width: 4, height: 4, channels: 3, background: '#2d6a4f' } });
  images.png = await base().png().toBuffer();
  images.jpg = await base().jpeg().toBuffer();
  images.webp = await base().webp().toBuffer();
  images.gif = await base().gif().toBuffer();
});

after(async () => {
  const like = `envoi-${stamp}-%`;
  await execute('DELETE FROM gl_mascot_packs WHERE id = ?', [packId]);
  await execute('DELETE FROM gl_mascot_sprite_library WHERE filename LIKE ?', [like]);
  fs.rmSync(path.join(UPLOADS_DIR, 'gl-mascot-packs', String(packId)), {
    recursive: true,
    force: true,
  });
  for (const file of writtenFiles('sprite')) {
    fs.rmSync(path.join(UPLOADS_DIR, 'gl-mascot-sprite-library/global', file), { force: true });
  }
});

const ROUTES = {
  pack: {
    url: () => `/api/gl/mascots/packs/${packId}/assets`,
    folder: () => `gl-mascot-packs/${packId}`,
    table: 'gl_mascot_pack_assets',
  },
  sprite: {
    url: () => '/api/gl/mascots/sprite-library',
    folder: () => 'gl-mascot-sprite-library/global',
    table: 'gl_mascot_sprite_library',
  },
};

/** Fichiers de cette suite présents sur disque pour une route. */
function writtenFiles(route) {
  const dir = path.join(UPLOADS_DIR, ROUTES[route].folder());
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.includes(`${stamp}`)) : [];
}

function send(route, name, buffer, mimeType) {
  return request(app)
    .post(ROUTES[route].url())
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      filename: `envoi-${stamp}-${name}`,
      mimeType,
      dataBase64: buffer.toString('base64'),
    });
}

for (const route of Object.keys(ROUTES)) {
  test(`${route} — fichier déguisé ou type non admis : 400, rien d'écrit`, async () => {
    const cases = [
      ['page.html', HOSTILE_HTML, 'text/html'],
      ['deguise.png', HOSTILE_HTML, 'image/png'],
      ['deguise.riv', HOSTILE_HTML, 'application/octet-stream'],
      ['image.html', images.png, 'image/png'],
      ['dessin.svg', HOSTILE_SVG, 'image/svg+xml'],
      ['note.txt', Buffer.from('bonjour'), 'text/plain'],
      ['sans-extension', images.png, 'image/png'],
    ];
    for (const [name, buffer, mime] of cases) {
      const res = await send(route, name, buffer, mime);
      assert.equal(res.status, 400, `${name} → ${res.status}`);
      assert.match(res.body.error, /PNG, JPEG, WebP, GIF ou Rive/, name);
    }
    assert.deepEqual(writtenFiles(route), []);
    const row = await queryOne(
      `SELECT COUNT(*) AS n FROM ${ROUTES[route].table} WHERE filename LIKE ?`,
      [`envoi-${stamp}-%`],
    );
    assert.equal(Number(row.n), 0);
  });

  test(`${route} — fichier trop lourd : 413 avec la limite, rien d'écrit`, async () => {
    const heavy = Buffer.concat([images.png, Buffer.alloc(maxUploadBytes())]);
    const res = await send(route, 'lourd.png', heavy, 'image/png');
    assert.equal(res.status, 413);
    assert.match(res.body.error, /trop volumineux/);
    assert.deepEqual(writtenFiles(route), []);
  });

  test(`${route} — images et animation Rive acceptées, type déduit du contenu`, async () => {
    for (const [name, buffer, expected] of [
      ['a.png', images.png, 'image/png'],
      ['b.jpg', images.jpg, 'image/jpeg'],
      ['c.webp', images.webp, 'image/webp'],
      ['d.gif', images.gif, 'image/gif'],
      ['e.riv', RIVE, 'application/octet-stream'],
      // Un GIF nommé `.png` reste une image : le type suit le contenu, pas le nom.
      ['f.png', images.gif, 'image/gif'],
    ]) {
      // Type annoncé mensonger : jamais repris.
      const res = await send(route, name, buffer, 'text/html');
      assert.equal(res.status, 201, `${name} → ${JSON.stringify(res.body)}`);
      assert.equal(res.body.asset.mime_type, expected, name);
      assert.ok(fs.existsSync(getAbsolutePath(res.body.asset.asset_path)), name);
    }
  });

  test(`${route} — data URL acceptée ; contenu non textuel ou vide : 400`, async () => {
    const post = (dataBase64) =>
      request(app)
        .post(ROUTES[route].url())
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ filename: `envoi-${stamp}-g.png`, dataBase64 });
    await post(`data:image/png;base64,${images.png.toString('base64')}`).expect(201);
    await post('data:image/png;base64,').expect(400);
    await post(12345).expect(400);
    await post({ a: 1 }).expect(400);
  });
}
