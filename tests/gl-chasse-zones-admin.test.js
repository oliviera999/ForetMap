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

// ---------------------------------------------------------------------
// Audit du 01/12/2026 : C22 (« Revenir au contour du fichier »)
// ---------------------------------------------------------------------

const { importChasseZones } = require('../lib/glTenirImport');
const EXEMPLE_JSON = JSON.parse(
  require('node:fs').readFileSync(path.join(EXEMPLE, 'chasse-zones.json'), 'utf8'),
);
const lireZone = (zoneKey) =>
  queryOne(
    'SELECT polygone_json, geometrie_prete, rang_case, polygone_modifie_at, indice FROM gl_chasse_zones WHERE zone_key = ?',
    [zoneKey],
  );

test('C22 — option `seulement` : recharge le seul contour du fichier et lève la marque', async () => {
  try {
    const dessin = await dessiner('cz-p1-02', CARRE);
    assert.equal(dessin.status, 200);
    // Une autre zone retracée à l'écran ne doit pas bouger.
    await db.execute(
      'UPDATE gl_chasse_zones SET polygone_modifie_at = NOW(), indice = ? WHERE zone_key = ?',
      ['indice local', 'cz-p1-01'],
    );
    const rep = await importChasseZones(db, EXEMPLE_JSON, { seulement: 'cz-p1-02' });
    assert.equal(rep.refuse, false, rep.errors.join(' | '));
    assert.equal(rep.upserted, 1);
    assert.equal(rep.desactives, 0);
    const fichier = EXEMPLE_JSON.zones.find((z) => z.zone_key === 'cz-p1-02');
    const apres = await lireZone('cz-p1-02');
    assert.deepEqual(JSON.parse(apres.polygone_json), fichier.polygone);
    assert.equal(Number(apres.geometrie_prete), 1);
    assert.equal(apres.polygone_modifie_at, null);
    const autre = await lireZone('cz-p1-01');
    assert.ok(autre.polygone_modifie_at, 'la marque d’une autre zone reste');
    assert.equal(autre.indice, 'indice local');

    const absente = await importChasseZones(db, EXEMPLE_JSON, { seulement: 'cz-p1-09' });
    assert.equal(absente.refuse, true);
    assert.equal(absente.upserted, 0);

    const sansContour = {
      zones: EXEMPLE_JSON.zones.map((z) =>
        z.zone_key === 'cz-p1-02' ? { ...z, polygone: undefined, polygone_ref: null } : z,
      ),
    };
    await dessiner('cz-p1-02', CARRE);
    const refus = await importChasseZones(db, sansContour, { seulement: 'cz-p1-02' });
    assert.equal(refus.refuse, true);
    assert.equal(refus.upserted, 0);
    assert.deepEqual(JSON.parse((await lireZone('cz-p1-02')).polygone_json), CARRE);
  } finally {
    await db.execute('UPDATE gl_chasse_zones SET polygone_modifie_at = NULL WHERE zone_key = ?', [
      'cz-p1-01',
    ]);
    await remettreAuFichier();
  }
});

test('C22 — POST /chasse-zones/:zoneKey/revenir-fichier : contour du fichier, marque levée, journal', async () => {
  // La route lit `data/gl/tenir` ; la base de test ne porte que le jeu d'exemple.
  const glTenirSync = require('../lib/glTenirSync');
  const reelle = glTenirSync.reloadChasseZoneFromFile;
  glTenirSync.reloadChasseZoneFromFile = (base, key) => reelle(base, key, { dossier: EXEMPLE });
  const zoneKey = 'cz-p1-02';
  const fichier = EXEMPLE_JSON.zones.find((z) => z.zone_key === zoneKey);
  try {
    const dessin = await dessiner(zoneKey, CARRE);
    assert.equal(dessin.status, 200);
    assert.equal(dessin.body.modifieEcran, true);
    const avant = await lignesAudit('gl_chasse_zone_reset', zoneKey);

    const res = await request(app)
      .post(`/api/gl/admin/chasse-zones/${zoneKey}/revenir-fichier`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.modifieEcran, false);
    assert.equal(res.body.geometriePrete, true);
    assert.deepEqual(res.body.polygone, fichier.polygone);
    const apres = await lireZone(zoneKey);
    assert.equal(apres.polygone_modifie_at, null);
    assert.equal(Number(apres.geometrie_prete), 1);
    assert.deepEqual(JSON.parse(apres.polygone_json), fichier.polygone);
    assert.equal(await lignesAudit('gl_chasse_zone_reset', zoneKey), avant + 1);

    const inconnue = await request(app)
      .post('/api/gl/admin/chasse-zones/cz-p9-99/revenir-fichier')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(inconnue.status, 404);
    const joueur = await request(app)
      .post(`/api/gl/admin/chasse-zones/${zoneKey}/revenir-fichier`)
      .set('Authorization', `Bearer ${playerToken}`);
    assert.equal(joueur.status, 403);
  } finally {
    glTenirSync.reloadChasseZoneFromFile = reelle;
    await remettreAuFichier();
  }
});

test('C22 — revenir-fichier : 409 pour une zone en base absente du fichier', async () => {
  await db.execute(
    `INSERT INTO gl_chasse_zones (zone_key, plateau, feuillet_code, titre_prive, indice, question_code, theme_secours, ordre, actif, updated_at)
     VALUES ('cz-p4-99', 4, 'tenir-ex-p4-1', 'Hors fichier', 'Indice', 'TEX-P4-99', 'eau', 99, 0, NOW())`,
  );
  try {
    const res = await request(app)
      .post('/api/gl/admin/chasse-zones/cz-p4-99/revenir-fichier')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(res.status, 409);
    assert.equal(await lignesAudit('gl_chasse_zone_reset', 'cz-p4-99'), 0);
  } finally {
    await db.execute('DELETE FROM gl_chasse_zones WHERE zone_key = ?', ['cz-p4-99']);
  }
});

// ---------------------------------------------------------------------
// Audit du 02/12/2026 : C27 (« Revenir au contour du fichier » ne reprend que la géométrie)
// ---------------------------------------------------------------------

const os = require('node:os');
const fsC27 = require('node:fs');

/** Dossier temporaire qui porte un `chasse-zones.json` modifié (la route lit un fichier). */
function dossierAvec(json) {
  const dir = fsC27.mkdtempSync(path.join(os.tmpdir(), 'gl-c27-'));
  fsC27.writeFileSync(path.join(dir, 'chasse-zones.json'), JSON.stringify(json));
  return dir;
}

/** Fait lire à la route le dossier `dir` le temps de `fn`. */
async function avecDossier(dir, fn) {
  const glTenirSync = require('../lib/glTenirSync');
  const reelle = glTenirSync.reloadChasseZoneFromFile;
  glTenirSync.reloadChasseZoneFromFile = (base, key) => reelle(base, key, { dossier: dir });
  try {
    return await fn();
  } finally {
    glTenirSync.reloadChasseZoneFromFile = reelle;
  }
}

const revenir = (zoneKey) =>
  request(app)
    .post(`/api/gl/admin/chasse-zones/${zoneKey}/revenir-fichier`)
    .set('Authorization', `Bearer ${adminToken}`);

test('C27 — revenir-fichier : feuillet inactif → 200 ; indice, ordre et `actif` gardés, géométrie et marque reprises', async () => {
  const zoneKey = 'cz-p1-02';
  const fichier = EXEMPLE_JSON.zones.find((z) => z.zone_key === zoneKey);
  try {
    assert.equal((await dessiner(zoneKey, CARRE)).status, 200);
    // Réglages faits en prod (connecteur, écran) qui ne viennent pas du fichier.
    await db.execute(
      'UPDATE gl_chasse_zones SET indice = ?, ordre = ?, actif = 0, polygone_ref = ? WHERE zone_key = ?',
      ['indice corrigé en prod', 7, 'ref-locale', zoneKey],
    );
    await db.execute("UPDATE gl_lore_feuillets SET statut = 'inactif' WHERE feuillet_code = ?", [
      fichier.feuillet_code,
    ]);

    const res = await avecDossier(EXEMPLE, () => revenir(zoneKey));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.modifieEcran, false);
    assert.equal(res.body.geometriePrete, true);
    assert.deepEqual(res.body.polygone, fichier.polygone);

    const apres = await queryOne(
      'SELECT indice, ordre, actif, polygone_ref, polygone_json, centre_x, centre_y, rang_case, geometrie_prete, polygone_modifie_at FROM gl_chasse_zones WHERE zone_key = ?',
      [zoneKey],
    );
    assert.equal(apres.indice, 'indice corrigé en prod', 'indice gardé');
    assert.equal(Number(apres.ordre), 7, 'ordre gardé');
    assert.equal(Number(apres.actif), 0, 'activation gardée');
    assert.equal(apres.polygone_ref, 'ref-locale', 'polygone_ref non écrit');
    assert.deepEqual(JSON.parse(apres.polygone_json), fichier.polygone);
    const cx = fichier.polygone.reduce((a, p) => a + p[0], 0) / fichier.polygone.length;
    assert.ok(Math.abs(Number(apres.centre_x) - cx) < 1e-6, 'centre recalculé');
    assert.ok(Number.isInteger(Number(apres.rang_case)), 'rang recalculé');
    assert.equal(Number(apres.geometrie_prete), 1);
    assert.equal(apres.polygone_modifie_at, null, 'marque levée');
  } finally {
    await db.execute("UPDATE gl_lore_feuillets SET statut = 'actif' WHERE feuillet_code = ?", [
      fichier.feuillet_code,
    ]);
    await remettreAuFichier();
  }
});

test('C27 — revenir-fichier : zone sans contour dans le fichier → 409, message et code propres', async () => {
  const zoneKey = 'cz-p1-02';
  const dir = dossierAvec({
    zones: EXEMPLE_JSON.zones.map((z) =>
      z.zone_key === zoneKey ? { ...z, polygone: null, polygone_ref: null } : z,
    ),
  });
  try {
    assert.equal((await dessiner(zoneKey, CARRE)).status, 200);
    const res = await avecDossier(dir, () => revenir(zoneKey));
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'SANS_CONTOUR');
    assert.match(res.body.error, /aucun contour/i);
    assert.ok(Array.isArray(res.body.details) && res.body.details.length >= 1);
    assert.deepEqual(JSON.parse((await lireZone(zoneKey)).polygone_json), CARRE, 'rien écrit');
  } finally {
    fsC27.rmSync(dir, { recursive: true, force: true });
    await remettreAuFichier();
  }
});

test('C27 — revenir-fichier : contour invalide, plateau différent, zone absente du fichier → codes propres', async () => {
  const zoneKey = 'cz-p1-02';
  const invalide = dossierAvec({
    zones: EXEMPLE_JSON.zones.map((z) =>
      z.zone_key === zoneKey
        ? {
            ...z,
            polygone: [
              [0.1, 0.1],
              [2, 0.2],
            ],
          }
        : z,
    ),
  });
  const plateau = dossierAvec({
    zones: EXEMPLE_JSON.zones.map((z) => (z.zone_key === zoneKey ? { ...z, plateau: 2 } : z)),
  });
  const absente = dossierAvec({
    zones: EXEMPLE_JSON.zones.filter((z) => z.zone_key !== zoneKey),
  });
  try {
    const r1 = await avecDossier(invalide, () => revenir(zoneKey));
    assert.equal(r1.status, 409);
    assert.equal(r1.body.code, 'CONTOUR_INVALIDE');
    assert.match(r1.body.error, /invalide/i);
    const r2 = await avecDossier(plateau, () => revenir(zoneKey));
    assert.equal(r2.status, 409);
    assert.equal(r2.body.code, 'PLATEAU_DIFFERENT');
    assert.match(r2.body.error, /plateau/i);
    const r3 = await avecDossier(absente, () => revenir(zoneKey));
    assert.equal(r3.status, 409);
    assert.equal(r3.body.code, 'ZONE_ABSENTE_FICHIER');
    assert.match(r3.body.error, /fichier/i);
  } finally {
    for (const d of [invalide, plateau, absente]) fsC27.rmSync(d, { recursive: true, force: true });
    await remettreAuFichier();
  }
});

test('C27 — option `seulement` en simulation : rien n’est écrit', async () => {
  const zoneKey = 'cz-p1-02';
  try {
    assert.equal((await dessiner(zoneKey, CARRE)).status, 200);
    const rep = await importChasseZones(db, EXEMPLE_JSON, { seulement: zoneKey, dryRun: true });
    assert.equal(rep.refuse, false, rep.errors.join(' | '));
    assert.deepEqual(rep.errors, []);
    const apres = await lireZone(zoneKey);
    assert.deepEqual(JSON.parse(apres.polygone_json), CARRE);
    assert.ok(apres.polygone_modifie_at, 'marque gardée en simulation');
  } finally {
    await remettreAuFichier();
  }
});

// Audit du 03/12/2026, C33 : `compactReport` jetait `rep.code` ; la route retrouvait le code par
// les motifs de texte, qu'une reformulation du message suffisait à casser. Fichier absent : aucun
// code.
test('C33 — compactReport garde le code du chargeur', () => {
  const { compactReport } = require('../lib/glTenirSync');
  const rep = compactReport({
    fichier: 'chasse-zones',
    refuse: true,
    code: 'SANS_CONTOUR',
    errors: ['x'],
  });
  assert.equal(rep.code, 'SANS_CONTOUR');
  assert.equal('code' in compactReport({ fichier: 'chasse-zones', errors: [] }), false);
});

test('C33 — revenir-fichier : le code vient de report.code, même si le message est reformulé', async () => {
  // Le rapport brut d'un chargeur, compacté comme le fait `reloadChasseZoneFromFile` : le message
  // ne correspond plus à aucun motif de secours, seul `code` peut porter le refus.
  const glTenirSync = require('../lib/glTenirSync');
  const reelle = glTenirSync.reloadChasseZoneFromFile;
  glTenirSync.reloadChasseZoneFromFile = async () =>
    glTenirSync.compactReport({
      fichier: 'chasse-zones',
      count: 1,
      ecartees: 1,
      refuse: true,
      code: 'PLATEAU_DIFFERENT',
      errors: ['Formulation toute neuve, sans aucun motif reconnu'],
    });
  try {
    const res = await revenir('cz-p1-02');
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'PLATEAU_DIFFERENT');
    assert.match(res.body.error, /plateau/i);
    assert.deepEqual(res.body.details, ['Formulation toute neuve, sans aucun motif reconnu']);
  } finally {
    glTenirSync.reloadChasseZoneFromFile = reelle;
  }
});

test('C33 — revenir-fichier : chasse-zones.json absent → 409 FICHIER_ABSENT et message propre', async () => {
  const vide = fsC27.mkdtempSync(path.join(os.tmpdir(), 'gl-c33-'));
  try {
    const res = await avecDossier(vide, () => revenir('cz-p1-02'));
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'FICHIER_ABSENT');
    assert.match(res.body.error, /fichier/i);
    assert.doesNotMatch(res.body.error, /introuvable ou invalide/);
  } finally {
    fsC27.rmSync(vide, { recursive: true, force: true });
  }
});
