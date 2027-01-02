'use strict';

/**
 * Migration « textes des peuples » : elle aligne le dépôt sur les textes corrigés en prod le
 * 01/01/2027 (« Les règles », huit cases Trame des plateaux 2 à 4, « Un fil lâche »). Le test la
 * rejoue sur les textes d'avant et sur ceux de la prod, puis remet tout en état. Le fichier est
 * retrouvé par son suffixe.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, pool, splitSqlStatements } = require('../database');

const DOSSIER = path.join(__dirname, '..', 'migrations');
const SUFFIXE = '_gl_peuples_textes_alignes.sql';
const STAMP = Date.now();

/** Libellé gnome d'avant, puis les deux libellés d'après (plateaux 2 à 4). */
const TRAMES = [
  [
    "Gnome : tu leur rends l'eau et les soins",
    "Gnomes : vous leur rendez l'eau et les soins",
    'Licornes : vous nommez leurs couleurs perdues, elles reviennent',
  ],
  [
    'Gnome : tu bois et reprends des forces',
    'Gnomes : vous buvez et reprenez des forces',
    "Licornes : vous en comprenez l'origine cachée",
  ],
  [
    'Gnome : tu le recouds au bâton',
    'Gnomes : vous le recousez au bâton',
    "Licornes : vous déchiffrez ce qu'il marquait",
  ],
  [
    "Gnome : tu restaures l'abri, l'oiseau revient",
    "Gnomes : vous restaurez l'abri, l'oiseau revient",
    'Licornes : vous reconnaissez son chant et le nommez',
  ],
  [
    'Gnome : tu la recouds au carnet',
    'Gnomes : vous la recousez au carnet',
    "Licornes : vous lisez ce qu'elle disait",
  ],
  [
    'Gnome : tu protèges son refuge',
    'Gnomes : vous protégez son refuge',
    "Licornes : vous notez l'espèce avant qu'elle ne se taise",
  ],
  [
    "Gnome : tu réintroduis l'espèce manquante",
    "Gnomes : vous réintroduisez l'espèce manquante",
    'Licornes : vous cartographiez le réseau pour le sauver',
  ],
  [
    "Gnome : tu redessines le vivant qu'elle décrivait",
    "Gnomes : vous redessinez le vivant qu'elle décrivait",
    'Licornes : vous réécrivez le savoir pour le transmettre',
  ],
];
const LICORNE_AVANT = 'Licorne : tu réécris le savoir, transmissible';
const gemme = (texte) => `${texte} → +1 gemme.`;

const REGLES_PROD = [
  "- Les Gnomes réparent, les Licornes révèlent. Aucun des deux n'est meilleur que l'autre.",
  '- Quand des Licornes lisent « Pas encore » en fouillant, la cachette se dessine pour toute la caravane.',
  "2. Sur une case question, une bonne réponse fait avancer d'une case de plus (trois sous le voile) et donne une sonde : touche un dessin, tu liras « chaud », « tiède » ou « froid ».",
  "- Le voile peut recouvrir une cachette avant qu'on l'ait trouvée : seules les équipes des Gnomes peuvent alors la réparer.",
  '- Sous le voile, une page trouvée et pas encore lue pâlit : lis-la.',
].join('\n');
const REGLES_AVANT = [
  "- Les Gnomes réparent, les Licornes révèlent. Aucun des deux n'est meilleur que l'autre.",
  "2. Sur une case question, une bonne réponse fait avancer d'une case de plus.",
  '- Une page déjà trouvée peut pâlir. Elle peut être réparée.',
].join('\n');

const OURS = "La rivière gèle trop tôt : l'ours brun ne peut plus pêcher les saumons et maigrit.";

let fichier = null;
let reglesOrigine = null;
let chapitreId = null;

const lireRegles = async () =>
  (await queryOne("SELECT body_markdown FROM gl_content_pages WHERE slug = 'rules'")).body_markdown;
const poserRegles = (corps) =>
  execute("UPDATE gl_content_pages SET body_markdown = ? WHERE slug = 'rules'", [corps]);

async function jouerLaMigration() {
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(fs.readFileSync(fichier, 'utf8'))) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

async function creerCase(gnome, unicorn, description = '') {
  const config = JSON.stringify({
    version: 2,
    effects: { gnome: { label: gnome }, unicorn: { label: unicorn, deltaGems: 1 } },
    eventMeta: { tonalite: 'trame' },
  });
  const res = await execute(
    `INSERT INTO gl_chapter_markers (chapter_id, label, description, event_type, event_config_json, x_pct, y_pct)
     VALUES (?, 'case-textes-peuples', ?, 'behavior', ?, 10, 10)`,
    [chapitreId, description, config],
  );
  return Number(res.insertId);
}

async function lireCase(id) {
  const row = await queryOne(
    'SELECT description, event_config_json AS c FROM gl_chapter_markers WHERE id = ?',
    [id],
  );
  const config = typeof row.c === 'string' ? JSON.parse(row.c) : row.c;
  return { description: row.description, brut: JSON.stringify(config), ...config };
}

before(async () => {
  await initSchema();
  const trouves = fs.readdirSync(DOSSIER).filter((f) => /^\d{3}_/.test(f) && f.endsWith(SUFFIXE));
  assert.equal(trouves.length, 1, `un seul fichier « NNN${SUFFIXE} » attendu`);
  fichier = path.join(DOSSIER, trouves[0]);
  reglesOrigine = await lireRegles();
  const res = await execute('INSERT INTO gl_chapters (slug, title) VALUES (?, ?)', [
    `fst-textes-peuples-${STAMP}`,
    'Textes des peuples (test)',
  ]);
  chapitreId = Number(res.insertId);
});

after(async () => {
  if (reglesOrigine != null) await poserRegles(reglesOrigine);
  if (chapitreId) {
    await execute('DELETE FROM gl_chapter_markers WHERE chapter_id = ?', [chapitreId]);
    await execute('DELETE FROM gl_chapters WHERE id = ?', [chapitreId]);
  }
});

test('une base neuve sert « Les règles » comme la prod, phrase par phrase', () => {
  for (const ligne of REGLES_PROD.split('\n')) {
    assert.ok(reglesOrigine.includes(ligne.replace(/^2\. /, '')), ligne);
  }
  assert.ok(!reglesOrigine.includes('Une page déjà trouvée peut pâlir'));
});

test('« Les règles » : les textes d’avant deviennent ceux de la prod, deux passages donnent le même', async () => {
  await poserRegles(REGLES_AVANT);
  await jouerLaMigration();
  assert.equal(await lireRegles(), REGLES_PROD);
  await jouerLaMigration();
  assert.equal(await lireRegles(), REGLES_PROD);
});

test('une page réécrite par le prof ne bouge pas', async () => {
  await poserRegles('Mes règles à moi.');
  await jouerLaMigration();
  assert.equal(await lireRegles(), 'Mes règles à moi.');
});

test('huit cases Trame passent au « vous » ; le reste de la case ne change pas ; rien au second passage', async () => {
  const ids = [];
  for (const [avant] of TRAMES) ids.push(await creerCase(gemme(avant), gemme(LICORNE_AVANT)));
  await jouerLaMigration();
  const lus = [];
  for (const [i, [, gnome, unicorn]] of TRAMES.entries()) {
    const c = await lireCase(ids[i]);
    assert.equal(c.effects.gnome.label, gemme(gnome));
    assert.equal(c.effects.unicorn.label, gemme(unicorn));
    assert.equal(c.effects.unicorn.deltaGems, 1);
    assert.equal(c.eventMeta.tonalite, 'trame');
    lus.push(c.brut);
  }
  await jouerLaMigration();
  for (const [i, id] of ids.entries()) assert.equal((await lireCase(id)).brut, lus[i]);
});

test('les cases de la toundra (cœurs) ne bougent pas ; « Un fil lâche » perd sa phrase sur les Gnomes', async () => {
  const toundra = await creerCase(
    "Gnome : tu redessines le vivant qu'elle décrivait → +2 cœurs.",
    'Licorne : tu réécris le savoir, transmissible → +2 gemmes.',
  );
  const avant = (await lireCase(toundra)).brut;
  const fil = await creerCase(
    'On remonte le fil.',
    'On remonte le fil.',
    `${OURS} Ce fil-là, les Gnomes savent le renouer.`,
  );
  await jouerLaMigration();
  await jouerLaMigration();
  assert.equal((await lireCase(toundra)).brut, avant);
  assert.equal((await lireCase(fil)).description, OURS);
});
