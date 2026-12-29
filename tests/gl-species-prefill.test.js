'use strict';

/**
 * Pré-saisie des espèces de G&L (T23) : les deux routes `/api/gl/species/*` (droits, erreurs,
 * réponse du service commun) et la correspondance entre les champs proposés et `gl_species`.
 * `fetch` est toujours remplacé : aucun appel réseau.
 */

require('./helpers/setup');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { SPECIES_AUTOFILL_FIELD_KEYS } = require('../lib/speciesAutofill');

const stamp = Date.now();
const vraiFetch = global.fetch;
const environnement = {
  flag: process.env.SPECIES_AUTOFILL_PLANTNET,
  cle: process.env.PLANTNET_API_KEY,
};
let adminToken = '';
let lecteurToken = '';
let prefill;

before(async () => {
  await initSchema();
  prefill = await import(
    pathToFileURL(path.join(__dirname, '../src/gl/utils/glSpeciesPrefill.js')).href
  );
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, 'MJ Prefill', 'admin', 1, NOW(), NOW())`,
    [`prefill.admin.${stamp}@ecole.local`],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [
    `prefill.admin.${stamp}@ecole.local`,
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
    [`Classe Prefill ${stamp}`, admin.id],
  );
  const classe = await queryOne('SELECT id FROM gl_classes WHERE name = ? LIMIT 1', [
    `Classe Prefill ${stamp}`,
  ]);
  await execute(
    `INSERT INTO gl_players (class_id, pseudo, legacy_password_hash, is_active, created_at, updated_at)
     VALUES (?, ?, 'x', 1, NOW(), NOW())`,
    [classe.id, `prefill-player-${stamp}`],
  );
  const joueur = await queryOne('SELECT id FROM gl_players WHERE pseudo = ? LIMIT 1', [
    `prefill-player-${stamp}`,
  ]);
  lecteurToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(joueur.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
  });
});

afterEach(() => {
  global.fetch = vraiFetch;
  for (const [nom, valeur] of [
    ['SPECIES_AUTOFILL_PLANTNET', environnement.flag],
    ['PLANTNET_API_KEY', environnement.cle],
  ]) {
    if (valeur === undefined) delete process.env[nom];
    else process.env[nom] = valeur;
  }
});

const PIXEL = `data:image/png;base64,${Buffer.from([1, 2, 3, 4]).toString('base64')}`;
const autofill = (q, token) => {
  const r = request(app).get(`/api/gl/species/autofill?q=${encodeURIComponent(q)}&sources=gbif`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
const identifier = (body, token) => {
  const r = request(app).post('/api/gl/species/plantnet-identify').send(body);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

test('pré-saisie et Pl@ntNet : réservés à la gestion des contenus', async () => {
  global.fetch = async () => assert.fail('aucun appel externe attendu');
  await autofill('fennec').expect(401);
  await identifier({ images: [] }).expect(401);
  await autofill('fennec', lecteurToken).expect(403);
  await identifier({ images: [] }, lecteurToken).expect(403);
});

test('GET /species/autofill : même contrat que ForetMap, sans rien écrire', async () => {
  const avant = await queryAll('SELECT COUNT(*) AS n FROM gl_species');
  global.fetch = async (url) => {
    if (!String(url).includes('api.gbif.org/v1/species/match')) {
      throw new Error(`URL inattendue: ${url}`);
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          usageKey: 5219303,
          confidence: 98,
          canonicalName: 'Vulpes zerda',
          scientificName: 'Vulpes zerda (Zimmermann, 1780)',
          kingdom: 'Animalia',
          order: 'Carnivora',
          family: 'Canidae',
          genus: 'Vulpes',
        };
      },
    };
  };
  await autofill('v', adminToken).expect(400);
  const res = await autofill(`vulpes zerda ${stamp}`, adminToken).expect(200);
  assert.equal(res.body.fields.scientific_name, 'Vulpes zerda (Zimmermann, 1780)');
  assert.equal(res.body.field_sources.scientific_name.source, 'gbif');

  const propositions = prefill.glSpeciesPrefillPropositions(res.body, { nom_scientifique: '' });
  const parChamp = Object.fromEntries(propositions.map((p) => [p.champ, p]));
  assert.equal(parChamp.nom_scientifique.valeur, 'Vulpes zerda');
  assert.equal(parChamp.famille.valeur, 'Canidae');
  assert.match(parChamp.taxon_source_url.valeur, /gbif\.org\/species\/5219303/);
  assert.equal(parChamp.taxon_source_url.valeurs.taxon_source, 'GBIF');

  assert.deepEqual(await queryAll('SELECT COUNT(*) AS n FROM gl_species'), avant);
});

test('POST /species/plantnet-identify : refus sans image, prédictions, panne', async () => {
  process.env.SPECIES_AUTOFILL_PLANTNET = '1';
  process.env.PLANTNET_API_KEY = ['cle', 'factice'].join('-');
  global.fetch = async () => assert.fail('aucun appel externe attendu');
  const vide = await identifier({ images: [] }, adminToken).expect(400);
  assert.ok(vide.body.error);

  global.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        results: [
          {
            score: 0.91,
            species: {
              scientificNameWithoutAuthor: 'Bellis perennis',
              commonNames: ['Pâquerette'],
              family: { scientificNameWithoutAuthor: 'Asteraceae' },
            },
          },
        ],
      };
    },
    async text() {
      return JSON.stringify(await this.json());
    },
  });
  const ok = await identifier({ images: [{ organ: 'flower', imageData: PIXEL }] }, adminToken);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.predictions[0].scientificNameWithoutAuthor, 'Bellis perennis');

  global.fetch = async () => {
    throw new Error('réseau coupé');
  };
  const panne = await identifier({ images: [{ organ: 'flower', imageData: PIXEL }] }, adminToken);
  assert.ok(panne.status >= 400);
  assert.ok(panne.body.error);
});

test('chaque champ proposé par le service est rangé dans gl_species ou écarté avec sa raison', async () => {
  const ranges = prefill.GL_SPECIES_PREFILL_FIELDS.map((f) => f.cle);
  const ecartes = Object.keys(prefill.GL_SPECIES_PREFILL_IGNORED);
  const connus = [...ranges, ...ecartes, prefill.GL_SPECIES_PREFILL_SOURCES_KEY];
  const texte = SPECIES_AUTOFILL_FIELD_KEYS.filter((cle) => !/^photo/.test(cle));
  assert.deepEqual([...connus].sort(), [...texte].sort());

  const colonnes = new Set(
    (await queryAll('SHOW COLUMNS FROM gl_species')).map((c) => c.Field || c.field),
  );
  const visees = prefill.GL_SPECIES_PREFILL_FIELDS.map((f) => f.champ);
  assert.deepEqual(
    visees.filter((c) => !colonnes.has(c)),
    [],
  );
});

test('un champ rempli garde sa valeur visible, un champ identique n’est pas proposé', () => {
  const resultat = {
    fields: { name: 'Fennec', scientific_name: 'Vulpes zerda', size: 'x'.repeat(300) },
    field_sources: { name: { source: 'wikipedia', confidence: 0.8 } },
    sources: [{ source: 'wikipedia', source_url: 'https://fr.wikipedia.org/wiki/Renard_fennec' }],
  };
  const form = { nom_commun: 'Renard des sables', nom_scientifique: 'Vulpes zerda' };
  const props = prefill.glSpeciesPrefillPropositions(resultat, form);
  assert.deepEqual(
    props.map((p) => p.champ),
    ['nom_commun', 'taille_adulte', 'wikipedia_url'],
  );
  assert.equal(props[0].actuelle, 'Renard des sables');
  assert.equal(props[0].source, 'wikipedia');
  assert.equal(props[1].valeur.length, 120);
  assert.match(props[1].remarque, /Coupé à 120/);

  // Rien de choisi : le formulaire est inchangé ; un choix n'écrit que ses champs.
  assert.deepEqual(prefill.reprendreDansLeFormulaire(form, []), form);
  assert.deepEqual(prefill.reprendreDansLeFormulaire(form, [props[2]]), {
    ...form,
    wikipedia_url: 'https://fr.wikipedia.org/wiki/Renard_fennec',
    wikipedia_title: 'Renard_fennec',
  });
});

test('le nom scientifique proposé perd son auteur', () => {
  const cas = {
    'Vulpes zerda (Zimmermann, 1780)': 'Vulpes zerda',
    'Quercus robur L.': 'Quercus robur',
    'Panthera tigris tigris (Linnaeus, 1758)': 'Panthera tigris tigris',
    'Brassica oleracea var. capitata L.': 'Brassica oleracea var. capitata',
    'Glomus Tul. & C.Tul., 1844': 'Glomus',
    'Cedrus atlantica (Endl.) Manetti ex Carrière': 'Cedrus atlantica',
    'Aloe vera de Vries': 'Aloe vera',
  };
  for (const [brut, attendu] of Object.entries(cas)) {
    assert.equal(prefill.nomScientifiqueSansAuteur(brut), attendu);
  }
});

test('une photo reprise emporte son crédit et sa licence, jamais ceux de l’ancienne', () => {
  const form = { photo_url: 'https://a.test/1.jpg', photo_licence_url: 'https://licence.test' };
  const photos = prefill.glSpeciesPrefillPhotos(
    {
      photos: [
        { url: 'https://a.test/1.jpg', credit: 'déjà là' },
        { url: 'http://a.test/2.jpg' },
        { url: 'https://a.test/3.jpg', credit: 'Mina', license: 'CC BY 4.0', source: 'gbif' },
        { url: 'https://a.test/3.jpg', credit: 'doublon' },
      ],
    },
    form,
  );
  assert.equal(photos.length, 1);
  assert.deepEqual(prefill.reprendreDansLeFormulaire(form, photos), {
    photo_url: 'https://a.test/3.jpg',
    photo_credit: 'Mina',
    photo_licence: 'CC BY 4.0',
    photo_licence_url: '',
  });
});
