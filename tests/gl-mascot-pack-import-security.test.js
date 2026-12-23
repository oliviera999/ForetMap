'use strict';

// Audit shared du 20/12/2026, B15 : l'import d'archive d'un pack mascotte G&L applique le même
// contrôle que la Visite (extension et signature d'image, écriture par `writeBufferToDisk`).
// Les fichiers d'un pack sont servis publiquement sous `/uploads`.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const sharp = require('sharp');
const { app } = require('../server');
const { initSchema, execute, queryAll, queryOne } = require('../database');
const { UPLOADS_DIR, getAbsolutePath, maxUploadBytes } = require('../lib/uploads');
const { buildMascotPackZipBuffer, parseMascotPackZipBuffer } = require('../lib/mascotPackArchive');
const { createGlAdmin, signTokens } = require('./helpers/glFixtures');

const stamp = Date.now();
const HOSTILE_HTML = Buffer.from('<html><script>fetch("/x")</script></html>');
const RIVE = Buffer.concat([Buffer.from('RIVE'), Buffer.from([7, 0, 0, 0, 0, 0, 0, 0, 0, 0])]);
const PACKS_DIR = path.join(UPLOADS_DIR, 'gl-mascot-packs');
const createdPacks = new Set();
let adminToken = '';
const images = {};

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `b15.admin.${stamp}@ecole.local` });
  ({ adminToken } = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
  }));
  const base = () => sharp({ create: { width: 4, height: 4, channels: 3, background: '#2d6a4f' } });
  images.png = await base().png().toBuffer();
  images.jpg = await base()
    .withExif({ IFD0: { Copyright: 'B15' } })
    .jpeg()
    .toBuffer();
  images.webp = await base().webp().toBuffer();
  images.gif = await base().gif().toBuffer();
});

after(async () => {
  for (const id of createdPacks) {
    await execute('DELETE FROM gl_mascot_packs WHERE id = ?', [id]);
    fs.rmSync(path.join(PACKS_DIR, String(id)), { recursive: true, force: true });
  }
});

function buildArchive(assets, { renderer = 'sprite_cut', srcs = [...assets.keys()] } = {}) {
  return buildMascotPackZipBuffer({
    manifest: { format: 'foretmap-mascot-pack-archive', formatVersion: 1, variant: 'gl' },
    pack: {
      id: `b15-${stamp}`,
      name: 'Pack B15',
      renderer,
      assets: srcs.map((name) => ({ key: name, src: `./assets/${name}` })),
      states: [{ key: 'idle', frames: [0] }],
    },
    assetFiles: [...assets].map(([name, buffer]) => ({ zipPath: `assets/${name}`, buffer })),
  });
}

function post(route, archive, body = {}) {
  return request(app)
    .post(`/api/gl/mascots/packs/import${route}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      mode: 'create',
      ...body,
      archive: { fileName: 'pack.zip', fileDataBase64: archive.toString('base64') },
    });
}

async function importPack(archive, body) {
  const res = await post('', archive, body);
  if (res.body?.pack?.id) createdPacks.add(Number(res.body.pack.id));
  return res;
}

const assetRows = (packId) =>
  queryAll(
    'SELECT filename, mime_type, asset_path FROM gl_mascot_pack_assets WHERE pack_id = ? ORDER BY filename',
    [packId],
  );
const stagingFolders = () =>
  fs.existsSync(PACKS_DIR) ? fs.readdirSync(PACKS_DIR).filter((n) => n.startsWith('import-')) : [];

test('B15 — fichiers déguisés : écartés avec un avertissement, jamais écrits sous /uploads', async () => {
  const archive = buildArchive(
    new Map([
      ['atlas.png', images.png],
      ['deguise.png', HOSTILE_HTML],
      ['deguise.riv', HOSTILE_HTML],
      ['page.html', HOSTILE_HTML],
      ['image.html', images.png],
      ['dessin.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')],
    ]),
    { srcs: ['atlas.png'] },
  );
  const res = await importPack(archive);
  assert.equal(res.status, 201);
  const packId = Number(res.body.pack.id);
  assert.deepEqual(
    (await assetRows(packId)).map((row) => row.filename),
    ['atlas.png'],
  );
  const onDisk = fs.readdirSync(path.join(PACKS_DIR, String(packId)));
  assert.equal(onDisk.length, 1);
  assert.match(onDisk[0], /-atlas\.png$/);
  for (const name of ['deguise.png', 'deguise.riv', 'page.html', 'image.html', 'dessin.svg']) {
    assert.ok(
      res.body.warnings.some((warning) => warning.endsWith(`: ${name}`)),
      `${name} signalé`,
    );
  }
  // L'analyse à blanc annonce la même chose avant l'import.
  const analysis = await post('/analyze', archive).expect(200);
  assert.deepEqual(analysis.body.warnings, res.body.warnings);
  assert.equal(analysis.body.assetCount, 1);
});

test('B15 — pack légitime : tous les formats passent, type juste, métadonnées retirées', async () => {
  const res = await importPack(
    buildArchive(
      new Map([
        ['a.png', images.png],
        ['b.jpg', images.jpg],
        ['c.webp', images.webp],
        ['d.gif', images.gif],
        ['e.riv', RIVE],
      ]),
      { renderer: 'rive' },
    ),
  );
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.warnings, []);
  const rows = await assetRows(res.body.pack.id);
  assert.deepEqual(
    rows.map((row) => [row.filename, row.mime_type]),
    [
      ['a.png', 'image/png'],
      ['b.jpg', 'image/jpeg'],
      ['c.webp', 'image/webp'],
      ['d.gif', 'image/gif'],
      ['e.riv', 'application/octet-stream'],
    ],
  );
  for (const asset of res.body.pack.payload.assets) assert.match(asset.src, /^\/uploads\//);
  const jpeg = await sharp(getAbsolutePath(rows[1].asset_path)).metadata();
  assert.equal(jpeg.exif, undefined);
  assert.deepEqual(fs.readFileSync(getAbsolutePath(rows[4].asset_path)), RIVE);
  assert.deepEqual(stagingFolders(), []);
});

test('B15 — un export suivi d’un import rend le même pack', async () => {
  const first = await importPack(
    buildArchive(
      new Map([
        ['atlas.png', images.png],
        ['anim.riv', RIVE],
      ]),
    ),
  );
  assert.equal(first.status, 201);
  const exported = await request(app)
    .get(`/api/gl/mascots/packs/${first.body.pack.id}/export.zip`)
    .set('Authorization', `Bearer ${adminToken}`)
    .buffer(true)
    .parse((stream, done) => {
      const chunks = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => done(null, Buffer.concat(chunks)));
    })
    .expect(200);
  assert.equal(parseMascotPackZipBuffer(exported.body).assets.size, 2);

  const second = await importPack(exported.body);
  assert.equal(second.status, 201);
  assert.deepEqual(second.body.warnings, []);
  assert.deepEqual(second.body.pack.payload.states, first.body.pack.payload.states);
  const rows = await assetRows(second.body.pack.id);
  assert.equal(rows.length, 2);
  for (const asset of second.body.pack.payload.assets) {
    await request(app).get(asset.src).expect(200);
  }

  // Remplacement sur place : les anciens fichiers partent, les nouveaux sont servis.
  const replaced = await importPack(exported.body, {
    mode: 'replace',
    target_pack_id: second.body.pack.id,
  });
  assert.equal(replaced.status, 200);
  assert.equal(fs.readdirSync(path.join(PACKS_DIR, String(second.body.pack.id))).length, 2);
});

test('B15 — image refusée au remplacement : le pack en place reste entier', async () => {
  const kept = await importPack(buildArchive(new Map([['atlas.png', images.png]])));
  assert.equal(kept.status, 201);
  const packId = Number(kept.body.pack.id);
  const before = await assetRows(packId);
  const packsBefore = await queryOne('SELECT COUNT(*) AS n FROM gl_mascot_packs');

  // Signature de PNG, contenu illisible : 422, comme avant le lot.
  const broken = Buffer.concat([images.png.subarray(0, 16), Buffer.alloc(32, 1)]);
  const tooHeavy = Buffer.concat([images.png, Buffer.alloc(maxUploadBytes())]);
  for (const [buffer, status] of [
    [broken, 422],
    [tooHeavy, 413],
  ]) {
    const archive = buildArchive(
      new Map([
        ['atlas.png', images.png],
        ['z.png', buffer],
      ]),
    );
    const replaced = await importPack(archive, { mode: 'replace', target_pack_id: packId });
    assert.equal(replaced.status, status);
    assert.ok(replaced.body.error);
    assert.equal((await importPack(archive)).status, status);
  }
  assert.deepEqual(await assetRows(packId), before);
  assert.ok(fs.existsSync(getAbsolutePath(before[0].asset_path)));
  assert.deepEqual(await queryOne('SELECT COUNT(*) AS n FROM gl_mascot_packs'), packsBefore);
  assert.deepEqual(stagingFolders(), []);
});
