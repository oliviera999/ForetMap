'use strict';

/**
 * Carnet ForetMap — zones, observations d'espèces de l'élève et clés d'identification.
 *
 * Ce que ce fichier protège, pour chacun des trois types :
 *  - l'ajout, la recherche, l'encart et l'affichage quand l'élève y a droit ;
 *  - aucune fuite sinon, ni à l'ajout, ni à la recherche, ni à la résolution d'un encart (qui
 *    accepte des références arbitraires), ni plus tard quand l'accès est retiré : au mieux le
 *    titre gardé par l'élève, jamais de contenu ;
 *  - le professeur qui lit un carnet n'y gagne aucun droit sur ce qu'il ne voit pas ailleurs ;
 *  - un nombre de requêtes qui ne dépend pas du nombre d'éléments du carnet.
 */

require('./helpers/setup');
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');

const database = require('../database');
const { initSchema, queryOne, execute } = database;
const { app } = require('../server');
const { signAuthToken } = require('../middleware/requireTeacher');
const { clearMapAccessCache } = require('../lib/mapAccess');
const { setSetting } = require('../lib/settings');
const { snapshotSetting, restoreSetting } = require('./helpers/settingsSnapshot');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const fx = require('./helpers/fmFixtures');

const stamp = `${Date.now().toString(36)}${crypto.randomUUID().slice(0, 4)}`;
const OBSERVATIONS_MODULE = 'ui.modules.species_observations_enabled';
const ID_KEYS_MODULE = 'ui.modules.id_keys_enabled';
const snapshots = {};
const userIds = [];

let adminToken;
let mapId;
let otherMapId;
let student;
let otherStudent;
/** Rattachée à la carte `mapId` seulement. */
let boundStudent;
let classTeacher;
let plant;

async function createAccount({ roleSlug = 'eleve_novice', userType = 'student', groupId } = {}) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider,
                        is_active, created_at, updated_at)
     VALUES (?, ?, 'Carnet', ?, ?, 'local', 1, NOW(), NOW())`,
    [id, userType, `Compte${stamp}`, `Carnet Compte${stamp}`],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary) VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_primary = 1`,
    [userType, id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
  if (groupId) {
    await execute('INSERT INTO group_members (group_id, user_id, user_type) VALUES (?, ?, ?)', [
      groupId,
      id,
      userType,
    ]);
  }
  clearMapAccessCache();
  userIds.push(id);
  return { id, token: await signAuthToken({ product: 'foret', userType, userId: id, roleSlug }) };
}

async function createObservation({ owner, plantId = plant.id, body = 'Vue près du compost' }) {
  const r = await execute(
    `INSERT INTO species_observations
       (observer_user_id, map_id, plant_id, observed_at, body, status, created_at, updated_at)
     VALUES (?, ?, ?, '2026-03-12', ?, 'soumise', NOW(), NOW())`,
    [owner.id, mapId, plantId, body],
  );
  return String(r.insertId);
}

async function createIdKey({ published = true, title = `Clé ${fx.uid('k')}` } = {}) {
  const r = await execute(
    'INSERT INTO id_keys (slug, title, description, is_published) VALUES (?, ?, ?, ?)',
    [fx.uid('cle'), title, 'Description de la clé', published ? 1 : 0],
  );
  return { id: String(r.insertId), title };
}

const auth = (account) => ({ Authorization: `Bearer ${account.token}` });
const addTo = (account, resourceType, resourceRef, title) =>
  request(app)
    .post('/api/user-journal/me/imports')
    .set(auth(account))
    .send({ resourceType, resourceRef, title });
const search = async (account, type, q) =>
  (
    await request(app)
      .get('/api/user-journal/embeds/search')
      .query({ type, q })
      .set(auth(account))
      .expect(200)
  ).body.results;
const resolve = async (account, type, ref) =>
  (
    await request(app)
      .post('/api/user-journal/embeds/resolve')
      .set(auth(account))
      .send({ embeds: [{ type, ref }] })
      .expect(200)
  ).body;
const embedTag = (type, ref) =>
  `<aside class="journal-embed" data-embed-type="${type}" data-ref="${ref}"></aside>`;
const postArticle = (account, bodyMarkdown, extra = {}) =>
  request(app)
    .post('/api/user-journal/me/articles')
    .set(auth(account))
    .send({ bodyMarkdown, ...extra });
const importsOf = async (account, reader = account) =>
  (await request(app).get(`/api/user-journal/users/${account.id}`).set(auth(reader)).expect(200))
    .body.imports;
const importOf = async (account, type, ref, reader) =>
  (await importsOf(account, reader)).find(
    (i) => i.resourceType === type && i.resourceRef === String(ref),
  );

/** Ni ajout, ni recherche, ni encart : la même réponse que pour un élément inexistant. */
async function assertUnreachable(account, type, ref, { query, secret }) {
  const refused = await addTo(account, type, ref).expect(404);
  assert.equal(refused.body.error, 'Ressource introuvable');
  assert.deepEqual(await resolve(account, type, ref), { titles: {}, cards: {} });
  const found = await search(account, type, query);
  assert.ok(!found.some((r) => r.ref === String(ref)), 'absent de la recherche');
  const article = await postArticle(account, embedTag(type, ref)).expect(400);
  assert.ok(!JSON.stringify(article.body).includes(secret), 'le refus ne cite pas le titre');
}

async function groupOnMap(map) {
  const id = fx.uid('grp');
  await execute(
    "INSERT INTO `groups` (id, slug, name, kind, is_active) VALUES (?, ?, ?, 'class', 1)",
    [id, id, `Classe ${id}`],
  );
  await execute('INSERT INTO group_scopes (group_id, map_id) VALUES (?, ?)', [id, map]);
  return id;
}

before(async () => {
  await initSchema();
  for (const key of [OBSERVATIONS_MODULE, ID_KEYS_MODULE]) {
    snapshots[key] = await snapshotSetting(key);
  }
  adminToken = await ensureAdminTeacherAuthToken({ extraPermissions: ['observations.validate'] });
  mapId = (await fx.createMap({ label: `Carte carnet ${stamp}` })).id;
  otherMapId = (await fx.createMap({ label: `Autre carte ${stamp}` })).id;
  plant = await fx.createPlant({ name: `Mésange ${stamp}` });
  const groupId = await groupOnMap(mapId);
  student = await createAccount();
  otherStudent = await createAccount();
  boundStudent = await createAccount({ groupId });
  classTeacher = await createAccount({ roleSlug: 'prof_classe', userType: 'teacher', groupId });
});

beforeEach(async () => {
  await setSetting(OBSERVATIONS_MODULE, true);
  await setSetting(ID_KEYS_MODULE, true);
});

after(async () => {
  for (const snapshot of Object.values(snapshots)) await restoreSetting(snapshot);
  for (const id of userIds) {
    await execute('DELETE FROM species_observations WHERE observer_user_id = ?', [id]);
    await execute('DELETE FROM users WHERE id = ?', [id]);
  }
  await execute('DELETE FROM plants WHERE id = ?', [plant.id]);
});

// --- Zone de la carte ---

test('zone : ajout sans « appris », titre du serveur, recherche, encart et lecture', async () => {
  const zone = await fx.createZone({
    mapId,
    name: `Mare ${stamp}`,
    description: 'Une mare **ombragée**.',
  });
  const added = await addTo(student, 'zone', zone.id, 'Titre inventé').expect(201);
  assert.equal(added.body.import.title, `Mare ${stamp}`);
  assert.equal(added.body.import.available, true);

  const item = await importOf(student, 'zone', zone.id);
  assert.equal(item.title, `Mare ${stamp}`);
  assert.equal(item.available, true);
  assert.equal(item.mapId, mapId, 'la carte à ouvrir');

  assert.deepEqual(await search(student, 'zone', `mare ${stamp}`), [
    { type: 'zone', ref: zone.id, title: `Mare ${stamp}` },
  ]);
  const { cards } = await resolve(student, 'zone', zone.id);
  assert.equal(cards[`zone|${zone.id}`].title, `Mare ${stamp}`);
  assert.equal(cards[`zone|${zone.id}`].label, 'Zone');
  assert.match(cards[`zone|${zone.id}`].excerpt, /mare/);
  await postArticle(student, embedTag('zone', zone.id)).expect(201);

  // Épinglage et retrait : mêmes routes que les autres éléments.
  const pin = (pinned) =>
    request(app)
      .put(`/api/user-journal/me/imports/${added.body.import.id}/pin`)
      .set(auth(student))
      .send({ pinned });
  await pin(true).expect(200);
  assert.equal((await importOf(student, 'zone', zone.id)).pinned, true);
  await request(app)
    .delete(`/api/user-journal/me/imports/${added.body.import.id}`)
    .set(auth(student))
    .expect(200);
  assert.equal(await importOf(student, 'zone', zone.id), undefined);
});

test('zone : réservée, masquée ou hors périmètre — introuvable partout', async () => {
  const query = `Secret ${stamp}`;
  const reserved = await fx.createZone({ mapId, name: `${query} réservée` });
  await execute('UPDATE zones SET visible_role_slugs = ? WHERE id = ?', ['["prof"]', reserved.id]);
  const hidden = await fx.createZone({ mapId, name: `${query} masquée`, hiddenSurfaces: 'map' });
  const byCategory = await fx.createZone({ mapId, name: `${query} catégorie` });
  const category = await fx.createLocationCategory({ mapId, zoneIds: [byCategory.id] });
  await execute('UPDATE location_categories SET visible_role_slugs = ? WHERE id = ?', [
    '["prof"]',
    category.id,
  ]);
  for (const zone of [reserved, hidden, byCategory]) {
    await assertUnreachable(student, 'zone', zone.id, { query, secret: query });
  }
  const elsewhere = await fx.createZone({ mapId: otherMapId, name: `${query} ailleurs` });
  await assertUnreachable(boundStudent, 'zone', elsewhere.id, { query, secret: query });
  await addTo(student, 'zone', elsewhere.id).expect(201);
  await addTo(student, 'zone', 'zone-qui-n-existe-pas').expect(404);
});

test('zone : accès retiré après l’ajout — titre gardé, ni contenu ni lien', async () => {
  const zone = await fx.createZone({ mapId, name: `Verger ${stamp}`, description: 'Contenu' });
  await addTo(student, 'zone', zone.id).expect(201);
  const article = await postArticle(student, `Vu ici.\n\n${embedTag('zone', zone.id)}`).expect(201);
  await execute('UPDATE zones SET name = ?, visible_role_slugs = ? WHERE id = ?', [
    `Nouveau nom réservé ${stamp}`,
    '["prof"]',
    zone.id,
  ]);

  const item = await importOf(student, 'zone', zone.id);
  assert.equal(item.title, `Verger ${stamp}`, 'le nouveau nom ne sort pas');
  assert.equal(item.available, false);
  assert.equal(item.mapId, null);
  assert.deepEqual(await resolve(student, 'zone', zone.id), { titles: {}, cards: {} });
  // L'article qui cite déjà la zone reste modifiable.
  await request(app)
    .put(`/api/user-journal/me/articles/${article.body.article.id}`)
    .set(auth(student))
    .send({ bodyMarkdown: `Vu ici, relu.\n\n${embedTag('zone', zone.id)}` })
    .expect(200);

  await execute('DELETE FROM zones WHERE id = ?', [zone.id]);
  const gone = await importOf(student, 'zone', zone.id);
  assert.equal(gone.title, `Verger ${stamp}`);
  assert.equal(gone.available, false);
});

test('zone : le professeur qui lit le carnet ne découvre pas un lieu qu’il ne voit pas', async () => {
  const zone = await fx.createZone({ mapId, name: `Nid ${stamp}` });
  await addTo(boundStudent, 'zone', zone.id).expect(201);
  assert.equal((await importOf(boundStudent, 'zone', zone.id, classTeacher)).title, `Nid ${stamp}`);
  await execute('UPDATE zones SET visible_role_slugs = ? WHERE id = ?', [
    '["eleve_novice"]',
    zone.id,
  ]);
  const seen = await importOf(boundStudent, 'zone', zone.id, classTeacher);
  assert.equal(seen.title, 'Zone');
  assert.equal(seen.available, false);
  assert.equal((await importOf(boundStudent, 'zone', zone.id)).title, `Nid ${stamp}`);
});

// --- Observation d'espèce ---

test('observation : l’élève ajoute la sienne ; ni lieu ni photo dans la carte', async () => {
  const id = await createObservation({ owner: student, body: `Texte vu ${stamp}` });
  const title = `Mésange ${stamp} — 12/03/2026`;
  const added = await addTo(student, 'species_observation', id, 'Autre titre').expect(201);
  assert.equal(added.body.import.title, title);
  assert.equal((await importOf(student, 'species_observation', id)).title, title);
  assert.deepEqual(await search(student, 'species_observation', `mésange ${stamp}`), [
    { type: 'species_observation', ref: id, title },
  ]);
  const { cards } = await resolve(student, 'species_observation', id);
  assert.deepEqual(cards[`species_observation|${id}`], {
    title,
    label: 'Observation',
    imageUrl: null,
    excerpt: `Texte vu ${stamp}`,
  });
  await postArticle(student, embedTag('species_observation', id)).expect(201);

  // Espèce non précisée : la date suffit à la reconnaître.
  const unknown = await createObservation({ owner: student, plantId: null });
  const added2 = await addTo(student, 'species_observation', unknown).expect(201);
  assert.equal(added2.body.import.title, 'Observation du 12/03/2026');
});

test('observation d’un autre compte, supprimée ou mal référencée : introuvable partout', async () => {
  const id = await createObservation({ owner: otherStudent, body: `Secret ${stamp}` });
  await assertUnreachable(student, 'species_observation', id, {
    query: stamp,
    secret: `Mésange ${stamp}`,
  });
  // Un valideur la lit dans sa file, mais elle n'entre pas dans son propre carnet.
  const validator = { token: adminToken };
  await addTo(validator, 'species_observation', id).expect(404);
  await postArticle(validator, embedTag('species_observation', id)).expect(400);

  for (const bad of ['abc', '1e3', '0', '-1', ` ${id}x`, `0${id}`, '99999999999999999999']) {
    await addTo(otherStudent, 'species_observation', bad).expect(404);
  }
  await execute('DELETE FROM species_observations WHERE id = ?', [id]);
  await addTo(otherStudent, 'species_observation', id).expect(404);
});

test('observation supprimée après l’ajout : titre gardé pour l’élève seulement', async () => {
  const id = await createObservation({ owner: boundStudent });
  await addTo(boundStudent, 'species_observation', id).expect(201);
  await execute('DELETE FROM species_observations WHERE id = ?', [id]);
  const item = await importOf(boundStudent, 'species_observation', id);
  assert.equal(item.title, `Mésange ${stamp} — 12/03/2026`);
  assert.equal(item.available, false);
  assert.equal(
    (await importOf(boundStudent, 'species_observation', id, classTeacher)).title,
    'Observation',
  );
});

test('observation : le lecteur du carnet suit la règle des observations', async () => {
  const id = await createObservation({ owner: boundStudent, body: `À valider ${stamp}` });
  await addTo(boundStudent, 'species_observation', id).expect(201);
  // Prof de classe, sans `observations.validate` : il sait qu'il y a une observation, sans plus.
  const seen = await importOf(boundStudent, 'species_observation', id, classTeacher);
  assert.equal(seen.title, 'Observation');
  assert.equal(seen.available, false);
  assert.deepEqual(await resolve(classTeacher, 'species_observation', id), {
    titles: {},
    cards: {},
  });
  // Valideur : il la lit, comme dans sa file d'examen.
  const validator = { token: adminToken };
  const read = await importOf(boundStudent, 'species_observation', id, validator);
  assert.equal(read.title, `Mésange ${stamp} — 12/03/2026`);
  assert.equal(read.available, true);
  const { cards } = await resolve(validator, 'species_observation', id);
  assert.match(cards[`species_observation|${id}`].excerpt, /À valider/);
});

test('observation : module éteint — plus d’ajout, titre gardé', async () => {
  const id = await createObservation({ owner: student });
  await addTo(student, 'species_observation', id).expect(201);
  await setSetting(OBSERVATIONS_MODULE, false);
  await assertUnreachable(student, 'species_observation', id, {
    query: stamp,
    secret: `Mésange ${stamp}`,
  });
  const item = await importOf(student, 'species_observation', id);
  assert.equal(item.title, `Mésange ${stamp} — 12/03/2026`);
  assert.equal(item.available, false);
});

// --- Clé d'identification ---

test('clé publiée : ajout, recherche, encart ; dépubliée : titre gardé, plus d’accès', async () => {
  const key = await createIdKey({ title: `Arbres ${stamp}` });
  const added = await addTo(student, 'id_key', key.id).expect(201);
  assert.equal(added.body.import.title, key.title);
  assert.deepEqual(await search(student, 'id_key', `arbres ${stamp}`), [
    { type: 'id_key', ref: key.id, title: key.title },
  ]);
  const { cards } = await resolve(student, 'id_key', key.id);
  assert.equal(cards[`id_key|${key.id}`].label, 'Clé d’identification');
  assert.equal(cards[`id_key|${key.id}`].excerpt, 'Description de la clé');
  await postArticle(student, embedTag('id_key', key.id)).expect(201);

  await execute('UPDATE id_keys SET is_published = 0, title = ? WHERE id = ?', [
    `Brouillon ${stamp}`,
    key.id,
  ]);
  const item = await importOf(student, 'id_key', key.id);
  assert.equal(item.title, key.title);
  assert.equal(item.available, false);
  assert.deepEqual(await resolve(student, 'id_key', key.id), { titles: {}, cards: {} });
});

test('clé non publiée, inexistante ou module éteint : introuvable partout', async () => {
  const draft = await createIdKey({ published: false, title: `Secrète ${stamp}` });
  await assertUnreachable(student, 'id_key', draft.id, {
    query: `secrète ${stamp}`,
    secret: draft.title,
  });
  await addTo(student, 'id_key', 'abc').expect(404);
  const key = await createIdKey({ title: `Module ${stamp}` });
  await setSetting(ID_KEYS_MODULE, false);
  await assertUnreachable(student, 'id_key', key.id, {
    query: `module ${stamp}`,
    secret: key.title,
  });
});

// --- Contrat commun ---

test('les types d’avant gardent leur règle : marquer comme appris, puis importer', async () => {
  await addTo(student, 'plant', String(plant.id)).expect(403);
  await addTo(student, 'marker', 'x').expect(400);
  const { FORETMAP_RESOURCE_TYPES } = require('../lib/shared/resourceQuestionGatingCore');
  assert.deepEqual([...FORETMAP_RESOURCE_TYPES], ['tutorial', 'plant', 'glossary']);
});

test('brouillon hors ligne : un encart devenu inaccessible ne le bloque pas et ne révèle rien', async () => {
  const id = await createObservation({ owner: otherStudent });
  const sent = await postArticle(student, `Texte.\n\n${embedTag('species_observation', id)}`, {
    client_uuid: `res-${crypto.randomUUID()}`,
  }).expect(201);
  assert.ok(!JSON.stringify(sent.body).includes(`Mésange ${stamp}`));
  assert.deepEqual(await resolve(student, 'species_observation', id), { titles: {}, cards: {} });
});

test('lecture du carnet : le nombre de requêtes ne dépend pas du nombre d’éléments', async (t) => {
  const reader = await createAccount();
  const lib = require('../lib/fmUserJournal');
  const req = { auth: { userId: reader.id, permissions: [] }, get: () => null, hostname: '' };
  const addMany = async (count) => {
    for (let i = 0; i < count; i += 1) {
      const zone = await fx.createZone({ mapId, name: `Lot ${stamp} ${fx.uid('z')}` });
      const obs = await createObservation({ owner: reader });
      const key = await createIdKey();
      const p = await fx.createPlant();
      for (const [type, ref] of [
        ['zone', zone.id],
        ['species_observation', obs],
        ['id_key', key.id],
        ['plant', String(p.id)],
      ]) {
        await execute(
          `INSERT INTO user_journal_imports (user_id, resource_type, resource_ref, title, created_at)
           VALUES (?, ?, ?, 'Titre', NOW())`,
          [reader.id, type, ref],
        );
      }
    }
  };
  const countQueries = async (t) => {
    const spy = t.mock.method(database.pool, 'execute');
    const imports = await lib.getUserJournalImports(reader.id, { req });
    const queries = spy.mock.callCount();
    spy.mock.restore();
    return { count: imports.length, available: imports.filter((i) => i.available).length, queries };
  };
  await addMany(1);
  await countQueries(t);
  const small = await countQueries(t);
  await addMany(8);
  await countQueries(t); // réglages et périmètre remis en cache après les écritures
  const large = await countQueries(t);
  assert.equal(small.count, 4);
  assert.equal(large.count, 36);
  assert.equal(large.available, 36);
  assert.equal(large.queries, small.queries);
});
