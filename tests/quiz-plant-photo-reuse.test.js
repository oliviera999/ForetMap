'use strict';

/**
 * Photo d'une fiche espèce dans une question du quiz ForetMap :
 *   - `GET /api/quiz/admin/questions/:code/plant-photos` propose les photos des fiches liées ;
 *   - le filtre `?photo=disponible` de la liste admin ne garde que les questions à compléter ;
 *   - avant la réponse, l'élève ne reçoit ni la légende ni le nom du fichier d'origine.
 */

require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { setSetting } = require('../lib/settings');
const { snapshotSetting, restoreSetting } = require('./helpers/settingsSnapshot');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const {
  cachePaths,
  normalizeRemoteMediaUrl,
  setRemoteMediaFetchForTests,
  resetRemoteMediaStateForTests,
} = require('../lib/remoteMedia');

const stamp = Date.now();
const CATEGORY = `repris${stamp}`.slice(0, 60);
const suffix = String(stamp).slice(-7);
const SANS_PHOTO = `QRA${suffix}`;
const AVEC_PHOTO = `QRB${suffix}`;
const NON_LIEE = `QRC${suffix}`;
const LIEN_PROPOSE = `QRD${suffix}`;
const ABSENTE = `QRZ${suffix}`;
const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PHOTO = `https://exemple.org/Apis_mellifera_${stamp}.png`;
const PHOTO_FEUILLE = `/uploads/plants/1/photo-${stamp}.jpg`;

let token;
let studentToken;
let plantId;
let plantSansPhoto;

const admin = (path, bearer = token) =>
  request(app).get(`/api/quiz/admin/questions${path}`).set('Authorization', `Bearer ${bearer}`);

async function addQuestion(code, numero, photoUrl = null) {
  await execute(
    `INSERT INTO quiz_questions
       (question_code, categorie_slug, numero_dans_categorie, question, choix_a, choix_b, choix_c,
        reponse_correcte, niveau, statut, photo_url, photo_credit, photo_licence, photo_legende)
     VALUES (?, ?, ?, 'Quel est cet insecte ?', 'Une abeille', 'Une guêpe', 'Une mouche', 'A',
             'college', 'actif', ?, 'A. Auteur', 'CC BY', 'Abeille domestique')`,
    [code, CATEGORY, numero, photoUrl],
  );
}

const addLink = (code, plant, status = 'approved') =>
  execute(
    `INSERT INTO resource_question_links (resource_type, resource_ref, question_code, status, origin)
     VALUES ('plant', ?, ?, ?, 'manual')`,
    [String(plant), code, status],
  );

const addPhoto = (kind, url, { credit = null, confirmed = 1, order = 0 } = {}) =>
  execute(
    `INSERT INTO plant_photos (plant_id, kind, url, credit, licence, sort_order, confirmed)
     VALUES (?, ?, ?, ?, 'CC BY 4.0', ?, ?)`,
    [plantId, kind, url, credit, order, confirmed],
  );

async function addPlant(name, scientificName) {
  const result = await execute('INSERT INTO plants (name, scientific_name) VALUES (?, ?)', [
    name,
    scientificName,
  ]);
  return result.insertId;
}

test.before(async () => {
  await initSchema();
  token = await ensureAdminTeacherAuthToken();
  const student = await request(app)
    .post('/api/auth/register')
    .send({ firstName: 'Photo', lastName: `Reprise${stamp}`, password: 'pass1234' })
    .expect(201);
  studentToken = student.body.authToken;
  await execute(
    `INSERT INTO quiz_categories (slug, nom, theme, order_index) VALUES (?, 'Reprise', 'sciences', 995)`,
    [CATEGORY],
  );
  plantId = await addPlant(`Abeille ${stamp}`, 'Apis mellifera');
  plantSansPhoto = await addPlant(`Sans photo ${stamp}`, null);
  await addPhoto('photo_leaf', PHOTO_FEUILLE);
  await addPhoto('photo', PHOTO, { credit: 'Autrice' });
  await addPhoto('photo_species', PHOTO, { credit: 'Autrice' });
  await addPhoto('photo_flower', 'https://exemple.org/a-confirmer.jpg', { confirmed: 0 });
  await addQuestion(SANS_PHOTO, 1);
  await addQuestion(AVEC_PHOTO, 2, PHOTO);
  await addQuestion(NON_LIEE, 3);
  await addQuestion(LIEN_PROPOSE, 4);
  await addLink(SANS_PHOTO, plantId);
  await addLink(SANS_PHOTO, plantSansPhoto);
  await addLink(AVEC_PHOTO, plantId);
  await addLink(LIEN_PROPOSE, plantId, 'suggested');
});

test.after(async () => {
  setRemoteMediaFetchForTests(null);
  await execute('DELETE FROM resource_question_links WHERE question_code IN (?, ?, ?)', [
    SANS_PHOTO,
    AVEC_PHOTO,
    LIEN_PROPOSE,
  ]);
  await execute('DELETE FROM quiz_questions WHERE categorie_slug = ?', [CATEGORY]);
  await execute('DELETE FROM quiz_categories WHERE slug = ?', [CATEGORY]);
  await execute('DELETE FROM plants WHERE id IN (?, ?)', [plantId, plantSansPhoto]);
  const paths = cachePaths(normalizeRemoteMediaUrl(PHOTO));
  for (const p of [paths.body, paths.meta]) fs.rmSync(p, { force: true });
});

test('plant-photos : photos validées des fiches liées, sans doublon, rien d’écrit', async () => {
  const res = await admin(`/${SANS_PHOTO}/plant-photos`).expect(200);
  assert.equal(res.body.plants.length, 1, 'une fiche sans photo n’est pas proposée');
  const [plant] = res.body.plants;
  assert.equal(plant.plant_id, plantId);
  assert.equal(plant.scientific_name, 'Apis mellifera');
  assert.deepEqual(
    plant.photos.map(({ kind, url, credit, licence }) => ({ kind, url, credit, licence })),
    [
      { kind: 'photo', url: PHOTO, credit: 'Autrice', licence: 'CC BY 4.0' },
      { kind: 'photo_leaf', url: PHOTO_FEUILLE, credit: null, licence: 'CC BY 4.0' },
    ],
  );
  const row = await queryOne('SELECT photo_url FROM quiz_questions WHERE question_code = ?', [
    SANS_PHOTO,
  ]);
  assert.equal(row.photo_url, null);
});

test('plant-photos : lien seulement proposé ou aucun lien → liste vide ; question inconnue → 404', async () => {
  for (const code of [LIEN_PROPOSE, NON_LIEE]) {
    assert.deepEqual((await admin(`/${code}/plant-photos`).expect(200)).body, { plants: [] });
  }
  await admin(`/${ABSENTE}/plant-photos`).expect(404);
});

test('plant-photos : réservé à la gestion du quiz', async () => {
  await request(app).get(`/api/quiz/admin/questions/${SANS_PHOTO}/plant-photos`).expect(401);
  await admin(`/${SANS_PHOTO}/plant-photos`, studentToken).expect(403);
});

test('liste admin : photo=disponible ne garde que « sans photo, photo disponible »', async () => {
  const codes = async (query) =>
    (await admin(`?categorieSlug=${CATEGORY}${query}`).expect(200)).body.items.map(
      (item) => item.question_code,
    );
  assert.deepEqual(await codes('&photo=disponible'), [SANS_PHOTO]);
  assert.deepEqual(await codes('&photo=disponible&q=introuvable'), []);
  assert.equal((await codes('')).length, 4);
});

test('présentation à l’élève : ni légende, ni nom de l’espèce, ni nom du fichier', async () => {
  const res = await request(app).get(`/api/quiz/questions/${AVEC_PHOTO}/present`).expect(200);
  assert.ok(!('photoLegende' in res.body));
  const illustration = JSON.stringify([
    res.body.photoUrl,
    res.body.photoCredit,
    res.body.photoLicence,
  ]);
  assert.doesNotMatch(illustration, /apis|mellifera|abeille/i);

  resetRemoteMediaStateForTests();
  const demandes = [];
  setRemoteMediaFetchForTests(async (url) => {
    demandes.push(url);
    return {
      status: 200,
      ok: true,
      headers: { get: (name) => (name === 'content-type' ? 'image/png' : null) },
      body: null,
      arrayBuffer: async () => PNG_BYTES,
    };
  });
  const image = await request(app).get(res.body.photoUrl).expect(200);
  assert.deepEqual(demandes, [PHOTO]);
  assert.equal(image.headers['content-type'], 'image/png');
  assert.match(image.headers['cache-control'], /immutable/);
  assert.doesNotMatch(JSON.stringify(image.headers), /apis|mellifera/i);

  const perimee = await request(app).get(`/api/quiz/questions/${AVEC_PHOTO}/photo?v=x`).expect(200);
  assert.equal(perimee.headers['cache-control'], 'no-cache');
});

test('photo d’une question : 404 sans photo ou question inconnue, 502 si la source échoue', async () => {
  await request(app).get(`/api/quiz/questions/${NON_LIEE}/photo`).expect(404);
  await request(app).get(`/api/quiz/questions/${ABSENTE}/photo`).expect(404);
  await execute('UPDATE quiz_questions SET photo_url = ? WHERE question_code = ?', [
    `https://exemple.org/panne-${stamp}.png`,
    NON_LIEE,
  ]);
  resetRemoteMediaStateForTests();
  setRemoteMediaFetchForTests(async () => ({
    status: 404,
    ok: false,
    headers: { get: () => null },
    body: null,
  }));
  await request(app).get(`/api/quiz/questions/${NON_LIEE}/photo`).expect(502);
});

test('images chargées chez le tiers (mode external) : adresse d’origine gardée', async () => {
  const snapshot = await snapshotSetting('privacy.external_assets_mode');
  try {
    await setSetting('privacy.external_assets_mode', 'external');
    const res = await request(app).get(`/api/quiz/questions/${AVEC_PHOTO}/present`).expect(200);
    assert.equal(res.body.photoUrl, PHOTO);
  } finally {
    await restoreSetting(snapshot);
  }
});
