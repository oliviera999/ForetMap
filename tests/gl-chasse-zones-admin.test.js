'use strict';

require('./helpers/setup');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, queryOne } = db;
const { runImports } = require('../scripts/gl-import-tenir');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
let adminToken = '';
let playerToken = '';

before(async () => {
  await initSchema();
  const ctx = await createTenirGame({ stamp: Date.now() });
  adminToken = ctx.adminToken;
  playerToken = ctx.players[0].token;
  const reports = await runImports(db, { fichier: 'chasse-zones', dossier: EXEMPLE });
  assert.deepEqual(reports[0].errors, []);
});

test('GET /api/gl/admin/chasse-zones?plateau=1 sert les zones avec leur géométrie au prof seul', async () => {
  const res = await request(app)
    .get('/api/gl/admin/chasse-zones?plateau=1')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.items.length >= 2);
  const zone = res.body.items.find((z) => z.zoneKey === 'cz-p1-01');
  assert.ok(Array.isArray(zone.polygone));
  assert.equal(zone.geometriePrete, true);
  assert.ok(zone.titrePrive);
  const forbidden = await request(app)
    .get('/api/gl/admin/chasse-zones?plateau=1')
    .set('Authorization', `Bearer ${playerToken}`);
  assert.equal(forbidden.status, 403);
});

test('PUT /chasse-zones/:zoneKey/polygone valide, calcule centroïde et rang, pose geometrie_prete', async () => {
  const bad = await request(app)
    .put('/api/gl/admin/chasse-zones/cz-p1-02/polygone')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      polygone: [
        [0.1, 0.1],
        [0.2, 0.2],
      ],
    });
  assert.equal(bad.status, 400);

  const cleared = await request(app)
    .put('/api/gl/admin/chasse-zones/cz-p1-02/polygone')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ polygone: null });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.geometriePrete, false);
  assert.equal(cleared.body.rangCase, null);

  const drawn = await request(app)
    .put('/api/gl/admin/chasse-zones/cz-p1-02/polygone')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      polygone: [
        [0.8, 0.2],
        [0.95, 0.2],
        [0.95, 0.4],
        [0.8, 0.4],
      ],
    });
  assert.equal(drawn.status, 200, JSON.stringify(drawn.body));
  assert.equal(drawn.body.geometriePrete, true);
  assert.ok(Math.abs(drawn.body.centre.x - 0.875) < 1e-6);
  assert.ok(Number.isInteger(drawn.body.rangCase));
  const row = await queryOne(
    'SELECT geometrie_prete, rang_case FROM gl_chasse_zones WHERE zone_key = ?',
    ['cz-p1-02'],
  );
  assert.equal(Number(row.geometrie_prete), 1);
  assert.equal(Number(row.rang_case), drawn.body.rangCase);

  const unknown = await request(app)
    .put('/api/gl/admin/chasse-zones/cz-p9-99/polygone')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      polygone: [
        [0.1, 0.1],
        [0.2, 0.1],
        [0.2, 0.2],
      ],
    });
  assert.equal(unknown.status, 404);
});

// ---------------------------------------------------------------------
// Audit du 30/11/2026 : C18 (le dessin à l'écran l'emporte sur le fichier), C19 (journal)
// ---------------------------------------------------------------------

const CARRE = [
  [0.6, 0.6],
  [0.7, 0.6],
  [0.7, 0.7],
  [0.6, 0.7],
];
const lignesAudit = async (action, zoneKey) =>
  Number(
    (
      await queryOne(
        'SELECT COUNT(*) AS n FROM audit_log WHERE action = ? AND target_type = ? AND target_id = ?',
        [action, 'gl_chasse_zone', zoneKey],
      )
    ).n,
  );
const dessiner = (zoneKey, polygone) =>
  request(app)
    .put(`/api/gl/admin/chasse-zones/${zoneKey}/polygone`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ polygone });
const remettreAuFichier = async () => {
  await db.execute('UPDATE gl_chasse_zones SET polygone_modifie_at = NULL WHERE zone_key = ?', [
    'cz-p1-02',
  ]);
  await db.execute(
    'UPDATE gl_chasse_zones SET polygone_json = NULL, geometrie_prete = 0 WHERE zone_key = ?',
    ['cz-p1-02'],
  );
  await runImports(db, { fichier: 'chasse-zones', dossier: EXEMPLE });
};

test('C19 — un dessin de zone écrit une ligne au journal d’audit', async () => {
  const avant = await lignesAudit('gl_chasse_zone_polygone', 'cz-p1-02');
  const res = await dessiner('cz-p1-02', CARRE);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await lignesAudit('gl_chasse_zone_polygone', 'cz-p1-02'), avant + 1);
  await remettreAuFichier();
});

test('C18 — dessin puis import : le polygone dessiné est conservé, avec un avertissement', async () => {
  try {
    const res = await dessiner('cz-p1-02', CARRE);
    assert.equal(res.status, 200);
    const dessine = await queryOne(
      'SELECT polygone_json, centre_x, centre_y, rang_case, geometrie_prete, polygone_modifie_at FROM gl_chasse_zones WHERE zone_key = ?',
      ['cz-p1-02'],
    );
    assert.ok(dessine.polygone_modifie_at, 'dessin marqué « modifié à l’écran »');
    const [rep] = await runImports(db, { fichier: 'chasse-zones', dossier: EXEMPLE });
    assert.deepEqual(rep.errors, []);
    assert.ok(
      rep.warnings.some((w) => /cz-p1-02.*polygone dessiné à l'écran conservé/.test(w)),
      rep.warnings.join(' | '),
    );
    const apres = await queryOne(
      'SELECT polygone_json, centre_x, centre_y, rang_case, geometrie_prete FROM gl_chasse_zones WHERE zone_key = ?',
      ['cz-p1-02'],
    );
    assert.deepEqual(JSON.parse(apres.polygone_json), CARRE);
    assert.equal(Number(apres.centre_x), Number(dessine.centre_x));
    assert.equal(Number(apres.centre_y), Number(dessine.centre_y));
    assert.equal(apres.rang_case, dessine.rang_case);
    assert.equal(Number(apres.geometrie_prete), 1);
  } finally {
    await remettreAuFichier();
  }
});

test('C18 — effacement puis import : la zone reste vide, et l’effacement est journalisé', async () => {
  try {
    const avant = await lignesAudit('gl_chasse_zone_polygone_efface', 'cz-p1-02');
    const res = await dessiner('cz-p1-02', null);
    assert.equal(res.status, 200);
    assert.equal(res.body.geometriePrete, false);
    assert.equal(await lignesAudit('gl_chasse_zone_polygone_efface', 'cz-p1-02'), avant + 1);
    const [rep] = await runImports(db, { fichier: 'chasse-zones', dossier: EXEMPLE });
    assert.deepEqual(rep.errors, []);
    const apres = await queryOne(
      'SELECT polygone_json, centre_x, rang_case, geometrie_prete FROM gl_chasse_zones WHERE zone_key = ?',
      ['cz-p1-02'],
    );
    assert.equal(apres.polygone_json, null, 'le fichier ne redessine pas une zone effacée');
    assert.equal(apres.centre_x, null);
    assert.equal(apres.rang_case, null);
    assert.equal(Number(apres.geometrie_prete), 0);
    // Une zone jamais touchée à l'écran suit toujours le fichier.
    const autre = await queryOne(
      'SELECT polygone_json, geometrie_prete FROM gl_chasse_zones WHERE zone_key = ?',
      ['cz-p1-01'],
    );
    assert.ok(autre.polygone_json);
    assert.equal(Number(autre.geometrie_prete), 1);
  } finally {
    await remettreAuFichier();
  }
});
