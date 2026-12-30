'use strict';

/**
 * Migration 452 : six noms d'espèces remis à jour (fiches et questions), la photo de la liane à eau,
 * trois images de page qui montraient un autre milieu. Un second passage ne change rien, une
 * retouche à la main reste. Tout se joue dans une transaction annulée.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, withTransaction, splitSqlStatements } = require('../database');
const trameRanger = require('../data/gl/tenir/trame-ranger.json');
const trameReseaux = require('../data/gl/tenir/trame-reseaux.json');

const MIGRATION = splitSqlStatements(
  fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '452_gl_noms_especes_et_images.sql'),
    'utf8',
  ),
).filter((s) => !/^SET NAMES/i.test(s.trim()));

const GOBI = '/uploads/media-library/image/gl-biome-desert-froid-scene-gobi.png';
const TAIGA = '/uploads/media-library/image/gl-biome-taiga-scene-voyage.png';
const COUPE_HIVER = '/uploads/media-library/image/gl-coupe-toundra-neige-sol.png';
const PHOTO_BRESIL =
  'https://upload.wikimedia.org/wikipedia/commons/4/43/Tetracera_boomii_G._Aymard_C._-_Flickr_-_Alex_Popovkin%2C_Bahia%2C_Brazil_%2811%29.jpg';

const PHOTO_SAVANE =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/Acacia_tortilis_1.JPG/960px-Acacia_tortilis_1.JPG';

before(async () => {
  await initSchema();
});

async function dansUneTransactionAnnulee(faire) {
  const annuler = new Error('annuler');
  await assert.rejects(
    withTransaction(async (tx) => {
      await faire(tx);
      throw annuler;
    }),
    (err) => err === annuler,
  );
}

async function passer(tx) {
  for (const sql of MIGRATION) await tx.execute(sql);
}

async function poserEspece(tx, code, champs) {
  await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('landes', 'Landes')");
  await tx.execute('DELETE FROM gl_species WHERE species_code = ?', [code]);
  const ligne = {
    species_code: code,
    biome_slug: 'landes',
    type: 'flore',
    nom_commun: 'x',
    nom_scientifique: 'x',
    statut: 'actif',
    ...champs,
  };
  const cols = Object.keys(ligne);
  await tx.execute(
    `INSERT INTO gl_species (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    Object.values(ligne),
  );
}

const espece = (tx, code) => tx.queryOne('SELECT * FROM gl_species WHERE species_code = ?', [code]);

test('les six fiches prennent leur nom, la recherche aussi, et un second passage ne change rien', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    const avant = [
      ['SP0014', 'Acacia gommier', 'Vachellia tortilis', 'Acacia gommier, Vachellia tortilis'],
      ['SP0018', 'Sodome (pomme de Sodome)', 'Calotropis procera', 'Sodome, Calotropis procera'],
      ['SP0135', 'Nipa palm', 'Nypa fruticans', 'Nipa palm, Nypa fruticans'],
      ['SP0208', 'Festuca de Sibérie', 'Festuca valesiaca', 'Festuca de Sibérie, Festuca'],
      ['SP0233', 'Fauvette pitchou', 'Sylvia undata', 'Fauvette pitchou, Sylvia undata, Sylvia, x'],
      ['SP0236', 'Traquet pâtre', 'Saxicola rubicola', 'Traquet pâtre, Saxicola rubicola'],
    ];
    for (const [code, commun, latin, mots] of avant) {
      await poserEspece(tx, code, { nom_commun: commun, nom_scientifique: latin, mots_cles: mots });
    }
    const attendu = [
      [
        'SP0014',
        'Acacia raddiana',
        'Vachellia tortilis',
        'Acacia raddiana, Acacia gommier, Vachellia',
      ],
      [
        'SP0018',
        'Pommier de Sodome',
        'Calotropis procera',
        'Pommier de Sodome, Sodome, Calotropis',
      ],
      ['SP0135', 'Palmier nipa', 'Nypa fruticans', 'Palmier nipa, Nipa palm, Nypa'],
      [
        'SP0208',
        'Fétuque du Valais',
        'Festuca valesiaca',
        'Fétuque du Valais, Festuca de Sibérie, Festuca',
      ],
      ['SP0233', 'Fauvette pitchou', 'Curruca undata', 'Fauvette pitchou, Curruca undata, Curruca'],
      ['SP0236', 'Tarier pâtre', 'Saxicola rubicola', 'Tarier pâtre, Traquet pâtre, Saxicola'],
    ];
    for (let passage = 0; passage < 2; passage += 1) {
      await passer(tx);
      for (const [code, commun, latin, mots] of attendu) {
        const f = await espece(tx, code);
        assert.strictEqual(f.nom_commun, commun);
        assert.strictEqual(f.nom_scientifique, latin);
        assert.ok(f.mots_cles.startsWith(mots), `${code} : ${f.mots_cles}`);
      }
    }
  });
});

test('un nom retouché à la main reste', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    await poserEspece(tx, 'SP0236', { nom_commun: 'Tarier des landes', mots_cles: 'tarier' });
    await passer(tx);
    const f = await espece(tx, 'SP0236');
    assert.deepStrictEqual([f.nom_commun, f.mots_cles], ['Tarier des landes', 'tarier']);
  });
});

test('une question qui cite les anciens noms suit, dans tous ses champs', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    await tx.execute("INSERT IGNORE INTO gl_biomes (slug, nom) VALUES ('landes', 'Landes')");
    await tx.execute("INSERT IGNORE INTO gl_qcm_categories (slug, nom) VALUES ('faune', 'Faune')");
    await tx.execute("DELETE FROM gl_qcm_questions WHERE question_code = 'GQCM0893'");
    await tx.execute(
      `INSERT INTO gl_qcm_questions
         (question_code, biome_slug, categorie_slug, numero_dans_categorie, question, choix_a, choix_b,
          choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, feedback_correct, feedback_a,
          tags, statut, created_at, updated_at)
       VALUES ('GQCM0893', 'landes', 'faune', 9893, 'Quel est le nom de « Fauvette pitchou » ?',
          'Saxicola rubicola', 'Sylvia undata', 'c', 'd', 'e', 'B', 'Sylvia undata',
          'Exact ! Sylvia undata : le genre (Sylvia) puis l''espèce.',
          'Une autre espèce : Traquet pâtre. Ici, la bonne réponse est Sylvia undata.',
          'traquet pâtre, nipa palm', 'actif', NOW(), NOW())`,
    );
    await passer(tx);
    const q = await tx.queryOne("SELECT * FROM gl_qcm_questions WHERE question_code = 'GQCM0893'");
    assert.deepStrictEqual([q.choix_b, q.reponse_texte], ['Curruca undata', 'Curruca undata']);
    assert.strictEqual(
      q.feedback_correct,
      "Exact ! Curruca undata : le genre (Curruca) puis l'espèce.",
    );
    assert.strictEqual(
      q.feedback_a,
      'Une autre espèce : Tarier pâtre. Ici, la bonne réponse est Curruca undata.',
    );
    assert.strictEqual(q.tags, 'tarier pâtre, palmier nipa');
  });
});

test('la liane à eau change de photo, avec son auteur ; la copie locale est à refaire', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    await poserEspece(tx, 'SP0043', {
      photo_url: PHOTO_BRESIL,
      photo_credit: 'Alex Popovkin',
      photo_locale: '/uploads/gl_species/SP0043.webp',
    });
    await passer(tx);
    const f = await espece(tx, 'SP0043');
    assert.match(f.photo_url, /photos\/612828813\/large\.jpg$/);
    assert.deepStrictEqual(
      [f.photo_credit, f.photo_licence, f.photo_locale],
      ['Ricardo Lima (iNaturalist)', 'CC0', null],
    );
  });
});

test('l’acacia du Sahara : photo et milieu du Sahara ; le lien du busard suit le nouveau nom', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    await poserEspece(tx, 'SP0014', {
      photo_url: PHOTO_SAVANE,
      observation_terrain:
        "Très commun en savane et dans les déserts de l'Afrique de l'Est. Silhouette en parasol reconnaissable.",
    });
    await poserEspece(tx, 'SP0110', { photo_url: PHOTO_SAVANE });
    await poserEspece(tx, 'SP0236', {});
    await tx.execute(
      `INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description)
       SELECT a.id, b.id, 'predation', 'Il attrape de petits oiseaux, comme le traquet pâtre.'
         FROM gl_species a JOIN gl_species b ON b.species_code = 'SP0236'
        WHERE a.species_code = 'SP0110'`,
    );
    await passer(tx);
    const f = await espece(tx, 'SP0014');
    assert.match(f.photo_url, /photos\/762170156\/large\.jpg$/);
    assert.match(f.observation_terrain, /^Au Sahara et au Sahel/);
    assert.strictEqual((await espece(tx, 'SP0110')).photo_url, PHOTO_SAVANE);
    const lien = await tx.queryOne(
      `SELECT i.description FROM gl_species_interactions i
         JOIN gl_species b ON b.id = i.to_species_id WHERE b.species_code = 'SP0236'`,
    );
    assert.strictEqual(lien.description, 'Il attrape de petits oiseaux, comme le tarier pâtre.');
  });
});

test('pages de la taïga et de la toundra d’été : l’image du bon milieu, sauf retouche', async () => {
  await dansUneTransactionAnnulee(async (tx) => {
    for (const slug of ['taiga', 'toundra']) {
      await tx.execute('INSERT IGNORE INTO gl_biomes (slug, nom) VALUES (?, ?)', [slug, slug]);
    }
    const codes = ['ep-I-12', 'ep-III-01', 'page-toundra-ete'];
    await tx.execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?, ?, ?)', codes);
    const poser = (code, biome, image, coupe) =>
      tx.execute(
        `INSERT INTO gl_lore_feuillets (feuillet_code, biome_slug, image_url, image_coupe_url)
         VALUES (?, ?, ?, ?)`,
        [code, biome, image, coupe],
      );
    await poser('ep-I-12', 'taiga', GOBI, null);
    await poser('ep-III-01', 'taiga', '/uploads/a-la-main.png', null);
    await poser('page-toundra-ete', 'toundra', null, COUPE_HIVER);
    await passer(tx);
    const lire = async (code) =>
      tx.queryOne(
        'SELECT image_url, image_coupe_url FROM gl_lore_feuillets WHERE feuillet_code = ?',
        [code],
      );
    assert.strictEqual((await lire('ep-I-12')).image_url, TAIGA);
    assert.strictEqual((await lire('ep-III-01')).image_url, '/uploads/a-la-main.png');
    assert.strictEqual((await lire('page-toundra-ete')).image_coupe_url, null);
  });
});

test('les catalogues de la Trame portent le même nom que la fiche', () => {
  const textes = JSON.stringify([trameRanger, trameReseaux]);
  assert.ok(!textes.includes('Acacia gommier'));
  assert.ok(textes.includes('Acacia raddiana'));
});
