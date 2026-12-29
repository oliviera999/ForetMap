'use strict';

// Modifications concurrentes dans G&L (`lib/glEditRevision.js`) : un enregistrement parti d'une
// fiche modifiée depuis (autre prof, connecteur Claude, import) est refusé sans rien écrire.
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne, execute } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const { glEditRevision, withGlEditRevision } = require('../lib/glEditRevision');
const { withEditRevision } = require('../lib/editRevision');

const stamp = Date.now();
const N = String(stamp).slice(-6);
const CODES = {
  species: `SPR${N}`,
  spell: `SL9${N}`,
  term: `GLR${N}`,
  feuillet: `rev-${N}`,
  feuillet2: `rev-${N}-b`,
  qcm: `QRV${N}`,
  loreQcm: `LQRV${N}`,
};
let token;

const auth = (req) => req.set('Authorization', `Bearer ${token}`);

const choix = {
  choix_a: 'Un',
  choix_b: 'Deux',
  choix_c: 'Trois',
  choix_d: 'Quatre',
  choix_e: 'Cinq',
  reponse_correcte: 'A',
};

before(async () => {
  await initSchema();
  const { insertId } = await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, 'MJ révision', 'admin', 1, NOW(), NOW())`,
    [`edit.revision.${stamp}@ecole.local`],
  );
  token = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(insertId),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
  });
  for (const code of [CODES.feuillet, CODES.feuillet2]) {
    await execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, titre, texte, liasse, created_at, updated_at)
       VALUES (?, 'Titre', 'Texte', 'I', NOW(), NOW())`,
      [code],
    );
  }
});

after(async () => {
  await execute('DELETE FROM gl_species WHERE species_code = ?', [CODES.species]);
  await execute('DELETE FROM gl_spells WHERE spell_code = ?', [CODES.spell]);
  await execute('DELETE FROM gl_glossary_terms WHERE glossary_code = ?', [CODES.term]);
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?, ?)', [
    CODES.feuillet,
    CODES.feuillet2,
  ]);
  await execute('DELETE FROM gl_qcm_questions WHERE question_code = ?', [CODES.qcm]);
  await execute('DELETE FROM gl_qcm_lore_questions WHERE question_code = ?', [CODES.loreQcm]);
});

/** `create` absent : fiche posée en base par `before`. `field` : champ du corps et colonne. */
const RESOURCES = [
  {
    label: 'espèce',
    table: 'gl_species',
    key: 'species_code',
    code: CODES.species,
    base: '/api/gl/admin/species',
    field: 'nom_commun',
    body: { biome_slug: 'sahara', type: 'faune', nom_commun: 'Révision' },
    create: true,
  },
  {
    label: 'sort',
    table: 'gl_spells',
    key: 'spell_code',
    code: CODES.spell,
    base: '/api/gl/admin/spells',
    field: 'nom',
    body: { category_slug: 'vie', nom: 'Révision', statut: 'officiel' },
    create: true,
  },
  {
    label: 'terme du glossaire',
    table: 'gl_glossary_terms',
    key: 'glossary_code',
    code: CODES.term,
    base: '/api/gl/admin/glossary/terms',
    field: 'terme',
    body: { terme: `Révision ${N}`, categorie: 'ecologie', niveau: 'base', all_biomes: true },
    create: true,
  },
  {
    label: 'feuillet',
    table: 'gl_lore_feuillets',
    key: 'feuillet_code',
    code: CODES.feuillet,
    base: '/api/gl/lore/admin/feuillets',
    field: 'titre',
    body: { type: 'feuillet', titre: 'Titre', texte: 'Texte', liasse: 'I' },
  },
  {
    label: 'question de science',
    table: 'gl_qcm_questions',
    key: 'question_code',
    code: CODES.qcm,
    base: '/api/gl/admin/qcm/questions',
    field: 'question',
    slots: ['SELECT slug FROM gl_qcm_categories LIMIT 1', { biome_slug: 'sahara' }],
    body: { question: 'Révision ?', numero_dans_categorie: 9000 + (stamp % 900), ...choix },
    create: true,
  },
  {
    label: 'question du récit',
    table: 'gl_qcm_lore_questions',
    key: 'question_code',
    code: CODES.loreQcm,
    base: '/api/gl/lore/admin/qcm/questions',
    field: 'question',
    slots: [
      'SELECT categorie_slug AS slug FROM gl_qcm_lore_questions LIMIT 1',
      { chapitre_slug: 'tous' },
    ],
    body: {
      question: 'Révision ?',
      tier_lore: 'recit',
      numero_dans_categorie: 9000 + (stamp % 900),
      ...choix,
    },
    create: true,
  },
];

for (const r of RESOURCES) {
  test(`${r.label} : révision à jour acceptée, périmée refusée sans écriture`, async () => {
    const body = { ...r.body };
    if (r.slots) {
      const category = await queryOne(r.slots[0]);
      Object.assign(body, r.slots[1], { categorie_slug: category.slug });
    }
    const url = `${r.base}/${r.code}`;
    const valeur = async () =>
      (await queryOne(`SELECT ${r.field} AS v FROM ${r.table} WHERE ${r.key} = ?`, [r.code])).v;
    if (r.create) {
      const created = await auth(request(app).post(r.base))
        .send({ ...body, [r.key]: r.code })
        .expect(201);
      assert.ok(Number.isInteger(created.body.edit_revision));
    }

    const opened = (await auth(request(app).get(url)).expect(200)).body.edit_revision;
    assert.ok(Number.isInteger(opened) && opened >= 0);

    const ok = await auth(request(app).put(url))
      .send({ ...body, [r.field]: `Version A ${N}`, expected_revision: opened })
      .expect(200);
    const next = ok.body.edit_revision;
    assert.notStrictEqual(next, opened);
    assert.strictEqual(
      (await auth(request(app).get(url)).expect(200)).body.edit_revision,
      next,
      'la révision rendue est celle de la fiche relue',
    );

    const stale = await auth(request(app).put(url))
      .send({ ...body, [r.field]: `Version B ${N}`, expected_revision: opened })
      .expect(409);
    assert.strictEqual(stale.body.code, 'edit_conflict');
    assert.strictEqual(stale.body.current_revision, next);
    assert.match(stale.body.error, /modifiée par quelqu’un d’autre/);
    assert.strictEqual(await valeur(), `Version A ${N}`);

    // Écriture hors de l'éditeur, dans la même seconde (connecteur, SQL) : vue aussi.
    await execute(`UPDATE ${r.table} SET ${r.field} = ? WHERE ${r.key} = ?`, [
      `Connecteur ${N}`,
      r.code,
    ]);
    await auth(request(app).put(url))
      .send({ ...body, [r.field]: `Version C ${N}`, expected_revision: next })
      .expect(409);
    assert.strictEqual(await valeur(), `Connecteur ${N}`);

    await auth(request(app).put(url))
      .send({ ...body, [r.field]: `Version D ${N}`, expected_revision: 'abc' })
      .expect(400);
    await auth(request(app).put(url))
      .send({ ...body, [r.field]: `Version E ${N}` })
      .expect(200);
    assert.strictEqual(await valeur(), `Version E ${N}`, 'sans révision, l’écriture passe');
  });
}

test('deux enregistrements simultanés partis de la même révision : un seul passe', async () => {
  const url = `/api/gl/admin/species/${CODES.species}`;
  const opened = (await auth(request(app).get(url)).expect(200)).body.edit_revision;
  const put = (nom) =>
    auth(request(app).put(url)).send({
      biome_slug: 'sahara',
      type: 'faune',
      nom_commun: nom,
      expected_revision: opened,
    });
  const statuts = (await Promise.all([put(`Un ${N}`), put(`Deux ${N}`)])).map((r) => r.status);
  assert.deepStrictEqual(statuts.sort(), [200, 409]);
});

test('archivage : contrôlé avec révision, inchangé sans', async () => {
  for (const [url, colonne] of [
    [`/api/gl/admin/species/${CODES.species}`, 'species'],
    [`/api/gl/admin/glossary/terms/${CODES.term}`, 'term'],
    [`/api/gl/lore/admin/feuillets/${CODES.feuillet}`, 'feuillet'],
  ]) {
    const opened = (await auth(request(app).get(url)).expect(200)).body.edit_revision;
    await auth(request(app).patch(url))
      .send({ statut: 'inactif', expected_revision: opened + 1 })
      .expect(409);
    const done = await auth(request(app).patch(url))
      .send({ statut: 'inactif', expected_revision: opened })
      .expect(200);
    assert.strictEqual(done.body[colonne].statut, 'inactif');
    assert.notStrictEqual(done.body.edit_revision, opened);
    await auth(request(app).patch(url)).send({ statut: 'actif' }).expect(200);
  }
});

test('glossaire : un changement de biomes ou de termes liés compte comme une modification', async () => {
  const before1 = await glEditRevision('gl_glossary_terms', CODES.term);
  await execute('INSERT INTO gl_glossary_term_biomes (glossary_code, biome_slug) VALUES (?, ?)', [
    CODES.term,
    'sahara',
  ]);
  assert.notStrictEqual(await glEditRevision('gl_glossary_terms', CODES.term), before1);
});

test('feuillet : l’ancrage sur la carte n’est pas un conflit, l’ordre de la liasse suit', async () => {
  const url = `/api/gl/lore/admin/feuillets/${CODES.feuillet}`;
  const opened = (await auth(request(app).get(url)).expect(200)).body.edit_revision;
  const zone = await queryOne('SELECT id FROM gl_kingdom_zones LIMIT 1');
  if (zone) {
    await auth(request(app).put(`${url}/kingdom-zone`))
      .send({ kingdomZoneId: zone.id })
      .expect(200);
    assert.strictEqual(await glEditRevision('gl_lore_feuillets', CODES.feuillet), opened);
  }
  const updates = [
    { code: CODES.feuillet2, ordreLiasse: 41 },
    { code: CODES.feuillet, ordreLiasse: 42 },
  ];
  const reorder = (extra) =>
    auth(request(app).put('/api/gl/lore/admin/feuillets/reorder')).send({ updates, ...extra });
  await reorder({ open_code: CODES.feuillet, expected_revision: opened + 1 }).expect(409);
  const row = await queryOne('SELECT ordre_liasse FROM gl_lore_feuillets WHERE feuillet_code = ?', [
    CODES.feuillet2,
  ]);
  assert.notStrictEqual(Number(row.ordre_liasse), 41, 'rien n’est écrit');
  const done = await reorder({ open_code: CODES.feuillet, expected_revision: opened }).expect(200);
  assert.strictEqual(done.body.updated, 2);
  assert.strictEqual(
    done.body.edit_revision,
    await glEditRevision('gl_lore_feuillets', CODES.feuillet),
  );
  const libre = await reorder({}).expect(200);
  assert.strictEqual(libre.body.edit_revision, undefined);
});

test('sorts en masse : la révision du sort ouvert est contrôlée et rendue', async () => {
  const opened = await glEditRevision('gl_spells', CODES.spell);
  const bulk = (extra) =>
    auth(request(app).post('/api/gl/admin/spells/bulk')).send({
      codes: [CODES.spell],
      patch: { caster_kind: 'gnome' },
      ...extra,
    });
  await bulk({ open_code: CODES.spell, expected_revision: opened + 1 }).expect(409);
  const done = await bulk({ open_code: CODES.spell, expected_revision: opened }).expect(200);
  assert.strictEqual(done.body.updated, 1);
  assert.strictEqual(done.body.edit_revision, await glEditRevision('gl_spells', CODES.spell));
  await bulk({}).expect(200);
});

test('sort du grimoire : réglage contrôlé par la révision de sa fiche', async () => {
  const row = await queryOne('SELECT * FROM gl_spells WHERE tenir_v2 = 1 LIMIT 1');
  assert.ok(row, 'un sort du grimoire est semé');
  const url = `/api/gl/admin/spells/${row.spell_code}/tenir`;
  try {
    const opened = (await auth(request(app).get(url)).expect(200)).body.edit_revision;
    const done = await auth(request(app).put(url))
      .send({ nom: `Révision ${N}`, expected_revision: opened })
      .expect(200);
    assert.strictEqual(done.body.edit_revision, await glEditRevision('gl_spells', row.spell_code));
    const stale = await auth(request(app).put(url))
      .send({ nom: 'Écrasé', expected_revision: opened })
      .expect(409);
    assert.strictEqual(stale.body.code, 'edit_conflict');
  } finally {
    await execute('UPDATE gl_spells SET nom = ?, modifie_interface_at = ? WHERE spell_code = ?', [
      row.nom,
      row.modifie_interface_at,
      row.spell_code,
    ]);
  }
});

test('fiche introuvable : 404 habituel, avec ou sans révision', async () => {
  const url = '/api/gl/admin/species/SPINCONNU';
  const body = { biome_slug: 'sahara', type: 'faune', nom_commun: 'Personne' };
  await auth(request(app).put(url)).send(body).expect(404);
  await auth(request(app).put(url))
    .send({ ...body, expected_revision: 1 })
    .expect(404);
});

test('isolement : tables et jetons de chaque produit restent chez lui', async () => {
  await assert.rejects(
    withGlEditRevision('plants', 1, {}, async () => null),
    TypeError,
  );
  await assert.rejects(glEditRevision('tasks', 1), TypeError);
  await assert.rejects(
    withEditRevision('gl_species', 1, {}, async () => ({ status: 200, body: {} })),
    TypeError,
  );
  const tokenFm = await ensureAdminTeacherAuthToken();
  const revision = await glEditRevision('gl_species', CODES.species);
  const res = await request(app)
    .put(`/api/gl/admin/species/${CODES.species}`)
    .set('Authorization', `Bearer ${tokenFm}`)
    .send({ biome_slug: 'sahara', type: 'faune', nom_commun: 'FM', expected_revision: revision });
  assert.ok([401, 403].includes(res.status), `statut ${res.status}`);
  assert.strictEqual(await glEditRevision('gl_species', CODES.species), revision);
});
