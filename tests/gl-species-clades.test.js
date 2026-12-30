'use strict';

/**
 * Groupes emboîtés sur les espèces de G&L (T27) : colonne et rattachement de la migration 451, et
 * `GET /api/gl/species/:code/clade-path`.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const {
  initSchema,
  execute,
  queryOne,
  queryAll,
  withTransaction,
  splitSqlStatements,
} = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');

const MIGRATION = splitSqlStatements(
  fs.readFileSync(path.join(__dirname, '../migrations/451_gl_species_clades.sql'), 'utf8'),
);
const RATTACHER = MIGRATION.filter((s) => /SET clade_id/.test(s));
const CORRIGER = MIGRATION.filter((s) => /SET (attribute_simple|anecdote)/.test(s));

/** Textes que la migration 451 remplace : `[groupe, texte des migrations 381 et 388, début du nouveau]`. */
const TEXTES = [
  [
    'tetrapodes',
    "Squelette à l'intérieur du corps et quatre membres : pattes, ailes ou nageoires charnues",
    'Quatre membres',
  ],
  [
    'actinopterygiens',
    "Ils vivent dans l'eau et nagent avec des nageoires ; corps souvent couvert d'écailles",
    'Des nageoires et des branchies',
  ],
  [
    'champignons',
    'Ni plantes ni animaux : jamais verts, ils absorbent leur nourriture là où ils poussent',
    'Ni plantes ni animaux\u00a0: ils absorbent',
  ],
  [
    'amphibiens',
    "Peau nue et humide ; les petits, les têtards, vivent dans l'eau",
    'Peau nue, sans écailles',
  ],
];
const DRYAS_AVANT =
  'Elle a donné son nom au Dryas, période climatique froide du début de notre ère.';

const stamp = Date.now();
const suffixe = String(stamp).slice(-8);
const CODES = {
  papillon: `TA${suffixe}`,
  sans: `TB${suffixe}`,
  archivee: `TC${suffixe}`,
  creee: `TD${suffixe}`,
};
let adminToken = '';
let joueurToken = '';

before(async () => {
  await initSchema();
  await execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('sahara', 'Sahara')");
  for (const [cle, clade, statut] of [
    ['papillon', 'insectes', 'actif'],
    ['sans', null, 'actif'],
    ['archivee', 'insectes', 'inactif'],
  ]) {
    await execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut, clade_id)
       VALUES (?, 'sahara', 'faune', ?, ?, ?)`,
      [CODES[cle], `Essai ${cle}`, statut, clade],
    );
  }
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, 'MJ Clades', 'admin', 1, NOW(), NOW())`,
    [`clades.admin.${stamp}@ecole.local`],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ?', [
    `clades.admin.${stamp}@ecole.local`,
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
    [`Classe Clades ${stamp}`, admin.id],
  );
  const classe = await queryOne('SELECT id FROM gl_classes WHERE name = ?', [
    `Classe Clades ${stamp}`,
  ]);
  await execute(
    `INSERT INTO gl_players (class_id, pseudo, legacy_password_hash, is_active, created_at, updated_at)
     VALUES (?, ?, 'x', 1, NOW(), NOW())`,
    [classe.id, `clades-player-${stamp}`],
  );
  const joueur = await queryOne('SELECT id FROM gl_players WHERE pseudo = ?', [
    `clades-player-${stamp}`,
  ]);
  joueurToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(joueur.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
  });
});

after(async () => {
  await execute('DELETE FROM gl_species WHERE species_code IN (?, ?, ?, ?)', Object.values(CODES));
});

const fil = (code, token, query = '') => {
  const r = request(app).get(`/api/gl/species/${code}/clade-path${query}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

test('le fil d’un élève : grands groupes du collège, libellés et caractères simples', async () => {
  await fil(CODES.papillon).expect(401);
  const res = await fil(CODES.papillon, joueurToken).expect(200);
  assert.equal(res.body.collapsed, true);
  assert.deepEqual(
    res.body.path.map((n) => n.id),
    ['vivant', 'metazoaires', 'arthropodes', 'insectes'],
  );
  assert.equal(res.body.path[1].name, 'Animaux');
  for (const n of res.body.path) assert.ok(n.shared_attribute, `${n.id} sans caractère partagé`);

  const complet = await fil(CODES.papillon, joueurToken, '?profile=complet').expect(200);
  assert.ok(complet.body.path.some((n) => n.id === 'eucaryotes'));
});

test('sans groupe : fil vide ; inconnue ou archivée : 404 pour un élève', async () => {
  const vide = await fil(CODES.sans, joueurToken).expect(200);
  assert.deepEqual(vide.body.path, []);
  await fil('INCONNUE', joueurToken).expect(404);
  await fil(CODES.archivee, joueurToken).expect(404);
  await fil(CODES.archivee, adminToken).expect(200);
});

test('la fiche et la liste disent le groupe ; une modification de la fiche le garde', async () => {
  const lire = (chemin, token) =>
    request(app).get(chemin).set('Authorization', `Bearer ${token}`).expect(200);
  const fiche = await lire(`/api/gl/species/${CODES.papillon}`, joueurToken);
  assert.equal(fiche.body.species.clade_id, 'insectes');
  const liste = await lire('/api/gl/species?biomeSlug=sahara', joueurToken);
  const ligne = liste.body.items.find((e) => e.species_code === CODES.papillon);
  assert.equal(ligne.clade_id, 'insectes');

  const admin = await lire(`/api/gl/admin/species/${CODES.papillon}`, adminToken);
  await request(app)
    .put(`/api/gl/admin/species/${CODES.papillon}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...admin.body.species,
      clade_id: undefined,
      nom_commun: 'Essai renommé',
      expected_revision: admin.body.edit_revision,
    })
    .expect(200);
  const apres = await queryOne(
    'SELECT nom_commun, clade_id FROM gl_species WHERE species_code = ?',
    [CODES.papillon],
  );
  assert.deepEqual({ ...apres }, { nom_commun: 'Essai renommé', clade_id: 'insectes' });
});

test('l’éditeur : liste des groupes, choix, retrait ; un groupe inconnu est refusé', async () => {
  const lister = (token) =>
    request(app).get('/api/gl/admin/clades').set('Authorization', `Bearer ${token}`);
  await lister(joueurToken).expect(403);
  const { items } = (await lister(adminToken).expect(200)).body;
  const insectes = items.find((g) => g.id === 'insectes');
  assert.deepEqual(insectes, {
    id: 'insectes',
    parent_id: 'arthropodes',
    name: 'Insectes',
    label_simple: 'Insectes',
  });

  const url = `/api/gl/admin/species/${CODES.sans}`;
  const ecrire = (corps) =>
    request(app)
      .put(url)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ biome_slug: 'sahara', type: 'faune', nom_commun: 'Essai sans', ...corps });
  const pose = await ecrire({ clade_id: 'oiseaux' }).expect(200);
  assert.equal(pose.body.species.clade_id, 'oiseaux');
  // Une écriture sans ce champ (tableur, ancien écran) garde le groupe.
  assert.equal((await ecrire({}).expect(200)).body.species.clade_id, 'oiseaux');

  const refus = await ecrire({ clade_id: 'inconnu', nom_commun: 'Jamais écrit' }).expect(400);
  assert.equal(refus.body.details[0].field, 'clade_id');
  const intact = await queryOne(
    'SELECT nom_commun, clade_id FROM gl_species WHERE species_code = ?',
    [CODES.sans],
  );
  assert.deepEqual({ ...intact }, { nom_commun: 'Essai sans', clade_id: 'oiseaux' });

  assert.equal((await ecrire({ clade_id: '' }).expect(200)).body.species.clade_id, null);
});

test('l’éditeur : une espèce créée avec son groupe', async () => {
  const cree = await request(app)
    .post('/api/gl/admin/species')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      species_code: CODES.creee,
      biome_slug: 'sahara',
      type: 'faune',
      nom_commun: 'Essai créé',
      clade_id: 'mammiferes',
    })
    .expect(201);
  assert.equal(cree.body.species.clade_id, 'mammiferes');
  const lu = await fil(CODES.creee, joueurToken).expect(200);
  assert.equal(lu.body.path.at(-1).id, 'mammiferes');
});

test('migration 451 : rejouée, elle ne change rien et garde un groupe posé à la main', async () => {
  const annuler = new Error('annuler');
  const lire = (tx) =>
    tx.queryAll('SELECT species_code, clade_id FROM gl_species ORDER BY species_code');
  const [fennec] = await queryAll("SELECT id FROM gl_species WHERE species_code = 'SP0001'");
  await assert.rejects(
    withTransaction(async (tx) => {
      if (!fennec) {
        await tx.execute(
          `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun)
           VALUES ('SP0001', 'sahara', 'faune', 'Fennec')`,
        );
      }
      await tx.execute("UPDATE gl_species SET clade_id = NULL WHERE species_code = 'SP0001'");
      for (const sql of RATTACHER) await tx.execute(sql);
      const premier = await lire(tx);
      const groupe = premier.find((e) => e.species_code === 'SP0001').clade_id;
      assert.ok(['carnivores', 'mammiferes'].includes(groupe), `groupe du fennec : ${groupe}`);
      for (const sql of RATTACHER) await tx.execute(sql);
      assert.deepEqual(await lire(tx), premier);

      await tx.execute("UPDATE gl_species SET clade_id = 'vivant' WHERE species_code = 'SP0001'");
      for (const sql of RATTACHER) await tx.execute(sql);
      const garde = (await lire(tx)).find((e) => e.species_code === 'SP0001');
      assert.equal(garde.clade_id, 'vivant');
      throw annuler;
    }),
    (e) => e === annuler,
  );
});

test('migration 451 : textes corrigés, avec ou sans insécable ; une retouche à la main reste', async () => {
  assert.equal(CORRIGER.length, TEXTES.length + 1);
  const annuler = new Error('annuler');
  const lire = async (tx, id) =>
    (await tx.queryOne('SELECT attribute_simple AS t FROM clades WHERE id = ?', [id])).t;
  const poser = (tx, id, texte) =>
    tx.execute('UPDATE clades SET attribute_simple = ? WHERE id = ?', [texte, id]);
  const corriger = async (tx) => {
    for (const sql of CORRIGER) await tx.execute(sql);
  };
  await assert.rejects(
    withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, anecdote)
         VALUES ('SP0064', 'sahara', 'flore', 'Dryade', ?)
         ON DUPLICATE KEY UPDATE anecdote = VALUES(anecdote)`,
        [DRYAS_AVANT],
      );
      for (const [id, avant, apres] of TEXTES) {
        for (const pose of [avant, avant.replace(/ ([:;])/g, '\u00a0$1')]) {
          await poser(tx, id, pose);
          await corriger(tx);
          const texte = await lire(tx, id);
          assert.ok(texte.startsWith(apres), `${id} : ${texte}`);
          assert.equal(findForbiddenString(texte), null, texte);
          await corriger(tx);
          assert.equal(await lire(tx, id), texte);
        }
        await poser(tx, id, `${avant}.`);
        await corriger(tx);
        assert.equal(await lire(tx, id), `${avant}.`);
      }
      const dryade = () =>
        tx.queryOne("SELECT anecdote FROM gl_species WHERE species_code = 'SP0064'");
      const { anecdote } = await dryade();
      assert.match(anecdote, /dernière glaciation, il y a environ 12 000 ans\.$/);
      assert.equal(findForbiddenString(anecdote), null);
      await tx.execute("UPDATE gl_species SET anecdote = 'À moi' WHERE species_code = 'SP0064'");
      await corriger(tx);
      assert.equal((await dryade()).anecdote, 'À moi');
      throw annuler;
    }),
    (e) => e === annuler,
  );
});

test('un groupe supprimé laisse la fiche, sans groupe', async () => {
  const id = `essai_${suffixe}`;
  await execute(
    "INSERT INTO clades (id, parent_id, name, shared_attribute) VALUES (?, 'insectes', 'Essai', 'Essai')",
    [id],
  );
  await execute('UPDATE gl_species SET clade_id = ? WHERE species_code = ?', [id, CODES.sans]);
  await execute('DELETE FROM clades WHERE id = ?', [id]);
  const row = await queryOne('SELECT clade_id FROM gl_species WHERE species_code = ?', [
    CODES.sans,
  ]);
  assert.equal(row.clade_id, null);
});
