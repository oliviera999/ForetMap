'use strict';

/**
 * Corrections visuelles G&L, étape 16 : la copie locale des photos d'espèces
 * (`lib/glSpeciesPhoto.js`, `scripts/gl-rapatrier-photos.js`, routes des espèces).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const request = require('supertest');
const sharp = require('sharp');
const { app } = require('../server');
const db = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { createGlAdmin } = require('./helpers/glFixtures');
const photo = require('../lib/glSpeciesPhoto');
const script = require('../scripts/gl-rapatrier-photos');

const { execute, queryOne, initSchema } = db;
const stamp = String(Date.now()).slice(-6);
const biome = `biome-photo-${stamp}`;
const SOURCE =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Fennec.jpg/960px-Fennec.jpg';
const CONTACT = 'https://exemple.invalid/contact';
let dossier = '';
let jeton = '';

const reponse = ({ status = 200, type = 'image/png', corps = Buffer.alloc(0), entetes = {} }) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (nom) => ({ 'content-type': type, ...entetes })[nom.toLowerCase()] ?? null },
  arrayBuffer: async () => corps,
});

/** Base restreinte aux espèces du test : le script balaie toute la table. */
const baseDuTest = {
  queryAll: async () =>
    db.queryAll(
      'SELECT species_code, nom_commun, photo_url, photo_locale FROM gl_species WHERE biome_slug = ? ORDER BY species_code',
      [biome],
    ),
  execute: (...args) => execute(...args),
};

async function semer(code, nom, url) {
  await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, photo_url, photo_credit, photo_licence, statut, created_at, updated_at)
     VALUES (?, ?, 'faune', ?, ?, 'Une photographe', 'CC BY 4.0', 'actif', NOW(), NOW())`,
    [code, biome, nom, url],
  );
}

before(async () => {
  await initSchema();
  dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-photos-'));
  await execute(
    'INSERT INTO gl_biomes (slug, nom, order_index, created_at, updated_at) VALUES (?, ?, 99, NOW(), NOW())',
    [biome, `Biome ${stamp}`],
  );
  await semer(`PA${stamp}`, 'Fennec de test', SOURCE);
  await semer(`PB${stamp}`, 'Même photo', SOURCE);
  await semer(`PC${stamp}`, 'Sans photo', null);
  // Son propre compte : la suite passe aussi seule, sur une base neuve.
  const admin = await createGlAdmin();
  jeton = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
  });
});

after(async () => {
  await execute('DELETE FROM gl_species WHERE biome_slug = ?', [biome]);
  await execute('DELETE FROM gl_biomes WHERE slug = ?', [biome]);
  fs.rmSync(dossier, { recursive: true, force: true });
});

test('la copie suit sa source : servie tant que photo_url ne change pas', () => {
  const locale = photo.valeurPhotoLocale('SP0001', SOURCE);
  assert.match(locale, /^\/uploads\/gl_species\/SP0001\.webp\?s=[0-9a-f]{10}$/);
  const row = { photo_url: SOURCE, photo_locale: locale };
  assert.equal(photo.photoLocaleAJour(row), locale);
  assert.equal(photo.photoAAfficher(row), locale);
  const changee = { ...row, photo_url: SOURCE.replace('Fennec', 'Autre') };
  assert.equal(photo.photoLocaleAJour(changee), null);
  assert.equal(photo.photoAAfficher(changee), changee.photo_url);
  assert.equal(photo.photoLocaleAJour({ photo_url: null, photo_locale: locale }), null);
  assert.equal(photo.valeurPhotoLocale('../etc', SOURCE), null);
});

test('la vignette demandée a la même adresse que celle de l’écran', async () => {
  const front = await import(
    pathToFileURL(path.join(__dirname, '..', 'src/shared/privacy/externalAssets.js')).href
  );
  const originale = 'https://upload.wikimedia.org/wikipedia/commons/9/93/Mandril.jpg';
  for (const url of [SOURCE, originale, originale.replace('.jpg', '.svg')]) {
    assert.equal(photo.adressesARapatrier(url)[0], front.wikimediaThumbUrl(url, 500));
  }
  assert.deepEqual(photo.adressesARapatrier(originale).slice(1), [originale]);
  assert.deepEqual(photo.adressesARapatrier('https://exemple.invalid/a.jpg'), [
    'https://exemple.invalid/a.jpg',
  ]);
  assert.deepEqual(photo.adressesARapatrier('http://exemple.invalid/a.jpg'), []);
});

test('à blanc par défaut : rien n’est téléchargé ni écrit, les espèces sans photo sont listées', async () => {
  assert.equal(script.lireOptions([], {}).apply, false);
  assert.equal(script.lireOptions(['--delai=10'], {}).delaiMs, 3000);
  const bilan = await script.rapatrier(
    baseDuTest,
    {},
    {
      dossier,
      chercher: async () => assert.fail('aucun appel attendu'),
    },
  );
  assert.equal(bilan.aFaire, 2);
  assert.deepEqual(bilan.sansPhoto, [{ code: `PC${stamp}`, nom: 'Sans photo' }]);
  assert.match(script.phrasesDuBilan(bilan).join('\n'), new RegExp(`PC${stamp} : Sans photo`));
  assert.deepEqual(fs.readdirSync(dossier), []);
});

test('--apply sans adresse de contact : refusé avant tout appel', async () => {
  await assert.rejects(script.rapatrier(baseDuTest, { apply: true }, { dossier }), /contact/);
});

test('refus répétés de la source : Retry-After respecté, puis arrêt sans rien écrire', async () => {
  const pauses = [];
  const bilan = await script.rapatrier(
    baseDuTest,
    { apply: true, contact: CONTACT },
    {
      dossier,
      dormir: async (ms) => pauses.push(ms),
      chercher: async () => reponse({ status: 429, entetes: { 'retry-after': '7' } }),
    },
  );
  assert.deepEqual(pauses, [7000, 7000]);
  assert.match(bilan.arret, /429/);
  assert.equal(bilan.faites, 0);
  assert.equal(script.lireRetryAfter(''), 60_000);
});

test('une image qui bloque se passe avec --sauf ; un échec ne consomme pas la limite', async () => {
  const codes = [`PA${stamp}`, `PB${stamp}`];
  assert.deepEqual(script.lireOptions([`--sauf=${codes.join(', ')}`], {}).sauf, codes);
  const outils = (chercher) => ({ dossier, dormir: async () => {}, chercher });
  const passees = await script.rapatrier(
    baseDuTest,
    { apply: true, contact: CONTACT, sauf: codes },
    outils(async () => assert.fail('aucun appel attendu')),
  );
  assert.equal(passees.aFaire, 0);
  // Coupure pendant la lecture de l'image : l'adresse suivante est essayée, l'échec est dit.
  let appels = 0;
  const coupee = await script.rapatrier(
    baseDuTest,
    { apply: true, contact: CONTACT, limite: 1 },
    outils(async () => {
      appels += 1;
      return {
        ...reponse({}),
        arrayBuffer: async () => {
          throw new Error('coupure');
        },
      };
    }),
  );
  assert.equal(coupee.echecs.length, 2);
  assert.equal(appels, 2 * photo.adressesARapatrier(SOURCE).length);
});

test('copie : WebP de 500 px, une seule demande pour deux espèces, reprise, routes servies', async () => {
  const corps = await sharp({
    create: { width: 1200, height: 600, channels: 3, background: '#336633' },
  })
    .png()
    .toBuffer();
  const appels = [];
  const chercher = async (url, options) => {
    appels.push({ url, agent: options.headers['User-Agent'] });
    // La vignette manque (original plus petit) : la source enregistrée prend la suite.
    return url.includes('/500px-') ? reponse({ status: 400 }) : reponse({ corps });
  };
  const outils = { dossier, dormir: async () => {}, chercher };
  const bilan = await script.rapatrier(baseDuTest, { apply: true, contact: CONTACT }, outils);
  assert.equal(bilan.faites, 2);
  assert.equal(appels.length, 2);
  assert.ok(appels.every((a) => a.agent.includes(CONTACT)));
  const fichier = path.join(dossier, 'gl_species', `PA${stamp}.webp`);
  const meta = await sharp(fichier).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 500, 250]);

  // Relance : tout est là, aucun appel.
  const encore = await script.rapatrier(baseDuTest, { apply: true, contact: CONTACT }, outils);
  assert.deepEqual([encore.dejaLa, encore.aFaire, appels.length], [2, 0, 2]);

  const lire = (chemin) =>
    request(app).get(chemin).set('Authorization', `Bearer ${jeton}`).expect(200);
  const liste = (await lire(`/api/gl/species?biomeSlug=${biome}`)).body.items;
  const fennec = liste.find((e) => e.species_code === `PA${stamp}`);
  assert.equal(fennec.photo_locale, photo.valeurPhotoLocale(`PA${stamp}`, SOURCE));
  assert.equal(fennec.photo_url, SOURCE);
  assert.equal(fennec.photo_credit, 'Une photographe');
  assert.equal(fennec.photo_licence, 'CC BY 4.0');
  assert.equal(liste.find((e) => e.species_code === `PC${stamp}`).photo_locale, null);

  // La source change : la copie n'est plus servie, et sera refaite.
  await execute('UPDATE gl_species SET photo_url = ? WHERE species_code = ?', [
    SOURCE.replace('Fennec', 'Autre'),
    `PA${stamp}`,
  ]);
  const fiche = (await lire(`/api/gl/species/PA${stamp}`)).body.species;
  assert.equal(fiche.photo_locale, null);
  const row = await queryOne('SELECT photo_locale FROM gl_species WHERE species_code = ?', [
    `PA${stamp}`,
  ]);
  assert.ok(row.photo_locale, 'la ligne garde l’ancienne copie, seulement plus servie');
  assert.equal((await script.rapatrier(baseDuTest, {}, { dossier })).aFaire, 1);
});
