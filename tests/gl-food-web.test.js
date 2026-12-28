'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, queryAll, splitSqlStatements } = require('../database');
const { valeurPhotoLocale } = require('../lib/glSpeciesPhoto');
const { signAuthToken } = require('../middleware/requireTeacher');

const stamp = Date.now();
let adminToken = '';
let playerToken = '';
let fromId = 0;
let toId = 0;

before(async () => {
  await initSchema();
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, 'MJ FoodWeb', 'admin', 1, NOW(), NOW())
     ON DUPLICATE KEY UPDATE is_active = 1, updated_at = NOW()`,
    [`fw.admin.${stamp}@ecole.local`],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [
    `fw.admin.${stamp}@ecole.local`,
  ]);
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
  });
  await execute(
    `INSERT INTO gl_classes (name, school, created_by, is_active, created_at, updated_at)
     VALUES (?, 'Ecole', ?, 1, NOW(), NOW())`,
    [`Classe FW ${stamp}`, admin.id],
  );
  const cls = await queryOne('SELECT id FROM gl_classes WHERE name = ? LIMIT 1', [
    `Classe FW ${stamp}`,
  ]);
  await execute(
    `INSERT INTO gl_players (class_id, pseudo, legacy_password_hash, is_active, created_at, updated_at)
     VALUES (?, ?, 'x', 1, NOW(), NOW())`,
    [cls.id, `fw-player-${stamp}`],
  );
  const player = await queryOne('SELECT id FROM gl_players WHERE pseudo = ? LIMIT 1', [
    `fw-player-${stamp}`,
  ]);
  playerToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(player.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
  });

  const fromRes = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'toundra', 'faune', ?, 'actif', NOW(), NOW())`,
    [`SPFW${String(stamp).slice(-4)}A`, `Renard FW ${stamp}`],
  );
  const toRes = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'toundra', 'faune', ?, 'actif', NOW(), NOW())`,
    [`SPFW${String(stamp).slice(-4)}B`, `Lièvre FW ${stamp}`],
  );
  fromId = fromRes.insertId;
  toId = toRes.insertId;
});

test('GET /api/gl/food-web — lecture joueur par jointure', async () => {
  const res = await request(app)
    .get('/api/gl/food-web')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok(Array.isArray(res.body.items));
});

test('réseau d’un biome : une espèce d’un autre biome est signalée, la référence est servie', async () => {
  const code = `SPFW${String(stamp).slice(-4)}C`;
  const { insertId: ailleursId } = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'taiga', 'faune', ?, 'actif', NOW(), NOW())`,
    [code, `Saumon FW ${stamp}`],
  );
  const cree = await request(app)
    .post('/api/gl/food-web/interactions')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      from_id: fromId,
      to_id: ailleursId,
      interaction_type: 'necrophagie',
      source_ref: '  Guide de terrain  ',
    })
    .expect(201);
  const id = cree.body.interaction.id;
  assert.strictEqual(cree.body.interaction.source_ref, 'Guide de terrain');
  const ligne = async (slug) => {
    const res = await request(app)
      .get(`/api/gl/food-web${slug ? `?biomeSlug=${slug}` : ''}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    return res.body.items.find((row) => Number(row.id) === Number(id));
  };
  const toundra = await ligne('toundra');
  assert.strictEqual(toundra.from_in_scope, 1);
  assert.strictEqual(toundra.to_in_scope, 0);
  assert.deepStrictEqual(
    toundra.to_elsewhere.map((b) => b.id),
    ['taiga'],
  );
  assert.ok(toundra.to_elsewhere[0].label);
  assert.strictEqual((await ligne('')).to_in_scope, undefined, 'sans biome, pas de périmètre');
  await execute('DELETE FROM gl_species_interactions WHERE id = ?', [id]);
  await execute('DELETE FROM gl_species WHERE id = ?', [ailleursId]);
});

test('GET /api/gl/food-web?biomeSlug= — biome inconnu 404', async () => {
  await request(app)
    .get('/api/gl/food-web?biomeSlug=biome-inexistant')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(404);
});

test('CRUD /api/gl/food-web/interactions — MJ seulement', async () => {
  await request(app)
    .post('/api/gl/food-web/interactions')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ from_id: fromId, to_id: toId, interaction_type: 'predation' })
    .expect(403);

  const created = await request(app)
    .post('/api/gl/food-web/interactions')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      from_id: fromId,
      to_id: toId,
      interaction_type: 'predation',
      description: 'chasse test',
    })
    .expect(201);
  const id = created.body?.interaction?.id;
  assert.ok(id);
  assert.strictEqual(created.body.interaction.from_name, `Renard FW ${stamp}`);

  const listed = await request(app)
    .get('/api/gl/food-web?biomeSlug=toundra')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok(listed.body.items.some((row) => Number(row.id) === Number(id)));

  await execute("UPDATE gl_species_interactions SET trame_biome = 'toundra' WHERE id = ?", [id]);
  await request(app)
    .put(`/api/gl/food-web/interactions/${id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      from_id: fromId,
      to_id: toId,
      interaction_type: 'predation',
      description: 'chasse à l’aube',
    })
    .expect(200);
  const retouche = await queryOne('SELECT trame_biome FROM gl_species_interactions WHERE id = ?', [
    id,
  ]);
  assert.strictEqual(retouche.trame_biome, null, 'une retouche à la main quitte la Trame');

  await request(app)
    .delete(`/api/gl/food-web/interactions/${id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

test('GL reste aux 15 types communs (isolement produit, migration 272)', async () => {
  // Les cinq types ajoutés côté ForetMap n'existent pas dans l'ENUM de
  // `gl_species_interactions` : le noyau partagé doit les refuser ici, avant l'écriture.
  const types = await request(app)
    .get('/api/gl/food-web/interaction-types')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual(types.body.types.length, 15);
  for (const absent of [
    'mutualisme',
    'commensalisme',
    'mycophagie',
    'allelopathie',
    'facilitation',
  ]) {
    assert.ok(!types.body.types.includes(absent), `${absent} ne doit pas être proposé côté GL`);
    await request(app)
      .post('/api/gl/food-web/interactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ from_id: fromId, to_id: toId, interaction_type: absent })
      .expect(400);
  }

  const glEnum = await queryOne(
    `SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_species_interactions'
        AND COLUMN_NAME = 'interaction_type'`,
  );
  assert.ok(!/mutualisme/.test(String(glEnum.t)), 'l’ENUM GL ne doit pas avoir été étendue');
});

test('la vue morte v_gl_food_web n’est pas recréée', async () => {
  const views = await queryOne(
    `SELECT COUNT(*) AS n FROM information_schema.views
      WHERE table_schema = DATABASE() AND table_name = 'v_gl_food_web'`,
  );
  assert.strictEqual(Number(views.n), 0);
});

test('rôles : un champignon rangé avec la flore n’est jamais producteur, un lichen le reste', async () => {
  const photo = `https://exemple.invalid/${stamp}.jpg`;
  const semer = async (lettre, groupe, role) => {
    const code = `SPR${String(stamp).slice(-5)}${lettre}`;
    const { insertId } = await execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, groupe, role_ecologique, nom_commun, photo_url, photo_locale, photo_credit, photo_licence, statut, created_at, updated_at)
       VALUES (?, 'toundra', 'flore', ?, ?, ?, ?, ?, 'Une photographe', 'CC BY 4.0', 'actif', NOW(), NOW())`,
      [
        code,
        groupe,
        role,
        `${groupe} ${stamp}`,
        photo,
        lettre === 'A' ? valeurPhotoLocale(code, photo) : '/uploads/gl_species/vieille.webp?s=0',
      ],
    );
    return { id: insertId, code };
  };
  const mycorhize = await semer('A', 'Champignons', 'Symbiose racinaire');
  const lichen = await semer('B', 'Lichens', 'Pionnier');
  const pourriture = await semer('C', 'Champignons', 'Décomposeur du bois');
  for (const cible of [lichen, pourriture]) {
    await execute(
      "INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type) VALUES (?, ?, 'symbiose')",
      [mycorhize.id, cible.id],
    );
  }
  const { body } = await request(app)
    .get('/api/gl/food-web?biomeSlug=toundra')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const lien = (cible) =>
    body.items.find((r) => r.from_id === mycorhize.id && r.to_id === cible.id);
  assert.strictEqual(lien(lichen).from_role, 'consommateur');
  assert.strictEqual(lien(lichen).to_role, 'producteur');
  assert.strictEqual(lien(pourriture).to_role, 'decomposeur');
  // La copie locale à jour, son groupe ; jamais la source ni une copie périmée.
  assert.strictEqual(lien(lichen).from_groupe, 'Champignons');
  assert.strictEqual(lien(lichen).from_photo, valeurPhotoLocale(mycorhize.code, photo));
  assert.strictEqual(lien(lichen).to_photo, null);
  assert.ok(!('from_photo_url' in lien(lichen)));
  assert.strictEqual(lien(lichen).from_photo_credit, 'Une photographe · CC BY 4.0');
  assert.strictEqual(lien(lichen).to_photo_credit, null);
});

test('rôles : le mangeur de matière morte est détritivore, son prédateur reste consommateur', async () => {
  const semer = async (lettre, role, regime) => {
    const { insertId } = await execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, groupe, role_ecologique, regime_alimentaire, nom_commun, statut, created_at, updated_at)
       VALUES (?, 'toundra', 'faune', 'Insectes', ?, ?, ?, 'actif', NOW(), NOW())`,
      [`SPM${String(stamp).slice(-5)}${lettre}`, role, regime, `Animal ${lettre} ${stamp}`],
    );
    return insertId;
  };
  const predateur = await semer('A', 'Prédateur de litière', 'Limaces, vers, débris');
  const attendus = [
    [
      await semer('B', 'Ingénieur du sol profond', 'Litière tirée dans les galeries'),
      'detritivore',
    ],
    [await semer('C', 'Consommateur de bois mort (larves)', 'Larve : bois mort'), 'detritivore'],
    [await semer('D', 'Ingénieur (sols)', 'Détritivore (bois, herbes mortes)'), 'detritivore'],
    [await semer('E', 'Charognard', 'Charognard (cadavres)'), 'consommateur'],
  ];
  for (const [id] of attendus) {
    await execute(
      "INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type) VALUES (?, ?, 'predation')",
      [predateur, id],
    );
  }
  const { body } = await request(app)
    .get('/api/gl/food-web?biomeSlug=toundra')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  for (const [id, role] of attendus) {
    const lien = body.items.find((r) => r.from_id === predateur && r.to_id === id);
    assert.strictEqual(lien.to_role, role);
    assert.strictEqual(lien.from_role, 'consommateur');
  }
});

test('migration 423 : les doubles de SP0261 partent, la description la plus complète reste', async () => {
  const glomus = await queryOne("SELECT id FROM gl_species WHERE species_code = 'SP0261'");
  assert.ok(glomus, 'SP0261 absente');
  const semer = async (lettre, nom) =>
    (
      await execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at)
         VALUES (?, 'toundra', 'flore', ?, 'Planta testa', 'actif', NOW(), NOW())`,
        [`SPD${String(stamp).slice(-5)}${lettre}`, nom],
      )
    ).insertId;
  const relier = async (cible, description, type = 'symbiose') =>
    (
      await execute(
        'INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description) VALUES (?, ?, ?, ?)',
        [glomus.id, cible, type, description],
      )
    ).insertId;
  const [a1, a2, seule] = [
    await semer('A', `Jumelle ${stamp}`),
    await semer('B', `Jumelle ${stamp}`),
    await semer('C', `Seule ${stamp}`),
  ];
  const courte = await relier(a1, 'court');
  const longue = await relier(a2, 'une description plus complète');
  const autreType = await relier(a1, 'court', 'nitrification');
  const sansDouble = await relier(seule, null);
  const [b1, b2] = [await semer('D', `Paire ${stamp}`), await semer('E', `Paire ${stamp}`)];
  const ancien = await relier(b1, 'pareil');
  const recent = await relier(b2, 'pareil');
  const sql = fs.readFileSync(
    path.join(__dirname, '../migrations/423_gl_reseau_trophique.sql'),
    'utf8',
  );
  for (let passage = 0; passage < 2; passage += 1) {
    for (const stmt of splitSqlStatements(sql)) await execute(stmt);
  }
  const ids = [courte, longue, autreType, sansDouble, ancien, recent];
  const restent = await queryAll(
    `SELECT id FROM gl_species_interactions WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
    ids,
  );
  assert.deepStrictEqual(
    restent.map((r) => r.id),
    [longue, autreType, sansDouble, ancien],
  );
  await execute(`DELETE FROM gl_species WHERE species_code LIKE 'SPD${String(stamp).slice(-5)}%'`);
});
