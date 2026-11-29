'use strict';

/**
 * Migration `gl_copiste_carnet` (lot contenu-4, étiquette mig-copiste-carnet) : les anciennes pages
 * du copiste sont rangées (inactives, jamais effacées), 41 notes et 4 enveloppes entrent en base,
 * `GL2P-04` prend la voix de Sélène, trois pages et le mot de la boîte sont corrigés.
 *
 * Le test rejoue **le fichier lui-même** sur l'état d'avant : les pages de l'instantané du banc
 * (`data/gl/sim/contenu-prod-2026-11-07.json`), posées dans la base de test le temps du test, puis
 * retirées. Les tables retrouvent leur contenu d'avant à la fin.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryAll, queryOne, pool, splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const MIGRATION = fs
  .readdirSync(path.join(ROOT, 'migrations'))
  .find((f) => /^\d{3}_gl_copiste_carnet\.sql$/.test(f));
const SNAPSHOT = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');
const NOTES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'copiste', 'notes.json'), 'utf8'),
).notes;
const CODES_NOTES = NOTES.map((n) => n.code);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const TABLES = [
  { table: 'gl_lore_feuillets', cle: 'feuillet_code' },
  { table: 'gl_qcm_lore_questions', cle: 'question_code' },
];
const sauvegarde = new Map();
let avant = null;

async function run(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

async function runMigration() {
  const sql = fs.readFileSync(path.join(ROOT, 'migrations', MIGRATION), 'utf8');
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

async function upsertRows(table, rows) {
  for (const row of rows) {
    const cols = Object.keys(row);
    await run(
      `INSERT INTO ${table} (${cols.map((c) => `\`${c}\``).join(', ')})
       VALUES (${cols.map(() => '?').join(', ')})
       ON DUPLICATE KEY UPDATE ${cols.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
      cols.map((c) => row[c]),
    );
  }
}

/** Les pages de l'instantané, telles qu'elles étaient en prod avant le lot. */
async function pagesAvant() {
  const { columns, rows } = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).tables.gl_lore_feuillets;
  const connues = new Set(
    (await queryAll('SHOW COLUMNS FROM gl_lore_feuillets')).map((c) => c.Field),
  );
  const biomes = new Set((await queryAll('SELECT slug FROM gl_biomes')).map((b) => String(b.slug)));
  return rows.map((ligne) => {
    const page = {};
    columns.forEach((col, i) => {
      if (!connues.has(col)) return;
      let v = ligne[i];
      if (typeof v === 'string' && ISO_RE.test(v)) v = v.replace('T', ' ').replace('Z', '');
      page[col] = v;
    });
    // Clés étrangères : la base de test n'a ni les zones du royaume ni forcément tous les biomes.
    page.kingdom_zone_id = null;
    if (page.biome_slug && !biomes.has(String(page.biome_slug))) page.biome_slug = null;
    return page;
  });
}

async function photo(table, cle) {
  return queryAll(`SELECT * FROM ${table} ORDER BY ${cle} ASC`);
}

before(async () => {
  await initSchema();
  assert.ok(MIGRATION, 'migration gl_copiste_carnet introuvable');
  for (const { table, cle } of TABLES) sauvegarde.set(table, await photo(table, cle));

  // État d'avant : aucune note (la migration vient peut-être de les poser), les pages de l'instantané.
  await run(
    `DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  avant = await pagesAvant();
  await upsertRows('gl_lore_feuillets', avant);
  await runMigration();
});

after(async () => {
  for (const { table, cle } of TABLES) {
    const lignes = sauvegarde.get(table) || [];
    const garder = lignes.map((l) => String(l[cle]));
    const presentes = (await queryAll(`SELECT ${cle} AS c FROM ${table}`)).map((r) => String(r.c));
    const enTrop = presentes.filter((c) => !garder.includes(c));
    for (let i = 0; i < enTrop.length; i += 100) {
      const lot = enTrop.slice(i, i + 100);
      await run(`DELETE FROM ${table} WHERE ${cle} IN (${lot.map(() => '?').join(', ')})`, lot);
    }
    await upsertRows(table, lignes);
  }
  await pool.end().catch(() => {});
});

test('copiste : 41 notes et 4 enveloppes actives, mot pour mot celles du fichier', async () => {
  const rows = await queryAll(
    `SELECT * FROM gl_lore_feuillets WHERE feuillet_code IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  assert.equal(rows.length, 45);
  const parCode = new Map(rows.map((r) => [String(r.feuillet_code), r]));
  for (const note of NOTES) {
    const r = parCode.get(note.code);
    assert.ok(r, `${note.code} : note absente de la base`);
    assert.equal(r.type, 'copiste', note.code);
    assert.equal(r.statut, 'actif', note.code);
    assert.equal(r.liasse, note.liasse, note.code);
    assert.equal(Number(r.ordre_liasse), note.ordre, note.code);
    assert.equal(r.titre, note.titre, `${note.code} : titre`);
    assert.equal(r.texte, note.texte, `${note.code} : texte`);
    assert.equal(r.incipit, [...note.texte].slice(0, 80).join(''), `${note.code} : incipit`);
    assert.equal(r.mode_apparition, 'marginalia', note.code);
    assert.equal(r.biome_slug, null, `${note.code} : hors de tout biome`);
    assert.equal(r.plateau_number, null, `${note.code} : hors de tout plateau`);
    assert.equal(r.lien_pays, null, `${note.code} : hors de tout pays`);
    assert.equal(Number(r.offert_ouverture), 0, note.code);
    assert.equal(Number(r.offert_cloture), 0, note.code);
    assert.equal(Number(r.ordre_voyage), 0, note.code);
  }
  const parLiasse = {};
  for (const r of rows) parLiasse[r.liasse] = (parLiasse[r.liasse] || 0) + 1;
  assert.deepEqual(parLiasse, {
    'copiste-p1': 7,
    'copiste-p2': 8,
    'copiste-p3': 8,
    'copiste-p4': 10,
    'copiste-juin': 8,
    'copiste-enveloppe': 4,
  });
});

test('copiste : les anciennes pages sont rangées, jamais effacées', async () => {
  const anciennes = avant.filter((p) => p.type === 'copiste').map((p) => String(p.feuillet_code));
  assert.equal(anciennes.length, 40, "l'instantané porte les 40 anciennes pages");
  const rows = await queryAll(
    `SELECT feuillet_code, statut, offert_cloture, texte FROM gl_lore_feuillets
      WHERE type = 'copiste' AND feuillet_code NOT IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  const presentes = new Set(rows.map((r) => String(r.feuillet_code)));
  for (const code of anciennes) assert.ok(presentes.has(code), `${code} : page effacée`);
  for (const r of rows) {
    assert.equal(r.statut, 'inactif', `${r.feuillet_code} : encore active`);
    assert.equal(Number(r.offert_cloture), 0, `${r.feuillet_code} : encore dans la liasse de fin`);
  }
  // `cop-preface` commence par « cop-p » : l'archive ne trie pas par préfixe.
  const preface = rows.find((r) => r.feuillet_code === 'cop-preface');
  assert.equal(preface.statut, 'inactif');
  const source = avant.find((p) => p.feuillet_code === 'cop-preface');
  assert.equal(preface.texte, source.texte, 'le texte archivé ne change pas');
});

test('GL2P-04 : la voix de Sélène, signée « — S. »', async () => {
  const r = await queryOne(
    "SELECT texte, signature, incipit, statut FROM gl_lore_feuillets WHERE feuillet_code = 'GL2P-04'",
  );
  assert.equal(
    r.texte,
    "Là-bas, on m'a souvent demandé si j'étais gnome ou licorne. Les deux, l'une après l'autre. Mes plus belles pages sont écrites des deux écritures à la fois : la petite, serrée, pleine de mesures, et la grande, penchée, pleine de vent. Ce sont celles qui n'ont jamais pâli. Faites comme moi : changez de forme sans regret à chaque seuil, et prêtez votre regard à l'autre peuple.",
  );
  assert.equal(r.signature, '— S.');
  assert.equal(
    r.incipit,
    "Là-bas, on m'a souvent demandé si j'étais gnome ou licorne. Les deux, l'une après l'autre…",
  );
  assert.equal(r.statut, 'actif');
});

test('trois pages corrigées et le mot de la boîte (décision 32)', async () => {
  const texte = async (code) =>
    (await queryOne('SELECT texte FROM gl_lore_feuillets WHERE feuillet_code = ?', [code])).texte;

  const echo = await texte('ep-echo-02');
  assert.ok(
    echo.endsWith('Le corbeau a crié tout doucement, ce qui chez lui veut dire : noté.'),
    'ep-echo-02',
  );

  const chant = await texte('ep-I-07');
  assert.ok(
    chant.includes("Le Silence ne fait pas de bruit. Les chants s'en vont un par un. Le brame"),
    'ep-I-07 : la ruse',
  );
  assert.ok(
    chant.endsWith('Il vient de partout à la fois.'),
    'ep-I-07 : dernier paragraphe retiré',
  );
  assert.ok(!/du sud|ruse/.test(chant), 'ep-I-07');

  const course = await texte('sc-landes-course');
  assert.ok(
    course.includes(
      "C'est pour ça que je l'ai vu de loin : les oiseaux se taisaient d'un coup, l'ajonc perdait son odeur, et le silence gagnait la lande comme une marée. Ce jour-là, il gagnait vite.",
    ),
    'sc-landes-course : la marée',
  );
  assert.ok(
    course.includes(
      "On a compris en même temps : à pied, on n'atteindrait pas l'autre rive avant que tout se taise.",
    ),
    'sc-landes-course : la rive',
  );
  assert.ok(
    course.includes("il a lâché un cri bien gras — moqueur, j'en suis sûre."),
    'sc-landes-course : le cri',
  );
  assert.ok(!/krâ/i.test(course), 'sc-landes-course');

  const boite = await texte('message-boite');
  assert.ok(boite.includes("Je m'appelle Sélène."), 'message-boite');
  assert.ok(!boite.includes("Je m'appelle Selene."), 'message-boite');
});

test('un deuxième passage ne change aucune ligne', async () => {
  const premier = {};
  for (const { table, cle } of TABLES) premier[table] = await photo(table, cle);
  await runMigration();
  for (const { table, cle } of TABLES) {
    assert.deepEqual(
      await photo(table, cle),
      premier[table],
      `${table} a changé au second passage`,
    );
  }
});
