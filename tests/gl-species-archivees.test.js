'use strict';

// C9 (audit 30/11) : une espèce archivée ne se sert plus aux joueurs, ni par sa fiche
// (`GET /api/gl/species/:code`), ni par le réseau trophique (`GET /api/gl/food-web`).
// Le staff (`gl.content.manage`) la lit toujours.

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const suffix = String(stamp).slice(-5);
const codeActif = `SPAR${suffix}A`;
const codeArchive = `SPAR${suffix}B`;
let adminToken = '';
let playerToken = '';
let interactionId = 0;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `c9.admin.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe C9 ${stamp}`, adminId: admin.id });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `c9-player-${stamp}` });
  const tokens = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    adminPermissions: ['gl.read', 'gl.content.manage'],
    playerPermissions: ['gl.read'],
  });
  adminToken = tokens.adminToken;
  playerToken = tokens.playerToken;
  const actif = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'toundra', 'faune', ?, 'actif', NOW(), NOW())`,
    [codeActif, `Renard actif ${stamp}`],
  );
  const archive = await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
     VALUES (?, 'toundra', 'faune', ?, 'archive', NOW(), NOW())`,
    [codeArchive, `Lièvre archivé ${stamp}`],
  );
  const link = await execute(
    `INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type)
     VALUES (?, ?, 'predation')`,
    [archive.insertId, actif.insertId],
  );
  interactionId = link.insertId;
});

test('C9 — fiche d’une espèce archivée : 404 pour un joueur, 200 pour le staff', async () => {
  await request(app)
    .get(`/api/gl/species/${codeArchive}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(404);
  const admin = await request(app)
    .get(`/api/gl/species/${codeArchive}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.strictEqual(admin.body.species.species_code, codeArchive);
  // Une espèce active reste servie au joueur.
  await request(app)
    .get(`/api/gl/species/${codeActif}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
});

test('C9 — réseau trophique : le lien vers une espèce archivée est absent pour un joueur', async () => {
  for (const url of ['/api/gl/food-web', '/api/gl/food-web?biomeSlug=toundra']) {
    const player = await request(app)
      .get(url)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    assert.ok(
      !player.body.items.some((it) => Number(it.id) === interactionId),
      `lien archivé servi au joueur (${url})`,
    );
    const admin = await request(app)
      .get(url)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.ok(
      admin.body.items.some((it) => Number(it.id) === interactionId),
      `lien archivé absent pour le staff (${url})`,
    );
  }
});
