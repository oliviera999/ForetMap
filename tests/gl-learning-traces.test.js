'use strict';

/**
 * Traces de passage (chantier G&L « décisions », lot contenu-5, étape 5.6 ; décision du
 * 24/11/2026 à 13 h 53) : `GET /api/gl/learning/traces/:resourceType/:ref` rend `{ count }`, le
 * nombre d'élèves de la classe du lecteur qui ont un accusé sur la fiche d'espèce ou la page du
 * carnet, le lecteur non compté. Aucune table, aucune écriture, jamais un prénom ni un score.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const suffix = String(stamp).slice(-8);
const SP = `SPT${suffix}`;
const SP_VIDE = `SPV${suffix}`;
const FEUILLET = `TRACE-${stamp}`;

let adminToken = '';
let guestToken = '';
let adminId = null;
let reader = null;
let readerToken = '';
const camarades = [];
let etranger = null;
const playerIds = [];

async function ack(readerType, readerId, targetType, code) {
  await execute(
    `INSERT INTO gl_learning_acknowledgements (reader_user_type, reader_user_id, target_type, target_code)
     VALUES (?, ?, ?, ?)`,
    [readerType, String(readerId), targetType, code],
  );
}

function traces(token, type, ref) {
  return request(app)
    .get(`/api/gl/learning/traces/${type}/${encodeURIComponent(ref)}`)
    .set('Authorization', `Bearer ${token}`);
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `gl.traces.${stamp}@ecole.local` });
  adminId = admin.id;
  const clsA = await createGlClass({ name: `Classe traces A ${stamp}`, adminId: admin.id });
  const clsB = await createGlClass({ name: `Classe traces B ${stamp}`, adminId: admin.id });
  reader = await createGlPlayer({ classId: clsA.id, pseudo: `trace-r-${stamp}` });
  for (let i = 0; i < 4; i += 1) {
    camarades.push(await createGlPlayer({ classId: clsA.id, pseudo: `trace-c${i}-${stamp}` }));
  }
  etranger = await createGlPlayer({ classId: clsB.id, pseudo: `trace-x-${stamp}` });
  playerIds.push(reader.id, ...camarades.map((p) => p.id), etranger.id);

  for (const code of [SP, SP_VIDE]) {
    await execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, created_at, updated_at)
       VALUES (?, 'jungle_afc', 'faune', 'Espèce de trace', 'actif', NOW(), NOW())`,
      [code],
    );
  }
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible,
        contexte, biome_slug, mode_apparition, ordre_voyage, statut, created_at, updated_at)
     VALUES (?, 'feuillet', 'Page de trace', 'Incipit.', 'Texte.', 'Texte.', 'Contexte', 'toundra',
        'ancre_biome', 9100, 'actif', NOW(), NOW())`,
    [FEUILLET],
  );
  // Le lecteur a déjà rencontré la page (sinon elle n'existe pas pour lui).
  await execute(
    "INSERT INTO gl_player_feuillet_states (player_id, feuillet_code, status) VALUES (?, ?, 'read')",
    [reader.id, FEUILLET],
  );

  readerToken = (await signTokens({ playerId: reader.id })).playerToken;
  adminToken = (await signTokens({ adminId: admin.id })).adminToken;
  guestToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_guest',
    userId: `guest-traces-${stamp}`,
    roleSlug: 'gl_observateur',
    permissions: ['gl.read'],
    displayName: 'Visiteur',
  });
});

after(async () => {
  await execute(`DELETE FROM gl_learning_acknowledgements WHERE target_code IN (?, ?, ?)`, [
    SP,
    SP_VIDE,
    FEUILLET,
  ]);
  await execute('DELETE FROM gl_player_feuillet_states WHERE feuillet_code = ?', [FEUILLET]);
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code = ?', [FEUILLET]);
  await execute('DELETE FROM gl_species WHERE species_code IN (?, ?)', [SP, SP_VIDE]);
  for (const id of playerIds) await execute('DELETE FROM gl_players WHERE id = ?', [id]);
});

test('0 lecteur : { count: 0 }, et la réponse n’a que count', async () => {
  const res = await traces(readerToken, 'species', SP_VIDE).expect(200);
  assert.deepEqual(res.body, { count: 0 });
});

test('1 puis 4 camarades ; le lecteur, le prof et une autre classe ne comptent pas', async () => {
  await ack('gl_player', camarades[0].id, 'species', SP);
  // Le lecteur lui-même, un élève d'une autre classe et le prof : jamais comptés.
  await ack('gl_player', reader.id, 'species', SP);
  await ack('gl_player', etranger.id, 'species', SP);
  await ack('gl_admin', adminId, 'species', SP);
  let res = await traces(readerToken, 'species', SP).expect(200);
  assert.deepEqual(res.body, { count: 1 });

  for (const p of camarades.slice(1)) await ack('gl_player', p.id, 'species', SP);
  res = await traces(readerToken, 'species', SP).expect(200);
  assert.deepEqual(res.body, { count: 4 });
  assert.deepEqual(Object.keys(res.body), ['count']);
  // Rien n'est écrit par la lecture.
  const n = await queryOne(
    'SELECT COUNT(*) AS cnt FROM gl_learning_acknowledgements WHERE target_code = ?',
    [SP],
  );
  assert.equal(Number(n.cnt), 7);
});

test('page du carnet : comptée par classe ; une page jamais rencontrée → 404', async () => {
  await ack('gl_player', camarades[0].id, 'feuillet', FEUILLET);
  await ack('gl_player', camarades[1].id, 'feuillet', FEUILLET);
  const res = await traces(readerToken, 'feuillet', FEUILLET).expect(200);
  assert.deepEqual(res.body, { count: 2 });

  const autre = (await signTokens({ playerId: camarades[2].id })).playerToken;
  await traces(autre, 'feuillet', FEUILLET).expect(404);
});

test('prof : { count: 0 } ; invité : 403 ; type hors liste : 400 ; ressource inconnue : 404', async () => {
  const prof = await traces(adminToken, 'species', SP).expect(200);
  assert.deepEqual(prof.body, { count: 0 });

  const invite = await traces(guestToken, 'species', SP).expect(403);
  assert.equal(invite.body.guestBlocked, true);

  await traces(readerToken, 'lore_glossary', 'LR0001').expect(400);
  await traces(readerToken, 'species', `INCONNU${suffix}`).expect(404);
});
