'use strict';

/**
 * Migration « règles, rôles échangés » (chantier G&L « décisions », lot moteur-2, 24/11/2026) :
 * dans la page « Les règles du jeu » (`gl_content_pages`, `slug = 'rules'`), la phrase
 * « … l'Opératrice ou l'Opérateur montre l'endroit. » devient « … l'Éclaireuse ou l'Éclaireur
 * montre l'endroit. ». Gardée par l'ancienne phrase exacte : rejouable, et sans effet sur une
 * base neuve, dont la page d'amorce (migration 080) ne nomme aucun rôle.
 *
 * Le fichier est retrouvé par son suffixe : son numéro se prend à la fusion.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, pool, splitSqlStatements } = require('../database');

const DOSSIER = path.join(__dirname, '..', 'migrations');
const SUFFIXE = '_gl_regles_roles_echanges.sql';
const ANCIENNE = "Une énigme dit quoi chercher, et l'Opératrice ou l'Opérateur montre l'endroit.";
const NOUVELLE = "Une énigme dit quoi chercher, et l'Éclaireuse ou l'Éclaireur montre l'endroit.";
const AVANT_LA_PHRASE = '## Chercher les pages\n\nChaque monde cache des pages. ';
const APRES_LA_PHRASE =
  "\n\nL'Opératrice ou l'Opérateur répond à la question de la case. Une erreur ne coûte rien.";
/** Page d'amorce d'une base neuve (migration 080) : aucun rôle n'y est nommé. */
const AMORCE =
  '## Règles essentielles\n\n1. Le Maître du Jeu (MJ) pilote la partie.\n2. Chaque équipe agit à son tour.\n3. Les décisions se prennent en équipe.\n4. Le respect des autres équipes est obligatoire.';

let fichier = null;
let pageDOrigine = null;

async function jouerLaMigration() {
  const sql = fs.readFileSync(fichier, 'utf8');
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

const lireLaPage = (slug = 'rules') =>
  queryOne('SELECT title, body_markdown, updated_by FROM gl_content_pages WHERE slug = ? LIMIT 1', [
    slug,
  ]);

const poserLaPage = (corps, slug = 'rules') =>
  execute('UPDATE gl_content_pages SET body_markdown = ? WHERE slug = ?', [corps, slug]);

const occurrences = (texte, motif) => String(texte).split(motif).length - 1;

before(async () => {
  await initSchema();
  const trouves = fs.readdirSync(DOSSIER).filter((f) => /^\d{3}_/.test(f) && f.endsWith(SUFFIXE));
  assert.equal(trouves.length, 1, `un seul fichier « NNN${SUFFIXE} » attendu`);
  fichier = path.join(DOSSIER, trouves[0]);
  pageDOrigine = await lireLaPage();
  assert.ok(pageDOrigine, 'la page « rules » existe (migration 080)');
});

after(async () => {
  if (pageDOrigine) await poserLaPage(pageDOrigine.body_markdown);
});

test('la migration tient en un seul UPDATE, gardé par l’ancienne phrase exacte', () => {
  const sql = fs.readFileSync(fichier, 'utf8');
  const ecritures = splitSqlStatements(sql).filter((s) => !/^\s*SET NAMES/i.test(s));
  assert.equal(ecritures.length, 1);
  const [update] = ecritures;
  assert.match(update, /UPDATE gl_content_pages\s+SET body_markdown = REPLACE\(/);
  assert.ok(!/\b(INSERT|DELETE|ALTER|DROP|CREATE)\b/i.test(update));
  const sqlTexte = (t) => t.replace(/'/g, "''");
  assert.ok(update.includes(`'${sqlTexte(ANCIENNE)}',`), 'ancienne phrase, premier argument');
  assert.ok(update.includes(`'${sqlTexte(NOUVELLE)}'`), 'nouvelle phrase');
  assert.ok(
    update.includes(`WHERE slug = 'rules'\n   AND body_markdown LIKE '%${sqlTexte(ANCIENNE)}%'`),
    'garde exacte : la page des règles, et l’ancienne phrase',
  );
});

test('page qui porte l’ancienne phrase : jouée deux fois, la migration l’échange une seule fois', async () => {
  await poserLaPage(`${AVANT_LA_PHRASE}${ANCIENNE}${APRES_LA_PHRASE}`);
  await jouerLaMigration();
  const premiere = await lireLaPage();
  await jouerLaMigration();
  const seconde = await lireLaPage();

  assert.equal(seconde.body_markdown, `${AVANT_LA_PHRASE}${NOUVELLE}${APRES_LA_PHRASE}`);
  assert.equal(seconde.body_markdown, premiere.body_markdown, 'le second passage n’écrit rien');
  assert.equal(
    occurrences(seconde.body_markdown, "l'Éclaireuse ou l'Éclaireur montre l'endroit"),
    1,
  );
  assert.equal(occurrences(seconde.body_markdown, ANCIENNE), 0);
  // Rien d'autre dans la page : la phrase voisine, qui nomme le même rôle, est intacte.
  assert.ok(seconde.body_markdown.endsWith(APRES_LA_PHRASE));
  assert.equal(seconde.title, pageDOrigine.title);
});

test('base neuve (page sans la phrase) : la migration n’écrit rien', async () => {
  await poserLaPage(AMORCE);
  const avant = await lireLaPage();
  assert.equal(avant.body_markdown, AMORCE);
  await jouerLaMigration();
  await jouerLaMigration();
  const apres = await lireLaPage();
  assert.equal(apres.body_markdown, avant.body_markdown);
  assert.equal(apres.updated_by, avant.updated_by);
});

test('une autre page qui citerait la phrase n’est pas touchée', async () => {
  const monde = await lireLaPage('world');
  assert.ok(monde, 'la page « world » existe (migration 080)');
  try {
    await poserLaPage(`${monde.body_markdown}\n\n${ANCIENNE}`, 'world');
    await jouerLaMigration();
    const apres = await lireLaPage('world');
    assert.equal(occurrences(apres.body_markdown, ANCIENNE), 1);
  } finally {
    await poserLaPage(monde.body_markdown, 'world');
  }
});
