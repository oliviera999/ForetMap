'use strict';

// Audit G&L du 03/12/2026, lot C — C29 (chemin d'un chapitre modifié pendant une partie).
//
// 1. Recalcul (décision du prof : option B) : `gl_chasse_zones.rang_case` (index, dans l'ordre
//    du chemin, de la case la plus proche du centre de la zone) est recalculé dans la même
//    transaction à chaque création, suppression, changement d'ordre ou de position d'un repère.
// 2. Avertissement élargi : quand une partie `live` ou `paused` utilise le chapitre, un
//    changement de structure (camp ajouté ou supprimé, ordre changé, case insérée ou supprimée
//    au milieu — choix du prof du 02/12, point 2) demande confirmation : 409 `CHEMIN_EN_JEU`,
//    rien n'est écrit, puis `?confirm=1`. Une position seule : recalcul, sans confirmation.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');
const {
  rangsCases,
  changementCreation,
  changementSuppression,
  changementOrdre,
} = require('../lib/glRangCase');

const stamp = Date.now();
let seq = 0;
let adminId = null;
let classId = null;
let token = null;

// Cinq cases alignées, une zone au droit de chacune.
const XS = [10, 30, 50, 70, 90];

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({
    email: `mj.c29.${stamp}@ecole.local`,
    displayName: 'MJ C29',
  });
  adminId = Number(admin.id);
  const cls = await createGlClass({ name: `Classe C29 ${stamp}`, adminId });
  classId = Number(cls.id);
  ({ adminToken: token } = await signTokens({
    adminId,
    adminPermissions: ['gl.read', 'gl.content.manage', 'gl.game.manage', 'gl.team.manage'],
  }));
});

/**
 * Chapitre de 5 cases (order_index 0, 10, 20, 30, 40), une zone par case (rang 0 à 4), et, si
 * demandé, une partie qui utilise le chapitre.
 */
async function makeChapter({ gameStatus = null } = {}) {
  seq += 1;
  const slug = `chap-c29-${stamp}-${seq}`;
  const res = await request(app)
    .post('/api/gl/chapters/admin')
    .set('Authorization', `Bearer ${token}`)
    .send({ slug, title: `Chapitre C29 ${seq}` })
    .expect(201);
  const chapterId = Number(res.body.id ?? res.body.chapter?.id);
  const markers = [];
  for (let i = 0; i < XS.length; i += 1) {
    const { insertId } = await execute(
      `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, order_index, created_at)
       VALUES (?, ?, 50, 'question', ?, ?, NOW())`,
      [chapterId, XS[i], `Case ${i} ${seq}`, i * 10],
    );
    markers.push(Number(insertId));
  }
  const zones = [];
  for (let i = 0; i < XS.length; i += 1) {
    const zoneKey = `c29-${stamp % 1e9}-${seq}-${i}`;
    const { insertId } = await execute(
      `INSERT INTO gl_chasse_zones (chapter_id, zone_key, plateau, feuillet_code, polygone_json,
              centre_x, centre_y, rang_case, geometrie_prete, ordre, actif)
       VALUES (?, ?, 1, 'F-C29', ?, ?, 0.5, ?, 1, ?, 1)`,
      [
        chapterId,
        zoneKey,
        JSON.stringify([
          [XS[i] / 100 - 0.02, 0.48],
          [XS[i] / 100 + 0.02, 0.48],
          [XS[i] / 100, 0.52],
        ]),
        XS[i] / 100,
        i,
        i + 1,
      ],
    );
    zones.push(Number(insertId));
  }
  let game = null;
  if (gameStatus) {
    const seed = await createGlGameWithTeams({
      classId,
      chapterId,
      createdBy: adminId,
      status: gameStatus,
      name: `Partie C29 ${stamp} ${seq}`,
      teams: [{ name: 'Gnomes A', type: 'gnome' }],
    });
    game = seed.game;
  }
  return { chapterId, slug, markers, zones, game };
}

async function rangs(zones) {
  const rows = await queryAll(
    `SELECT id, rang_case FROM gl_chasse_zones WHERE id IN (${zones.map(() => '?').join(',')}) ORDER BY id`,
    zones,
  );
  return rows.map((r) => (r.rang_case == null ? null : Number(r.rang_case)));
}

async function countMarkers(chapterId) {
  const row = await queryOne('SELECT COUNT(*) AS n FROM gl_chapter_markers WHERE chapter_id = ?', [
    chapterId,
  ]);
  return Number(row.n);
}

function readPayload(raw) {
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

function auditRows(action, targetId) {
  return queryAll(
    'SELECT action, target_id, payload_json FROM audit_log WHERE action = ? AND target_id = ? ORDER BY id',
    [action, String(targetId)],
  );
}

// ---------------------------------------------------------------------------------------
// Fonctions pures
// ---------------------------------------------------------------------------------------

test('C29 (pur) : rangsCases suit l’ordre du chemin, chapitre sans repère → aucun rang', () => {
  const markers = [
    { id: 1, x_pct: 10, y_pct: 50, order_index: 20 },
    { id: 2, x_pct: 90, y_pct: 50, order_index: 10 },
  ];
  const zones = [
    { id: 7, centre_x: 0.1, centre_y: 0.5 },
    { id: 8, centre_x: 0.9, centre_y: 0.5 },
    { id: 9, centre_x: null, centre_y: null },
  ];
  assert.deepStrictEqual(rangsCases(markers, zones), [
    { id: 7, rang: 1 },
    { id: 8, rang: 0 },
  ]);
  assert.deepStrictEqual(rangsCases([], zones), []);
});

test('C29 (pur) : reconnaissance du changement de structure', () => {
  const m = [
    { id: 1, order_index: 0 },
    { id: 2, order_index: 10 },
    { id: 3, order_index: 20 },
  ];
  assert.strictEqual(changementCreation([], 0), null);
  assert.strictEqual(changementCreation(m, 20), 'camp_ajoute', 'à égalité, l’id le plus grand');
  assert.strictEqual(changementCreation(m, 99), 'camp_ajoute');
  assert.strictEqual(changementCreation(m, 5), 'insertion');
  assert.strictEqual(changementCreation(m, 0), 'insertion', 'défaut 0 : après le départ');
  assert.strictEqual(changementSuppression(m, 3), 'camp_supprime');
  assert.strictEqual(changementSuppression(m, 2), 'suppression');
  assert.strictEqual(changementSuppression(m, 1), 'suppression');
  assert.strictEqual(changementOrdre(m, 2, 10), null, 'même valeur');
  assert.strictEqual(changementOrdre(m, 2, 15), null, 'valeur changée, même suite');
  assert.strictEqual(changementOrdre(m, 2, 25), 'ordre');
  assert.strictEqual(changementOrdre(m, 3, 5), 'ordre');
});

// ---------------------------------------------------------------------------------------
// Recalcul (sans partie en jeu)
// ---------------------------------------------------------------------------------------

test('C29 : POST d’une case au milieu → rangs des zones suivantes recalculés', async () => {
  const c = await makeChapter();
  await request(app)
    .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
    .set('Authorization', `Bearer ${token}`)
    .send({ label: 'Insérée', xPct: 20, yPct: 90, orderIndex: 5 })
    .expect(201);
  assert.deepStrictEqual(await rangs(c.zones), [0, 2, 3, 4, 5]);
});

test('C29 : PUT d’orderIndex → rangs recalculés', async () => {
  const c = await makeChapter();
  await request(app)
    .put(`/api/gl/chapters/admin/markers/${c.markers[1]}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ orderIndex: 25 })
    .expect(200);
  assert.deepStrictEqual(await rangs(c.zones), [0, 2, 1, 3, 4]);
});

test('C29 : PUT de position → rangs recalculés', async () => {
  const c = await makeChapter();
  await request(app)
    .put(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ xPct: 95, yPct: 50 })
    .expect(200);
  // La zone 0 (x = 0,10) est désormais au plus près de la case 1 ; la zone 4 reste sur la 4.
  assert.deepStrictEqual(await rangs(c.zones), [1, 1, 2, 3, 4]);
});

test('C29 : PUT sans position ni ordre → rangs inchangés', async () => {
  const c = await makeChapter();
  await execute('UPDATE gl_chasse_zones SET rang_case = 3 WHERE id = ?', [c.zones[0]]);
  await request(app)
    .put(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ label: 'Renommée' })
    .expect(200);
  assert.deepStrictEqual(await rangs(c.zones), [3, 1, 2, 3, 4]);
});

test('C29 : DELETE de la première case → zones 1 à 4 remontent d’un rang', async () => {
  const c = await makeChapter();
  await request(app)
    .delete(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.deepStrictEqual(await rangs(c.zones), [0, 0, 1, 2, 3]);
});

test('C29 : zone dessinée à la main → rang recalculé, tracé et date de dessin intacts', async () => {
  const c = await makeChapter();
  await execute(
    "UPDATE gl_chasse_zones SET polygone_modifie_at = '2026-11-30 10:00:00' WHERE id = ?",
    [c.zones[2]],
  );
  const before = await queryOne(
    'SELECT polygone_json, centre_x, polygone_modifie_at FROM gl_chasse_zones WHERE id = ?',
    [c.zones[2]],
  );
  await request(app)
    .delete(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  const after = await queryOne(
    'SELECT polygone_json, centre_x, polygone_modifie_at, rang_case FROM gl_chasse_zones WHERE id = ?',
    [c.zones[2]],
  );
  assert.strictEqual(Number(after.rang_case), 1);
  assert.strictEqual(after.polygone_json, before.polygone_json);
  assert.strictEqual(Number(after.centre_x), Number(before.centre_x));
  assert.strictEqual(
    new Date(after.polygone_modifie_at).getTime(),
    new Date(before.polygone_modifie_at).getTime(),
  );
});

test('C29 : chapitre vidé de ses repères → rangs inchangés', async () => {
  const c = await makeChapter();
  for (const id of c.markers) {
    await request(app)
      .delete(`/api/gl/chapters/admin/markers/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  }
  // Après la 4ᵉ suppression il reste la case 4 (rang 0 partout) ; la 5ᵉ ne touche plus rien.
  assert.deepStrictEqual(await rangs(c.zones), [0, 0, 0, 0, 0]);
});

// ---------------------------------------------------------------------------------------
// Avertissement : partie en jeu
// ---------------------------------------------------------------------------------------

for (const gameStatus of ['live', 'paused']) {
  test(`C29 : POST d’une case après le camp, partie ${gameStatus} → 409 camp_ajoute, puis confirmation`, async () => {
    const c = await makeChapter({ gameStatus });
    const res = await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Après le camp', xPct: 95, yPct: 50, orderIndex: 50 })
      .expect(409);
    assert.strictEqual(res.body.code, 'CHEMIN_EN_JEU');
    assert.strictEqual(res.body.changement, 'camp_ajoute');
    assert.ok(res.body.error);
    assert.deepStrictEqual(res.body.parties, [
      { gameId: Number(c.game.id), gameName: c.game.name, gameStatus },
    ]);
    assert.strictEqual(await countMarkers(c.chapterId), 5, 'rien n’est écrit');
    assert.deepStrictEqual(await rangs(c.zones), [0, 1, 2, 3, 4]);

    const ok = await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers?confirm=1`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Après le camp', xPct: 95, yPct: 50, orderIndex: 50 })
      .expect(201);
    assert.strictEqual(await countMarkers(c.chapterId), 6);
    const rows = await auditRows('gl_chapter_marker_structure', ok.body.id);
    assert.strictEqual(rows.length, 1);
    assert.deepStrictEqual(readPayload(rows[0].payload_json), {
      chapterId: c.chapterId,
      markerId: Number(ok.body.id),
      changement: 'camp_ajoute',
      confirme: true,
      parties: [{ gameId: Number(c.game.id), gameStatus }],
    });
  });

  test(`C29 : POST d’une case au milieu, partie ${gameStatus} → 409 insertion`, async () => {
    const c = await makeChapter({ gameStatus });
    const res = await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Au milieu', xPct: 20, yPct: 50, orderIndex: 5 })
      .expect(409);
    assert.strictEqual(res.body.code, 'CHEMIN_EN_JEU');
    assert.strictEqual(res.body.changement, 'insertion');
    assert.strictEqual(await countMarkers(c.chapterId), 5);
  });

  test(`C29 : PUT qui change l’ordre, partie ${gameStatus} → 409 ordre ; même ordre → 200`, async () => {
    const c = await makeChapter({ gameStatus });
    const res = await request(app)
      .put(`/api/gl/chapters/admin/markers/${c.markers[1]}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderIndex: 25, label: 'Déplacée' })
      .expect(409);
    assert.strictEqual(res.body.code, 'CHEMIN_EN_JEU');
    assert.strictEqual(res.body.changement, 'ordre');
    const still = await queryOne('SELECT label, order_index FROM gl_chapter_markers WHERE id = ?', [
      c.markers[1],
    ]);
    assert.strictEqual(Number(still.order_index), 10, 'rien n’est écrit');
    assert.notStrictEqual(still.label, 'Déplacée');

    // Le studio renvoie `orderIndex` à chaque enregistrement : la même valeur ne demande rien.
    await request(app)
      .put(`/api/gl/chapters/admin/markers/${c.markers[1]}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderIndex: 10, label: 'Renommée' })
      .expect(200);
    assert.strictEqual((await auditRows('gl_chapter_marker_structure', c.markers[1])).length, 0);

    await request(app)
      .put(`/api/gl/chapters/admin/markers/${c.markers[1]}?confirm=1`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderIndex: 25 })
      .expect(200);
    assert.deepStrictEqual(await rangs(c.zones), [0, 2, 1, 3, 4]);
    const rows = await auditRows('gl_chapter_marker_structure', c.markers[1]);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(readPayload(rows[0].payload_json).changement, 'ordre');
  });

  test(`C29 : PUT de position seule, partie ${gameStatus} → 200 sans confirmation, recalcul`, async () => {
    const c = await makeChapter({ gameStatus });
    await request(app)
      .put(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ xPct: 95, yPct: 50 })
      .expect(200);
    assert.deepStrictEqual(await rangs(c.zones), [1, 1, 2, 3, 4]);
  });

  test(`C29 : DELETE de la dernière case, partie ${gameStatus} → 409 camp_supprime, puis confirmation`, async () => {
    const c = await makeChapter({ gameStatus });
    const last = c.markers[4];
    const res = await request(app)
      .delete(`/api/gl/chapters/admin/markers/${last}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);
    assert.strictEqual(res.body.code, 'CHEMIN_EN_JEU');
    assert.strictEqual(res.body.changement, 'camp_supprime');
    assert.strictEqual(res.body.parties.length, 1);
    assert.strictEqual(await countMarkers(c.chapterId), 5);
    assert.strictEqual((await auditRows('gl_chapter_marker_delete', last)).length, 0);

    await request(app)
      .delete(`/api/gl/chapters/admin/markers/${last}?confirm=1`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    assert.strictEqual(await countMarkers(c.chapterId), 4);
    assert.deepStrictEqual(await rangs(c.zones), [0, 1, 2, 3, 3]);
    const rows = await auditRows('gl_chapter_marker_delete', last);
    assert.strictEqual(rows.length, 1);
    const payload = readPayload(rows[0].payload_json);
    assert.strictEqual(payload.confirme, true);
    assert.strictEqual(payload.changement, 'camp_supprime');
    assert.deepStrictEqual(payload.parties, [{ gameId: Number(c.game.id), gameStatus }]);
  });

  test(`C29 : DELETE d’une case au milieu, partie ${gameStatus} → 409 suppression`, async () => {
    const c = await makeChapter({ gameStatus });
    const res = await request(app)
      .delete(`/api/gl/chapters/admin/markers/${c.markers[2]}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);
    assert.strictEqual(res.body.code, 'CHEMIN_EN_JEU');
    assert.strictEqual(res.body.changement, 'suppression');
    assert.strictEqual(await countMarkers(c.chapterId), 5);
  });

  test(`C29 : duplication (POST de la copie), partie ${gameStatus} → 409`, async () => {
    const c = await makeChapter({ gameStatus });
    // Copie du camp : même order_index que la source, id plus grand → nouvelle dernière case.
    const dupCamp = await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Case 4 (copie)', xPct: 92, yPct: 52, orderIndex: 40 })
      .expect(409);
    assert.strictEqual(dupCamp.body.changement, 'camp_ajoute');
    const dupMilieu = await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Case 1 (copie)', xPct: 32, yPct: 52, orderIndex: 10 })
      .expect(409);
    assert.strictEqual(dupMilieu.body.changement, 'insertion');
    assert.strictEqual(await countMarkers(c.chapterId), 5);
  });
}

for (const gameStatus of ['draft', 'ended']) {
  test(`C29 : partie ${gameStatus} → aucun 409, recalcul seul`, async () => {
    const c = await makeChapter({ gameStatus });
    await request(app)
      .post(`/api/gl/chapters/admin/${c.chapterId}/markers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Après le camp', xPct: 95, yPct: 50, orderIndex: 50 })
      .expect(201);
    await request(app)
      .put(`/api/gl/chapters/admin/markers/${c.markers[1]}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderIndex: 25 })
      .expect(200);
    await request(app)
      .delete(`/api/gl/chapters/admin/markers/${c.markers[0]}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    // Chemin : 2, 1, 3, 4, nouvelle (x = 95).
    assert.deepStrictEqual(await rangs(c.zones), [1, 1, 0, 2, 3]);
  });
}
