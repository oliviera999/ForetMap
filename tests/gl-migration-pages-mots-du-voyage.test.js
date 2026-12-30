'use strict';

/**
 * Migration « pages, mots du voyage » (audit de l'interface G&L du 30/12/2026, T2) : « Les règles »
 * et « Le monde » disent « monde » et « sort ». Le test rejoue le fichier sur la page telle que la
 * prod la sert (quatre phrases coupées par un retour à la ligne) et telle qu'une base neuve la
 * reçoit, puis remet les pages en état. Le fichier est retrouvé par son suffixe.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, pool, splitSqlStatements } = require('../database');

const DOSSIER = path.join(__dirname, '..', 'migrations');
const SUFFIXE = '_gl_pages_mots_du_voyage.sql';

/** Les phrases d'avant ; `coupe` : le séparateur aux trois endroits que la prod coupe en deux. */
const reglesAvant = (coupe) =>
  `Gnomes & Licornes dure toute l'année. Ta caravane, c'est toute ta classe : elle traverse${coupe}Quatre mondes, de la forêt tropicale jusqu'aux Grands Froids. On joue chaque monde pendant un chapitre, quelques${coupe}minutes au début des séances.\n\n## Le but\n\nElle reste devant le voile. Il n'y a${coupe}pas d'équipe gagnante : tout le monde avance ensemble.\n\n- Au début de chaque chapitre, tu rejoins une équipe de quatre ou cinq.\n- Elles servent à lancer des sortilèges, seul ou en équipe, et au Marché.\n\nÀ la fin d'un chapitre, la caravane arrive au camp.\n\n## Mon sac\n\nTon sac est ton espace à toi : ton expédition, tes défis, tes sortilèges, tes badges, et ce que tu peux faire entre deux séances.`;
const REGLES_APRES =
  "Gnomes & Licornes dure toute l'année. Ta caravane, c'est toute ta classe : elle traverse quatre mondes, de la forêt tropicale jusqu'aux Grands Froids. On y joue quelques minutes, au début des séances.\n\n## Le but\n\nElle reste devant le voile. Toute la caravane avance ensemble.\n\n- Au début de chaque monde, tu rejoins une équipe de quatre ou cinq.\n- Elles servent à lancer des sorts, seul ou en équipe, et au Marché.\n\nÀ la fin d'un monde, la caravane arrive au camp.\n\n## Mon sac\n\nTon sac est ton espace à toi : ton expédition, tes défis, tes sorts, tes badges, et ce que tu peux faire entre deux séances.";

let fichier = null;
const origine = {};

const lire = async (slug) =>
  (await queryOne('SELECT body_markdown FROM gl_content_pages WHERE slug = ? LIMIT 1', [slug]))
    ?.body_markdown;
const poser = (slug, corps) =>
  execute('UPDATE gl_content_pages SET body_markdown = ? WHERE slug = ?', [corps, slug]);

async function jouerLaMigration() {
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(fs.readFileSync(fichier, 'utf8'))) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

before(async () => {
  await initSchema();
  const trouves = fs.readdirSync(DOSSIER).filter((f) => /^\d{3}_/.test(f) && f.endsWith(SUFFIXE));
  assert.equal(trouves.length, 1, `un seul fichier « NNN${SUFFIXE} » attendu`);
  fichier = path.join(DOSSIER, trouves[0]);
  for (const slug of ['rules', 'world']) origine[slug] = await lire(slug);
});

after(async () => {
  for (const [slug, corps] of Object.entries(origine)) await poser(slug, corps);
});

test('une base neuve sert « Les règles » sans « chapitre », « sortilège » ni « équipe gagnante »', () => {
  assert.ok(origine.rules.includes('Ton sac est ton espace à toi'));
  assert.doesNotMatch(origine.rules, /chapitre|sortilège|équipe gagnante/iu);
});

for (const [nom, coupe] of [
  ['servie en prod, phrases coupées', '\n'],
  ['d’une base neuve', ' '],
]) {
  test(`« Les règles » ${nom} : les mots changent, et un second passage n’écrit rien`, async () => {
    await poser('rules', reglesAvant(coupe));
    await jouerLaMigration();
    assert.equal(await lire('rules'), REGLES_APRES);
    await jouerLaMigration();
    assert.equal(await lire('rules'), REGLES_APRES);
  });
}

test('une page réécrite par le prof ne bouge pas ; « Le monde » compte des mondes', async () => {
  await poser('rules', 'Mes règles à moi.\nUn chapitre par mois.');
  await poser(
    'world',
    "Le voyage dure toute l'année : quatre chapitres, quatre pays, de l'équateur.",
  );
  await jouerLaMigration();
  assert.equal(await lire('rules'), 'Mes règles à moi.\nUn chapitre par mois.');
  assert.equal(await lire('world'), "Le voyage dure toute l'année : quatre mondes, de l'équateur.");
});
