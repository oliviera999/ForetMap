'use strict';

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { initSchema, execute, queryOne } = require('../database');
const { app } = require('../server');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');

const stamp = Date.now();
let plantFromId = 0;
let plantToId = 0;
let interactionId = 0;
let glossaryCode = '';

test.before(async () => {
  await initSchema();

  const fromRes = await execute('INSERT INTO plants (name, emoji) VALUES (?, ?)', [
    `FW From ${stamp}`,
    '🌿',
  ]);
  const toRes = await execute('INSERT INTO plants (name, emoji) VALUES (?, ?)', [
    `FW To ${stamp}`,
    '🐝',
  ]);
  plantFromId = fromRes.insertId;
  plantToId = toRes.insertId;

  const interRes = await execute(
    `INSERT INTO species_interactions (from_plant_id, to_plant_id, interaction_type, description)
     VALUES (?, ?, 'pollinisation', ?)`,
    [plantFromId, plantToId, 'Test pollinisation'],
  );
  interactionId = interRes.insertId;

  glossaryCode = `FW${String(stamp).slice(-4)}`;
  await execute(
    `INSERT INTO glossary_terms (
      glossary_code, terme, variantes, categorie, niveau, definition_courte, statut, created_at, updated_at
    ) VALUES (?, 'Pollinisation test', '', 'ecologie', 'base', 'Transport du pollen', 'actif', NOW(), NOW())`,
    [glossaryCode],
  );
  await execute(
    'INSERT INTO glossary_term_interactions (glossary_code, interaction_id) VALUES (?, ?)',
    [glossaryCode, interactionId],
  );
});

test('GET /api/food-web — liste publique', async () => {
  const res = await request(app).get('/api/food-web').expect(200);
  assert.ok(Array.isArray(res.body.items));
  assert.ok(res.body.items.some((row) => Number(row.id) === interactionId));
  const row = res.body.items.find((item) => Number(item.id) === interactionId);
  assert.strictEqual(row.interaction_type, 'pollinisation');
  assert.strictEqual(Number(row.from_id), plantFromId);
  assert.strictEqual(Number(row.to_id), plantToId);
});

/** Photos des nœuds (transfert T3) : la photo de la fiche, en vignette, avec son crédit. */
test('GET /api/food-web — vignette et crédit de chaque espèce, sinon null', async () => {
  const original = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Abeille.jpg';
  const poser = (kind, url, confirmed, ordre) =>
    execute(
      `INSERT INTO plant_photos (plant_id, kind, url, credit, licence, sort_order, confirmed)
       VALUES (?, ?, ?, 'Une photographe', 'CC BY 4.0', ?, ?)`,
      [plantToId, kind, url, ordre, confirmed],
    );
  const ligne = async () => {
    const res = await request(app).get('/api/food-web').expect(200);
    return res.body.items.find((item) => Number(item.id) === interactionId);
  };
  const sans = await ligne();
  for (const champ of ['from_photo', 'from_photo_credit', 'to_photo', 'to_photo_credit']) {
    assert.strictEqual(sans[champ], null, champ);
  }

  await poser('photo_species', original, 1, 0);
  // Colonnes miroir, comme à l'enregistrement d'une fiche.
  await execute('UPDATE plants SET photo_species = ? WHERE id = ?', [original, plantToId]);
  const avec = await ligne();
  assert.strictEqual(
    avec.to_photo,
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Abeille.jpg/120px-Abeille.jpg',
  );
  assert.strictEqual(avec.to_photo_credit, 'Une photographe · CC BY 4.0');
  assert.strictEqual(avec.from_photo, null);

  // Une photo proposée, pas encore validée, ne se montre pas sur le graphe.
  await execute('UPDATE plant_photos SET confirmed = 0 WHERE plant_id = ?', [plantToId]);
  assert.strictEqual((await ligne()).to_photo, null);
});

test('GET /api/food-web?zoneId= — zone inconnue 404', async () => {
  await request(app).get('/api/food-web?zoneId=zone-inexistante').expect(404);
});

// Audit du 25/09/2026 — la vue `v_zone_inventory` manquait sur une base restaurée : seul le cas
// 404 était couvert, la route répondait 500 pour toute zone existante (migration 292).
test('GET /api/food-web?zoneId= — zone existante 200 (vue v_zone_inventory présente)', async () => {
  const zone = await queryOne('SELECT id FROM zones ORDER BY id LIMIT 1');
  assert.ok(zone, 'le seed doit contenir au moins une zone');
  const res = await request(app)
    .get(`/api/food-web?zoneId=${encodeURIComponent(zone.id)}`)
    .expect(200);
  assert.strictEqual(res.body.zoneId, zone.id);
  assert.ok(Array.isArray(res.body.items));
});

test('GET /api/food-web/interactions/:id/glossary — termes liés', async () => {
  const res = await request(app)
    .get(`/api/food-web/interactions/${interactionId}/glossary`)
    .expect(200);
  assert.strictEqual(res.body.interactionId, interactionId);
  assert.ok(Array.isArray(res.body.terms));
  assert.ok(res.body.terms.some((t) => t.glossary_code === glossaryCode));
});

test('GET /api/food-web/interactions/:id/glossary — interaction inconnue 404', async () => {
  await request(app).get('/api/food-web/interactions/999999999/glossary').expect(404);
});

test('GET /api/food-web?mapId= — carte inconnue 404', async () => {
  await request(app).get('/api/food-web?mapId=carte-inexistante').expect(404);
});

test('GET /api/food-web?mapId= — filtre par carte', async () => {
  const mapId = `fw-map-${stamp}`;
  const zoneId = `fw-map-zone-${stamp}`;
  await execute(
    `INSERT INTO maps (id, label, sort_order, is_active) VALUES (?, ?, 999, 1)
     ON DUPLICATE KEY UPDATE label = VALUES(label)`,
    [mapId, `Carte FW ${stamp}`],
  );
  await execute(
    `INSERT INTO zones (id, map_id, name, x, y, width, height, current_plant, stage, special, shape, points, color)
     VALUES (?, ?, ?, 0, 0, 0, 0, '', 'empty', 0, 'rect', ?, '#86efac80')`,
    [
      zoneId,
      mapId,
      `Zone carte FW ${stamp}`,
      JSON.stringify([
        { xp: 10, yp: 10 },
        { xp: 20, yp: 10 },
        { xp: 15, yp: 20 },
      ]),
    ],
  );
  await execute('INSERT INTO zone_species (zone_id, plant_id) VALUES (?, ?), (?, ?)', [
    zoneId,
    plantFromId,
    zoneId,
    plantToId,
  ]);

  const res = await request(app)
    .get(`/api/food-web?mapId=${encodeURIComponent(mapId)}`)
    .expect(200);
  assert.strictEqual(res.body.mapId, mapId);
  assert.ok(Array.isArray(res.body.items));
  assert.ok(res.body.items.some((row) => Number(row.id) === interactionId));
});

test('GET /api/food-web?mapId= — inventaire via map_species (sans zone)', async () => {
  const mapId = `fw-map-direct-${stamp}`;
  await execute(
    `INSERT INTO maps (id, label, sort_order, is_active) VALUES (?, ?, 999, 1)
     ON DUPLICATE KEY UPDATE label = VALUES(label)`,
    [mapId, `Carte FW direct ${stamp}`],
  );
  await execute('INSERT INTO map_species (map_id, plant_id) VALUES (?, ?), (?, ?)', [
    mapId,
    plantFromId,
    mapId,
    plantToId,
  ]);

  const res = await request(app)
    .get(`/api/food-web?mapId=${encodeURIComponent(mapId)}`)
    .expect(200);
  assert.strictEqual(res.body.mapId, mapId);
  assert.ok(res.body.items.some((row) => Number(row.id) === interactionId));
});

test('GET /api/food-web?zoneId= — la relation sortante est gardée et marquée', async () => {
  // Une seule des deux espèces est dans la zone. Exiger les deux extrémités
  // faisait disparaître la relation : une espèce mangée par un prédateur de la
  // zone voisine n'apparaissait nulle part.
  const zoneId = `fw-partial-${stamp}`;
  await execute(
    `INSERT INTO zones (id, map_id, name, x, y, width, height, current_plant, stage, special, shape, points, color)
     VALUES (?, 'foret', ?, 0, 0, 0, 0, '', 'empty', 0, 'rect', ?, '#86efac80')`,
    [
      zoneId,
      `Zone partielle FW ${stamp}`,
      JSON.stringify([
        { xp: 30, yp: 30 },
        { xp: 40, yp: 30 },
        { xp: 35, yp: 40 },
      ]),
    ],
  );
  await execute('INSERT INTO zone_species (zone_id, plant_id) VALUES (?, ?)', [
    zoneId,
    plantFromId,
  ]);

  const res = await request(app)
    .get(`/api/food-web?zoneId=${encodeURIComponent(zoneId)}`)
    .expect(200);
  const row = res.body.items.find((item) => Number(item.id) === interactionId);
  assert.ok(row, 'la relation franchissant la limite de zone doit être retournée');
  assert.strictEqual(Number(row.from_in_scope), 1);
  assert.strictEqual(Number(row.to_in_scope), 0, 'la cible hors zone doit être signalée');
});

test('GET /api/food-web?zoneId= — filtre par zone avec junction', async () => {
  const zoneId = `fw-zone-${stamp}`;
  await execute(
    `INSERT INTO zones (id, map_id, name, x, y, width, height, current_plant, stage, special, shape, points, color)
     VALUES (?, 'foret', ?, 0, 0, 0, 0, '', 'empty', 0, 'rect', ?, '#86efac80')`,
    [
      zoneId,
      `Zone FW ${stamp}`,
      JSON.stringify([
        { xp: 10, yp: 10 },
        { xp: 20, yp: 10 },
        { xp: 15, yp: 20 },
      ]),
    ],
  );
  await execute('INSERT INTO zone_species (zone_id, plant_id) VALUES (?, ?), (?, ?)', [
    zoneId,
    plantFromId,
    zoneId,
    plantToId,
  ]);

  const res = await request(app)
    .get(`/api/food-web?zoneId=${encodeURIComponent(zoneId)}`)
    .expect(200);
  assert.strictEqual(res.body.zoneId, zoneId);
  assert.ok(Array.isArray(res.body.items));
  assert.ok(res.body.items.some((row) => Number(row.id) === interactionId));

  const zone = await queryOne('SELECT id FROM zones WHERE id = ?', [zoneId]);
  assert.ok(zone);
});

test('GET /api/food-web/interaction-types — catalogue public', async () => {
  const res = await request(app).get('/api/food-web/interaction-types').expect(200);
  assert.ok(Array.isArray(res.body.types));
  assert.ok(res.body.types.includes('pollinisation'));
  assert.ok(res.body.types.includes('symbiose'));
  // Migration 272 : les cinq types ajoutés et les listes de qualité du lien.
  assert.ok(res.body.types.includes('mutualisme'));
  assert.ok(res.body.types.includes('mycophagie'));
  assert.deepStrictEqual(res.body.evidenceLevels, ['bibliographie', 'observe_site', 'hypothese']);
  assert.deepStrictEqual(res.body.pollinationEfficacies, [
    'efficace',
    'accessoire',
    'visiteur',
    'voleur_nectar',
  ]);
});

test('GET /api/food-web — la qualité du lien remonte par la vue', async () => {
  const res = await request(app).get('/api/food-web').expect(200);
  const row = res.body.items.find((item) => Number(item.id) === interactionId);
  assert.ok(row);
  // NOT NULL DEFAULT : une relation antérieure à la migration est « documentée ».
  assert.strictEqual(row.evidence_level, 'bibliographie');
  assert.strictEqual(row.pollination_efficacy, null);
  assert.strictEqual(row.source_ref, null);
});

test('CRUD /api/food-web/interactions — qualité du lien persistée', async () => {
  const token = await ensureAdminTeacherAuthToken();
  const auth = `Bearer ${token}`;

  const created = await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({
      from_id: plantToId,
      to_id: plantFromId,
      interaction_type: 'pollinisation',
      description: 'Butinage observé en mai',
      evidence_level: 'observe_site',
      pollination_efficacy: 'voleur_nectar',
      source_ref: 'Relevé de la classe de 4e, mai 2026',
    })
    .expect(201);
  const newId = Number(created.body.interaction.id);
  assert.strictEqual(created.body.interaction.evidence_level, 'observe_site');
  assert.strictEqual(created.body.interaction.pollination_efficacy, 'voleur_nectar');
  assert.strictEqual(created.body.interaction.source_ref, 'Relevé de la classe de 4e, mai 2026');

  // Un type de la migration 272 est accepté côté ForetMap (et son ENUM l'accepte aussi).
  const mutualisme = await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({ from_id: plantFromId, to_id: plantToId, interaction_type: 'mutualisme' })
    .expect(201);
  assert.strictEqual(mutualisme.body.interaction.interaction_type, 'mutualisme');

  // Une efficacité de pollinisation hors pollinisation est refusée.
  await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({
      from_id: plantFromId,
      to_id: plantToId,
      interaction_type: 'commensalisme',
      pollination_efficacy: 'efficace',
    })
    .expect(400);

  // Changer de type efface l'efficacité devenue hors sujet.
  const updated = await request(app)
    .put(`/api/food-web/interactions/${newId}`)
    .set('Authorization', auth)
    .send({
      from_id: plantToId,
      to_id: plantFromId,
      interaction_type: 'mycophagie',
      evidence_level: 'hypothese',
    })
    .expect(200);
  assert.strictEqual(updated.body.interaction.interaction_type, 'mycophagie');
  assert.strictEqual(updated.body.interaction.evidence_level, 'hypothese');
  assert.strictEqual(updated.body.interaction.pollination_efficacy, null);

  await request(app)
    .delete(`/api/food-web/interactions/${newId}`)
    .set('Authorization', auth)
    .expect(200);
  await request(app)
    .delete(`/api/food-web/interactions/${Number(mutualisme.body.interaction.id)}`)
    .set('Authorization', auth)
    .expect(200);
});

test('POST /api/food-web/interactions — refus sans authentification', async () => {
  await request(app)
    .post('/api/food-web/interactions')
    .send({ from_id: plantFromId, to_id: plantToId, interaction_type: 'symbiose' })
    .expect((res) => {
      assert.ok([401, 403].includes(res.status), `statut inattendu: ${res.status}`);
    });
});

test('CRUD /api/food-web/interactions — créer, doublon, modifier, supprimer', async () => {
  const token = await ensureAdminTeacherAuthToken();
  const auth = `Bearer ${token}`;

  // Création
  const created = await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({
      from_id: plantToId,
      to_id: plantFromId,
      interaction_type: 'symbiose',
      description: 'Test sym',
    })
    .expect(201);
  const newId = Number(created.body.interaction.id);
  assert.ok(newId > 0);
  assert.strictEqual(created.body.interaction.interaction_type, 'symbiose');
  assert.strictEqual(Number(created.body.interaction.from_id), plantToId);

  // Doublon → 409
  await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({ from_id: plantToId, to_id: plantFromId, interaction_type: 'symbiose' })
    .expect(409);

  // Type invalide → 400
  await request(app)
    .post('/api/food-web/interactions')
    .set('Authorization', auth)
    .send({ from_id: plantToId, to_id: plantFromId, interaction_type: 'bidon' })
    .expect(400);

  // Modification
  const updated = await request(app)
    .put(`/api/food-web/interactions/${newId}`)
    .set('Authorization', auth)
    .send({ from_id: plantToId, to_id: plantFromId, interaction_type: 'competition' })
    .expect(200);
  assert.strictEqual(updated.body.interaction.interaction_type, 'competition');

  // Suppression
  await request(app)
    .delete(`/api/food-web/interactions/${newId}`)
    .set('Authorization', auth)
    .expect(200);

  const gone = await queryOne('SELECT id FROM species_interactions WHERE id = ?', [newId]);
  assert.ok(!gone, 'interaction supprimée');
});
